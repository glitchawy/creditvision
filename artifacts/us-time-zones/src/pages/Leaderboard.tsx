import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Trophy, Phone, Clock, DollarSign, TrendingUp, Medal, RefreshCw } from "lucide-react";

const TARGET_CALLS = 100;
const TARGET_SECONDS = 9000;
const SESSION_KEY = "counter-session-v1";

interface LeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  todayCallCount: number;
  todayTalkSeconds: number;
  monthDealCount: number;
  monthEnrolledDebtCents: number;
  estimatedBonus: number;
  bonusEligible: boolean;
}

function currentMonth() { return new Date().toLocaleDateString("en-CA").slice(0, 7); }
function currentMonthLabel() {
  return new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function fmtDuration(sec: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function fmtDollars(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function MiniBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="h-1.5 bg-white/6 rounded-full overflow-hidden w-full">
      <div className={`h-full rounded-full transition-all duration-500 ${color}`}
        style={{ width: `${Math.min(pct * 100, 100)}%` }} />
    </div>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <div className="w-8 h-8 rounded-full bg-yellow-500/20 flex items-center justify-center"><Medal className="w-5 h-5 text-yellow-400" /></div>;
  if (rank === 2) return <div className="w-8 h-8 rounded-full bg-slate-400/20 flex items-center justify-center"><Medal className="w-5 h-5 text-slate-300" /></div>;
  if (rank === 3) return <div className="w-8 h-8 rounded-full bg-amber-700/20 flex items-center justify-center"><Medal className="w-5 h-5 text-amber-600" /></div>;
  return <div className="w-8 h-8 rounded-full bg-white/5 flex items-center justify-center text-white/30 text-sm font-bold">{rank}</div>;
}

export default function Leaderboard() {
  const [month, setMonth] = useState(currentMonth());

  // Get current user from localStorage for highlighting
  const myId: string | null = (() => {
    try { const s = localStorage.getItem(SESSION_KEY); return s ? JSON.parse(s).id : null; } catch { return null; }
  })();

  const { data: entries = [], isLoading, isFetching, refetch } = useQuery<LeaderboardEntry[]>({
    queryKey: ["leaderboard", month],
    queryFn: async () => {
      const r = await fetch(`/api/counter/leaderboard?month=${month}`);
      return r.json();
    },
    refetchInterval: 30_000,
  });

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-16 pt-6">
      <div className="max-w-4xl mx-auto flex flex-col gap-6">

        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight flex items-center gap-3">
              <Trophy className="w-7 h-7 text-yellow-400" />
              Leaderboard
            </h1>
            <p className="text-white/35 text-sm mt-0.5">{currentMonthLabel()} · Live rankings</p>
          </div>
          <div className="flex items-center gap-3">
            <input
              type="month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="bg-[#0d1b30] border border-white/15 rounded-xl px-4 py-2 text-white text-sm focus:outline-none focus:border-sky-500 transition"
            />
            <button onClick={() => refetch()}
              className={`p-2 rounded-xl bg-white/5 hover:bg-white/10 transition ${isFetching ? "animate-spin" : ""}`}>
              <RefreshCw className="w-4 h-4 text-white/40" />
            </button>
          </div>
        </div>

        {/* Legend */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { icon: Phone, label: "Daily calls", target: "100 calls", color: "text-sky-400" },
            { icon: Clock, label: "Talk time", target: "2h 30m", color: "text-violet-400" },
            { icon: DollarSign, label: "Enrolled debt", target: "$25k min", color: "text-emerald-400" },
            { icon: TrendingUp, label: "Est. bonus", target: "Stackable", color: "text-yellow-400" },
          ].map(({ icon: Icon, label, target, color }) => (
            <div key={label} className="bg-[#0d1b30] border border-white/6 rounded-xl px-4 py-3 flex items-center gap-3">
              <Icon className={`w-4 h-4 ${color} flex-shrink-0`} />
              <div>
                <div className="text-white/50 text-xs">{label}</div>
                <div className="text-white/80 text-xs font-bold">{target}</div>
              </div>
            </div>
          ))}
        </div>

        {/* Table */}
        {isLoading ? (
          <div className="py-20 text-center text-white/30 text-sm">Loading…</div>
        ) : entries.length === 0 ? (
          <div className="py-20 text-center text-white/30 text-sm">
            No reps found. Users need to sign in to the Call Counter to appear here.
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {entries.map((entry) => {
              const isMe = entry.userId === myId;
              const callPct = entry.todayCallCount / TARGET_CALLS;
              const talkPct = entry.todayTalkSeconds / TARGET_SECONDS;
              const callsDone = entry.todayCallCount >= TARGET_CALLS;
              const talkDone = entry.todayTalkSeconds >= TARGET_SECONDS;
              const activityOk = callsDone && talkDone;

              return (
                <div key={entry.userId}
                  className={`bg-[#0d1b30] border rounded-2xl p-5 transition ${
                    isMe ? "border-sky-500/50 shadow-lg shadow-sky-900/20" : "border-white/6"
                  }`}>
                  {/* Top row: rank + name + bonus */}
                  <div className="flex items-center gap-4 mb-4">
                    <RankBadge rank={entry.rank} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-white text-lg leading-tight">
                          @{entry.username}
                        </span>
                        {isMe && (
                          <span className="text-[10px] font-bold bg-sky-500/20 text-sky-400 px-2 py-0.5 rounded-full uppercase tracking-wider">You</span>
                        )}
                        {entry.bonusEligible && (
                          <span className="text-[10px] font-bold bg-green-500/15 text-green-400 px-2 py-0.5 rounded-full uppercase tracking-wider">Bonus eligible ✓</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-yellow-400 font-extrabold text-xl">${entry.estimatedBonus.toLocaleString()}</div>
                      <div className="text-white/25 text-xs">est. bonus</div>
                    </div>
                  </div>

                  {/* Stats grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {/* Today calls */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-white/35 uppercase tracking-wider font-semibold flex items-center gap-1">
                          <Phone className="w-3 h-3" /> Calls Today
                        </span>
                        {callsDone && <span className="text-[9px] text-green-400 font-bold">✓</span>}
                      </div>
                      <div className={`text-lg font-extrabold tabular-nums ${callsDone ? "text-green-400" : callPct >= 0.8 ? "text-amber-400" : "text-white"}`}>
                        {entry.todayCallCount}
                        <span className="text-white/25 text-xs font-normal"> /100</span>
                      </div>
                      <MiniBar pct={callPct} color={callsDone ? "bg-green-500" : callPct >= 0.8 ? "bg-amber-400" : "bg-sky-500"} />
                    </div>

                    {/* Talk time */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] text-white/35 uppercase tracking-wider font-semibold flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Talk Time
                        </span>
                        {talkDone && <span className="text-[9px] text-green-400 font-bold">✓</span>}
                      </div>
                      <div className={`text-lg font-extrabold ${talkDone ? "text-green-400" : talkPct >= 0.8 ? "text-amber-400" : "text-white"}`}>
                        {fmtDuration(entry.todayTalkSeconds)}
                      </div>
                      <MiniBar pct={talkPct} color={talkDone ? "bg-green-500" : talkPct >= 0.8 ? "bg-amber-400" : "bg-violet-500"} />
                    </div>

                    {/* Monthly deals */}
                    <div>
                      <div className="mb-1">
                        <span className="text-[10px] text-white/35 uppercase tracking-wider font-semibold flex items-center gap-1">
                          <TrendingUp className="w-3 h-3" /> Month Deals
                        </span>
                      </div>
                      <div className="text-lg font-extrabold text-white">
                        {entry.monthDealCount}
                        <span className="text-white/25 text-xs font-normal ml-1">deals</span>
                      </div>
                      <div className="text-white/30 text-xs">min 2 for eligibility</div>
                    </div>

                    {/* Enrolled debt */}
                    <div>
                      <div className="mb-1">
                        <span className="text-[10px] text-white/35 uppercase tracking-wider font-semibold flex items-center gap-1">
                          <DollarSign className="w-3 h-3" /> Enrolled Debt
                        </span>
                      </div>
                      <div className={`text-lg font-extrabold ${entry.monthEnrolledDebtCents >= 2500000 ? "text-green-400" : "text-white"}`}>
                        {fmtDollars(entry.monthEnrolledDebtCents)}
                      </div>
                      <div className="text-white/30 text-xs">min $25k for eligibility</div>
                    </div>
                  </div>

                  {/* Activity status bar */}
                  <div className={`mt-4 pt-3 border-t border-white/5 flex items-center gap-2 text-xs`}>
                    <span className={`font-semibold px-2 py-0.5 rounded-full ${activityOk ? "bg-green-500/15 text-green-400" : "bg-white/5 text-white/30"}`}>
                      {activityOk ? "Daily targets met ✓" : "Daily targets pending"}
                    </span>
                    {!callsDone && (
                      <span className="text-white/25">{TARGET_CALLS - entry.todayCallCount} calls needed</span>
                    )}
                    {!talkDone && (
                      <span className="text-white/25">{fmtDuration(TARGET_SECONDS - entry.todayTalkSeconds)} talk needed</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bonus structure reference */}
        <div className="bg-[#0d1b30] border border-white/6 rounded-2xl p-5">
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-4 flex items-center gap-2">
            <Trophy className="w-3.5 h-3.5 text-yellow-400" /> Monthly Bonus Structure Reference
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="flex flex-col gap-2">
              <div className="text-white/50 text-xs font-bold uppercase tracking-wider">Per Deal</div>
              <div className="text-white/70">$35 × every verified enrollment</div>
              <div className="text-white/70">$50 × every $25,000 enrolled debt</div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-white/50 text-xs font-bold uppercase tracking-wider">Deal Count Bonus</div>
              {[["3 deals", "$100"], ["5 deals", "$200"], ["7 deals", "$350"], ["9+ deals", "$500"]].map(([k, v]) => (
                <div key={k} className="flex justify-between text-white/60">
                  <span>{k}</span><span className="font-bold text-yellow-400">{v}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-white/50 text-xs font-bold uppercase tracking-wider">Final 5-Day Push</div>
              <div className="flex justify-between text-white/60"><span>2+ enrollments</span><span className="font-bold text-yellow-400">$100</span></div>
              <div className="flex justify-between text-white/60"><span>3+ enrollments</span><span className="font-bold text-yellow-400">$200</span></div>
            </div>
            <div className="flex flex-col gap-2">
              <div className="text-white/50 text-xs font-bold uppercase tracking-wider">Eligibility Requirements</div>
              <div className="text-white/60">Minimum $25,000 enrolled debt</div>
              <div className="text-white/60">Minimum 2 completed enrollments</div>
              <div className="text-white/60">100 calls/day · 2.5h talk time/day</div>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
