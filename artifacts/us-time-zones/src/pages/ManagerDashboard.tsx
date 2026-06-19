import { useState, useEffect } from "react";
import { BarChart3, Users, Phone, Clock, TrendingUp, DollarSign, Shield, ChevronDown } from "lucide-react";

interface AgentStat {
  id: string; username: string; plan: string; rank: number;
  monthDealCount: number; monthDebtCents: number;
  todayCallCount: number; todayTalkSeconds: number;
  estimatedBonus: number; bonusEligible: boolean;
  goals: { dailyCallTarget: number; dailyTalkMinTarget: number; monthlyDealTarget: number };
}
interface DailyAgg { date: string; totalCalls: number; totalTalkSeconds: number; }
interface EnrollByDay { date: string; count: number; }
interface Overview {
  totalAgents: number; totalEnrollments: number; totalDebtCents: number;
  totalCallsToday: number; totalTalkSecondsToday: number;
  totalEstimatedBonus: number; activeCompetitions: number;
}
interface Analytics {
  month: string; overview: Overview;
  agents: AgentStat[];
  dailyAgg: DailyAgg[];
  enrollmentsByDay: EnrollByDay[];
}

function fmt$(cents: number) {
  return "$" + (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
}
function fmtTime(secs: number) {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function fmtDate(d: string) {
  return new Date(d + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function MiniBar({ value, max, color = "bg-sky-500" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
      <div className={`h-full ${color} rounded-full`} style={{ width: `${pct}%` }} />
    </div>
  );
}

function SparkLine({ data, color = "#38bdf8" }: { data: number[]; color?: string }) {
  if (data.length < 2) return null;
  const max = Math.max(...data, 1);
  const w = 120; const h = 36;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * h}`).join(" ");
  return (
    <svg width={w} height={h} className="overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" points={pts} />
    </svg>
  );
}

function BarChart({ data, labelKey, valueKey, color = "#38bdf8" }: { data: Record<string, unknown>[]; labelKey: string; valueKey: string; color?: string }) {
  const max = Math.max(...data.map(d => Number(d[valueKey])), 1);
  return (
    <div className="flex items-end gap-1 h-28">
      {data.map((d, i) => {
        const pct = (Number(d[valueKey]) / max) * 100;
        return (
          <div key={i} className="flex-1 flex flex-col items-center gap-1 group">
            <div className="relative flex-1 flex items-end w-full">
              <div className="w-full rounded-t-sm transition-all" style={{ height: `${pct}%`, background: color, opacity: 0.7 }} />
              <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-[9px] text-white/0 group-hover:text-white/60 whitespace-nowrap transition">
                {Number(d[valueKey])}
              </div>
            </div>
            <span className="text-[8px] text-white/25 rotate-0 whitespace-nowrap">{String(d[labelKey]).slice(5)}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function ManagerDashboard() {
  const [password, setPassword] = useState("");
  const [authed, setAuthed] = useState(false);
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const r = await fetch("/api/admin/analytics", {
        headers: { "x-admin-secret": password },
      });
      if (!r.ok) { setError("Wrong password."); return; }
      const d = await r.json() as Analytics;
      setData(d); setAuthed(true);
    } catch { setError("Connection error."); }
    finally { setLoading(false); }
  }

  useEffect(() => {
    if (!authed || !password) return;
    const t = setInterval(async () => {
      try {
        const r = await fetch("/api/admin/analytics", { headers: { "x-admin-secret": password } });
        if (r.ok) setData(await r.json() as Analytics);
      } catch { /* ignore */ }
    }, 60000);
    return () => clearInterval(t);
  }, [authed, password]);

  if (!authed) {
    return (
      <div className="min-h-screen bg-[#070e1a] flex items-center justify-center px-4">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 justify-center mb-8">
            <Shield className="w-6 h-6 text-sky-400" />
            <h1 className="text-xl font-bold text-white">Manager Dashboard</h1>
          </div>
          <form onSubmit={e => void login(e)} className="bg-[#0d1b30] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-xs text-white/40 font-semibold uppercase tracking-widest">Admin Password</label>
              <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                placeholder="••••••••"
                className="bg-white/6 border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-white/20 focus:outline-none focus:border-sky-500/50" />
            </div>
            {error && <p className="text-red-400 text-xs">{error}</p>}
            <button type="submit" disabled={loading || !password}
              className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white py-3 rounded-xl text-sm font-semibold transition">
              {loading ? "Loading…" : "View Dashboard"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!data) return <div className="min-h-screen bg-[#070e1a] flex items-center justify-center"><p className="text-white/30">Loading…</p></div>;

  const ov = data.overview;
  const last14DailyAgg = data.dailyAgg.slice(-14);
  const last14Enr = data.enrollmentsByDay.slice(-14);
  const callSeries = last14DailyAgg.map(d => d.totalCalls);
  const talkSeries = last14DailyAgg.map(d => Math.round(d.totalTalkSeconds / 60));
  const maxCalls = Math.max(...data.agents.map(a => a.todayCallCount), 1);
  const maxTalk = Math.max(...data.agents.map(a => a.todayTalkSeconds), 1);

  return (
    <div className="min-h-screen bg-[#070e1a] pb-20">
      {/* Header */}
      <div className="border-b border-white/6 bg-gradient-to-br from-[#0d1b30] to-[#070e1a]">
        <div className="max-w-6xl mx-auto px-6 py-8">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div>
              <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                <BarChart3 className="w-6 h-6 text-sky-400" />
                Manager Dashboard
              </h1>
              <p className="text-white/40 text-sm mt-1">{data.month} · Auto-refreshes every minute</p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-6 flex flex-col gap-6">

        {/* KPI cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: "Agents", value: ov.totalAgents, icon: Users, color: "text-sky-400" },
            { label: "Enrollments", value: ov.totalEnrollments, icon: TrendingUp, color: "text-emerald-400" },
            { label: "Total Debt", value: fmt$(ov.totalDebtCents), icon: DollarSign, color: "text-amber-400" },
            { label: "Calls Today", value: ov.totalCallsToday, icon: Phone, color: "text-violet-400" },
            { label: "Talk Today", value: fmtTime(ov.totalTalkSecondsToday), icon: Clock, color: "text-rose-400" },
            { label: "Est. Bonus", value: "$" + ov.totalEstimatedBonus.toLocaleString("en-US", { maximumFractionDigits: 0 }), icon: BarChart3, color: "text-teal-400" },
          ].map(({ label, value, icon: Icon, color }) => (
            <div key={label} className="bg-[#0d1b30] border border-white/8 rounded-xl p-4 flex flex-col gap-2">
              <Icon className={`w-4 h-4 ${color}`} />
              <p className="text-white font-bold text-lg leading-none">{value}</p>
              <p className="text-white/35 text-xs">{label}</p>
            </div>
          ))}
        </div>

        {/* Charts row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* 14-day call volume */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-bold text-white/60 uppercase tracking-widest">Daily Call Volume (14d)</h3>
              <div className="flex items-center gap-2">
                <SparkLine data={callSeries} color="#38bdf8" />
              </div>
            </div>
            <BarChart data={last14DailyAgg as unknown as Record<string, unknown>[]} labelKey="date" valueKey="totalCalls" color="#38bdf8" />
          </div>

          {/* Enrollments per day */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5">
            <h3 className="text-sm font-bold text-white/60 uppercase tracking-widest mb-4">Enrollments / Day</h3>
            {last14Enr.length > 0
              ? <BarChart data={last14Enr as unknown as Record<string, unknown>[]} labelKey="date" valueKey="count" color="#34d399" />
              : <p className="text-white/20 text-sm text-center py-8">No enrollments this month</p>}
          </div>
        </div>

        {/* Talk time 14d sparkline */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5">
          <h3 className="text-sm font-bold text-white/60 uppercase tracking-widest mb-4">Daily Talk Time (min) — 14d</h3>
          <BarChart data={last14DailyAgg.map(d => ({ date: d.date, mins: Math.round(d.totalTalkSeconds / 60) })) as unknown as Record<string, unknown>[]} labelKey="date" valueKey="mins" color="#c084fc" />
        </div>

        {/* Agent table */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-white/6 flex items-center justify-between">
            <h3 className="text-sm font-bold text-white/60 uppercase tracking-widest">Agent Performance — {data.month}</h3>
            <span className="text-xs text-white/25">{data.agents.length} agents</span>
          </div>
          <div className="divide-y divide-white/4">
            {data.agents.map(a => {
              const callPct = maxCalls > 0 ? a.todayCallCount / maxCalls : 0;
              const talkPct = maxTalk > 0 ? a.todayTalkSeconds / maxTalk : 0;
              const goalCallPct = Math.min(100, (a.todayCallCount / a.goals.dailyCallTarget) * 100);
              const goalDealPct = Math.min(100, (a.monthDealCount / a.goals.monthlyDealTarget) * 100);
              const expanded = expandedAgent === a.id;
              return (
                <div key={a.id}>
                  <button
                    onClick={() => setExpandedAgent(expanded ? null : a.id)}
                    className="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/3 transition text-left">
                    <span className="text-white/20 text-xs font-bold w-5 shrink-0">#{a.rank}</span>
                    <div className="w-8 h-8 rounded-full bg-sky-600/40 flex items-center justify-center shrink-0">
                      <span className="text-[11px] font-bold text-white uppercase">{a.username.charAt(0)}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-white text-sm font-semibold truncate">{a.username}</span>
                        <span className="text-[10px] text-white/30 border border-white/10 rounded-full px-2 py-0.5">{a.plan}</span>
                        {a.bonusEligible && <span className="text-[10px] text-emerald-400 border border-emerald-500/20 bg-emerald-500/8 rounded-full px-2 py-0.5">Bonus eligible</span>}
                      </div>
                      <div className="flex items-center gap-4 mt-1.5">
                        <span className="text-xs text-white/35">{a.monthDealCount} deals · {fmt$(a.monthDebtCents)}</span>
                        <span className="text-xs text-white/35">{a.todayCallCount} calls today</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right hidden sm:block">
                      <p className="text-amber-400 text-sm font-bold">${a.estimatedBonus.toLocaleString("en-US", { maximumFractionDigits: 0 })}</p>
                      <p className="text-white/25 text-xs">est. bonus</p>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-white/20 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
                  </button>

                  {expanded && (
                    <div className="px-5 pb-5 bg-white/2">
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-2">
                        <div>
                          <p className="text-xs text-white/30 mb-1">Calls vs goal ({a.goals.dailyCallTarget})</p>
                          <MiniBar value={a.todayCallCount} max={a.goals.dailyCallTarget} color={goalCallPct >= 100 ? "bg-emerald-500" : "bg-sky-500"} />
                          <p className="text-xs text-white/50 mt-1">{a.todayCallCount} / {a.goals.dailyCallTarget} ({Math.round(goalCallPct)}%)</p>
                        </div>
                        <div>
                          <p className="text-xs text-white/30 mb-1">Talk time</p>
                          <MiniBar value={a.todayTalkSeconds} max={a.goals.dailyTalkMinTarget * 60} color="bg-violet-500" />
                          <p className="text-xs text-white/50 mt-1">{fmtTime(a.todayTalkSeconds)} / {a.goals.dailyTalkMinTarget}m</p>
                        </div>
                        <div>
                          <p className="text-xs text-white/30 mb-1">Deals vs goal ({a.goals.monthlyDealTarget})</p>
                          <MiniBar value={a.monthDealCount} max={a.goals.monthlyDealTarget} color={goalDealPct >= 100 ? "bg-emerald-500" : "bg-amber-500"} />
                          <p className="text-xs text-white/50 mt-1">{a.monthDealCount} / {a.goals.monthlyDealTarget} ({Math.round(goalDealPct)}%)</p>
                        </div>
                        <div>
                          <p className="text-xs text-white/30 mb-1">Team call share</p>
                          <MiniBar value={callPct * 100} max={100} color="bg-teal-500" />
                          <p className="text-xs text-white/50 mt-1">{Math.round(callPct * 100)}% of team calls</p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

      </div>
    </div>
  );
}
