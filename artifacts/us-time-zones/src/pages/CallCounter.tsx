import { useState, useEffect, useCallback } from "react";
import { Phone, Plus, RotateCcw, Clock, Target, Trash2, TrendingUp } from "lucide-react";

/* ─── Constants ─────────────────────────────────────────────── */
const TARGET_SECONDS = 2.5 * 3600; // 9000s = 2h 30m
const STORAGE_KEY = "call-counter-v1";

/* ─── Types ─────────────────────────────────────────────────── */
interface TalkEntry {
  id: string;
  seconds: number;
  loggedAt: string;
}

interface DayData {
  date: string;        // "YYYY-MM-DD"
  callCount: number;
  entries: TalkEntry[];
}

/* ─── Helpers ───────────────────────────────────────────────── */
function todayKey() {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
}

function loadData(): DayData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: DayData = JSON.parse(raw);
      if (parsed.date === todayKey()) return parsed;
    }
  } catch {}
  return { date: todayKey(), callCount: 0, entries: [] };
}

function saveData(data: DayData) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function totalSeconds(entries: TalkEntry[]) {
  return entries.reduce((s, e) => s + e.seconds, 0);
}

function formatDuration(sec: number, pad = false): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (pad) {
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  const parts = [];
  if (h > 0) parts.push(`${h}h`);
  if (m > 0) parts.push(`${m}m`);
  if (s > 0 || parts.length === 0) parts.push(`${s}s`);
  return parts.join(" ");
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

/* ─── Progress ring ─────────────────────────────────────────── */
function ProgressRing({ pct, size = 120, stroke = 8 }: { pct: number; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const dash = Math.min(pct, 1) * circ;
  const over = pct > 1;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none"
        stroke={over ? "#22c55e" : pct >= 0.8 ? "#f59e0b" : "#38bdf8"}
        strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        style={{ transition: "stroke-dasharray 0.5s ease" }}
      />
    </svg>
  );
}

/* ─── Main component ─────────────────────────────────────────── */
export default function CallCounter() {
  const [data, setData] = useState<DayData>(loadData);
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("0");
  const [seconds, setSeconds] = useState("0");
  const [shake, setShake] = useState(false);

  // Reload if day changes while tab is open
  useEffect(() => {
    const interval = setInterval(() => {
      const fresh = loadData();
      if (fresh.date !== data.date) setData(fresh);
    }, 60_000);
    return () => clearInterval(interval);
  }, [data.date]);

  const update = useCallback((fn: (d: DayData) => DayData) => {
    setData((prev) => {
      const next = fn(prev);
      saveData(next);
      return next;
    });
  }, []);

  function incrementCall() {
    update((d) => ({ ...d, callCount: d.callCount + 1 }));
    setShake(true);
    setTimeout(() => setShake(false), 400);
  }

  function logTalkTime(e: React.FormEvent) {
    e.preventDefault();
    const h = Math.max(0, parseInt(hours) || 0);
    const m = Math.max(0, parseInt(minutes) || 0);
    const s = Math.max(0, parseInt(seconds) || 0);
    const total = h * 3600 + m * 60 + s;
    if (total === 0) return;
    const entry: TalkEntry = { id: crypto.randomUUID(), seconds: total, loggedAt: new Date().toISOString() };
    update((d) => ({ ...d, entries: [...d.entries, entry] }));
    setHours("0"); setMinutes("0"); setSeconds("0");
  }

  function removeEntry(id: string) {
    update((d) => ({ ...d, entries: d.entries.filter((e) => e.id !== id) }));
  }

  function resetAll() {
    const fresh: DayData = { date: todayKey(), callCount: 0, entries: [] };
    saveData(fresh);
    setData(fresh);
  }

  const talked = totalSeconds(data.entries);
  const remaining = Math.max(0, TARGET_SECONDS - talked);
  const pct = talked / TARGET_SECONDS;
  const over = talked > TARGET_SECONDS;

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-16 pt-6">
      <div className="max-w-2xl mx-auto flex flex-col gap-8">

        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">Call Counter</h1>
            <p className="text-white/35 text-sm mt-0.5">
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              <span className="ml-2 text-xs bg-white/8 px-2 py-0.5 rounded-full">resets daily · this browser only</span>
            </p>
          </div>
          <button
            onClick={resetAll}
            className="flex items-center gap-1.5 text-xs text-white/30 hover:text-red-400 transition px-3 py-2 rounded-lg hover:bg-red-500/10"
            title="Reset today's data"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset day
          </button>
        </div>

        {/* ── Call counter ─────────────────────────────────────── */}
        <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col items-center gap-6">
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest self-start flex items-center gap-2">
            <Phone className="w-3.5 h-3.5" /> Calls Taken Today
          </div>

          <div className={`flex flex-col items-center gap-2 transition-transform ${shake ? "scale-110" : "scale-100"}`}
            style={{ transition: "transform 0.15s cubic-bezier(.36,.07,.19,.97)" }}>
            <div className="text-8xl font-black tabular-nums leading-none text-white">
              {data.callCount}
            </div>
            <div className="text-white/30 text-sm">
              {data.callCount === 0 ? "No calls yet" : data.callCount === 1 ? "call logged" : "calls logged"}
            </div>
          </div>

          <button
            onClick={incrementCall}
            className="w-full max-w-xs bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-bold py-4 rounded-2xl transition text-lg flex items-center justify-center gap-3 shadow-xl shadow-sky-900/30"
          >
            <Plus className="w-6 h-6" />
            I took a call
          </button>

          {data.callCount > 0 && (
            <button
              onClick={() => update((d) => ({ ...d, callCount: Math.max(0, d.callCount - 1) }))}
              className="text-white/25 hover:text-white/60 text-xs transition"
            >
              undo last
            </button>
          )}
        </section>

        {/* ── Talk time tracker ─────────────────────────────────── */}
        <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-6">
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" /> Talk Time Tracker
          </div>

          {/* Progress ring + stats */}
          <div className="flex items-center gap-8">
            <div className="relative flex-shrink-0">
              <ProgressRing pct={pct} size={128} stroke={10} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-extrabold leading-none">
                  {Math.min(Math.round(pct * 100), 999)}%
                </span>
                <span className="text-white/35 text-[10px] mt-0.5">of target</span>
              </div>
            </div>

            <div className="flex-1 flex flex-col gap-3">
              <div>
                <div className="text-white/40 text-xs mb-1 flex items-center gap-1.5">
                  <TrendingUp className="w-3 h-3" /> Total talk time
                </div>
                <div className="text-3xl font-extrabold tabular-nums text-white">{formatDuration(talked)}</div>
              </div>
              <div>
                <div className="text-white/40 text-xs mb-1 flex items-center gap-1.5">
                  <Target className="w-3 h-3" /> Daily target
                </div>
                <div className="text-white/70 font-semibold">2h 30m</div>
              </div>
              {over ? (
                <div className="text-green-400 text-sm font-bold flex items-center gap-1.5">
                  🎉 Target reached! +{formatDuration(talked - TARGET_SECONDS)} over
                </div>
              ) : (
                <div className="text-white/40 text-xs">
                  {formatDuration(remaining)} remaining to reach target
                </div>
              )}
            </div>
          </div>

          {/* Progress bar */}
          <div className="h-2 bg-white/6 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-500 ${over ? "bg-green-500" : pct >= 0.8 ? "bg-amber-400" : "bg-sky-500"}`}
              style={{ width: `${Math.min(pct * 100, 100)}%` }}
            />
          </div>

          {/* Log entry form */}
          <form onSubmit={logTalkTime} className="flex flex-col gap-3">
            <div className="text-xs text-white/40 font-semibold uppercase tracking-widest">Log a call's duration</div>
            <div className="flex items-end gap-3">
              {[
                { label: "Hours", value: hours, set: setHours, max: 23 },
                { label: "Minutes", value: minutes, set: setMinutes, max: 59 },
                { label: "Seconds", value: seconds, set: setSeconds, max: 59 },
              ].map(({ label, value, set, max }) => (
                <div key={label} className="flex flex-col gap-1 flex-1">
                  <label className="text-[10px] text-white/35 uppercase tracking-wider font-semibold">{label}</label>
                  <input
                    type="number"
                    min={0}
                    max={max}
                    value={value}
                    onChange={(e) => set(e.target.value)}
                    className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-3 text-white text-center text-xl font-bold focus:outline-none focus:border-sky-500 transition tabular-nums w-full"
                  />
                </div>
              ))}
              <button
                type="submit"
                className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 whitespace-nowrap mb-0.5"
                disabled={parseInt(hours || "0") === 0 && parseInt(minutes || "0") === 0 && parseInt(seconds || "0") === 0}
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>
          </form>

          {/* Entry log */}
          {data.entries.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <div className="text-[10px] text-white/30 uppercase tracking-wider font-semibold">Logged entries</div>
              {[...data.entries].reverse().map((entry, i) => (
                <div key={entry.id} className="flex items-center justify-between bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
                  <div className="flex items-center gap-3">
                    <span className="text-white/20 text-xs tabular-nums w-4 text-right">{data.entries.length - i}</span>
                    <Clock className="w-3.5 h-3.5 text-sky-500/60" />
                    <span className="text-white/70 font-semibold text-sm tabular-nums">{formatDuration(entry.seconds)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-white/25 text-xs">{formatTime(entry.loggedAt)}</span>
                    <button
                      onClick={() => removeEntry(entry.id)}
                      className="text-white/15 hover:text-red-400 transition p-1 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>
    </div>
  );
}
