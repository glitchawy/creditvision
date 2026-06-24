import { useState, useEffect } from "react";
import { Phone, Plus, Check, X, Clock, AlertCircle, Trash2, CalendarClock } from "lucide-react";

interface Session { id: string; username: string; plan?: string; token?: string; }
interface Callback {
  id: string; agentId: string; clientName: string; phone: string;
  timezone: string; scheduledAt: string; note: string; status: string; createdAt: string;
}

const TZ_OPTIONS = ["ET", "CT", "MT", "PT", "AKT", "HT"];
const TZ_IANA: Record<string, string> = {
  ET: "America/New_York", CT: "America/Chicago", MT: "America/Denver",
  PT: "America/Los_Angeles", AKT: "America/Anchorage", HT: "Pacific/Honolulu",
};

function localNowFor(tz: string) {
  return new Date().toLocaleString("en-US", { timeZone: TZ_IANA[tz] ?? "America/New_York" });
}

function isDue(cb: Callback): boolean {
  const now = new Date();
  const scheduled = new Date(cb.scheduledAt);
  return scheduled <= now && cb.status === "pending";
}

function isUpcoming(cb: Callback): boolean {
  const now = new Date();
  const scheduled = new Date(cb.scheduledAt);
  const diff = scheduled.getTime() - now.getTime();
  return diff > 0 && diff < 30 * 60 * 1000 && cb.status === "pending";
}

function formatScheduled(s: string, tz: string) {
  const d = new Date(s);
  return d.toLocaleString("en-US", {
    timeZone: TZ_IANA[tz] ?? "America/New_York",
    weekday: "short", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit",
  }) + ` ${tz}`;
}

function formatRelative(s: string): string {
  const diff = new Date(s).getTime() - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.floor(abs / 60000);
  const hrs = Math.floor(abs / 3600000);
  if (diff < 0) return mins < 60 ? `${mins}m overdue` : `${hrs}h overdue`;
  if (mins < 60) return `in ${mins}m`;
  return `in ${hrs}h ${mins % 60}m`;
}

export default function Callbacks() {
  const [session, setSession] = useState<Session | null>(null);
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "done" | "missed">("all");
  const [now, setNow] = useState(new Date());

  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [timezone, setTimezone] = useState("ET");
  const [scheduledAt, setScheduledAt] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("counter-session-v1");
      if (raw) setSession(JSON.parse(raw) as Session);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!session) return;
    void load();
  }, [session]);

  function bearerHeader(): Record<string, string> {
    return session?.token ? { Authorization: `Bearer ${session.token}` } : {};
  }

  async function load() {
    if (!session) return;
    setLoading(true);
    try {
      const r = await fetch("/api/counter/callbacks", {
        headers: bearerHeader(),
      });
      if (r.ok) setCallbacks(await r.json() as Callback[]);
    } finally {
      setLoading(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!session || !clientName.trim() || !phone.trim() || !scheduledAt) return;
    setSaving(true);
    try {
      const r = await fetch("/api/counter/callbacks", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...bearerHeader() },
        body: JSON.stringify({ clientName, phone, timezone, scheduledAt, note }),
      });
      if (r.ok) {
        const cb = await r.json() as Callback;
        setCallbacks(c => [cb, ...c]);
        setClientName(""); setPhone(""); setNote(""); setScheduledAt("");
        setShowForm(false);
      }
    } finally { setSaving(false); }
  }

  async function updateStatus(id: string, status: string) {
    if (!session) return;
    await fetch(`/api/counter/callbacks/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", ...bearerHeader() },
      body: JSON.stringify({ status }),
    });
    setCallbacks(c => c.map(cb => cb.id === id ? { ...cb, status } : cb));
  }

  async function remove(id: string) {
    if (!session) return;
    await fetch(`/api/counter/callbacks/${id}`, {
      method: "DELETE",
      headers: bearerHeader(),
    });
    setCallbacks(c => c.filter(cb => cb.id !== id));
  }

  const filtered = callbacks.filter(cb => filter === "all" || cb.status === filter);
  const dueCbs = callbacks.filter(isDue);
  const upcomingCbs = callbacks.filter(isUpcoming);

  // local time in each tz for display
  const tzTimes = Object.fromEntries(TZ_OPTIONS.map(tz => [tz, localNowFor(tz)]));

  if (!session) {
    return (
      <div className="min-h-screen bg-[#070e1a] flex items-center justify-center">
        <div className="text-center">
          <CalendarClock className="w-12 h-12 text-white/20 mx-auto mb-3" />
          <p className="text-white/40">Sign in via Call Counter to use the Callback Scheduler.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070e1a] pb-20">
      {/* Header */}
      <div className="border-b border-white/6 bg-gradient-to-br from-[#0d1b30] to-[#070e1a]">
        <div className="max-w-5xl mx-auto px-6 py-8">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <CalendarClock className="w-6 h-6 text-violet-400" />
                Callback Scheduler
              </h1>
              <p className="text-white/40 text-sm mt-1">Schedule and track client callbacks with timezone awareness.</p>
            </div>
            <button
              onClick={() => setShowForm(s => !s)}
              className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 text-white px-4 py-2.5 rounded-xl text-sm font-semibold transition shadow-lg shadow-violet-900/30"
            >
              <Plus className="w-4 h-4" />
              New Callback
            </button>
          </div>

          {/* Alert strip */}
          {dueCbs.length > 0 && (
            <div className="mt-4 flex items-center gap-3 bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <p className="text-red-300 text-sm font-medium">
                {dueCbs.length} callback{dueCbs.length > 1 ? "s are" : " is"} overdue — {dueCbs.map(c => c.clientName).join(", ")}
              </p>
            </div>
          )}
          {upcomingCbs.length > 0 && dueCbs.length === 0 && (
            <div className="mt-4 flex items-center gap-3 bg-amber-500/10 border border-amber-500/20 rounded-xl px-4 py-3">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <p className="text-amber-300 text-sm font-medium">
                {upcomingCbs.length} callback{upcomingCbs.length > 1 ? "s" : ""} coming up within 30 min
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-6 flex flex-col gap-6">

        {/* Add form */}
        {showForm && (
          <form onSubmit={e => void submit(e)} className="bg-[#0d1b30] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
            <h2 className="text-sm font-bold text-white/70 uppercase tracking-widest">New Callback</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-white/40 font-semibold">Client Name *</label>
                <input value={clientName} onChange={e => setClientName(e.target.value)} required
                  placeholder="Full name" className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/25 focus:outline-none focus:border-violet-500/50" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-white/40 font-semibold">Phone *</label>
                <input value={phone} onChange={e => setPhone(e.target.value)} required
                  placeholder="(555) 555-5555" className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/25 focus:outline-none focus:border-violet-500/50" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-white/40 font-semibold">Client Timezone</label>
                <select value={timezone} onChange={e => setTimezone(e.target.value)}
                  className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500/50">
                  {TZ_OPTIONS.map(tz => (
                    <option key={tz} value={tz}>{tz} — {tzTimes[tz]}</option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-xs text-white/40 font-semibold">Schedule At *</label>
                <input type="datetime-local" value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} required
                  className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-violet-500/50 [color-scheme:dark]" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-white/40 font-semibold">Note (optional)</label>
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2}
                placeholder="Context for the callback…" className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-white/25 resize-none focus:outline-none focus:border-violet-500/50" />
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-xl text-sm text-white/40 hover:text-white/70 transition">Cancel</button>
              <button type="submit" disabled={saving}
                className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white px-5 py-2 rounded-xl text-sm font-semibold transition">
                {saving ? "Saving…" : "Save Callback"}
              </button>
            </div>
          </form>
        )}

        {/* Filters */}
        <div className="flex items-center gap-2">
          {(["all", "pending", "done", "missed"] as const).map(f => (
            <button key={f} onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-xl text-xs font-bold uppercase tracking-widest transition
                ${filter === f ? "bg-violet-600 text-white" : "bg-white/5 text-white/40 hover:text-white/70"}`}>
              {f}
            </button>
          ))}
          <span className="ml-auto text-xs text-white/25">{filtered.length} callbacks</span>
        </div>

        {/* List */}
        {loading ? (
          <div className="text-center text-white/30 py-12">Loading…</div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16">
            <CalendarClock className="w-10 h-10 text-white/10 mx-auto mb-3" />
            <p className="text-white/25 text-sm">No callbacks yet. Add your first one above.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filtered.map(cb => {
              const due = isDue(cb);
              const upcoming = isUpcoming(cb);
              return (
                <div key={cb.id} className={`bg-[#0d1b30] border rounded-xl px-5 py-4 flex items-start gap-4
                  ${due ? "border-red-500/30" : upcoming ? "border-amber-500/25" : "border-white/8"}`}>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-white font-semibold text-sm">{cb.clientName}</span>
                      <span className="text-white/40 text-xs">{cb.phone}</span>
                      <span className={`text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full border
                        ${cb.status === "done" ? "text-emerald-400 border-emerald-500/20 bg-emerald-500/8"
                          : cb.status === "missed" ? "text-red-400 border-red-500/20 bg-red-500/8"
                          : due ? "text-red-400 border-red-500/20 bg-red-500/8"
                          : upcoming ? "text-amber-400 border-amber-500/20 bg-amber-500/8"
                          : "text-white/30 border-white/10 bg-white/4"}`}>
                        {cb.status === "pending" && due ? "overdue" : cb.status === "pending" && upcoming ? "coming up" : cb.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1">
                      <Clock className="w-3 h-3 text-white/25 shrink-0" />
                      <span className="text-white/45 text-xs">{formatScheduled(cb.scheduledAt, cb.timezone)}</span>
                      {cb.status === "pending" && (
                        <span className={`text-xs font-medium ${due ? "text-red-400" : upcoming ? "text-amber-400" : "text-white/30"}`}>
                          · {formatRelative(cb.scheduledAt)}
                        </span>
                      )}
                    </div>
                    {cb.note && <p className="text-white/35 text-xs mt-1.5 leading-relaxed">{cb.note}</p>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {cb.status === "pending" && (
                      <>
                        <button onClick={() => void updateStatus(cb.id, "done")} title="Mark done"
                          className="w-8 h-8 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-400 flex items-center justify-center transition">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => void updateStatus(cb.id, "missed")} title="Mark missed"
                          className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/10 text-white/30 hover:text-white/60 flex items-center justify-center transition">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button onClick={() => void remove(cb.id)} title="Delete"
                      className="w-8 h-8 rounded-lg bg-white/4 hover:bg-red-500/15 text-white/20 hover:text-red-400 flex items-center justify-center transition">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    {cb.status !== "pending" && (
                      <button onClick={() => void updateStatus(cb.id, "pending")} title="Reopen"
                        className="text-xs text-white/25 hover:text-white/50 transition px-2">reopen</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
      {/* Keep now reactive — just referenced to trigger re-renders */}
      <span className="hidden">{now.toISOString()}</span>
    </div>
  );
}
