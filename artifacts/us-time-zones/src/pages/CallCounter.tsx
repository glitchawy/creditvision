import { useState, useEffect, useCallback, useRef } from "react";
import {
  Phone, Plus, Clock, Target, Trash2, TrendingUp,
  LogIn, UserPlus, LogOut, History, ChevronDown, ChevronUp,
  DollarSign, Trophy, CheckCircle, XCircle, AlertCircle, ListChecks,
} from "lucide-react";

/* ─── Constants ─────────────────────────────────────────────── */
const TARGET_SECONDS = 9000;   // 2h 30m
const TARGET_CALLS   = 100;
const SESSION_KEY    = "counter-session-v1";

/* ─── Types ─────────────────────────────────────────────────── */
interface Session { id: string; username: string; }
interface TalkEntry { id: string; seconds: number; loggedAt: string; }
interface TodayStats { callCount: number; talkSeconds: number; }
interface DayRecord  { date: string; callCount: number; talkSeconds: number; }
interface Enrollment {
  id: string; userId: string; enrolledAmountCents: number; month: string; enrolledAt: string;
}
interface EnrollmentSummary {
  enrollments: Enrollment[];
  totalDebtCents: number;
  dealCount: number;
  final5DayCount: number;
  bonus: {
    enrolledDollarBonus: number; perDealBonus: number;
    dealCountBonus: number; pushBonus: number; total: number;
    eligible: boolean; monthlyMet: boolean; todayActivityMet: boolean;
  };
}

/* ─── API helpers ────────────────────────────────────────────── */
async function apiPost(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}
async function apiPut(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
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
async function apiDelete(path: string) {
  await fetch(`/api${path}`, { method: "DELETE" });
}

/* ─── Helpers ───────────────────────────────────────────────── */
function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const p: string[] = [];
  if (h) p.push(`${h}h`); if (m) p.push(`${m}m`); if (s || !p.length) p.push(`${s}s`);
  return p.join(" ");
}
function fmtDate(d: string) {
  return new Date(d + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}
function fmtMoney(cents: number) {
  return "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
function currentMonth() { return new Date().toLocaleDateString("en-CA").slice(0, 7); }

/* ─── Progress ring ─────────────────────────────────────────── */
function Ring({ pct, size = 120, stroke = 10, color }: { pct: number; size?: number; stroke?: number; color: string }) {
  const r = (size - stroke) / 2, circ = 2 * Math.PI * r, dash = Math.min(pct, 1) * circ;
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke}
        strokeLinecap="round" strokeDasharray={`${dash} ${circ}`} style={{ transition: "stroke-dasharray .5s ease" }} />
    </svg>
  );
}

/* ─── Bonus breakdown card ───────────────────────────────────── */
function BonusCard({ summary }: { summary: EnrollmentSummary }) {
  const { bonus, dealCount, totalDebtCents, final5DayCount } = summary;
  const eligible = bonus.eligible;

  const rows = [
    { label: `Per-deal ($35 × ${dealCount} deals)`, amount: bonus.perDealBonus },
    { label: `Enrolled debt (${fmtMoney(totalDebtCents)} / $25k × $50)`, amount: bonus.enrolledDollarBonus },
    { label: `Deal count bonus (${dealCount} deals)`, amount: bonus.dealCountBonus },
    { label: `Final 5-day push (${final5DayCount} enrollments)`, amount: bonus.pushBonus },
  ].filter((r) => r.amount > 0);

  return (
    <div className={`rounded-2xl border p-5 flex flex-col gap-4 ${eligible ? "bg-[#0a1f0a] border-green-500/30" : "bg-[#0d1b30] border-white/8"}`}>
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
          <Trophy className="w-3.5 h-3.5 text-yellow-400" /> Estimated Monthly Bonus
        </div>
        <div className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${eligible ? "bg-green-500/15 text-green-400" : "bg-white/8 text-white/30"}`}>
          {eligible ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
          {eligible ? "Bonus eligible" : "Not yet eligible"}
        </div>
      </div>

      {/* Eligibility checklist — two separate gates */}
      <div className="flex flex-col gap-2">
        {/* Gate 1: Monthly minimums */}
        <div className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 border text-xs ${bonus.monthlyMet ? "bg-green-900/15 border-green-500/20" : "bg-white/4 border-white/8"}`}>
          <div className={`font-bold text-[10px] uppercase tracking-wider ${bonus.monthlyMet ? "text-green-400/70" : "text-white/30"}`}>
            Monthly Minimums
          </div>
          <div className="flex gap-4">
            <div className={`flex items-center gap-1.5 font-semibold ${totalDebtCents >= 2500000 ? "text-green-400" : "text-white/40"}`}>
              {totalDebtCents >= 2500000 ? <CheckCircle className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
              $25k enrolled debt
            </div>
            <div className={`flex items-center gap-1.5 font-semibold ${dealCount >= 2 ? "text-green-400" : "text-white/40"}`}>
              {dealCount >= 2 ? <CheckCircle className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
              2 deals minimum
            </div>
          </div>
        </div>
        {/* Gate 2: Daily activity — must be met TODAY */}
        <div className={`flex flex-col gap-1.5 rounded-xl px-3 py-2.5 border text-xs ${bonus.todayActivityMet ? "bg-green-900/15 border-green-500/20" : "bg-amber-900/10 border-amber-500/20"}`}>
          <div className={`font-bold text-[10px] uppercase tracking-wider flex items-center gap-1.5 ${bonus.todayActivityMet ? "text-green-400/70" : "text-amber-400/70"}`}>
            {!bonus.todayActivityMet && <AlertCircle className="w-3 h-3" />}
            Daily KPIs — Required Every Day
          </div>
          <div className="flex gap-4">
            <div className={`flex items-center gap-1.5 font-semibold ${bonus.todayActivityMet ? "text-green-400" : "text-amber-300/80"}`}>
              <Phone className="w-3.5 h-3.5" /> 100 calls/day
            </div>
            <div className={`flex items-center gap-1.5 font-semibold ${bonus.todayActivityMet ? "text-green-400" : "text-amber-300/80"}`}>
              <Clock className="w-3.5 h-3.5" /> 2.5h talk time
            </div>
          </div>
          {!bonus.todayActivityMet && (
            <div className="text-amber-400/60 text-[10px] mt-0.5">
              Missing today's daily targets suspends bonus eligibility until targets are met.
            </div>
          )}
        </div>
      </div>

      {/* Line items */}
      {rows.length > 0 ? (
        <div className="flex flex-col gap-2">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between text-sm">
              <span className="text-white/50">{row.label}</span>
              <span className="text-white font-bold">${row.amount}</span>
            </div>
          ))}
          <div className="border-t border-white/8 pt-2 flex items-center justify-between">
            <span className="font-bold text-white">Total Estimated Bonus</span>
            <span className="text-2xl font-extrabold text-yellow-400">${bonus.total.toLocaleString()}</span>
          </div>
        </div>
      ) : (
        <div className="text-white/25 text-sm">
          Log enrollments below to see your bonus breakdown.
        </div>
      )}

      {/* Deal count progress */}
      <div className="bg-[#0a1628] rounded-xl p-3 flex flex-col gap-2">
        <div className="text-[10px] text-white/30 uppercase tracking-wider font-semibold">Deal count milestone</div>
        <div className="flex justify-between text-xs">
          {[[3, 100], [5, 200], [7, 350], [9, 500]].map(([d, b]) => (
            <div key={d} className={`flex flex-col items-center gap-1 ${dealCount >= d ? "text-yellow-400" : "text-white/25"}`}>
              <span className="font-extrabold text-sm">${b}</span>
              <span className="text-[10px]">{d}{d === 9 ? "+" : ""} deals</span>
              {dealCount >= d && <span className="text-[9px] text-green-400">✓</span>}
            </div>
          ))}
        </div>
      </div>

      <p className="text-white/20 text-xs">Subject to backend verification, eligibility review, and compliance standards.</p>
    </div>
  );
}

/* ─── Auth form ──────────────────────────────────────────────── */
function AuthForm({ onAuth }: { onAuth: (s: Session) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState(""), [password, setPassword] = useState("");
  const [error, setError] = useState(""), [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const session: Session = await apiPost(
        mode === "login" ? "/counter/login" : "/counter/register",
        { username, password },
      );
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      onAuth(session);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally { setLoading(false); }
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
          <div className="flex bg-white/5 rounded-xl p-1 gap-1">
            {(["login", "register"] as const).map((m) => (
              <button key={m} onClick={() => { setMode(m); setError(""); }}
                className={`flex-1 py-2 rounded-lg text-sm font-semibold transition ${mode === m ? "bg-sky-600 text-white" : "text-white/40 hover:text-white"}`}>
                {m === "login" ? "Sign In" : "Create Account"}
              </button>
            ))}
          </div>
          <form onSubmit={submit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-white/40 font-semibold uppercase tracking-wider">Username</label>
              <input className="bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-sky-500 transition"
                placeholder="your username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-white/40 font-semibold uppercase tracking-wider">Password</label>
              <input type="password" className="bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-sky-500 transition"
                placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "login" ? "current-password" : "new-password"} required />
            </div>
            {error && <div className="bg-red-900/30 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3">{error}</div>}
            <button type="submit" disabled={loading}
              className="bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl transition flex items-center justify-center gap-2">
              {mode === "login" ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {loading ? "Please wait…" : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

/* ─── Goal sidebar helpers ───────────────────────────────────── */
function GoalItem({ done, label, detail, urgent = false }: {
  done: boolean; label: string; detail: string | null; urgent?: boolean;
}) {
  return (
    <div className={`flex items-start gap-3 rounded-xl px-3 py-2.5 border transition ${
      done ? "bg-green-900/20 border-green-500/20" : urgent ? "bg-amber-900/10 border-amber-500/15" : "bg-[#0a1628] border-white/5"
    }`}>
      <div className={`mt-0.5 flex-shrink-0 w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
        done ? "bg-green-500 text-white" : urgent ? "bg-amber-500/20 border border-amber-500/40 text-amber-400" : "border border-white/20 text-white/20"
      }`}>
        {done ? "✓" : "!"}
      </div>
      <div className="flex-1 min-w-0">
        <div className={`text-sm font-semibold leading-tight ${done ? "text-green-400" : "text-white/70"}`}>{label}</div>
        {!done && detail && <div className="text-white/35 text-xs mt-0.5">{detail}</div>}
      </div>
    </div>
  );
}

function GoalPanel({ today, enrollSummary }: { today: TodayStats; enrollSummary: EnrollmentSummary | null }) {
  const callsDone  = today.callCount >= TARGET_CALLS;
  const talkDone   = today.talkSeconds >= TARGET_SECONDS;
  const dealCount  = enrollSummary?.dealCount ?? 0;
  const totalDebt  = enrollSummary?.totalDebtCents ?? 0;
  const debtDone   = totalDebt >= 2_500_000;
  const dealMin    = dealCount >= 2;
  const f5         = enrollSummary?.final5DayCount ?? 0;

  const goals = [
    { done: callsDone, label: "100 outbound calls", detail: `${TARGET_CALLS - today.callCount} more calls needed`, urgent: true },
    { done: talkDone,  label: "2h 30m talk time",   detail: `${fmtDuration(TARGET_SECONDS - today.talkSeconds)} still needed`, urgent: true },
    { done: debtDone,  label: "$25,000 enrolled debt", detail: `${fmtMoney(2_500_000 - totalDebt)} more to hit minimum`, urgent: false },
    { done: dealMin,   label: "2 deals (min eligibility)", detail: `${2 - dealCount} more deal${2 - dealCount !== 1 ? "s" : ""} needed`, urgent: false },
  ];

  const doneCount = goals.filter((g) => g.done).length;
  const allDone   = doneCount === goals.length;

  const DEAL_TIERS = [3, 5, 7, 9] as const;
  const nextTier   = DEAL_TIERS.find((t) => dealCount < t) ?? null;
  const TIER_BONUS: Record<number, number> = { 3: 100, 5: 200, 7: 350, 9: 500 };

  const nextDebtMilestone = (Math.floor(totalDebt / 2_500_000) + 1) * 2_500_000;
  const debtIntoSlot = totalDebt % 2_500_000;

  return (
    <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
          <ListChecks className="w-3.5 h-3.5" /> Goal Tracker
        </div>
        <div className={`text-xs font-bold px-2.5 py-1 rounded-full ${allDone ? "bg-green-500/15 text-green-400" : "bg-white/8 text-white/40"}`}>
          {doneCount}/{goals.length}
        </div>
      </div>

      {/* Status banner */}
      {allDone ? (
        <div className="bg-green-900/30 border border-green-500/30 rounded-xl px-4 py-3 text-center">
          <div className="text-green-400 font-bold text-sm">🎉 All goals complete!</div>
          <div className="text-green-400/60 text-xs mt-0.5">You're fully bonus eligible today</div>
        </div>
      ) : (
        <div className="bg-white/4 rounded-xl px-4 py-2.5">
          <div className="text-white/45 text-xs font-semibold">
            {goals.length - doneCount} goal{goals.length - doneCount !== 1 ? "s" : ""} still needed for bonus eligibility
          </div>
        </div>
      )}

      {/* Daily activity */}
      <div>
        <div className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
          <Phone className="w-3 h-3" /> Daily Activity
        </div>
        <div className="flex flex-col gap-2">
          {goals.slice(0, 2).map((g) => <GoalItem key={g.label} {...g} />)}
        </div>
      </div>

      {/* Monthly eligibility */}
      <div>
        <div className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
          <DollarSign className="w-3 h-3" /> Monthly Eligibility
        </div>
        <div className="flex flex-col gap-2">
          {goals.slice(2).map((g) => <GoalItem key={g.label} {...g} />)}
        </div>
      </div>

      {/* Bonus milestones */}
      <div>
        <div className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
          <Trophy className="w-3 h-3 text-yellow-400/60" /> Bonus Milestones
        </div>
        <div className="flex flex-col gap-2">

          {/* Deal count progress */}
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">Deal count bonus</span>
              {nextTier ? (
                <span className="text-xs text-white/30">{dealCount}/{nextTier}</span>
              ) : (
                <span className="text-xs text-yellow-400 font-bold">Max! +$500</span>
              )}
            </div>
            {nextTier && (
              <>
                <div className="h-1.5 bg-white/6 rounded-full overflow-hidden mb-1.5">
                  <div className="h-full bg-sky-500 rounded-full transition-all duration-500"
                    style={{ width: `${(dealCount / nextTier) * 100}%` }} />
                </div>
                <div className="text-white/30 text-xs">
                  {nextTier - dealCount} more deal{nextTier - dealCount !== 1 ? "s" : ""} → unlock +${TIER_BONUS[nextTier]}
                </div>
              </>
            )}
            <div className="flex gap-1 mt-2">
              {DEAL_TIERS.map((t) => (
                <div key={t} className={`flex-1 h-1 rounded-full ${dealCount >= t ? "bg-yellow-400" : "bg-white/8"}`} />
              ))}
            </div>
          </div>

          {/* Enrolled debt progress to next $25k */}
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">Next +$50 bonus</span>
              <span className="text-emerald-400 text-xs font-bold">{fmtMoney(totalDebt)}</span>
            </div>
            <div className="h-1.5 bg-white/6 rounded-full overflow-hidden mb-1.5">
              <div className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${(debtIntoSlot / 2_500_000) * 100}%` }} />
            </div>
            <div className="text-white/30 text-xs">
              {fmtMoney(nextDebtMilestone - totalDebt)} more to earn next +$50
            </div>
          </div>

          {/* Final 5-day push */}
          <div className={`border rounded-xl px-4 py-3 ${f5 >= 3 ? "bg-yellow-900/20 border-yellow-500/30" : f5 >= 2 ? "bg-amber-900/15 border-amber-500/25" : "bg-[#0a1628] border-white/5"}`}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-white/55 text-xs font-semibold">Final 5-Day Push</span>
              <span className={`text-xs font-bold ${f5 >= 3 ? "text-yellow-400" : f5 >= 2 ? "text-amber-400" : "text-white/25"}`}>
                {f5}/3
              </span>
            </div>
            <div className="text-white/35 text-xs leading-relaxed">
              {f5 >= 3 ? "🎉 +$200 bonus earned!"
                : f5 >= 2 ? "✓ +$100 earned · 1 more = +$200"
                : f5 === 1 ? "1 enrollment · 1 more = +$100"
                : "2+ in last 5 days of month = $100\n3+ = $200"}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}

/* ─── Main counter app ───────────────────────────────────────── */
function CounterApp({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const [today, setToday] = useState<TodayStats>({ callCount: 0, talkSeconds: 0 });
  const [entries, setEntries] = useState<TalkEntry[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [enrollSummary, setEnrollSummary] = useState<EnrollmentSummary | null>(null);
  const [amountInput, setAmountInput] = useState("");
  const [enrollError, setEnrollError] = useState("");
  const [hours, setHours] = useState("0"), [minutes, setMinutes] = useState("0"), [seconds, setSeconds] = useState("0");
  const [shake, setShake] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadEnrollments = useCallback(() => {
    apiGet(`/counter/users/${session.id}/enrollments?month=${currentMonth()}`).then(setEnrollSummary).catch(() => {});
  }, [session.id]);

  useEffect(() => {
    apiGet(`/counter/users/${session.id}/today`).then((d) => setToday({ callCount: d.callCount, talkSeconds: d.talkSeconds })).catch(() => {});
    apiGet(`/counter/users/${session.id}/history`).then(setHistory).catch(() => {});
    loadEnrollments();
  }, [session.id, loadEnrollments]);

  const syncToServer = useCallback((callCount: number, talkSeconds: number) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    setSyncing(true);
    syncTimer.current = setTimeout(async () => {
      try { await apiPut(`/counter/users/${session.id}/today`, { callCount, talkSeconds }); }
      finally { setSyncing(false); }
    }, 800);
  }, [session.id]);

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
    const h = Math.max(0, parseInt(hours) || 0), m = Math.max(0, parseInt(minutes) || 0), s = Math.max(0, parseInt(seconds) || 0);
    const secs = h * 3600 + m * 60 + s;
    if (!secs) return;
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

  async function logEnrollment(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseFloat(amountInput.replace(/,/g, ""));
    if (!amount || amount <= 0) { setEnrollError("Enter a valid dollar amount"); return; }
    setEnrollError("");
    try {
      await apiPost(`/counter/users/${session.id}/enrollments`, { amountDollars: amount });
      setAmountInput("");
      loadEnrollments();
    } catch (err: unknown) {
      setEnrollError(err instanceof Error ? err.message : "Failed to log enrollment");
    }
  }

  async function removeEnrollment(id: string) {
    await apiDelete(`/counter/enrollments/${id}`);
    loadEnrollments();
  }

  const callPct = today.callCount / TARGET_CALLS;
  const talkPct = today.talkSeconds / TARGET_SECONDS;
  const callColor = today.callCount >= TARGET_CALLS ? "#22c55e" : callPct >= 0.8 ? "#f59e0b" : "#38bdf8";
  const talkColor = today.talkSeconds >= TARGET_SECONDS ? "#22c55e" : talkPct >= 0.8 ? "#f59e0b" : "#a78bfa";
  const remaining = Math.max(0, TARGET_SECONDS - today.talkSeconds);

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-16 pt-6">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">

        {/* Header — full width */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              Call Counter {syncing && <span className="ml-2 text-xs font-normal text-white/30 align-middle">saving…</span>}
            </h1>
            <p className="text-white/35 text-sm mt-0.5">
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              <span className="ml-2 text-xs bg-white/8 px-2 py-0.5 rounded-full">@{session.username}</span>
            </p>
          </div>
          <button onClick={onLogout} className="flex items-center gap-1.5 text-xs text-white/30 hover:text-white/70 transition px-3 py-2 rounded-lg hover:bg-white/8">
            <LogOut className="w-3.5 h-3.5" /> Sign out
          </button>
        </div>

        {/* Two-column: main content + sticky goal sidebar */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="flex flex-col gap-8">

        {/* ── Section 1: Call & Talk time side-by-side ─────────── */}
        <div className="grid grid-cols-2 gap-4">
          {/* Calls card */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col items-center gap-4">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest self-start flex items-center gap-2">
              <Phone className="w-3.5 h-3.5" /> Calls Today
            </div>
            <div className="relative">
              <Ring pct={callPct} size={120} stroke={10} color={callColor} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`text-3xl font-black tabular-nums leading-none transition-transform ${shake ? "scale-125" : "scale-100"}`}
                  style={{ transition: "transform .15s cubic-bezier(.36,.07,.19,.97)" }}>
                  {today.callCount}
                </span>
                <span className="text-white/30 text-[10px] mt-0.5">/ {TARGET_CALLS}</span>
              </div>
            </div>
            <div className="text-center">
              {today.callCount >= TARGET_CALLS
                ? <span className="text-green-400 text-sm font-bold">🎉 Target reached!</span>
                : <span className="text-white/35 text-xs">{TARGET_CALLS - today.callCount} calls to go</span>}
            </div>
            <button onClick={() => updateCalls(1)}
              className="w-full bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-bold py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm">
              <Plus className="w-4 h-4" /> I took a call
            </button>
            {today.callCount > 0 && (
              <button onClick={() => updateCalls(-1)} className="text-white/20 hover:text-white/50 text-xs transition">undo last</button>
            )}
          </div>

          {/* Talk time card */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col items-center gap-4">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest self-start flex items-center gap-2">
              <Clock className="w-3.5 h-3.5" /> Talk Time
            </div>
            <div className="relative">
              <Ring pct={talkPct} size={120} stroke={10} color={talkColor} />
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-lg font-black leading-none tabular-nums">{Math.round(today.talkSeconds / 60)}m</span>
                <span className="text-white/30 text-[10px] mt-0.5">/ 150m</span>
              </div>
            </div>
            <div className="text-center">
              {today.talkSeconds >= TARGET_SECONDS
                ? <span className="text-green-400 text-sm font-bold">🎉 Target reached!</span>
                : <span className="text-white/35 text-xs">{fmtDuration(remaining)} remaining</span>}
            </div>
            <div className="text-white/50 text-sm font-semibold flex items-center gap-1">
              <Target className="w-3.5 h-3.5 text-white/25" />
              {fmtDuration(today.talkSeconds)} <span className="text-white/20 ml-1">/ 2h 30m</span>
            </div>
          </div>
        </div>

        {/* ── Section 2: Log talk time ──────────────────────────── */}
        <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-5">
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
            <TrendingUp className="w-3.5 h-3.5" /> Log Talk Time
          </div>
          <form onSubmit={logTalkTime} className="flex items-end gap-3">
            {[["Hours", hours, setHours, 23], ["Minutes", minutes, setMinutes, 59], ["Seconds", seconds, setSeconds, 59]].map(([label, val, set, mx]) => (
              <div key={label as string} className="flex flex-col gap-1 flex-1">
                <label className="text-[10px] text-white/35 uppercase tracking-wider font-semibold">{label as string}</label>
                <input type="number" min={0} max={mx as number} value={val as string}
                  onChange={(e) => (set as (v: string) => void)(e.target.value)}
                  className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-3 text-white text-center text-xl font-bold focus:outline-none focus:border-sky-500 transition tabular-nums w-full" />
              </div>
            ))}
            <button type="submit"
              disabled={parseInt(hours || "0") + parseInt(minutes || "0") + parseInt(seconds || "0") === 0}
              className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 whitespace-nowrap mb-0.5">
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
                    <span className="text-white/70 font-semibold text-sm tabular-nums">{fmtDuration(entry.seconds)}</span>
                  </div>
                  <button onClick={() => removeEntry(entry.id)} className="text-white/15 hover:text-red-400 transition p-1 rounded">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* ── Section 3: Enrollment tracker ────────────────────── */}
        <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Enrollments — {new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" })}
            </div>
            {enrollSummary && (
              <div className="flex items-center gap-3 text-xs text-white/40">
                <span className="font-bold text-white/60">{enrollSummary.dealCount} deals</span>
                <span className="font-bold text-emerald-400">{fmtMoney(enrollSummary.totalDebtCents)}</span>
              </div>
            )}
          </div>

          {/* Log enrollment form */}
          <form onSubmit={logEnrollment} className="flex gap-2">
            <div className="flex-1 relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 font-bold">$</span>
              <input
                className="w-full bg-[#0f1f38] border border-white/15 rounded-xl pl-8 pr-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-emerald-500 transition font-semibold"
                placeholder="Enrolled debt amount"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                type="text" inputMode="decimal"
              />
            </div>
            <button type="submit" disabled={!amountInput.trim()}
              className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 whitespace-nowrap">
              <Plus className="w-4 h-4" /> Log Deal
            </button>
          </form>
          {enrollError && <div className="text-red-400 text-xs">{enrollError}</div>}

          {/* Enrollment list */}
          {enrollSummary && enrollSummary.enrollments.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {enrollSummary.enrollments.map((en, i) => (
                <div key={en.id} className="flex items-center justify-between bg-[#0a1628] border border-white/5 rounded-xl px-4 py-2.5">
                  <div className="flex items-center gap-3">
                    <span className="text-white/20 text-xs w-4 text-right">{i + 1}</span>
                    <DollarSign className="w-3.5 h-3.5 text-emerald-500/60" />
                    <span className="text-white/70 font-semibold text-sm">{fmtMoney(en.enrolledAmountCents)}</span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-white/25 text-xs">
                      {new Date(en.enrolledAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                    </span>
                    <button onClick={() => removeEnrollment(en.id)} className="text-white/15 hover:text-red-400 transition p-1 rounded">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
          {enrollSummary && enrollSummary.enrollments.length === 0 && (
            <div className="text-white/25 text-sm text-center py-2">No enrollments logged this month yet.</div>
          )}
        </section>

        {/* ── Section 4: Bonus calculator ───────────────────────── */}
        {enrollSummary && <BonusCard summary={enrollSummary} />}

        {/* ── Section 5: Daily history ──────────────────────────── */}
        {history.length > 0 && (
          <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-4">
            <button onClick={() => setShowHistory((v) => !v)}
              className="flex items-center gap-2 text-white/40 hover:text-white transition w-full">
              <History className="w-4 h-4" />
              <span className="text-xs font-bold uppercase tracking-widest">Past Days ({history.length})</span>
              {showHistory ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
            </button>
            {showHistory && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-4 gap-2 px-1 text-[10px] text-white/25 uppercase tracking-wider font-semibold">
                  <span>Date</span><span className="text-center">Calls</span>
                  <span className="text-center">Talk time</span><span className="text-right">Status</span>
                </div>
                {history.map((day) => {
                  const cm = day.callCount >= TARGET_CALLS, tm = day.talkSeconds >= TARGET_SECONDS;
                  return (
                    <div key={day.date} className="grid grid-cols-4 gap-2 bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3 items-center">
                      <span className="text-white/60 text-sm font-semibold">{fmtDate(day.date)}</span>
                      <div className="text-center">
                        <span className={`text-sm font-bold ${cm ? "text-green-400" : "text-white/50"}`}>{day.callCount}</span>
                        <span className="text-white/20 text-xs"> /{TARGET_CALLS}</span>
                      </div>
                      <div className="text-center">
                        <span className={`text-sm font-bold ${tm ? "text-green-400" : "text-white/50"}`}>{fmtDuration(day.talkSeconds)}</span>
                      </div>
                      <div className="text-right">
                        {cm && tm ? <span className="text-[10px] font-bold text-green-400 bg-green-500/10 px-2 py-0.5 rounded-full">Both ✓</span>
                          : cm ? <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">Calls ✓</span>
                          : tm ? <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-full">Talk ✓</span>
                          : <span className="text-[10px] text-white/20">—</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        </div>{/* end main column */}

        {/* ── Sticky goal sidebar ───────────────────────────────── */}
        <div className="sticky top-20">
          <GoalPanel today={today} enrollSummary={enrollSummary} />
        </div>

        </div>{/* end two-column grid */}
      </div>
    </div>
  );
}

/* ─── Root export ────────────────────────────────────────────── */
export default function CallCounter() {
  const [session, setSession] = useState<Session | null>(() => {
    try { const r = localStorage.getItem(SESSION_KEY); return r ? JSON.parse(r) : null; } catch { return null; }
  });
  function handleAuth(s: Session) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); setSession(s); }
  function handleLogout() { localStorage.removeItem(SESSION_KEY); setSession(null); }
  if (!session) return <AuthForm onAuth={handleAuth} />;
  return <CounterApp session={session} onLogout={handleLogout} />;
}
