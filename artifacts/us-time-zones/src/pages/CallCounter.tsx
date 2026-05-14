import { useState, useEffect, useCallback, useRef } from "react";
import {
  Phone, Plus, RotateCcw, Clock, Target, Trash2, TrendingUp,
  LogIn, UserPlus, LogOut, History, ChevronDown, ChevronUp,
} from "lucide-react";

/* ─── Constants ─────────────────────────────────────────────── */
const TARGET_SECONDS = 2.5 * 3600; // 9000s = 2h 30m
const TARGET_CALLS = 100;
const SESSION_KEY = "counter-session-v1";

/* ─── Types ─────────────────────────────────────────────────── */
interface Session { id: string; username: string; }

interface TalkEntry { id: string; seconds: number; loggedAt: string; }

interface TodayStats { callCount: number; talkSeconds: number; }

interface DayRecord { date: string; callCount: number; talkSeconds: number; }

/* ─── API helpers ────────────────────────────────────────────── */
async function apiPost(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

async function apiPut(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

async function apiGet(path: string) {
  const r = await fetch(`/api${path}`);
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}

/* ─── Helpers ───────────────────────────────────────────────── */
function formatDuration(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(" ");
}

function formatDate(dateStr: string) {
  return new Date(dateStr + "T12:00:00").toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric",
  });
}

/* ─── Progress ring ─────────────────────────────────────────── */
function ProgressRing({
  pct, size = 120, stroke = 10, color,
}: { pct: number; size?: number; stroke?: number; color: string }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = Math.min(pct, 1) * circ;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={`${dash} ${circ}`}
        style={{ transition: "stroke-dasharray 0.5s ease" }} />
    </svg>
  );
}

/* ─── Login / Register form ─────────────────────────────────── */
function AuthForm({ onAuth }: { onAuth: (s: Session) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const session: Session = await apiPost(
        mode === "login" ? "/counter/login" : "/counter/register",
        { username, password },
      );
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      onAuth(session);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070e1a] flex items-center justify-center px-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-sky-600/20 border border-sky-500/30 mb-4">
            <Phone className="w-8 h-8 text-sky-400" />
          </div>
          <h1 className="text-2xl font-extrabold text-white">Call Counter</h1>
          <p className="text-white/35 text-sm mt-1">Track your daily calls and talk time</p>
        </div>

        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-5">
          {/* Mode toggle */}
          <div className="flex bg-white/5 rounded-xl p-1 gap-1">
            {(["login", "register"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); setError(""); }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition capitalize ${
                  mode === m ? "bg-sky-600 text-white" : "text-white/40 hover:text-white"
                }`}>
                {m === "login" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-white/40 font-semibold uppercase tracking-wider">Username</label>
              <input
                className="bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-sky-500 transition"
                placeholder="your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-white/40 font-semibold uppercase tracking-wider">Password</label>
              <input
                type="password"
                className="bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-sky-500 transition"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                required
              />
            </div>

            {error && (
              <div className="bg-red-900/30 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl transition flex items-center justify-center gap-2"
            >
              {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {loading ? "Please wait…" : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ─── Main counter page ─────────────────────────────────────── */
function CounterApp({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [today, setToday] = useState<TodayStats>({ callCount: 0, talkSeconds: 0 });
  const [entries, setEntries] = useState<TalkEntry[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("0");
  const [seconds, setSeconds] = useState("0");
  const [shake, setShake] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load today's stats + history on mount
  useEffect(() => {
    apiGet(`/counter/users/${session.id}/today`)
      .then((d) => setToday({ callCount: d.callCount, talkSeconds: d.talkSeconds }))
      .catch(() => {});
    apiGet(`/counter/users/${session.id}/history`)
      .then(setHistory)
      .catch(() => {});
  }, [session.id]);

  // Debounced sync to server
  const syncToServer = useCallback(
    (callCount: number, talkSeconds: number) => {
      if (syncTimer.current) clearTimeout(syncTimer.current);
      setSyncing(true);
      syncTimer.current = setTimeout(async () => {
        try {
          await apiPut(`/counter/users/${session.id}/today`, { callCount, talkSeconds });
        } finally {
          setSyncing(false);
        }
      }, 800);
    },
    [session.id],
  );

  function updateCalls(delta: number) {
    setToday((prev) => {
      const next = { ...prev, callCount: Math.max(0, prev.callCount + delta) };
      syncToServer(next.callCount, next.talkSeconds);
      return next;
    });
    if (delta > 0) { setShake(true); setTimeout(() => setShake(false), 400); }
  }

  function logTalkTime(e: React.FormEvent) {
    e.preventDefault();
    const h = Math.max(0, parseInt(hours) || 0);
    const m = Math.max(0, parseInt(minutes) || 0);
    const s = Math.max(0, parseInt(seconds) || 0);
    const secs = h * 3600 + m * 60 + s;
    if (secs === 0) return;
    const entry: TalkEntry = { id: crypto.randomUUID(), seconds: secs, loggedAt: new Date().toISOString() };
    setEntries((prev) => {
      const next = [...prev, entry];
      const total = next.reduce((a, e) => a + e.seconds, 0);
      setToday((t) => { syncToServer(t.callCount, total); return { ...t, talkSeconds: total }; });
      return next;
    });
    setHours("0"); setMinutes("0"); setSeconds("0");
  }

  function removeEntry(id: string) {
    setEntries((prev) => {
      const next = prev.filter((e) => e.id !== id);
      const total = next.reduce((a, e) => a + e.seconds, 0);
      setToday((t) => { syncToServer(t.callCount, total); return { ...t, talkSeconds: total }; });
      return next;
    });
  }

  const callPct = today.callCount / TARGET_CALLS;
  const talkPct = today.talkSeconds / TARGET_SECONDS;
  const callColor = today.callCount >= TARGET_CALLS ? "#22c55e" : callPct >= 0.8 ? "#f59e0b" : "#38bdf8";
  const talkColor = today.talkSeconds >= TARGET_SECONDS ? "#22c55e" : talkPct >= 0.8 ? "#f59e0b" : "#38bdf8";
  const remaining = Math.max(0, TARGET_SECONDS - today.talkSeconds);

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-16 pt-6">
      <div className="max-w-2xl mx-auto flex flex-col gap-8">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Call Counter
              {syncing && <span className="ml-2 text-xs font-normal text-white/30 align-middle">saving…</span>}
            </h1>
            <p className="text-white/35 text-sm mt-0.5">
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              <span className="ml-2 text-xs bg-white/8 px-2 py-0.5 rounded-full">@{session.username}</span>
            </p>
          </div>
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 text-xs text-white/30 hover:text-white/70 transition px-3 py-2 rounded-lg hover:bg-white/8"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign out
          </button>
        </div>

        {/* ── Dual progress rings ───────────────────────────────── */}
        <div className="grid grid-cols-2 gap-4">
          {/* Calls card */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col items-center gap-4">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest self-start flex items-center gap-2">
              <Phone className="w-3.5 h-3.5" /> Calls
            </div>
            <div className="relative">
              <ProgressRing pct={callPct} size={120} stroke={10} color={callColor} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-3xl font-black tabular-nums leading-none transition-transform ${shake ? "scale-125" : "scale-100"}`}
                  style={{ transition: "transform 0.15s cubic-bezier(.36,.07,.19,.97)" }}>
                  {today.callCount}
                </span>
                <span className="text-white/30 text-[10px] mt-0.5">/ {TARGET_CALLS}</span>
              </div>
            </div>
            <div className="text-center">
              {today.callCount >= TARGET_CALLS ? (
                <span className="text-green-400 text-sm font-bold">🎉 Target reached!</span>
              ) : (
                <span className="text-white/35 text-xs">{TARGET_CALLS - today.callCount} calls to go</span>
              )}
            </div>
            <button
              onClick={() => updateCalls(1)}
              className="w-full bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-bold py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> I took a call
            </button>
            {today.callCount > 0 && (
              <button onClick={() => updateCalls(-1)} className="text-white/20 hover:text-white/50 text-xs transition">
                undo last
              </button>
            )}
          </div>

          {/* Talk time card */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col items-center gap-4">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest self-start flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" /> Talk Time
            </div>
            <div className="relative">
              <ProgressRing pct={talkPct} size={120} stroke={10} color={talkColor} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-black leading-none tabular-nums">
                  {Math.round(today.talkSeconds / 60)}m
                </span>
                <span className="text-white/30 text-[10px] mt-0.5">/ 150m</span>
              </div>
            </div>
            <div className="text-center">
              {today.talkSeconds >= TARGET_SECONDS ? (
                <span className="text-green-400 text-sm font-bold">🎉 Target reached!</span>
              ) : (
                <span className="text-white/35 text-xs">{formatDuration(remaining)} remaining</span>
              )}
            </div>
            <div className="text-white/50 text-sm font-semibold flex items-center gap-1">
              <Target className="w-3.5 h-3.5 text-white/25" />
              {formatDuration(today.talkSeconds)} <span className="text-white/20">/ 2h 30m</span>
            </div>
          </div>
        </div>

        {/* ── Log talk time ─────────────────────────────────────── */}
        <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-5">
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5" /> Log Talk Time
          </div>
          <form onSubmit={logTalkTime} className="flex items-end gap-3">
            {[
              { label: "Hours", value: hours, set: setHours, max: 23 },
              { label: "Minutes", value: minutes, set: setMinutes, max: 59 },
              { label: "Seconds", value: seconds, set: setSeconds, max: 59 },
            ].map(({ label, value, set, max }) => (
              <div key={label} className="flex flex-col gap-1 flex-1">
                <label className="text-[10px] text-white/35 uppercase tracking-wider font-semibold">{label}</label>
                <input
                  type="number" min={0} max={max} value={value}
                  onChange={(e) => set(e.target.value)}
                  className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-3 text-white text-center text-xl font-bold focus:outline-none focus:border-sky-500 transition tabular-nums w-full"
                />
              </div>
            ))}
            <button type="submit"
              disabled={parseInt(hours || "0") + parseInt(minutes || "0") + parseInt(seconds || "0") === 0}
              className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 whitespace-nowrap mb-0.5"
            >
              <Plus className="w-4 h-4" /> Add
            </button>
          </form>

          {entries.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="text-[10px] text-white/30 uppercase tracking-wider font-semibold">Today's entries</div>
              {[...entries].reverse().map((entry, i) => (
                <div key={entry.id} className="flex items-center justify-between bg-[#0a1628] border border-white/5 rounded-xl px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="text-white/20 text-xs w-4 text-right">{entries.length - i}</span>
                    <Clock className="w-3.5 h-3.5 text-sky-500/60" />
                    <span className="text-white/70 font-semibold text-sm tabular-nums">{formatDuration(entry.seconds)}</span>
                  </div>
                  <button onClick={() => removeEntry(entry.id)} className="text-white/15 hover:text-red-400 transition p-1 rounded">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── History ───────────────────────────────────────────── */}
        {history.length > 0 && (
          <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-4">
            <button
              onClick={() => setShowHistory((v) => !v)}
              className="flex items-center gap-2 text-white/40 hover:text-white transition w-full"
            >
              <History className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-widest">
                Past Days ({history.length})
              </span>
              {showHistory ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
            </button>

            {showHistory && (
              <div className="flex flex-col gap-2">
                {/* Column headers */}
                <div className="grid grid-cols-4 gap-2 px-1 text-[10px] text-white/25 uppercase tracking-wider font-semibold">
                  <span>Date</span>
                  <span className="text-center">Calls</span>
                  <span className="text-center">Talk time</span>
                  <span className="text-right">Status</span>
                </div>
                {history.map((day) => {
                  const callsMet = day.callCount >= TARGET_CALLS;
                  const talkMet = day.talkSeconds >= TARGET_SECONDS;
                  const both = callsMet && talkMet;
                  return (
                    <div key={day.date} className="grid grid-cols-4 gap-2 bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3 items-center">
                      <span className="text-white/60 text-sm font-semibold">{formatDate(day.date)}</span>
                      <div className="text-center">
                        <span className={`text-sm font-bold ${callsMet ? "text-green-400" : "text-white/50"}`}>
                          {day.callCount}
                        </span>
                        <span className="text-white/20 text-xs"> /{TARGET_CALLS}</span>
                      </div>
                      <div className="text-center">
                        <span className={`text-sm font-bold ${talkMet ? "text-green-400" : "text-white/50"}`}>
                          {formatDuration(day.talkSeconds)}
                        </span>
                      </div>
                      <div className="text-right">
                        {both ? (
                          <span className="text-xs font-bold text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">All targets ✓</span>
                        ) : callsMet ? (
                          <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">Calls ✓</span>
                        ) : talkMet ? (
                          <span className="text-xs font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">Talk ✓</span>
                        ) : (
                          <span className="text-xs text-white/20">—</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

      </div>
    </div>
  );
}

/* ─── Root export ────────────────────────────────────────────── */
export default function CallCounter() {
  const [session, setSession] = useState<Session | null>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  });

  function handleAuth(s: Session) {
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSession(s);
  }

  function handleLogout() {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
  }

  if (!session) return <AuthForm onAuth={handleAuth} />;
  return <CounterApp session={session} onLogout={handleLogout} />;
}
