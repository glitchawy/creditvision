import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Trophy, Phone, Clock, DollarSign, TrendingUp, Medal, RefreshCw,
  ChevronUp, ChevronDown, ChevronsUpDown, CheckCircle, XCircle,
} from "lucide-react";

const TARGET_CALLS = 100;
const TARGET_SECONDS = 9000;
const SESSION_KEY = "counter-session-v1";

interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  plan: "RMS" | "Kuber" | "Both";
  todayCallCount: number;
  todayTalkSeconds: number;
  monthDealCount: number;
  monthEnrolledDebtCents: number;
  leadsAssigned: number;
  estimatedBonus: number;
  bonusEligible: boolean;
  monthlyMet: boolean;
  todayActivityMet: boolean;
  [key: string]: unknown;
}

type MonthlySortKey = "username" | "monthDealCount" | "monthEnrolledDebtCents" | "estimatedBonus";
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

export default function Leaderboard() {
  const [month, setMonth] = useState(currentMonth());

  const [mSortKey, setMSortKey] = useState<MonthlySortKey>("monthEnrolledDebtCents");
  const [mSortDir, setMSortDir] = useState<SortDir>("desc");
  const [dSortKey, setDSortKey] = useState<DailySortKey>("todayCallCount");
  const [dSortDir, setDSortDir] = useState<SortDir>("desc");

  const myId: string | null = (() => {
    try { const s = localStorage.getItem(SESSION_KEY); return s ? JSON.parse(s).id : null; } catch { return null; }
  })();

  const { data: entries = [], isLoading, isFetching, refetch } = useQuery<LeaderboardEntry[]>({
    queryKey: ["leaderboard", month],
    queryFn: async () => { const r = await fetch(`/api/counter/leaderboard?month=${month}`); return r.json(); },
    refetchInterval: 30_000,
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
      const va = a[key], vb = b[key];
      const cmp = typeof va === "string" ? (va as string).localeCompare(vb as string) : (va as number) - (vb as number);
      return dir === "asc" ? cmp : -cmp;
    });
  }

  const monthlySorted = useMemo(() => sortRows(entries, mSortKey, mSortDir), [entries, mSortKey, mSortDir]);
  const dailySorted   = useMemo(() => sortRows(entries, dSortKey, dSortDir), [entries, dSortKey, dSortDir]);

  const top3 = useMemo(() =>
    [...entries]
      .sort((a, b) => b.monthEnrolledDebtCents - a.monthEnrolledDebtCents || b.monthDealCount - a.monthDealCount)
      .slice(0, 3),
  [entries]);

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

        {isLoading ? (
          <div className="py-20 text-center text-white/30 text-sm">Loading…</div>
        ) : entries.length === 0 ? (
          <div className="py-20 text-center text-white/30 text-sm">
            No reps found. Users need to sign in to the Call Counter to appear here.
          </div>
        ) : (<>

          {/* ── Monthly Top Achievements Podium ───────────────────── */}
          <section>
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-5 flex items-center gap-2">
              <Trophy className="w-3.5 h-3.5 text-yellow-400" /> Monthly Overall Achievements — {currentMonthLabel()}
            </div>
            {/* Reorder: 2nd · 1st · 3rd visually on wider screens */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
              {top3.map((entry, idx) => {
                const rank = idx + 1;
                const c = MEDAL[rank] ?? MEDAL[3];
                const isMe = entry.userId === myId;
                const podiumOrder = rank === 1 ? "sm:order-2" : rank === 2 ? "sm:order-1" : "sm:order-3";
                const podiumHeight = rank === 1 ? "sm:pb-6" : rank === 2 ? "sm:pb-3" : "";
                return (
                  <div key={entry.userId}
                    className={`relative border ${c.ring} rounded-2xl p-5 flex flex-col gap-3 ${podiumOrder} ${podiumHeight}`}>
                    {rank === 1 && (
                      <div className="absolute -top-4 left-1/2 -translate-x-1/2 text-2xl select-none">🏆</div>
                    )}
                    {/* Rep identity */}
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
                          <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
                            entry.plan === "Kuber" ? "bg-violet-500/20 text-violet-300"
                            : entry.plan === "Both" ? "bg-amber-500/20 text-amber-300"
                            : "bg-sky-500/20 text-sky-300"}`}>{entry.plan}</span>
                        </div>
                      </div>
                    </div>
                    {/* Stats */}
                    <div className="grid grid-cols-2 gap-2">
                      <div className="bg-black/20 rounded-xl px-3 py-2">
                        <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                          <TrendingUp className="w-2.5 h-2.5" /> Deals
                        </div>
                        <div className="font-bold text-white text-sm">{entry.monthDealCount}</div>
                      </div>
                      <div className="bg-black/20 rounded-xl px-3 py-2">
                        <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                          <DollarSign className="w-2.5 h-2.5" /> Enrolled
                        </div>
                        <div className="font-bold text-emerald-400 text-sm">{fmtDollars(entry.monthEnrolledDebtCents)}</div>
                      </div>
                      <div className="bg-black/20 rounded-xl px-3 py-2 col-span-2">
                        <div className="text-white/30 text-[9px] uppercase tracking-wider mb-0.5 flex items-center gap-1">
                          <Trophy className="w-2.5 h-2.5" /> Est. Bonus
                        </div>
                        <div className="font-extrabold text-yellow-400">${entry.estimatedBonus.toLocaleString()}</div>
                      </div>
                    </div>
                    {entry.bonusEligible ? (
                      <div className="text-[10px] font-bold text-green-400 bg-green-500/10 border border-green-500/20 px-3 py-1.5 rounded-xl text-center">
                        Bonus Eligible ✓
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        {!entry.monthlyMet && (
                          <div className="text-[10px] text-white/35 bg-white/4 border border-white/8 px-2 py-1 rounded-lg text-center">
                            Monthly min not met
                          </div>
                        )}
                        {!entry.todayActivityMet && (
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
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" /> Monthly Rankings
              <span className="normal-case font-normal text-white/20">— click any column to sort</span>
            </div>
            <div className="bg-[#0d1b30] border border-white/6 rounded-2xl overflow-x-auto">
              <table className="w-full text-sm min-w-[560px]">
                <thead>
                  <tr className="border-b border-white/6 bg-white/2">
                    <th className="px-4 py-3 text-left w-12">
                      <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">#</span>
                    </th>
                    <SortTh col="username"               label="Rep"           sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    <SortTh col="monthDealCount"         label="Deals"         sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    <SortTh col="monthEnrolledDebtCents" label="Enrolled Debt" sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
                    <SortTh col="estimatedBonus"         label="Est. Bonus"    sortKey={mSortKey} sortDir={mSortDir} onSort={handleMSort} />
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
                            <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
                              entry.plan === "Kuber" ? "bg-violet-500/15 text-violet-300"
                              : entry.plan === "Both" ? "bg-amber-500/15 text-amber-300"
                              : "bg-sky-500/15 text-sky-300"}`}>{entry.plan}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-semibold text-white/75 tabular-nums">{entry.monthDealCount}</span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`font-semibold tabular-nums ${entry.monthEnrolledDebtCents >= 2_500_000 ? "text-emerald-400" : "text-white/70"}`}>
                            {fmtDollars(entry.monthEnrolledDebtCents)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-bold text-yellow-400 tabular-nums">${entry.estimatedBonus.toLocaleString()}</span>
                        </td>
                        <td className="px-4 py-3">
                          {entry.bonusEligible ? (
                            <CheckCircle className="w-4 h-4 text-green-400" />
                          ) : (
                            <div className="flex flex-col gap-1 leading-tight">
                              {!entry.monthlyMet && <span className="text-[9px] text-white/30 whitespace-nowrap">Monthly ✗</span>}
                              {!entry.todayActivityMet && <span className="text-[9px] text-amber-400/70 whitespace-nowrap">Daily KPIs ✗</span>}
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
                    <SortTh col="username"        label="Rep"        sortKey={dSortKey} sortDir={dSortDir} onSort={handleDSort} />
                    <SortTh col="todayCallCount"  label="Calls"      sortKey={dSortKey} sortDir={dSortDir} onSort={handleDSort} />
                    <SortTh col="todayTalkSeconds" label="Talk Time" sortKey={dSortKey} sortDir={dSortDir} onSort={handleDSort} />
                    <th className="px-4 py-3 text-left">
                      <span className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Daily Targets</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {dailySorted.map((entry, idx) => {
                    const isMe = entry.userId === myId;
                    const dailyRank = idx + 1;
                    const callsDone = entry.todayCallCount >= TARGET_CALLS;
                    const talkDone  = entry.todayTalkSeconds >= TARGET_SECONDS;
                    const bothDone  = callsDone && talkDone;
                    const callPct   = Math.min(entry.todayCallCount / TARGET_CALLS, 1);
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
                            <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
                              entry.plan === "Kuber" ? "bg-violet-500/15 text-violet-300"
                              : entry.plan === "Both" ? "bg-amber-500/15 text-amber-300"
                              : "bg-sky-500/15 text-sky-300"}`}>{entry.plan}</span>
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

          {/* ── Bonus Structure Reference ──────────────────────────── */}
          <section className="bg-[#0d1b30] border border-white/6 rounded-2xl p-5">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2">
              <Trophy className="w-3.5 h-3.5 text-yellow-400" /> Monthly Bonus Structure
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
              <div className="flex flex-col gap-2">
                <div className="text-white/45 text-xs font-bold uppercase tracking-wider">Per Deal</div>
                <div className="text-white/65">$35 × every verified enrollment</div>
                <div className="text-white/65">$50 × every $25,000 enrolled debt</div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-white/45 text-xs font-bold uppercase tracking-wider">Deal Count Bonus</div>
                {[["3 deals", "$100"], ["5 deals", "$200"], ["7 deals", "$350"], ["9+ deals", "$500"]].map(([k, v]) => (
                  <div key={k} className="flex justify-between text-white/55">
                    <span>{k}</span><span className="font-bold text-yellow-400">{v}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-white/45 text-xs font-bold uppercase tracking-wider">Final 5-Day Push</div>
                <div className="flex justify-between text-white/55"><span>2+ enrollments in last 5 days</span><span className="font-bold text-yellow-400">$100</span></div>
                <div className="flex justify-between text-white/55"><span>3+ enrollments in last 5 days</span><span className="font-bold text-yellow-400">$200</span></div>
              </div>
              <div className="flex flex-col gap-2">
                <div className="text-white/45 text-xs font-bold uppercase tracking-wider">Eligibility Requirements</div>
                <div className="text-white/55">Minimum $25,000 enrolled debt</div>
                <div className="text-white/55">Minimum 2 completed enrollments</div>
                <div className="text-white/55">100 calls/day · 2.5h talk time/day</div>
              </div>
            </div>
          </section>

        </>)}
      </div>
    </div>
  );
}
