import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Bell,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock3,
  Globe2,
  MapPin,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  UserRound,
  X,
} from "lucide-react";

interface Session {
  id: string;
  username: string;
  plan?: string;
  token?: string;
}

type CallbackStatus = "pending" | "done" | "missed";

interface Callback {
  id: string;
  agentId: string;
  clientName: string;
  state: string;
  timezone: string;
  scheduledAt: string;
  note: string;
  status: CallbackStatus;
  createdAt: string;
}

type TzKey = "ET" | "CT" | "MT" | "PT" | "AKT" | "HT" | "AZT";

const TZ_IANA: Record<TzKey, string> = {
  ET: "America/New_York",
  CT: "America/Chicago",
  MT: "America/Denver",
  PT: "America/Los_Angeles",
  AKT: "America/Anchorage",
  HT: "Pacific/Honolulu",
  AZT: "America/Phoenix",
};
const EGYPT_TIMEZONE = "Africa/Cairo";

const US_STATES: { name: string; timezone: TzKey }[] = [
  { name: "Alabama", timezone: "CT" },
  { name: "Alaska", timezone: "AKT" },
  { name: "Arizona", timezone: "AZT" },
  { name: "Arkansas", timezone: "CT" },
  { name: "California", timezone: "PT" },
  { name: "Colorado", timezone: "MT" },
  { name: "Connecticut", timezone: "ET" },
  { name: "Delaware", timezone: "ET" },
  { name: "Florida", timezone: "ET" },
  { name: "Georgia", timezone: "ET" },
  { name: "Hawaii", timezone: "HT" },
  { name: "Idaho", timezone: "MT" },
  { name: "Illinois", timezone: "CT" },
  { name: "Indiana", timezone: "ET" },
  { name: "Iowa", timezone: "CT" },
  { name: "Kansas", timezone: "CT" },
  { name: "Kentucky", timezone: "ET" },
  { name: "Louisiana", timezone: "CT" },
  { name: "Maine", timezone: "ET" },
  { name: "Maryland", timezone: "ET" },
  { name: "Massachusetts", timezone: "ET" },
  { name: "Michigan", timezone: "ET" },
  { name: "Minnesota", timezone: "CT" },
  { name: "Mississippi", timezone: "CT" },
  { name: "Missouri", timezone: "CT" },
  { name: "Montana", timezone: "MT" },
  { name: "Nebraska", timezone: "CT" },
  { name: "Nevada", timezone: "PT" },
  { name: "New Hampshire", timezone: "ET" },
  { name: "New Jersey", timezone: "ET" },
  { name: "New Mexico", timezone: "MT" },
  { name: "New York", timezone: "ET" },
  { name: "North Carolina", timezone: "ET" },
  { name: "North Dakota", timezone: "CT" },
  { name: "Ohio", timezone: "ET" },
  { name: "Oklahoma", timezone: "CT" },
  { name: "Oregon", timezone: "PT" },
  { name: "Pennsylvania", timezone: "ET" },
  { name: "Rhode Island", timezone: "ET" },
  { name: "South Carolina", timezone: "ET" },
  { name: "South Dakota", timezone: "CT" },
  { name: "Tennessee", timezone: "CT" },
  { name: "Texas", timezone: "CT" },
  { name: "Utah", timezone: "MT" },
  { name: "Vermont", timezone: "ET" },
  { name: "Virginia", timezone: "ET" },
  { name: "Washington", timezone: "PT" },
  { name: "Washington DC", timezone: "ET" },
  { name: "West Virginia", timezone: "ET" },
  { name: "Wisconsin", timezone: "CT" },
  { name: "Wyoming", timezone: "MT" },
];

function getSession(): Session | null {
  try {
    const raw = localStorage.getItem("counter-session-v1");
    return raw ? JSON.parse(raw) as Session : null;
  } catch {
    return null;
  }
}

function timezoneForState(state: string): TzKey {
  return US_STATES.find((item) => item.name === state)?.timezone ?? "ET";
}

function clientLocalTime(tz: TzKey): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ_IANA[tz],
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date());
}

function zonedLocalToIso(value: string, tz: TzKey): string {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!match) throw new Error("Please select a valid callback date and time.");
  const [, year, month, day, hour, minute] = match;
  const target = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
  let candidate = target;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: TZ_IANA[tz],
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(candidate));
    const valueOf = (part: Intl.DateTimeFormatPartTypes) =>
      Number(parts.find((item) => item.type === part)?.value ?? 0);
    const represented = Date.UTC(
      valueOf("year"),
      valueOf("month") - 1,
      valueOf("day"),
      valueOf("hour"),
      valueOf("minute"),
    );
    candidate += target - represented;
  }

  return new Date(candidate).toISOString();
}

function isoToZonedInput(value: string, tz: TzKey): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ_IANA[tz],
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

function isDue(callback: Callback, now: Date): boolean {
  return callback.status === "pending" && new Date(callback.scheduledAt).getTime() <= now.getTime();
}

function isUpcoming(callback: Callback, now: Date): boolean {
  const diff = new Date(callback.scheduledAt).getTime() - now.getTime();
  return callback.status === "pending" && diff > 0 && diff <= 30 * 60 * 1000;
}

function isToday(callback: Callback, now: Date): boolean {
  const callbackDate = new Date(callback.scheduledAt);
  return callbackDate.toLocaleDateString() === now.toLocaleDateString();
}

function formatScheduled(callback: Callback): string {
  const tz = (callback.timezone in TZ_IANA ? callback.timezone : "ET") as TzKey;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TZ_IANA[tz],
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(callback.scheduledAt));
}

function formatEgyptTime(value: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: EGYPT_TIMEZONE,
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(new Date(value));
}

function formatRelative(value: string, now: Date): string {
  const diffMinutes = Math.round((new Date(value).getTime() - now.getTime()) / 60000);
  const absolute = Math.abs(diffMinutes);
  if (diffMinutes <= 0) {
    if (absolute < 60) return `${absolute}m overdue`;
    if (absolute < 1440) return `${Math.floor(absolute / 60)}h ${absolute % 60}m overdue`;
    return `${Math.floor(absolute / 1440)}d overdue`;
  }
  if (diffMinutes < 60) return `in ${diffMinutes}m`;
  if (diffMinutes < 1440) return `in ${Math.floor(diffMinutes / 60)}h ${diffMinutes % 60}m`;
  return `in ${Math.floor(diffMinutes / 1440)}d`;
}

export default function Callbacks() {
  const [session] = useState<Session | null>(getSession);
  const [callbacks, setCallbacks] = useState<Callback[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [filter, setFilter] = useState<"all" | CallbackStatus>("pending");
  const [now, setNow] = useState(new Date());
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [state, setState] = useState("");
  const [scheduledAt, setScheduledAt] = useState("");
  const [note, setNote] = useState("");
  const pushSupported = typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission | "unsupported">(
    pushSupported ? Notification.permission : "unsupported",
  );
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushSaving, setPushSaving] = useState(false);

  const selectedTimezone = timezoneForState(state);
  const egyptPreview = useMemo(() => {
    if (!state || !scheduledAt) return "";
    try {
      return formatEgyptTime(zonedLocalToIso(scheduledAt, selectedTimezone));
    } catch {
      return "";
    }
  }, [scheduledAt, selectedTimezone, state]);

  function bearerHeader(): Record<string, string> {
    return session?.token ? { Authorization: `Bearer ${session.token}` } : {};
  }

  function clearForm() {
    setClientName("");
    setState("");
    setScheduledAt("");
    setNote("");
    setEditingId(null);
  }

  function closeForm() {
    setShowForm(false);
    clearForm();
  }

  function openCreateForm() {
    clearForm();
    setShowForm(true);
  }

  function openEditForm(callback: Callback) {
    const callbackTimezone = (callback.timezone in TZ_IANA ? callback.timezone : timezoneForState(callback.state)) as TzKey;
    setEditingId(callback.id);
    setClientName(callback.clientName);
    setState(callback.state);
    setScheduledAt(isoToZonedInput(callback.scheduledAt, callbackTimezone));
    setNote(callback.note);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function loadCallbacks() {
    if (!session?.token) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/counter/callbacks", { headers: bearerHeader() });
      const data = await response.json().catch(() => []) as Callback[] | { error?: string };
      if (!response.ok) throw new Error(!Array.isArray(data) ? data.error : "Failed to load callbacks");
      setCallbacks(data as Callback[]);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load callbacks");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadCallbacks();
    const poll = window.setInterval(() => void loadCallbacks(), 30_000);
    const clock = window.setInterval(() => setNow(new Date()), 30_000);
    return () => {
      window.clearInterval(poll);
      window.clearInterval(clock);
    };
  }, [session?.token]);

  useEffect(() => {
    if (!pushSupported || !session?.token) return;
    void navigator.serviceWorker.register("./callback-service-worker.js")
      .then((registration) => registration.pushManager.getSubscription())
      .then(async (subscription) => {
        if (!subscription) {
          setPushSubscribed(false);
          return;
        }
        const response = await fetch("/api/counter/callbacks/push/subscriptions", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...bearerHeader() },
          body: JSON.stringify(subscription.toJSON()),
        });
        if (!response.ok) throw new Error("Failed to verify this browser's notification subscription");
        setPushSubscribed(true);
      })
      .catch(() => setPushSubscribed(false));
  }, [pushSupported, session?.token]);

  async function enableNotifications() {
    if (!pushSupported || !session?.token) {
      setNotificationPermission("unsupported");
      return;
    }
    setPushSaving(true);
    try {
      const permission = await Notification.requestPermission();
      setNotificationPermission(permission);
      if (permission !== "granted") {
        throw new Error("Browser notifications are blocked. Allow notifications for this site in your browser settings.");
      }
      const configResponse = await fetch("/api/counter/callbacks/push/config", { headers: bearerHeader() });
      const config = await configResponse.json() as { publicKey?: string; error?: string };
      if (!configResponse.ok || !config.publicKey) throw new Error(config.error ?? "Failed to load notification settings");
      const registration = await navigator.serviceWorker.register("./callback-service-worker.js");
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: config.publicKey,
      });
      const response = await fetch("/api/counter/callbacks/push/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...bearerHeader() },
        body: JSON.stringify(subscription.toJSON()),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Failed to enable notifications");
      setPushSubscribed(true);
      setError("");
    } catch (enableError) {
      setError(enableError instanceof Error ? enableError.message : "Failed to enable notifications");
    } finally {
      setPushSaving(false);
    }
  }

  async function disableNotifications() {
    if (!session?.token || !pushSupported) return;
    setPushSaving(true);
    setError("");
    try {
      const registration = await navigator.serviceWorker.getRegistration("./callback-service-worker.js");
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) {
        const response = await fetch("/api/counter/callbacks/push/subscriptions", {
          method: "DELETE",
          headers: { "Content-Type": "application/json", ...bearerHeader() },
          body: JSON.stringify({ endpoint: subscription.endpoint }),
        });
        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { error?: string };
          throw new Error(data.error ?? "Failed to disable notifications");
        }
        await subscription.unsubscribe();
      }
      setPushSubscribed(false);
    } catch (disableError) {
      setError(disableError instanceof Error ? disableError.message : "Failed to disable notifications");
    } finally {
      setPushSaving(false);
    }
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!session?.token || !clientName.trim() || !state || !scheduledAt) return;
    setSaving(true);
    setError("");
    try {
      const response = await fetch(editingId ? `/api/counter/callbacks/${editingId}` : "/api/counter/callbacks", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", ...bearerHeader() },
        body: JSON.stringify({
          clientName: clientName.trim(),
          state,
          timezone: selectedTimezone,
          scheduledAt: zonedLocalToIso(scheduledAt, selectedTimezone),
          note: note.trim(),
        }),
      });
      const data = await response.json().catch(() => ({})) as Callback & { error?: string };
      if (!response.ok) throw new Error(data.error ?? `Failed to ${editingId ? "update" : "schedule"} callback`);
      if (editingId) {
        setCallbacks((current) => current.map((callback) => callback.id === editingId ? data : callback));
      } else {
        setCallbacks((current) => [...current, data]);
      }
      closeForm();
      setFilter("pending");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : `Failed to ${editingId ? "update" : "schedule"} callback`);
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, status: CallbackStatus) {
    setError("");
    try {
      const response = await fetch(`/api/counter/callbacks/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...bearerHeader() },
        body: JSON.stringify({ status }),
      });
      const data = await response.json().catch(() => ({})) as Callback & { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Failed to update callback");
      setCallbacks((current) => current.map((callback) => callback.id === id ? data : callback));
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Failed to update callback");
    }
  }

  async function removeCallback(id: string) {
    setError("");
    try {
      const response = await fetch(`/api/counter/callbacks/${id}`, {
        method: "DELETE",
        headers: bearerHeader(),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Failed to delete callback");
      setCallbacks((current) => current.filter((callback) => callback.id !== id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete callback");
    }
  }

  const pendingCallbacks = callbacks.filter((callback) => callback.status === "pending");
  const dueCallbacks = pendingCallbacks.filter((callback) => isDue(callback, now));
  const todayCallbacks = pendingCallbacks.filter((callback) => isToday(callback, now));
  const completedCallbacks = callbacks.filter((callback) => callback.status === "done");

  const filteredCallbacks = useMemo(() => callbacks
    .filter((callback) => filter === "all" || callback.status === filter)
    .sort((a, b) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      const difference = new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
      return a.status === "pending" ? difference : -difference;
    }), [callbacks, filter]);

  if (!session) return null;

  return (
    <main className="min-h-screen bg-[#070e1a] text-white pb-20">
      <header className="border-b border-white/6 bg-gradient-to-br from-[#0d1b30] via-[#091525] to-[#070e1a]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            <div>
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-sky-500/12 border border-sky-500/25 flex items-center justify-center">
                  <CalendarClock className="w-5 h-5 text-sky-400" />
                </div>
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Scheduled Callbacks</h1>
                  <p className="text-white/40 text-sm mt-1">
                    {session.username}, these are the callbacks assigned to you.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              {!pushSubscribed ? (
                <button
                  type="button"
                  onClick={() => void enableNotifications()}
                  disabled={notificationPermission === "unsupported" || pushSaving}
                  className="flex items-center justify-center gap-2 bg-white/5 hover:bg-white/10 border border-white/10 disabled:opacity-40 text-white/70 px-4 py-2.5 rounded-xl text-sm font-bold transition"
                >
                  <Bell className="w-4 h-4" />
                  {notificationPermission === "unsupported" ? "Notifications unavailable" : pushSaving ? "Enabling…" : "Enable Notifications"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void disableNotifications()}
                  disabled={pushSaving}
                  className="flex items-center justify-center gap-2 border border-emerald-500/20 bg-emerald-500/8 hover:bg-emerald-500/15 text-emerald-400 px-4 py-2.5 rounded-xl text-sm font-bold transition disabled:opacity-50"
                  title="Disable notifications on this browser"
                >
                  <BellRing className="w-4 h-4" />
                  {pushSaving ? "Disabling…" : "Notifications On"}
                </button>
              )}
              <button
                type="button"
                onClick={() => showForm ? closeForm() : openCreateForm()}
                className="flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 text-white px-4 py-2.5 rounded-xl text-sm font-bold transition shadow-lg shadow-sky-950/40"
              >
                {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                {showForm ? "Close" : "Schedule Callback"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-7">
            {[
              { label: "Due now", value: dueCallbacks.length, icon: AlertCircle, color: "text-rose-400", border: "border-rose-500/20" },
              { label: "Today", value: todayCallbacks.length, icon: Clock3, color: "text-amber-400", border: "border-amber-500/20" },
              { label: "Pending", value: pendingCallbacks.length, icon: CalendarClock, color: "text-sky-400", border: "border-sky-500/20" },
              { label: "Completed", value: completedCallbacks.length, icon: CheckCircle2, color: "text-emerald-400", border: "border-emerald-500/20" },
            ].map(({ label, value, icon: Icon, color, border }) => (
              <div key={label} className={`bg-[#0b1729]/80 border ${border} rounded-2xl px-4 py-4`}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase tracking-widest font-bold text-white/35">{label}</span>
                  <Icon className={`w-4 h-4 ${color}`} />
                </div>
                <div className="text-2xl font-black mt-2">{value}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col gap-6">
        {error && (
          <div className="bg-rose-500/10 border border-rose-500/25 rounded-xl px-4 py-3 text-sm text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        {pushSubscribed && (
          <div className="bg-sky-500/8 border border-sky-500/20 rounded-xl px-4 py-3 text-xs text-sky-200/70 flex items-start gap-2">
            <BellRing className="w-4 h-4 shrink-0 text-sky-400 mt-0.5" />
            <span>Reminders are active at 60, 30, 15, and 5 minutes, at call time, and every 10 minutes while overdue—even when the portal is closed.</span>
          </div>
        )}

        {showForm && (
          <form onSubmit={(event) => void submit(event)} className="bg-[#0d1b30] border border-sky-500/20 rounded-2xl p-5 sm:p-6 shadow-2xl shadow-black/20">
            <div className="flex items-center gap-2 mb-5">
              <Plus className="w-4 h-4 text-sky-400" />
              <h2 className="text-sm font-bold uppercase tracking-widest text-white/70">
                {editingId ? "Edit callback" : "Schedule a callback"}
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-white/45 font-semibold">Client name</span>
                <input
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                  placeholder="Client's full name"
                  required
                  autoFocus
                  className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white placeholder-white/25 focus:outline-none focus:border-sky-500/60 transition"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-white/45 font-semibold">Client state</span>
                <select
                  value={state}
                  onChange={(event) => setState(event.target.value)}
                  required
                  className="bg-[#12213a] border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-sky-500/60 transition"
                >
                  <option value="">Select a state</option>
                  {US_STATES.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
                </select>
                {state && <span className="text-[11px] text-sky-300/60">{selectedTimezone} · {clientLocalTime(selectedTimezone)}</span>}
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-white/45 font-semibold">Callback date and time</span>
                <input
                  type="datetime-local"
                  value={scheduledAt}
                  onChange={(event) => setScheduledAt(event.target.value)}
                  required
                  className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white focus:outline-none focus:border-sky-500/60 transition [color-scheme:dark]"
                />
                <span className="text-[11px] text-white/30">Enter the time in the client’s state.</span>
              </label>
            </div>
            {egyptPreview && (
              <div className="mt-4 bg-sky-500/8 border border-sky-500/20 rounded-xl px-4 py-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-sky-500/12 flex items-center justify-center shrink-0">
                  <Globe2 className="w-4 h-4 text-sky-400" />
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-widest font-bold text-sky-400/70">Your Egypt call time</div>
                  <div className="text-sm font-bold text-white mt-0.5">{egyptPreview}</div>
                </div>
              </div>
            )}
            <label className="flex flex-col gap-1.5 mt-4">
              <span className="text-xs text-white/45 font-semibold">Callback note <span className="font-normal text-white/25">(optional)</span></span>
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                rows={2}
                placeholder="What should you remember before calling?"
                className="bg-white/6 border border-white/10 rounded-xl px-3.5 py-3 text-sm text-white placeholder-white/25 resize-none focus:outline-none focus:border-sky-500/60 transition"
              />
            </label>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" onClick={closeForm} className="px-4 py-2.5 text-sm text-white/40 hover:text-white/70 transition">
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !clientName.trim() || !state || !scheduledAt}
                className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed px-5 py-2.5 rounded-xl text-sm font-bold transition"
              >
                {saving ? (editingId ? "Saving…" : "Scheduling…") : (editingId ? "Save Changes" : "Save Callback")}
              </button>
            </div>
          </form>
        )}

        {dueCallbacks.length > 0 && (
          <div className="bg-rose-500/10 border border-rose-500/25 rounded-2xl px-5 py-4 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold text-rose-300">
                {dueCallbacks.length} callback{dueCallbacks.length === 1 ? "" : "s"} need your attention
              </div>
              <div className="text-xs text-rose-200/55 mt-1">{dueCallbacks.map((callback) => callback.clientName).join(", ")}</div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {(["pending", "all", "done", "missed"] as const).map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition ${
                filter === value ? "bg-sky-600 text-white" : "bg-white/5 border border-white/8 text-white/40 hover:text-white/70"
              }`}
            >
              {value}
            </button>
          ))}
          <span className="ml-auto text-xs text-white/25">{filteredCallbacks.length} shown</span>
        </div>

        {loading ? (
          <div className="text-center text-white/30 py-16">Loading your callbacks…</div>
        ) : filteredCallbacks.length === 0 ? (
          <div className="border border-dashed border-white/10 rounded-2xl py-16 text-center bg-white/[0.015]">
            <CalendarClock className="w-10 h-10 text-sky-400/20 mx-auto mb-3" />
            <p className="text-white/45 text-sm font-semibold">
              {filter === "pending" ? "You have no pending callbacks." : `No ${filter} callbacks found.`}
            </p>
            <p className="text-white/25 text-xs mt-1">Schedule a callback when a client asks you to contact them later.</p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {filteredCallbacks.map((callback) => {
              const due = isDue(callback, now);
              const upcoming = isUpcoming(callback, now);
              return (
                <article
                  key={callback.id}
                  className={`bg-[#0d1b30] border rounded-2xl p-4 sm:p-5 transition ${
                    due ? "border-rose-500/35 shadow-lg shadow-rose-950/15" : upcoming ? "border-amber-500/30" : "border-white/8"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      due ? "bg-rose-500/12 text-rose-400" : callback.status === "done" ? "bg-emerald-500/12 text-emerald-400" : "bg-sky-500/10 text-sky-400"
                    }`}>
                      <UserRound className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center flex-wrap gap-2">
                        <h3 className="font-bold text-white">{callback.clientName}</h3>
                        <span className={`text-[10px] uppercase tracking-widest font-black px-2 py-0.5 rounded-full border ${
                          callback.status === "done" ? "text-emerald-400 border-emerald-500/20 bg-emerald-500/8"
                            : callback.status === "missed" ? "text-white/35 border-white/10 bg-white/5"
                              : due ? "text-rose-400 border-rose-500/25 bg-rose-500/8"
                                : upcoming ? "text-amber-400 border-amber-500/25 bg-amber-500/8"
                                  : "text-sky-400 border-sky-500/20 bg-sky-500/8"
                        }`}>
                          {callback.status === "pending" ? due ? "Due now" : upcoming ? "Coming up" : "Scheduled" : callback.status}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs">
                        <span className="flex items-center gap-1.5 text-white/50">
                          <MapPin className="w-3.5 h-3.5 text-sky-400/60" />
                          {callback.state || "State not recorded"} · {callback.timezone}
                        </span>
                        <span className="flex items-center gap-1.5 text-white/50">
                          <Clock3 className="w-3.5 h-3.5 text-sky-400/60" />
                          {formatScheduled(callback)}
                        </span>
                        <span className="flex items-center gap-1.5 text-sky-300/70 font-semibold">
                          <Globe2 className="w-3.5 h-3.5 text-sky-400/70" />
                          Egypt: {formatEgyptTime(callback.scheduledAt)}
                        </span>
                        {callback.status === "pending" && (
                          <span className={due ? "text-rose-400 font-semibold" : upcoming ? "text-amber-400 font-semibold" : "text-white/30"}>
                            {formatRelative(callback.scheduledAt, now)}
                          </span>
                        )}
                      </div>
                      {callback.note && <p className="text-white/35 text-xs leading-relaxed mt-2">{callback.note}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditForm(callback)}
                        title="Edit callback"
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-sky-500/12 border border-white/8 hover:border-sky-500/20 text-white/30 hover:text-sky-400 flex items-center justify-center transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {callback.status === "pending" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void updateStatus(callback.id, "done")}
                            className="h-9 px-3 rounded-xl bg-emerald-500/12 hover:bg-emerald-500/22 border border-emerald-500/20 text-emerald-400 text-xs font-bold flex items-center gap-1.5 transition"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Completed
                          </button>
                          <button
                            type="button"
                            onClick={() => void updateStatus(callback.id, "missed")}
                            title="Mark missed"
                            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-amber-500/12 border border-white/8 hover:border-amber-500/20 text-white/30 hover:text-amber-400 flex items-center justify-center transition"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => void updateStatus(callback.id, "pending")}
                          className="h-9 px-3 rounded-xl bg-white/5 hover:bg-sky-500/10 border border-white/8 text-white/40 hover:text-sky-400 text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Reopen
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void removeCallback(callback.id)}
                        title="Delete callback"
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-rose-500/12 border border-white/8 hover:border-rose-500/20 text-white/25 hover:text-rose-400 flex items-center justify-center transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}