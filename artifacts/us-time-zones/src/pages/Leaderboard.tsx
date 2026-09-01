import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Trophy, Phone, Clock, DollarSign, TrendingUp, Medal, RefreshCw,
  ChevronUp, ChevronDown, ChevronsUpDown, CheckCircle,
} from "lucide-react";

const TARGET_CALLS   = 100;
const TARGET_SECONDS = 9000;
const SESSION_KEY    = "counter-session-v1";

type PlanTab = "All" | "RMS" | "Kuber" | "Kuber New";

interface BonusResult {
  total: number;
  eligible: boolean;
  monthlyMet: boolean;
  todayActivityMet: boolean;
}

interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  plan: "RMS" | "Kuber" | "Kuber New" | "Both";
  todayCallCount: number;
  todayTalkSeconds: number;
  monthDealCount: number;
  rmsDealCount: number;
  kuberDealCount: number;
  rmsEnrolledDebtCents: number;
  kuberEnrolledDebtCents: number;
  kuberNewEnrolledDebtCents: number;
  monthEnrolledDebtCents: number;
  leadsAssigned: number;
  estimatedBonus: number;
  bonusEligible: boolean;
  monthlyMet: boolean;
  todayActivityMet: boolean;
  rmsBonus: BonusResult | null;
  kuberBonus: BonusResult | null;
  kuberNewBonus: BonusResult | null;
  [key: string]: unknown;
}

interface ViewEntry {
  userId: string;
  username: string;
  plan: "RMS" | "Kuber" | "Kuber New" | "Both";
  todayCallCount: number;
  todayTalkSeconds: number;
  displayDealCount: number;
  displayDebtCents: number | null;
  displayLeads: number | null;
  displayBonus: number;
  displayEligible: boolean;
  displayMonthlyMet: boolean;
  displayActivityMet: boolean;
}

type MonthlySortKey = "username" | "displayDealCount" | "displayDebtCents" | "displayBonus";
type DailySortKey   = "username" | "todayCallCount" | "todayTalkSeconds";
type SortDir        = "asc" | "desc";

function currentMonth() { return new Date().toLocaleDateString("en-CA").slice(0, 7); }
function currentMonthLabel() {
  return new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}
function fmtDollars(cents: number) {
  return "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

const MEDAL: Record<number, { ring: string; medal: string; name: string }> = {
  1: { ring: "border-yellow-500/40 bg-yellow-500/10",  medal: "text-yellow-400",  name: "text-yellow-300" },
  2: { ring: "border-slate-400/30 bg-slate-400/8",     medal: "text-slate-300",   name: "text-white/85"   },
  3: { ring: "border-amber-600/30 bg-amber-700/10",    medal: "text-amber-500",   name: "text-white/80"   },
};

const PLAN_BADGE: Record<string, string> = {
  RMS:  "bg-sky-500/15 text-sky-300",
  Kuber: "bg-violet-500/15 text-violet-300",
  "Kuber New": "bg-emerald-500/15 text-emerald-300",
  Both: "bg-amber-500/15 text-amber-300",
};

function SortTh<K extends string>({
  col, label, sortKey, sortDir, onSort,
}: {
  col: K; label: string; sortKey: K; sortDir: SortDir; onSort: (k: K) => void;
}) {
  const active = col === sortKey;
  return (
    <th className="px-4 py-3 text-left">
      <button
        onClick={() => onSort(col)}
        className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest hover:text-white/70 transition whitespace-nowrap"
        style={{ color: active ? "rgb(56 189 248)" : "rgba(255,255,255,0.35)" }}>
        {label}
        {active
          ? (sortDir === "desc" ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />)
          : <ChevronsUpDown className="w-3 h-3 opacity-40" />}
      </button>
    </th>
  );
}

function toViewEntry(e: LeaderboardEntry, tab: PlanTab): ViewEntry {
  if (tab === "RMS") {
    const b = e.rmsBonus!;
    return {
      userId: e.userId, username: e.username, plan: e.plan,
      todayCallCount: e.todayCallCount, todayTalkSeconds: e.todayTalkSeconds,
      displayDealCount: e.rmsDealCount,
      displayDebtCents: e.rmsEnrolledDebtCents,
      displayLeads: null,
      displayBonus: b.total,
      displayEligible: b.eligible,
      displayMonthlyMet: b.monthlyMet,
      displayActivityMet: b.todayActivityMet,
    };
  }
  if (tab === "Kuber") {
    const b = e.kuberBonus!;
    return {
      userId: e.userId, username: e.username, plan: e.plan,
      todayCallCount: e.todayCallCount, todayTalkSeconds: e.todayTalkSeconds,
      displayDealCount: e.kuberDealCount,
      displayDebtCents: e.kuberEnrolledDebtCents,
      displayLeads: e.leadsAssigned,
      displayBonus: b.total,
      displayEligible: b.eligible,
      displayMonthlyMet: b.monthlyMet,
      displayActivityMet: b.todayActivityMet,
    };
  }
  if (tab === "Kuber New") {
    const b = e.kuberNewBonus!;
    return {
      userId: e.userId, username: e.username, plan: e.plan,
      todayCallCount: e.todayCallCount, todayTalkSeconds: e.todayTalkSeconds,
      displayDealCount: e.monthDealCount,
      displayDebtCents: e.kuberNewEnrolledDebtCents,
      displayLeads: null,
      displayBonus: b.total,
      displayEligible: b.eligible,
      displayMonthlyMet: b.monthlyMet,
      displayActivityMet: b.todayActivityMet,
    };
  }
  return {
    userId: e.userId, username: e.username, plan: e.plan,
    todayCallCount: e.todayCallCount, todayTalkSeconds: e.todayTalkSeconds,
    displayDealCount: e.monthDealCount,
    displayDebtCents: e.monthEnrolledDebtCents,
    displayLeads: null,
    displayBonus: e.estimatedBonus,
    displayEligible: e.bonusEligible,
    displayMonthlyMet: e.monthlyMet,
    displayActivityMet: e.todayActivityMet,
  };
}

export default function Leaderboard() {
  const [month, setMonth]       = useState(currentMonth());
  const [planTab, setPlanTab]   = useState<PlanTab>("All");

  const [mSortKey, setMSortKey] = useState<MonthlySortKey>("displayBonus");
  const [mSortDir, setMSortDir] = useState<SortDir>("desc");
  const [dSortKey, setDSortKey] = useState<DailySortKey>("todayCallCount");
  const [dSortDir, setDSortDir] = useState<SortDir>("desc");

  const myId: string | null = (() => {
    try { const s = localStorage.getItem(SESSION_KEY); return s ? JSON.parse(s).id : null; } catch { return null; }
  })();

  const { data: entries = [], isLoading, isFetching, refetch, error } = useQuery<LeaderboardEntry[], Error>({
    queryKey: ["leaderboard", month],
    queryFn: async () => {
      const token = (() => { try { return (JSON.parse(localStorage.getItem(SESSION_KEY) ?? "{}") as { token?: string }).token; } catch { return undefined; } })();
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const r = await fetch(`/api/counter/leaderboard?month=${month}`, { headers });
      if (r.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        window.dispatchEvent(new Event("storage"));
        throw new Error("Session expired");
      }
      if (!r.ok) throw new Error("Failed to load leaderboard");
      const data: unknown = await r.json();
      return Array.isArray(data) ? data as LeaderboardEntry[] : [];
    },
    refetchInterval: 30_000,
    retry: false,
  });

  function handleMSort(key: MonthlySortKey) {
    if (key === mSortKey) setMSortDir((d) => d === "desc" ? "asc" : "desc");
    else { setMSortKey(key); setMSortDir("desc"); }
  }
  function handleDSort(key: DailySortKey) {
    if (key === dSortKey) setDSortDir((d) => d === "desc" ? "asc" : "desc");
    else { setDSortKey(key); setDSortDir("desc"); }
  }

  function sortRows<T extends Record<string, unknown>>(rows: T[], key: keyof T, dir: SortDir) {
    return [...rows].sort((a, b) => {
      const va = a[key] ?? 0, vb = b[key] ?? 0;
      const cmp = typeof va === "string" ? (va as string).localeCompare(vb as string) : (va as number) - (vb as number);
      return dir === "asc" ? cmp : -cmp;
    });
  }

  const filteredEntries = useMemo(() => {
    if (planTab === "RMS")   return entries.filter((e) => e.plan === "RMS"   || e.plan === "Both");
    if (planTab === "Kuber") return entries.filter((e) => e.plan === "Kuber" || e.plan === "Both");
    if (planTab === "Kuber New") return entries.filter((e) => e.plan === "Kuber New");
    return entries;
  }, [entries, planTab]);

  const viewEntries = useMemo(() =>
    filteredEntries.map((e) => toViewEntry(e, planTab))
      .sort((a, b) => b.displayBonus - a.displayBonus || b.displayDealCount - a.displayDealCount),
  [filteredEntries, planTab]);

  const monthlySorted = useMemo(
    () => sortRows(viewEntries as unknown as Record<string, unknown>[], mSortKey, mSortDir) as unknown as ViewEntry[],
    [viewEntries, mSortKey, mSortDir],
  );
  const dailySorted = useMemo(
    () => sortRows(viewEntries as unknown as Record<string, unknown>[], dSortKey, dSortDir) as unknown as ViewEntry[],
    [viewEntries, dSortKey, dSortDir],
  );

  const top3 = useMemo(() => viewEntries.slice(0, 3), [viewEntries]);

  const tabCfg: { id: PlanTab; label: string; color: string; active: string }[] = [
    { id: "All",   label: "All",   color: "text-white/50",    active: "bg-white/10 text-white border-white/20"          },
    { id: "RMS",   label: "RMS",   color: "text-sky-400/60",  active: "bg-sky-500/15 text-sky-300 border-sky-500/30"     },
    { id: "Kuber", label: "Kuber", color: "text-violet-400/60", active: "bg-violet-500/15 text-violet-300 border-violet-500/30" },
    { id: "Kuber New", label: "Kuber New", color: "text-emerald-400/60", active: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  ];

  const showLeads = planTab === "Kuber";

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-16 pt-6">
      <div className="max-w-5xl mx-auto flex flex-col gap-8">

        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-3">
              <Trophy className="w-7 h-7 text-yellow-400" /> Leaderboard
            </h1>
            <p className="text-white/35 text-sm mt-0.5">{currentMonthLabel()} · Live rankings · auto-refreshes every 30s</p>
          </div>
          <div className="flex items-center gap-3">
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)}
              className="bg-[#0d1b30] border border-white/15 rounded-xl px-4 py-2 text-white text-sm focus:outline-none focus:border-sky-500 transition" />
            <button onClick={() => refetch()}
              className={`p-2 rounded-xl bg-white/5 hover:bg-white/10 transition ${isFetching ? "animate-spin" : ""}`}>
              <RefreshCw className="w-4 h-4 text-white/40" />
            </button>
          </div>
        </div>

        {/* Plan tabs */}
        <div className="flex items-center gap-2">
          {tabCfg.map((t) => (
            <button key={t.id} onClick={() => { setPlanTab(t.id); setMSortKey("displayBonus"); setMSortDir("desc"); }}
              className={`px-4 py-2 rounded-xl text-sm font-bold border transition ${planTab === t.id ? t.active : `bg-transparent border-transparent ${t.color} hover:bg-white/5`}`}>
              {t.label}
            </button>
          ))}
          <span className="text-white/20 text-xs ml-1">
            {filteredEntries.length} rep{filteredEntries.length !== 1 ? "s" : ""}
          </span>
        </div>

        {isLoading ? (
          <div className="py-20 text-center text-white/30 text-sm">Loading…</div>
        ) : error ? (
          <div className="py-20 text-center flex flex-col items-center gap-3">
            <p className="text-red-400/70 text-sm">{error.message}</p>
            <button onClick={() => refetch()} className="text-xs text-sky-400 hover:text-sky-300 underline transition">Retry</button>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-20 text-center text-white/30 text-sm">
            No reps found for this plan. Users need to sign in to the Call Counter to appear here.
          </div>
        ) : (<>

          {/* ── Podium ──────────────────────────────────────────────── */}
          <section>
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-5 flex items-center gap-2">
              <Trophy className="w-3.5 h-3.5 text-yellow-400" />
              {planTab === "All" ? "Overall" : planTab} Achievements — {currentMonthLabel()}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              {top3.map((entry, idx) => {
                const rank = idx + 1;
                const c = MEDAL[rank] ?? MEDAL[3];
                const isMe = entry.userId === myId;
                const podiumOrder  = rank === 1 ? "sm:order-2" : rank === 2 ? "sm:order-1" : "sm:order-3";
                const podiumHeight = rank === 1 ? "sm:pb-6"    : rank === 2 ? "sm:pb-3"    : "";
                return (
                  <div key={entry.userId}
                    className={`relative border ${c.ring} rounded-2xl p-5 flex flex-col gap-3 ${podiumOrder} ${podiumHeight}`}>
                    {rank === 1 && (
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-2xl select-none">🏆</div>
                    )}
                    <div className="flex items-center gap-3 mt-1">
                      <div className={`w-9 h-9 rounded-full flex items-center justify-center border ${c.ring} flex-shrink-0`}>
                        <Medal className={`w-5 h-5 ${c.medal}`} />
                      </div>
                      <div className="min-w-0">
                        <div className={`font-extrabold text-base leading-tight truncate flex items-center gap-1.5 ${c.name}`}>
                          @{entry.username}
                          {isMe && <span className="text-[9px] font-bold bg-sky-500/20 text-sky-400 px-1.5 py-0.5 rounded-full">You</span>}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className={`text-xs font-semibold ${c.medal}`}>Rank #{rank}</span>
                          <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${PLAN_BADGE[entry.plan]}`}>{entry.plan}</span>
                        </div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-black/20 rounded-xl px-3 py-2">
                        <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                          <TrendingUp className="w-2.5 h-2.5" /> Deals
                        </div>
                        <div className="font-bold text-white text-sm">{entry.displayDealCount}</div>
                      </div>
                      <div className="bg-black/20 rounded-xl px-3 py-2">
                        <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                          <DollarSign className="w-2.5 h-2.5" /> Enrolled
                        </div>
                        <div className="font-bold text-emerald-400 text-sm">{fmtDollars(entry.displayDebtCents ?? 0)}</div>
                      </div>
                      {showLeads && (
                        <div className="bg-black/20 rounded-xl px-3 py-2">
                          <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                            <Phone className="w-2.5 h-2.5" /> Leads
                          </div>
                          <div className="font-bold text-sky-300 text-sm">{entry.displayLeads ?? 0}</div>
                        </div>
                      )}
                      <div className="bg-black/20 rounded-xl px-3 py-2 col-span-2">
                        <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                          <Trophy className="w-2.5 h-2.5" /> Est. Bonus
                        </div>
                        <div className="font-extrabold text-yellow-400">${entry.displayBonus.toLocaleString()}</div>
                      </div>
                    </div>
                    {entry.displayEligible ? (
                      <div className="text-[10px] font-bold text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-1.5 rounded-xl text-center">
                        Bonus Eligible ✓
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {!entry.displayMonthlyMet && (
                          <div className="text-[10px] text-white/35 bg-white/4 border border-white/8 px-2 py-1 rounded-lg text-center">
                            Monthly min not met
                          </div>
                        )}
                        {!entry.displayActivityMet && (
                          <div className="text-[10px] font-semibold text-amber-400/80 bg-amber-500/8 border border-amber-500/20 px-2 py-1 rounded-lg text-center">
                            Daily KPIs pending
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* ── Monthly Rankings Table ─────────────────────────────── */}
          <section>
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3 flex items-center gap-2">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              {planTab === "All" ? "Monthly" : planTab} Rankings
              <span className="normal-case font-normal text-white/20">— click any column to sort</span>
            </div>
            <div className="bg-[#0d1b30] border border-white/6 rounded-2xl overflow-x-auto">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="border-b border-white/6 bg-white/2">
                    <th className="px-4 py-3 text-left w-12">
                      <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">#</span>
                    </th>
                    <SortTh col="username"          label="Rep"            sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    <SortTh col="displayDealCount"  label="Deals"          sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    <SortTh col="displayDebtCents" label="Enrolled Debt" sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    {showLeads && (
                      <th className="px-4 py-3 text-left">
                        <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Leads</span>
                      </th>
                    )}
                    <SortTh col="displayBonus"      label="Est. Bonus"     sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    <th className="px-4 py-3 text-left">
                      <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Eligible</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {monthlySorted.map((entry, idx) => {
                    const isMe = entry.userId === myId;
                    const displayRank = idx + 1;
                    const mc = MEDAL[displayRank];
                    return (
                      <tr key={entry.userId}
                        className={`border-b border-white/4 last:border-0 transition-colors ${isMe ? "bg-sky-500/5" : "hover:bg-white/2"}`}>
                        <td className="px-4 py-3">
                          {mc
                            ? <Medal className={`w-4 h-4 ${mc.medal}`} />
                            : <span className="text-sm font-bold text-white/25 tabular-nums">{displayRank}</span>}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`font-bold ${isMe ? "text-sky-400" : "text-white/85"}`}>@{entry.username}</span>
                            {isMe && <span className="text-[9px] font-bold bg-sky-500/20 text-sky-400 px-1.5 py-0.5 rounded-full">You</span>}
                            <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${PLAN_BADGE[entry.plan]}`}>{entry.plan}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-white/75 tabular-nums">{entry.displayDealCount}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`font-semibold tabular-nums ${(entry.displayDebtCents ?? 0) >= 2_500_000 ? "text-emerald-400" : "text-white/70"}`}>
                            {fmtDollars(entry.displayDebtCents ?? 0)}
                          </span>
                        </td>
                        {showLeads && (
                          <td className="px-4 py-3">
                            <span className="font-semibold text-sky-300 tabular-nums">{entry.displayLeads ?? 0}</span>
                          </td>
                        )}
                        <td className="px-4 py-3">
                          <span className="font-bold text-yellow-400 tabular-nums">${entry.displayBonus.toLocaleString()}</span>
                        </td>
                        <td className="px-4 py-3">
                          {entry.displayEligible ? (
                            <CheckCircle className="w-4 h-4 text-green-400" />
                          ) : (
                            <div className="flex flex-col gap-1 leading-tight">
                              {!entry.displayMonthlyMet && <span className="text-[9px] text-white/30 whitespace-nowrap">Monthly ✗</span>}
                              {!entry.displayActivityMet && <span className="text-[9px] text-amber-400/70 whitespace-nowrap">Daily KPIs ✗</span>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* ── Daily Activity Table ───────────────────────────────── */}
          <section>
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3 flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-sky-400" /> Today's Activity
              <span className="normal-case font-normal text-white/20">
                — {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              </span>
            </div>
            <div className="bg-[#0d1b30] border border-white/6 rounded-2xl overflow-x-auto">
              <table className="w-full text-sm min-w-[480px]">
                <thead>
                  <tr className="border-b border-white/6 bg-white/2">
                    <th className="px-4 py-3 text-left w-12">
                      <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">#</span>
                    </th>
                    <SortTh col="username"         label="Rep"       sortKey={dSortKey} sortDir={dSortDir} onSort={handleDSort} />
                    <SortTh col="todayCallCount"   label="Calls"     sortKey={dSortKey} sortDir={dSortDir} onSort={handleDSort} />
                    <SortTh col="todayTalkSeconds" label="Talk Time" sortKey={dSortKey} sortDir={dSortDir} onSort={handleDSort} />
                    <th className="px-4 py-3 text-left">
                      <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Daily Targets</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dailySorted.map((entry, idx) => {
                    const isMe      = entry.userId === myId;
                    const dailyRank = idx + 1;
                    const callsDone = entry.todayCallCount   >= TARGET_CALLS;
                    const talkDone  = entry.todayTalkSeconds >= TARGET_SECONDS;
                    const bothDone  = callsDone && talkDone;
                    const callPct   = Math.min(entry.todayCallCount   / TARGET_CALLS,   1);
                    const talkPct   = Math.min(entry.todayTalkSeconds / TARGET_SECONDS, 1);
                    return (
                      <tr key={entry.userId}
                        className={`border-b border-white/4 last:border-0 transition-colors ${isMe ? "bg-sky-500/5" : "hover:bg-white/2"}`}>
                        <td className="px-4 py-3">
                          <span className="text-sm font-bold text-white/25 tabular-nums">{dailyRank}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className={`font-bold ${isMe ? "text-sky-400" : "text-white/85"}`}>@{entry.username}</span>
                            {isMe && <span className="text-[9px] font-bold bg-sky-500/20 text-sky-400 px-1.5 py-0.5 rounded-full">You</span>}
                            <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${PLAN_BADGE[entry.plan]}`}>{entry.plan}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className={`font-bold tabular-nums text-base leading-none ${callsDone ? "text-green-400" : "text-white/75"}`}>
                                {entry.todayCallCount}
                              </span>
                              <span className="text-white/25 text-xs">/100</span>
                              {callsDone && <span className="text-[9px] text-green-400 font-bold">✓</span>}
                            </div>
                            <div className="h-1 bg-white/6 rounded-full overflow-hidden w-20">
                              <div className={`h-full rounded-full transition-all ${callsDone ? "bg-green-500" : callPct >= 0.8 ? "bg-amber-400" : "bg-sky-500"}`}
                                style={{ width: `${callPct * 100}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-1">
                            <div className="flex items-center gap-2">
                              <span className={`font-bold text-base leading-none ${talkDone ? "text-green-400" : "text-white/75"}`}>
                                {fmtDuration(entry.todayTalkSeconds)}
                              </span>
                              {talkDone && <span className="text-[9px] text-green-400 font-bold">✓</span>}
                            </div>
                            <div className="h-1 bg-white/6 rounded-full overflow-hidden w-20">
                              <div className={`h-full rounded-full transition-all ${talkDone ? "bg-green-500" : talkPct >= 0.8 ? "bg-amber-400" : "bg-violet-500"}`}
                                style={{ width: `${talkPct * 100}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {bothDone
                            ? <span className="text-[10px] font-bold text-green-400 bg-green-500/10 border border-green-500/20 px-2.5 py-1 rounded-full">Both ✓</span>
                            : callsDone
                            ? <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">Calls ✓</span>
                            : talkDone
                            ? <span className="text-[10px] font-bold text-amber-400 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1 rounded-full">Talk ✓</span>
                            : <span className="text-[10px] text-white/20">—</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

        </>)}
      </div>
    </div>
  );
}
