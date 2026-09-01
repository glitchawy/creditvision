import { useState, useEffect, useMemo, useCallback } from "react";
import {
  BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import {
  Lock, RefreshCw, Download, Users, TrendingUp, DollarSign, Phone,
  ClipboardCheck, Trophy, ChevronUp, ChevronDown, ChevronsUpDown,
  CheckCircle2, AlertCircle, XCircle, Shield, Calendar, BarChart2,
  Clock, Target, Percent, Star, PhoneCall,
  Pencil, Trash2, Plus, Eye, EyeOff, UserCog, X, Check,
} from "lucide-react";

/* ─── Types ──────────────────────────────────────────────────────── */
interface AgentStat {
  rank: number;
  id: string;
  username: string;
  plan: string;
  monthDealCount: number;
  rmsDealCount: number;
  kuberDealCount: number;
  monthDebtCents: number;
  todayCallCount: number;
  todayTalkSeconds: number;
  leadsAssigned: number;
  estimatedBonus: number;
  competitionBonusCents: number;
  bonusEligible: boolean;
  rmsBonus: Record<string, number | boolean> | null;
  kuberBonus: Record<string, number | boolean> | null;
  kuberNewBonus: Record<string, number | boolean> | null;
  goals: { dailyCallTarget: number; dailyTalkMinTarget: number; monthlyDealTarget: number };
}
interface Enrollment {
  id: string;
  username: string;
  enrolledAmountCents: number;
  enrolledAt: string;
  planAssigned: string;
  month: string;
}
interface DailyAgg { date: string; totalCalls: number; totalTalkSeconds: number }
interface EnrByDay { date: string; count: number }
interface Competition {
  id: string; name: string; description: string; prizeCents: number;
  month: string | null; isActive: boolean; criteriaType: string; criteriaValue: number;
  awards: { username: string; prizeCents: number; notes: string; awardedAt: string }[];
}
interface VerifAgent { username: string; total: number; pass: number; warn: number; fail: number }
interface Analytics {
  month: string;
  overview: {
    totalAgents: number; totalEnrollments: number; totalDebtCents: number;
    totalEstimatedBonus: number; totalCallsToday: number; totalTalkSecondsToday: number;
    totalVerifications: number; activeCompetitions: number;
  };
  agents: AgentStat[];
  enrollments: Enrollment[];
  enrollmentsByDay: EnrByDay[];
  dailyAgg: DailyAgg[];
  competitions: Competition[];
  verifications: {
    total: number;
    byResult: { pass: number; warn: number; fail: number };
    byBackend: { name: string; count: number }[];
    byAgent: VerifAgent[];
  };
}

/* ─── Helpers ────────────────────────────────────────────────────── */
function fmt$(cents: number) {
  return "$" + (cents / 100).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}
function fmtMin(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
function fmtShortDate(date: string) {
  const d = new Date(date + "T12:00:00");
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function downloadCSV(filename: string, headers: string[], rows: (string | number | boolean)[]) {
  const escape = (v: string | number | boolean) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [headers.map(escape).join(","), ...rows];
  const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

/* ─── Auth gate ──────────────────────────────────────────────────── */
function AuthGate({ onAuth }: { onAuth: (pw: string) => void }) {
  const [pw, setPw] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError("");
    try {
      const r = await fetch("/api/counter/admin/verify", { headers: { "x-admin-secret": pw } });
      if (r.ok) { onAuth(pw); }
      else if (r.status === 429) { setError("Too many attempts — please wait a few minutes and try again."); }
      else { setError("Incorrect admin password"); }
    } catch { setError("Could not connect to server"); }
    finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen bg-[#070e1a] flex items-center justify-center">
      <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-8 w-full max-w-sm flex flex-col gap-5">
        <div className="flex items-center gap-2">
          <Shield className="w-5 h-5 text-sky-400" />
          <h1 className="text-lg font-bold text-white">Admin Access</h1>
        </div>
        <p className="text-sm text-white/40">Enter the admin password to view analytics.</p>
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input
            type="password" value={pw} onChange={e => setPw(e.target.value)}
            placeholder="Admin password" autoFocus
            className="w-full bg-[#070e1a] border border-white/10 rounded-xl px-4 py-3 text-sm text-white placeholder-white/20 focus:outline-none focus:border-sky-500/40"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <button type="submit" disabled={loading || !pw}
            className="flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold rounded-xl py-3 text-sm transition">
            {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {loading ? "Checking…" : "Enter"}
          </button>
        </form>
      </div>
    </div>
  );
}

/* ─── KPI Card ───────────────────────────────────────────────────── */
function KPI({ icon: Icon, label, value, sub, color = "sky" }: {
  icon: typeof Users; label: string; value: string; sub?: string; color?: string;
}) {
  const colors: Record<string, string> = {
    sky:     "text-sky-400    bg-sky-400/10",
    emerald: "text-emerald-400 bg-emerald-400/10",
    amber:   "text-amber-400  bg-amber-400/10",
    violet:  "text-violet-400 bg-violet-400/10",
    rose:    "text-rose-400   bg-rose-400/10",
    teal:    "text-teal-400   bg-teal-400/10",
  };
  const cls = colors[color] ?? colors.sky;
  return (
    <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex items-start gap-4">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${cls}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-white/30 font-medium mb-0.5">{label}</p>
        <p className="text-2xl font-bold text-white leading-none">{value}</p>
        {sub && <p className="text-xs text-white/25 mt-1">{sub}</p>}
      </div>
    </div>
  );
}

/* ─── Sortable table header ──────────────────────────────────────── */
type SortDir = "asc" | "desc";
function SortTh({ label, col, sort, onSort }: {
  label: string; col: string;
  sort: { col: string; dir: SortDir };
  onSort: (col: string) => void;
}) {
  const active = sort.col === col;
  return (
    <th className="px-3 py-2.5 text-left">
      <button onClick={() => onSort(col)}
        className="flex items-center gap-1 text-xs font-semibold text-white/40 hover:text-white/70 transition">
        {label}
        {active ? (sort.dir === "asc" ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />) : <ChevronsUpDown className="w-3 h-3 opacity-30" />}
      </button>
    </th>
  );
}

/* ─── Section wrapper ────────────────────────────────────────────── */
function Section({ title, icon: Icon, onDownload, children }: {
  title: string; icon: typeof Users; onDownload?: () => void; children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-white/30" />
          <h2 className="text-sm font-bold text-white/70 uppercase tracking-wider">{title}</h2>
        </div>
        {onDownload && (
          <button onClick={onDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white/40 hover:text-white/70 border border-white/8 hover:bg-white/5 transition">
            <Download className="w-3 h-3" /> Download CSV
          </button>
        )}
      </div>
      {children}
    </div>
  );
}

/* ─── Custom Tooltip for charts ──────────────────────────────────── */
function ChartTooltip({ active, payload, label }: Record<string, unknown>) {
  if (!active || !Array.isArray(payload) || !payload.length) return null;
  return (
    <div className="bg-[#0d1b30] border border-white/10 rounded-xl px-3 py-2 text-xs">
      <p className="text-white/40 mb-1">{String(label)}</p>
      {(payload as { name: string; value: number; fill: string }[]).map((p) => (
        <p key={p.name} style={{ color: p.fill }} className="font-bold">
          {p.name}: {typeof p.value === "number" && p.name.toLowerCase().includes("talk")
            ? fmtMin(p.value)
            : p.value.toLocaleString()}
        </p>
      ))}
    </div>
  );
}

/* ─── Mini progress bar ──────────────────────────────────────────── */
function MiniBar({ value, max, color = "bg-sky-500" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
      <div className={`h-full ${color} rounded-full transition-all`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ─── Main Dashboard ─────────────────────────────────────────────── */
function Dashboard({ adminPw }: { adminPw: string }) {
  const [data, setData] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [month, setMonth] = useState(() => new Date().toISOString().slice(0, 7));
  const [expandedGoalAgent, setExpandedGoalAgent] = useState<string | null>(null);

  const [agentSort, setAgentSort] = useState<{ col: string; dir: SortDir }>({ col: "rank", dir: "asc" });
  const [enrSort, setEnrSort] = useState<{ col: string; dir: SortDir }>({ col: "enrolledAt", dir: "desc" });

  const fetchData = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const r = await fetch(`/api/admin/analytics?month=${month}`, {
        headers: { "x-admin-secret": adminPw },
      });
      if (r.status === 403) { setError("Unauthorized"); return; }
      if (!r.ok) throw new Error("Server error");
      setData(await r.json() as Analytics);
    } catch { setError("Failed to load analytics."); }
    finally { setLoading(false); }
  }, [month, adminPw]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Auto-refresh every 60 seconds
  useEffect(() => {
    const id = setInterval(() => { fetchData(); }, 60_000);
    return () => clearInterval(id);
  }, [fetchData]);

  function toggleSort(current: { col: string; dir: SortDir }, col: string, set: (v: { col: string; dir: SortDir }) => void) {
    if (current.col === col) set({ col, dir: current.dir === "asc" ? "desc" : "asc" });
    else set({ col, dir: col === "rank" ? "asc" : "desc" });
  }

  const sortedAgents = useMemo(() => {
    if (!data) return [];
    const arr = [...data.agents];
    arr.sort((a, b) => {
      const va = (a as unknown as Record<string, number | string>)[agentSort.col] ?? 0;
      const vb = (b as unknown as Record<string, number | string>)[agentSort.col] ?? 0;
      const cmp = typeof va === "string" ? va.localeCompare(String(vb)) : (va as number) - (vb as number);
      return agentSort.dir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [data, agentSort]);

  const sortedEnrollments = useMemo(() => {
    if (!data) return [];
    const arr = [...data.enrollments];
    arr.sort((a, b) => {
      if (enrSort.col === "enrolledAt") {
        const cmp = new Date(a.enrolledAt).getTime() - new Date(b.enrolledAt).getTime();
        return enrSort.dir === "asc" ? cmp : -cmp;
      }
      const va = (a as unknown as Record<string, number | string>)[enrSort.col] ?? 0;
      const vb = (b as unknown as Record<string, number | string>)[enrSort.col] ?? 0;
      const cmp = typeof va === "string" ? va.localeCompare(String(vb)) : (va as number) - (vb as number);
      return enrSort.dir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [data, enrSort]);

  /* ── CSV downloads ── */
  function downloadAgents() {
    if (!data) return;
    const headers = ["Rank","Username","Plan","Deals","RMS Deals","Kuber Deals","Debt Enrolled","Leads Assigned","Today Calls","Today Talk","Est. Bonus","Eligible"];
    const rows = data.agents.map(a =>
      [a.rank, a.username, a.plan, a.monthDealCount, a.rmsDealCount, a.kuberDealCount,
       (a.monthDebtCents/100).toFixed(2), a.leadsAssigned, a.todayCallCount,
       fmtMin(a.todayTalkSeconds), a.estimatedBonus.toFixed(2), a.bonusEligible ? "Yes" : "No"]
        .map(v => `"${v}"`).join(",")
    );
    downloadCSV(`agents_${data.month}.csv`, headers, rows);
  }

  function downloadEnrollments() {
    if (!data) return;
    const headers = ["Agent","Amount","Plan","Date","Month"];
    const rows = data.enrollments.map(e =>
      [e.username, (e.enrolledAmountCents/100).toFixed(2), e.planAssigned,
       new Date(e.enrolledAt).toISOString().slice(0,10), e.month]
        .map(v => `"${v}"`).join(",")
    );
    downloadCSV(`enrollments_${data.month}.csv`, headers, rows);
  }

  function downloadDailyCalls() {
    if (!data) return;
    const headers = ["Date","Total Calls","Total Talk (min)"];
    const rows = data.dailyAgg.map(d =>
      [`"${d.date}"`, d.totalCalls, Math.round(d.totalTalkSeconds / 60)].join(",")
    );
    downloadCSV(`daily_calls_${data.month}.csv`, headers, rows);
  }

  function downloadVerifications() {
    if (!data) return;
    const headers = ["Agent","Total","Pass","Warn","Fail"];
    const rows = data.verifications.byAgent.map(a =>
      [a.username, a.total, a.pass, a.warn, a.fail].map(v => `"${v}"`).join(",")
    );
    downloadCSV(`verifications_${data.month}.csv`, headers, rows);
  }

  function downloadCompetitions() {
    if (!data) return;
    const headers = ["Competition","Active","Prize","Month","Awards Count","Total Awarded"];
    const rows = data.competitions.map(c =>
      [c.name, c.isActive ? "Yes" : "No", (c.prizeCents/100).toFixed(2),
       c.month ?? "any", c.awards.length, (c.awards.reduce((s,a) => s+a.prizeCents,0)/100).toFixed(2)]
        .map(v => `"${v}"`).join(",")
    );
    downloadCSV(`competitions_${data.month}.csv`, headers, rows);
  }

  if (loading) return (
    <div className="flex items-center justify-center py-32 gap-2 text-white/25">
      <RefreshCw className="w-5 h-5 animate-spin" />
      <span>Loading analytics…</span>
    </div>
  );
  if (error) return <p className="text-red-400 text-center py-20">{error}</p>;
  if (!data) return null;

  const ov = data.overview;

  /* derived KPIs */
  const totalLeads        = data.agents.reduce((s, a) => s + (a.leadsAssigned ?? 0), 0);
  const conversionRate    = totalLeads > 0 ? Math.round(ov.totalEnrollments / totalLeads * 100) : 0;
  const monthlyCallTotal  = data.dailyAgg.reduce((s, d) => s + d.totalCalls, 0);
  const monthlyTalkTotal  = data.dailyAgg.reduce((s, d) => s + d.totalTalkSeconds, 0);
  const bonusEligibleCnt  = data.agents.filter(a => a.bonusEligible).length;
  const verifPassRate     = ov.totalVerifications > 0
    ? Math.round(data.verifications.byResult.pass / ov.totalVerifications * 100) : 0;
  const avgTalkPerCall    = ov.totalCallsToday > 0
    ? Math.round(ov.totalTalkSecondsToday / ov.totalCallsToday) : 0;
  const topAgent          = data.agents.length > 0
    ? data.agents.reduce((b, a) => a.monthDealCount > b.monthDealCount ? a : b)
    : null;
  const maxAgentCalls     = Math.max(...data.agents.map(a => a.todayCallCount), 1);

  /* chart colors */
  const BAR_CALLS = "#38bdf8";
  const BAR_TALK  = "#818cf8";
  const BAR_ENR   = "#34d399";

  return (
    <div className="flex flex-col gap-10">

      {/* Month picker + refresh */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 bg-[#0d1b30] border border-white/8 rounded-xl px-3 py-2">
          <Calendar className="w-4 h-4 text-white/30" />
          <input
            type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="bg-transparent text-sm text-white outline-none"
          />
        </div>
        <button onClick={fetchData}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white/50 hover:text-white border border-white/8 hover:bg-white/5 transition">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
        <p className="text-xs text-white/20 ml-auto">Showing data for {month}</p>
      </div>

      {/* ── Overview KPIs ── */}
      <Section title="Overview" icon={BarChart2}>
        {/* Row 1 — Enrollment & revenue */}
        <p className="text-[10px] font-bold uppercase tracking-widest text-white/20 mb-1">Enrollment & Revenue</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <KPI icon={TrendingUp}    label="Enrollments (Month)"  value={String(ov.totalEnrollments)}           color="emerald" sub={`Period: ${month}`} />
          <KPI icon={Target}        label="Total Leads Assigned" value={totalLeads.toLocaleString()}           color="sky" />
          <KPI icon={Percent}       label="Conversion Rate"      value={`${conversionRate}%`}                  color="violet" sub="Enrollments ÷ leads" />
          <KPI icon={DollarSign}    label="Total Debt Enrolled"  value={fmt$(ov.totalDebtCents)}               color="amber" sub={ov.totalEnrollments > 0 ? `Avg ${fmt$(Math.round(ov.totalDebtCents / ov.totalEnrollments))} / deal` : undefined} />
        </div>
        {/* Row 2 — Team activity */}
        <p className="text-[10px] font-bold uppercase tracking-widest text-white/20 mb-1">Team Activity</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-5">
          <KPI icon={PhoneCall}     label="Calls Today"          value={ov.totalCallsToday.toLocaleString()}   color="sky" sub={fmtMin(ov.totalTalkSecondsToday) + " talk time"} />
          <KPI icon={Clock}         label="Avg Talk / Call"      value={avgTalkPerCall > 0 ? fmtMin(avgTalkPerCall) : "—"} color="teal" sub="Today's average" />
          <KPI icon={Phone}         label="Monthly Call Total"   value={monthlyCallTotal.toLocaleString()}     color="sky" sub={`Month of ${month}`} />
          <KPI icon={Clock}         label="Monthly Talk Time"    value={fmtMin(monthlyTalkTotal)}              color="violet" sub={`Month of ${month}`} />
        </div>
        {/* Row 3 — Bonuses & compliance */}
        <p className="text-[10px] font-bold uppercase tracking-widest text-white/20 mb-1">Bonuses & Compliance</p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <KPI icon={Trophy}        label="Est. Total Bonuses"   value={"$" + ov.totalEstimatedBonus.toLocaleString("en-US", {maximumFractionDigits:0})} color="amber" />
          <KPI icon={CheckCircle2}  label="Bonus Eligible"       value={`${bonusEligibleCnt} / ${ov.totalAgents}`} color="emerald" sub="Agents on track" />
          <KPI icon={ClipboardCheck} label="Verif. Pass Rate"    value={`${verifPassRate}%`}                   color="teal" sub={`${ov.totalVerifications} total verifs`} />
          <KPI icon={Star}          label="Top Performer"        value={topAgent?.username ?? "—"}             color="rose" sub={topAgent ? `${topAgent.monthDealCount} deals · ${fmt$(topAgent.monthDebtCents)}` : undefined} />
        </div>
      </Section>

      {/* ── Agent Performance Table ── */}
      <Section title="Agent Performance" icon={Users} onDownload={downloadAgents}>
        <div className="overflow-x-auto rounded-2xl border border-white/8">
          <table className="w-full text-sm">
            <thead className="bg-white/3 border-b border-white/8">
              <tr>
                <SortTh label="#"          col="rank"            sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Agent"      col="username"        sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Plan"       col="plan"            sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Deals"      col="monthDealCount"  sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Debt"       col="monthDebtCents"  sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Calls Today" col="todayCallCount" sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Talk Today" col="todayTalkSeconds" sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Comp. Prize" col="competitionBonusCents" sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <SortTh label="Est. Bonus" col="estimatedBonus"  sort={agentSort} onSort={c => toggleSort(agentSort, c, setAgentSort)} />
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-white/40">Eligible</th>
              </tr>
            </thead>
            <tbody>
              {sortedAgents.map((a, i) => (
                <tr key={a.id} className={`border-b border-white/5 hover:bg-white/3 transition ${i % 2 === 0 ? "" : "bg-white/1"}`}>
                  <td className="px-3 py-2.5 text-white/30 font-mono text-xs">{a.rank}</td>
                  <td className="px-3 py-2.5 font-semibold text-white">{a.username}</td>
                  <td className="px-3 py-2.5">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      a.plan === "RMS" ? "bg-sky-500/15 border-sky-500/30 text-sky-300" :
                      a.plan === "Kuber" ? "bg-violet-500/15 border-violet-500/30 text-violet-300" :
                      a.plan === "Kuber New" ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" :
                      "bg-amber-500/15 border-amber-500/30 text-amber-300"
                    }`}>{a.plan}</span>
                  </td>
                  <td className="px-3 py-2.5 text-white/80 font-bold">
                    <span className={a.monthDealCount >= (a.goals?.monthlyDealTarget ?? 5) ? "text-emerald-300" : ""}>{a.monthDealCount}</span>
                    <span className="text-white/20 text-xs ml-1">/{a.goals?.monthlyDealTarget ?? 5}</span>
                  </td>
                  <td className="px-3 py-2.5 text-emerald-300 font-semibold">{fmt$(a.monthDebtCents)}</td>
                  <td className={`px-3 py-2.5 font-semibold ${
                    a.todayCallCount >= (a.goals?.dailyCallTarget ?? 100)
                      ? "text-emerald-300"
                      : a.todayCallCount >= (a.goals?.dailyCallTarget ?? 100) * 0.7
                        ? "text-amber-300"
                        : "text-red-400/80"
                  }`}>
                    {a.todayCallCount}
                    <span className="text-white/20 text-xs ml-1">/{a.goals?.dailyCallTarget ?? 100}</span>
                  </td>
                  <td className={`px-3 py-2.5 font-semibold ${
                    a.todayTalkSeconds / 60 >= (a.goals?.dailyTalkMinTarget ?? 150)
                      ? "text-emerald-300"
                      : a.todayTalkSeconds / 60 >= (a.goals?.dailyTalkMinTarget ?? 150) * 0.7
                        ? "text-amber-300"
                        : "text-red-400/80"
                  }`}>
                    {fmtMin(a.todayTalkSeconds)}
                    <span className="text-white/20 text-xs ml-1">/{a.goals?.dailyTalkMinTarget ?? 150}m</span>
                  </td>
                  <td className="px-3 py-2.5 font-semibold">
                    {a.competitionBonusCents > 0
                      ? <span className="text-yellow-400 font-bold">+${(a.competitionBonusCents/100).toLocaleString("en-US",{maximumFractionDigits:0})}</span>
                      : <span className="text-white/15">—</span>}
                  </td>
                  <td className="px-3 py-2.5 text-amber-300 font-bold">${a.estimatedBonus.toLocaleString("en-US", {maximumFractionDigits:0})}</td>
                  <td className="px-3 py-2.5">
                    {a.bonusEligible
                      ? <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      : <XCircle className="w-4 h-4 text-white/15" />}
                  </td>
                </tr>
              ))}
              {sortedAgents.length === 0 && (
                <tr><td colSpan={9} className="px-4 py-8 text-center text-white/20 text-sm">No agents found</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ── Agent Goal Tracker ── */}
      <Section title="Agent Goal Tracker" icon={Target}>
        <div className="rounded-2xl border border-white/8 overflow-hidden">
          <div className="divide-y divide-white/5">
            {sortedAgents.map(a => {
              const expanded = expandedGoalAgent === a.id;
              const callPct  = Math.min(100, (a.todayCallCount / (a.goals?.dailyCallTarget ?? 100)) * 100);
              const talkPct  = Math.min(100, (a.todayTalkSeconds / ((a.goals?.dailyTalkMinTarget ?? 150) * 60)) * 100);
              const dealPct  = Math.min(100, (a.monthDealCount / (a.goals?.monthlyDealTarget ?? 5)) * 100);
              const teamCallShare = maxAgentCalls > 0 ? Math.round((a.todayCallCount / maxAgentCalls) * 100) : 0;
              const convRate = (a.leadsAssigned ?? 0) > 0
                ? Math.round((a.monthDealCount / (a.leadsAssigned ?? 1)) * 100) : 0;
              const overallScore = Math.round((callPct + talkPct + dealPct) / 3);
              return (
                <div key={a.id}>
                  <button
                    onClick={() => setExpandedGoalAgent(expanded ? null : a.id)}
                    className="w-full flex items-center gap-4 px-5 py-4 hover:bg-white/3 transition text-left bg-[#0d1b30]">
                    <span className="text-white/20 text-xs font-bold w-5 shrink-0">#{a.rank}</span>
                    <div className="w-8 h-8 rounded-full bg-sky-600/30 flex items-center justify-center shrink-0">
                      <span className="text-[11px] font-bold text-white uppercase">{a.username.charAt(0)}</span>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-white text-sm font-semibold">{a.username}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                          a.plan === "RMS" ? "bg-sky-500/15 border-sky-500/30 text-sky-300" :
                          a.plan === "Kuber" ? "bg-violet-500/15 border-violet-500/30 text-violet-300" :
                          a.plan === "Kuber New" ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" :
                          "bg-amber-500/15 border-amber-500/30 text-amber-300"
                        }`}>{a.plan}</span>
                        {a.bonusEligible && <span className="text-[10px] text-emerald-400 border border-emerald-500/20 bg-emerald-500/8 rounded-full px-2 py-0.5">Eligible</span>}
                      </div>
                      {/* overall progress strip */}
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1 bg-white/6 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${overallScore >= 100 ? "bg-emerald-500" : overallScore >= 70 ? "bg-amber-400" : "bg-red-500"}`}
                            style={{ width: `${overallScore}%` }} />
                        </div>
                        <span className="text-[10px] text-white/30 shrink-0">{overallScore}% overall</span>
                      </div>
                    </div>
                    <div className="shrink-0 text-right hidden sm:block">
                      <p className="text-amber-400 text-sm font-bold">${a.estimatedBonus.toLocaleString("en-US", {maximumFractionDigits:0})}</p>
                      <p className="text-white/20 text-xs">{a.monthDealCount} deal{a.monthDealCount !== 1 ? "s" : ""}</p>
                    </div>
                    <ChevronDown className={`w-4 h-4 text-white/20 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} />
                  </button>
                  {expanded && (
                    <div className="px-5 pb-5 pt-3 bg-white/2 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                      <div>
                        <p className="text-[10px] text-white/30 mb-1.5 font-semibold uppercase tracking-wide">Calls Today</p>
                        <MiniBar value={a.todayCallCount} max={a.goals?.dailyCallTarget ?? 100} color={callPct >= 100 ? "bg-emerald-500" : "bg-sky-500"} />
                        <p className="text-xs text-white/45 mt-1">{a.todayCallCount} / {a.goals?.dailyCallTarget ?? 100} ({Math.round(callPct)}%)</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-white/30 mb-1.5 font-semibold uppercase tracking-wide">Talk Time</p>
                        <MiniBar value={a.todayTalkSeconds} max={(a.goals?.dailyTalkMinTarget ?? 150) * 60} color={talkPct >= 100 ? "bg-emerald-500" : "bg-violet-500"} />
                        <p className="text-xs text-white/45 mt-1">{fmtMin(a.todayTalkSeconds)} / {a.goals?.dailyTalkMinTarget ?? 150}m ({Math.round(talkPct)}%)</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-white/30 mb-1.5 font-semibold uppercase tracking-wide">Deals (Month)</p>
                        <MiniBar value={a.monthDealCount} max={a.goals?.monthlyDealTarget ?? 5} color={dealPct >= 100 ? "bg-emerald-500" : "bg-amber-500"} />
                        <p className="text-xs text-white/45 mt-1">{a.monthDealCount} / {a.goals?.monthlyDealTarget ?? 5} ({Math.round(dealPct)}%)</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-white/30 mb-1.5 font-semibold uppercase tracking-wide">Conversion Rate</p>
                        <MiniBar value={convRate} max={100} color="bg-teal-500" />
                        <p className="text-xs text-white/45 mt-1">{convRate}% ({a.monthDealCount} deals / {a.leadsAssigned ?? 0} leads)</p>
                      </div>
                      <div>
                        <p className="text-[10px] text-white/30 mb-1.5 font-semibold uppercase tracking-wide">Team Call Share</p>
                        <MiniBar value={teamCallShare} max={100} color="bg-rose-500" />
                        <p className="text-xs text-white/45 mt-1">{teamCallShare}% of top agent</p>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {sortedAgents.length === 0 && (
              <div className="bg-[#0d1b30] px-4 py-10 text-center text-white/20 text-sm">No agents found</div>
            )}
          </div>
        </div>
      </Section>

      {/* ── Enrollments Over Time ── */}
      <Section title="Enrollments Per Day" icon={TrendingUp} onDownload={() => {
        if (!data) return;
        const headers = ["Date","Enrollments"];
        const rows = data.enrollmentsByDay.map(d => `"${d.date}",${d.count}`);
        downloadCSV(`enrollments_by_day_${data.month}.csv`, headers, rows);
      }}>
        {data.enrollmentsByDay.length === 0
          ? <p className="text-white/20 text-sm text-center py-10">No enrollments this month</p>
          : (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-4">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.enrollmentsByDay.map(d => ({ ...d, label: fmtShortDate(d.date) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="count" name="Enrollments" fill={BAR_ENR} radius={[4,4,0,0]} maxBarSize={40} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )
        }
      </Section>

      {/* ── Daily Call Activity (last 30 days) ── */}
      <Section title="Daily Call Activity (Last 30 Days)" icon={Phone} onDownload={downloadDailyCalls}>
        {data.dailyAgg.length === 0
          ? <p className="text-white/20 text-sm text-center py-10">No call data</p>
          : (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-4">
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={data.dailyAgg.map(d => ({ ...d, label: fmtShortDate(d.date), talkMin: Math.round(d.totalTalkSeconds / 60) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="totalCalls" name="Total Calls" fill={BAR_CALLS} radius={[4,4,0,0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
              <ResponsiveContainer width="100%" height={140} className="mt-2">
                <BarChart data={data.dailyAgg.map(d => ({ ...d, label: fmtShortDate(d.date) }))}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                  <XAxis dataKey="label" tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => fmtMin(Number(v))} />
                  <Tooltip content={<ChartTooltip />} cursor={{ fill: "rgba(255,255,255,0.03)" }} />
                  <Bar dataKey="totalTalkSeconds" name="Talk Time" fill={BAR_TALK} radius={[4,4,0,0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
              <div className="flex items-center gap-4 mt-3 px-1">
                <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm" style={{background:BAR_CALLS}}/><span className="text-xs text-white/30">Total Calls</span></div>
                <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-sm" style={{background:BAR_TALK}}/><span className="text-xs text-white/30">Talk Time</span></div>
              </div>
            </div>
          )
        }
      </Section>

      {/* ── All Enrollments Table ── */}
      <Section title={`All Enrollments — ${month}`} icon={TrendingUp} onDownload={downloadEnrollments}>
        <div className="overflow-x-auto rounded-2xl border border-white/8">
          <table className="w-full text-sm">
            <thead className="bg-white/3 border-b border-white/8">
              <tr>
                <SortTh label="Agent"    col="username"           sort={enrSort} onSort={c => toggleSort(enrSort, c, setEnrSort)} />
                <SortTh label="Amount"   col="enrolledAmountCents" sort={enrSort} onSort={c => toggleSort(enrSort, c, setEnrSort)} />
                <SortTh label="Plan"     col="planAssigned"       sort={enrSort} onSort={c => toggleSort(enrSort, c, setEnrSort)} />
                <SortTh label="Date"     col="enrolledAt"         sort={enrSort} onSort={c => toggleSort(enrSort, c, setEnrSort)} />
              </tr>
            </thead>
            <tbody>
              {sortedEnrollments.map((e, i) => (
                <tr key={e.id} className={`border-b border-white/5 hover:bg-white/3 transition ${i % 2 === 0 ? "" : "bg-white/1"}`}>
                  <td className="px-3 py-2.5 font-semibold text-white/80">{e.username}</td>
                  <td className="px-3 py-2.5 font-bold text-emerald-300">{fmt$(e.enrolledAmountCents)}</td>
                  <td className="px-3 py-2.5">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      e.planAssigned === "RMS" ? "bg-sky-500/15 border-sky-500/30 text-sky-300" : "bg-violet-500/15 border-violet-500/30 text-violet-300"
                    }`}>{e.planAssigned}</span>
                  </td>
                  <td className="px-3 py-2.5 text-white/40 text-xs">{fmtDate(e.enrolledAt)}</td>
                </tr>
              ))}
              {sortedEnrollments.length === 0 && (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-white/20 text-sm">No enrollments this month</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ── Verification Analytics ── */}
      <Section title="Enrollment Verifications" icon={ClipboardCheck} onDownload={downloadVerifications}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* By result */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-3">
            <p className="text-xs font-bold text-white/30 uppercase tracking-wider">By Result</p>
            <div className="grid grid-cols-3 gap-2">
              {(["pass","warn","fail"] as const).map(r => {
                const colors = { pass: "text-emerald-300 bg-emerald-500/10 border-emerald-500/20", warn: "text-amber-300 bg-amber-500/10 border-amber-500/20", fail: "text-red-300 bg-red-500/10 border-red-500/20" };
                const icons = { pass: CheckCircle2, warn: AlertCircle, fail: XCircle };
                const Icon = icons[r];
                const count = data.verifications.byResult[r];
                const pct = data.verifications.total > 0 ? Math.round(count / data.verifications.total * 100) : 0;
                return (
                  <div key={r} className={`flex flex-col items-center gap-1 py-3 rounded-xl border ${colors[r]}`}>
                    <Icon className="w-4 h-4" />
                    <span className="text-xl font-bold">{count}</span>
                    <span className="text-[10px] opacity-60 capitalize">{r} · {pct}%</span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* By backend */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-2">
            <p className="text-xs font-bold text-white/30 uppercase tracking-wider">By Backend</p>
            {data.verifications.byBackend.map(b => (
              <div key={b.name} className="flex items-center gap-2">
                <span className="text-xs text-white/60 w-24 truncate">{b.name}</span>
                <div className="flex-1 bg-white/5 rounded-full h-2 overflow-hidden">
                  <div className="h-full bg-sky-500 rounded-full" style={{ width: `${data.verifications.total > 0 ? (b.count/data.verifications.total*100) : 0}%` }} />
                </div>
                <span className="text-xs font-bold text-white/40 w-6 text-right">{b.count}</span>
              </div>
            ))}
            {data.verifications.byBackend.length === 0 && <p className="text-xs text-white/20">No data</p>}
          </div>
        </div>

        {/* By agent */}
        <div className="overflow-x-auto rounded-2xl border border-white/8">
          <table className="w-full text-sm">
            <thead className="bg-white/3 border-b border-white/8">
              <tr>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-white/40">Agent</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-white/40">Total</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-emerald-400/60">Pass</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-amber-400/60">Review</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-red-400/60">Fail</th>
                <th className="px-3 py-2.5 text-left text-xs font-semibold text-white/40">Pass Rate</th>
              </tr>
            </thead>
            <tbody>
              {data.verifications.byAgent.map((a, i) => (
                <tr key={a.username} className={`border-b border-white/5 hover:bg-white/3 ${i % 2 === 0 ? "" : "bg-white/1"}`}>
                  <td className="px-3 py-2.5 font-semibold text-white/80">{a.username}</td>
                  <td className="px-3 py-2.5 text-white/60 font-bold">{a.total}</td>
                  <td className="px-3 py-2.5 text-emerald-300 font-bold">{a.pass}</td>
                  <td className="px-3 py-2.5 text-amber-300 font-bold">{a.warn}</td>
                  <td className="px-3 py-2.5 text-red-300 font-bold">{a.fail}</td>
                  <td className="px-3 py-2.5 text-white/40 text-xs">
                    {a.total > 0 ? `${Math.round(a.pass / a.total * 100)}%` : "—"}
                  </td>
                </tr>
              ))}
              {data.verifications.byAgent.length === 0 && (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-white/20 text-sm">No verifications yet</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>

      {/* ── Competitions & Awards ── */}
      <Section title="Competitions & Awards" icon={Trophy} onDownload={downloadCompetitions}>
        {data.competitions.length === 0
          ? <p className="text-white/20 text-sm text-center py-8">No competitions</p>
          : (
            <div className="flex flex-col gap-3">
              {data.competitions.map(c => (
                <div key={c.id} className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
                  <div className="flex items-center gap-3 px-5 py-4 border-b border-white/5">
                    <Trophy className={`w-4 h-4 shrink-0 ${c.isActive ? "text-amber-400" : "text-white/15"}`} />
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-white/80">{c.name}</p>
                      {c.description && <p className="text-xs text-white/30 truncate">{c.description}</p>}
                    </div>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${c.isActive ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-white/5 border-white/10 text-white/20"}`}>
                      {c.isActive ? "Active" : "Inactive"}
                    </span>
                    <span className="text-sm font-bold text-amber-300">{fmt$(c.prizeCents)}</span>
                  </div>
                  {c.awards.length > 0 && (
                    <div className="px-5 py-3 flex flex-col gap-1.5">
                      <p className="text-[10px] font-bold text-white/20 uppercase tracking-wider mb-1">Awards ({month})</p>
                      {c.awards.map((a, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm">
                          <span className="text-white/60 font-semibold">{a.username}</span>
                          <span className="text-amber-300 font-bold">{fmt$(a.prizeCents)}</span>
                          {a.notes && <span className="text-white/20 text-xs truncate">{a.notes}</span>}
                          <span className="text-white/20 text-xs ml-auto">{fmtDate(a.awardedAt)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        }
      </Section>

    </div>
  );
}

/* ─── User Management ────────────────────────────────────────────── */
interface AdminUser { id: string; username: string; plan: string; createdAt: string; }

const PLANS = ["RMS", "Kuber", "Kuber New", "Both"] as const;
type PlanType = (typeof PLANS)[number];

function planColor(plan: string) {
  if (plan === "Kuber") return "bg-violet-500/15 text-violet-300 border-violet-500/25";
  if (plan === "Kuber New") return "bg-emerald-500/15 text-emerald-300 border-emerald-500/25";
  if (plan === "Both") return "bg-amber-500/15 text-amber-300 border-amber-500/25";
  return "bg-sky-500/15 text-sky-300 border-sky-500/25";
}

function UserModal({
  title, initial, onSave, onClose, saving, error,
}: {
  title: string;
  initial: { username: string; plan: PlanType; password?: string };
  onSave: (v: { username: string; plan: PlanType; password: string }) => void;
  onClose: () => void;
  saving: boolean;
  error: string;
}) {
  const [username, setUsername] = useState(initial.username);
  const [plan, setPlan] = useState<PlanType>(initial.plan);
  const [password, setPassword] = useState(initial.password ?? "");
  const [showPw, setShowPw] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave({ username: username.trim(), plan, password: password.trim() });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-sm bg-[#0d1b30] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-6 py-4 border-b border-white/8">
          <UserCog className="w-4 h-4 text-sky-400" />
          <span className="font-bold text-white text-sm">{title}</span>
          <button onClick={onClose} className="ml-auto text-white/25 hover:text-white/60 transition"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={submit} className="px-6 py-5 flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Username</label>
            <input
              type="text" value={username} onChange={e => setUsername(e.target.value)} required autoFocus
              className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Plan</label>
            <div className="grid grid-cols-2 gap-2">
              {PLANS.map(p => (
                <button key={p} type="button" onClick={() => setPlan(p)}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border transition ${plan === p ? planColor(p) : "bg-white/4 border-white/8 text-white/30 hover:bg-white/8"}`}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">
              Password {initial.username ? "(leave blank to keep)" : ""}
            </label>
            <div className="relative">
              <input
                type={showPw ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)}
                placeholder={initial.username ? "new password (optional)" : "set password"}
                className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 pr-10 text-sm text-white placeholder-white/20 focus:outline-none transition"
              />
              <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/25 hover:text-white/60 transition">
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {error && <p className="text-rose-400 text-xs bg-rose-500/8 border border-rose-500/20 rounded-lg px-3 py-2">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-white/40 hover:bg-white/5 transition">Cancel</button>
            <button type="submit" disabled={saving || !username.trim()}
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white transition flex items-center justify-center gap-1.5">
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function UserManagement({ adminPw }: { adminPw: string }) {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [editUser, setEditUser] = useState<AdminUser | null>(null);
  const [deleteUser, setDeleteUser] = useState<AdminUser | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [search, setSearch] = useState("");

  const adminHeaders = { "Content-Type": "application/json", "x-admin-secret": adminPw };

  const loadUsers = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const r = await fetch("/api/counter/admin/users", { headers: { "x-admin-secret": adminPw } });
      if (!r.ok) { setError("Failed to load users"); return; }
      setUsers(await r.json() as AdminUser[]);
    } catch { setError("Connection error"); }
    finally { setLoading(false); }
  }, [adminPw]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  async function handleAdd({ username, plan, password }: { username: string; plan: PlanType; password: string }) {
    if (!password.trim()) { setModalError("Password is required for new users"); return; }
    setSaving(true); setModalError("");
    try {
      const r = await fetch("/api/counter/register", {
        method: "POST", headers: adminHeaders,
        body: JSON.stringify({ username, plan, password }),
      });
      const d = await r.json() as { error?: string };
      if (!r.ok) { setModalError(d.error ?? "Failed to create user"); return; }
      setAddOpen(false);
      await loadUsers();
    } catch { setModalError("Connection error"); }
    finally { setSaving(false); }
  }

  async function handleEdit({ username, plan, password }: { username: string; plan: PlanType; password: string }) {
    if (!editUser) return;
    setSaving(true); setModalError("");
    try {
      const body: Record<string, string> = { username, plan };
      if (password) body["newPassword"] = password;
      const r = await fetch(`/api/counter/admin/users/${editUser.id}`, {
        method: "PATCH", headers: adminHeaders, body: JSON.stringify(body),
      });
      const d = await r.json() as { error?: string };
      if (!r.ok) { setModalError(d.error ?? "Failed to update user"); return; }
      setEditUser(null);
      await loadUsers();
    } catch { setModalError("Connection error"); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!deleteUser) return;
    setSaving(true);
    try {
      await fetch(`/api/counter/admin/users/${deleteUser.id}`, {
        method: "DELETE", headers: { "x-admin-secret": adminPw },
      });
      setDeleteUser(null); setDeleteConfirm(false);
      await loadUsers();
    } catch { /* ignore */ }
    finally { setSaving(false); }
  }

  const filtered = users.filter(u => u.username.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="flex flex-col gap-5">
      {/* Header row */}
      <div className="flex items-center gap-3">
        <input
          type="text" value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search users…"
          className="flex-1 bg-white/5 border border-white/10 focus:border-sky-500/40 rounded-xl px-4 py-2 text-sm text-white placeholder-white/20 focus:outline-none transition"
        />
        <button onClick={() => { setModalError(""); setAddOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 bg-sky-600 hover:bg-sky-500 rounded-xl text-xs font-bold text-white transition shrink-0">
          <Plus className="w-3.5 h-3.5" /> Add User
        </button>
        <button onClick={loadUsers} className="w-8 h-8 flex items-center justify-center rounded-xl border border-white/8 text-white/30 hover:text-white/70 hover:bg-white/5 transition">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error && <p className="text-rose-400 text-sm text-center py-4">{error}</p>}

      {/* Users table */}
      <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-white/3 border-b border-white/8">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold text-white/40">Username</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-white/40">Plan</th>
              <th className="px-4 py-3 text-left text-xs font-semibold text-white/40">Created</th>
              <th className="px-4 py-3 text-right text-xs font-semibold text-white/40">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-white/20 text-sm">
                <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />Loading users…
              </td></tr>
            )}
            {!loading && filtered.length === 0 && (
              <tr><td colSpan={4} className="px-4 py-10 text-center text-white/20 text-sm">No users found</td></tr>
            )}
            {!loading && filtered.map((u, i) => (
              <tr key={u.id} className={`border-b border-white/5 hover:bg-white/3 transition ${i % 2 === 1 ? "bg-white/[0.01]" : ""}`}>
                <td className="px-4 py-3 font-semibold text-white/80">@{u.username}</td>
                <td className="px-4 py-3">
                  <span className={`text-[10px] font-black uppercase tracking-widest border rounded-full px-2 py-0.5 ${planColor(u.plan)}`}>
                    {u.plan}
                  </span>
                </td>
                <td className="px-4 py-3 text-white/35 text-xs">
                  {new Date(u.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1.5">
                    <button onClick={() => { setEditUser(u); setModalError(""); }}
                      title="Edit user"
                      className="w-7 h-7 flex items-center justify-center rounded-lg text-white/25 hover:text-sky-400 hover:bg-sky-500/10 border border-transparent hover:border-sky-500/20 transition">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => { setDeleteUser(u); setDeleteConfirm(false); }}
                      title="Delete user"
                      className="w-7 h-7 flex items-center justify-center rounded-lg text-white/25 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="px-4 py-2 border-t border-white/5 text-xs text-white/20">
          {users.length} user{users.length !== 1 ? "s" : ""} total
        </div>
      </div>

      {/* Add modal */}
      {addOpen && (
        <UserModal
          title="Add User"
          initial={{ username: "", plan: "RMS" }}
          onSave={handleAdd}
          onClose={() => setAddOpen(false)}
          saving={saving}
          error={modalError}
        />
      )}

      {/* Edit modal */}
      {editUser && (
        <UserModal
          title={`Edit @${editUser.username}`}
          initial={{ username: editUser.username, plan: editUser.plan as PlanType }}
          onSave={handleEdit}
          onClose={() => setEditUser(null)}
          saving={saving}
          error={modalError}
        />
      )}

      {/* Delete confirmation */}
      {deleteUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-sm bg-[#0d1b30] border border-rose-500/20 rounded-2xl shadow-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span className="font-bold text-white text-sm">Delete User</span>
            </div>
            <p className="text-sm text-white/50">
              Are you sure you want to delete <span className="text-white font-semibold">@{deleteUser.username}</span>?
              This will permanently remove all their data including call history and enrollments.
            </p>
            {!deleteConfirm ? (
              <div className="flex gap-2">
                <button onClick={() => setDeleteUser(null)} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-white/40 hover:bg-white/5 transition">Cancel</button>
                <button onClick={() => setDeleteConfirm(true)} className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-rose-300 transition">
                  Delete
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <p className="text-xs text-rose-400 text-center font-semibold">This cannot be undone. Click below to confirm.</p>
                <div className="flex gap-2">
                  <button onClick={() => setDeleteUser(null)} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-white/40 hover:bg-white/5 transition">Cancel</button>
                  <button onClick={handleDelete} disabled={saving}
                    className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white transition flex items-center justify-center gap-1.5">
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    {saving ? "Deleting…" : "Confirm Delete"}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Agent Trends ───────────────────────────────────────────────── */
interface AgentTrend {
  id: string; username: string; plan: string;
  dailyStats: { date: string; callCount: number; talkSeconds: number }[];
  enrollmentCount: number; totalDebtCents: number;
}

function AgentTrends({ adminPw }: { adminPw: string }) {
  const [month, setMonth]       = useState(() => new Date().toISOString().slice(0, 7));
  const [data, setData]         = useState<{ month: string; agents: AgentTrend[] } | null>(null);
  const [loading, setLoading]   = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/agent-trends?month=${month}`, {
        headers: { "x-admin-secret": adminPw },
      });
      if (res.ok) {
        const d = await res.json() as { month: string; agents: AgentTrend[] };
        setData(d);
        if (!selectedId && d.agents.length > 0) setSelectedId(d.agents[0].id);
      }
    } finally { setLoading(false); }
  }, [month, adminPw, selectedId]);

  useEffect(() => { void fetchData(); }, [fetchData]);

  const callBarData = data?.agents.map(a => ({
    name: a.username.length > 13 ? a.username.slice(0, 12) + "…" : a.username,
    calls: a.dailyStats.reduce((s, d) => s + d.callCount, 0),
    enrollments: a.enrollmentCount,
  })) ?? [];

  const selectedAgent  = data?.agents.find(a => a.id === selectedId);
  const dailyLineData  = selectedAgent?.dailyStats.map(d => ({
    date: d.date.slice(5),
    calls: d.callCount,
    talkMin: Math.round(d.talkSeconds / 60),
  })) ?? [];

  const tt = { contentStyle: { background: "#0d1b30", border: "1px solid #1e3454", borderRadius: 8, color: "#e2e8f0" } };

  return (
    <div className="flex flex-col gap-8">
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 bg-[#0d1b30] border border-white/8 rounded-xl px-3 py-2">
          <Calendar className="w-4 h-4 text-white/30" />
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="bg-transparent text-sm text-white outline-none" />
        </div>
        <button onClick={() => void fetchData()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-white/50 hover:text-white border border-white/8 hover:bg-white/5 transition">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
        <p className="text-xs text-white/20 ml-auto">Showing data for {month}</p>
      </div>

      {loading && <div className="text-center py-16 text-white/30">Loading trend data…</div>}

      {!loading && data && (<>
        <Section title="Monthly Calls by Agent" icon={Phone}>
          <p className="text-[11px] text-white/30 mb-4">Total calls dialed in {month}</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={callBarData} margin={{ top:4, right:16, left:0, bottom:4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3454" />
              <XAxis dataKey="name" tick={{ fill:"#94a3b8", fontSize:11 }} />
              <YAxis tick={{ fill:"#94a3b8", fontSize:11 }} />
              <Tooltip {...tt} />
              <Bar dataKey="calls" fill="#38bdf8" radius={[4,4,0,0]} name="Calls" />
            </BarChart>
          </ResponsiveContainer>
        </Section>

        <Section title="Enrollment Count by Agent" icon={TrendingUp}>
          <p className="text-[11px] text-white/30 mb-4">Deals enrolled in {month}</p>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={callBarData} margin={{ top:4, right:16, left:0, bottom:4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e3454" />
              <XAxis dataKey="name" tick={{ fill:"#94a3b8", fontSize:11 }} />
              <YAxis tick={{ fill:"#94a3b8", fontSize:11 }} />
              <Tooltip {...tt} />
              <Bar dataKey="enrollments" fill="#34d399" radius={[4,4,0,0]} name="Enrollments" />
            </BarChart>
          </ResponsiveContainer>
        </Section>

        <Section title="Daily Call Trend — Per Agent" icon={BarChart2}>
          <div className="flex items-center gap-2 mb-4 flex-wrap">
            <span className="text-[11px] text-white/30 font-semibold">Agent:</span>
            {data.agents.map(a => (
              <button key={a.id} onClick={() => setSelectedId(a.id)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition
                  ${selectedId === a.id ? "bg-sky-600/20 text-sky-300 border-sky-500/25" : "text-white/35 border-white/8 hover:text-white/60 hover:bg-white/5"}`}>
                {a.username}
              </button>
            ))}
          </div>
          {dailyLineData.length === 0 ? (
            <p className="text-sm text-white/25 py-8 text-center">No daily data for this agent in {month}</p>
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={dailyLineData} margin={{ top:4, right:16, left:0, bottom:4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e3454" />
                <XAxis dataKey="date" tick={{ fill:"#94a3b8", fontSize:10 }} />
                <YAxis yAxisId="c" tick={{ fill:"#38bdf8", fontSize:11 }} />
                <YAxis yAxisId="t" orientation="right" tick={{ fill:"#818cf8", fontSize:11 }} />
                <Tooltip {...tt} />
                <Legend wrapperStyle={{ color:"#94a3b8", fontSize:12 }} />
                <Line yAxisId="c" type="monotone" dataKey="calls"   stroke="#38bdf8" strokeWidth={2} dot={{ r:2 }} name="Calls" />
                <Line yAxisId="t" type="monotone" dataKey="talkMin" stroke="#818cf8" strokeWidth={2} dot={{ r:2 }} name="Talk (min)" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Section>

        <Section title="Agent Summary" icon={Users}>
          <div className="overflow-x-auto rounded-xl border border-white/8">
            <table className="w-full text-sm">
              <thead className="bg-white/3 border-b border-white/8">
                <tr>
                  {["Agent","Plan","Total Calls","Enrollments","Debt Enrolled"].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-bold uppercase tracking-wider text-white/35">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.agents.map((a, i) => (
                  <tr key={a.id} className={`border-b border-white/5 last:border-0 ${i%2===0?"bg-white/1":""}`}>
                    <td className="px-4 py-3 font-semibold text-white">{a.username}</td>
                    <td className="px-4 py-3 text-white/45 text-xs">{a.plan}</td>
                    <td className="px-4 py-3 text-sky-300 font-bold tabular-nums">{a.dailyStats.reduce((s,d)=>s+d.callCount,0).toLocaleString()}</td>
                    <td className="px-4 py-3 text-emerald-300 font-bold tabular-nums">{a.enrollmentCount}</td>
                    <td className="px-4 py-3 text-amber-300 tabular-nums">${Math.round(a.totalDebtCents/100).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      </>)}
    </div>
  );
}

/* ─── Competition Management ─────────────────────────────────────── */
interface CompFull {
  id: string; name: string; description: string; prizeCents: number;
  month: string | null; isActive: boolean; criteriaType: string; criteriaValue: number;
  awards: { id: string; userId: string; username: string; prizeCents: number; notes: string; awardedAt: string; month: string }[];
}
interface SimpleUser { id: string; username: string; plan: string; }

function CompModal({
  initial, onSave, onClose, saving, error,
}: {
  initial: Partial<CompFull>;
  onSave: (v: { name: string; description: string; prizeCents: number; month: string | null; isActive: boolean; criteriaType: string; criteriaValue: number }) => void;
  onClose: () => void;
  saving: boolean;
  error: string;
}) {
  const [name, setName]               = useState(initial.name ?? "");
  const [description, setDescription] = useState(initial.description ?? "");
  const [prize, setPrize]             = useState(String((initial.prizeCents ?? 0) / 100));
  const [month, setMonth]             = useState(initial.month ?? new Date().toISOString().slice(0,7));
  const [isActive, setIsActive]       = useState(initial.isActive ?? true);
  const [criteriaType, setCriteriaType] = useState(initial.criteriaType ?? "manual");
  const [criteriaValue, setCriteriaValue] = useState(String(initial.criteriaValue ?? 0));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    onSave({
      name: name.trim(), description: description.trim(),
      prizeCents: Math.round(parseFloat(prize || "0") * 100),
      month: month || null, isActive,
      criteriaType, criteriaValue: parseInt(criteriaValue || "0"),
    });
  }

  const criteriaOptions = [
    { value: "manual",           label: "Manual (admin picks winners)" },
    { value: "min_deals",        label: "Min. total deals" },
    { value: "min_rms_deals",    label: "Min. RMS deals" },
    { value: "min_kuber_deals",  label: "Min. Kuber deals" },
    { value: "min_debt_dollars", label: "Min. debt enrolled ($)" },
    { value: "min_calls_today",  label: "Min. calls today" },
    { value: "min_conversion",   label: "Min. conversion %" },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-md bg-[#0d1b30] border border-white/10 rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-2 px-6 py-4 border-b border-white/8">
          <Trophy className="w-4 h-4 text-amber-400" />
          <span className="font-bold text-white text-sm">{initial.id ? "Edit Competition" : "New Competition"}</span>
          <button onClick={onClose} className="ml-auto text-white/25 hover:text-white/60 transition"><X className="w-4 h-4" /></button>
        </div>
        <form onSubmit={submit} className="px-6 py-5 flex flex-col gap-4 max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Name *</label>
            <input type="text" value={name} onChange={e => setName(e.target.value)} required
              className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition" />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Description</label>
            <textarea value={description} onChange={e => setDescription(e.target.value)} rows={2}
              className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition resize-none" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Prize ($)</label>
              <input type="number" min="0" step="0.01" value={prize} onChange={e => setPrize(e.target.value)}
                className="w-full bg-white/5 border border-white/10 focus:border-amber-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition" />
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Month</label>
              <input type="month" value={month} onChange={e => setMonth(e.target.value)}
                className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Eligibility Criteria</label>
            <select value={criteriaType} onChange={e => setCriteriaType(e.target.value)}
              className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition">
              {criteriaOptions.map(o => <option key={o.value} value={o.value} className="bg-[#0d1b30]">{o.label}</option>)}
            </select>
          </div>
          {criteriaType !== "manual" && (
            <div className="flex flex-col gap-1.5">
              <label className="text-[11px] font-bold uppercase tracking-widest text-white/35">Criteria Value</label>
              <input type="number" min="0" value={criteriaValue} onChange={e => setCriteriaValue(e.target.value)}
                className="w-full bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none transition" />
            </div>
          )}
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setIsActive(v => !v)}
              className={`w-9 h-5 rounded-full border transition-colors relative ${isActive ? "bg-emerald-600 border-emerald-500" : "bg-white/10 border-white/15"}`}>
              <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${isActive ? "left-4" : "left-0.5"}`} />
            </button>
            <span className="text-sm text-white/50">{isActive ? "Active" : "Inactive"}</span>
          </div>
          {error && <p className="text-rose-400 text-xs bg-rose-500/8 border border-rose-500/20 rounded-lg px-3 py-2">{error}</p>}
          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-white/40 hover:bg-white/5 transition">Cancel</button>
            <button type="submit" disabled={saving || !name.trim()}
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white transition flex items-center justify-center gap-1.5">
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              {saving ? "Saving…" : "Save"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function PurgeOrphanedAwardsButton({ adminPw }: { adminPw: string }) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [deleted, setDeleted] = useState(0);

  async function handlePurge() {
    if (!confirm("This will permanently delete all competition awards that have no parent competition. Continue?")) return;
    setStatus("loading");
    try {
      const r = await fetch("/api/counter/competitions/awards/orphaned", {
        method: "DELETE",
        headers: { "x-admin-secret": adminPw },
      });
      const d = await r.json() as { deleted?: number; error?: string };
      if (!r.ok) throw new Error(d.error ?? "Failed");
      setDeleted(d.deleted ?? 0);
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  if (status === "done") return (
    <p className="text-emerald-400 text-xs font-semibold">
      ✓ Removed {deleted} orphaned award{deleted !== 1 ? "s" : ""}. Refresh the page to see updated bonuses.
    </p>
  );

  return (
    <button
      onClick={handlePurge}
      disabled={status === "loading"}
      className="flex items-center gap-2 px-4 py-2 bg-red-600/15 hover:bg-red-600/25 border border-red-500/25 rounded-xl text-xs font-bold text-red-400 transition disabled:opacity-50"
    >
      <Trash2 className="w-3.5 h-3.5" />
      {status === "loading" ? "Purging…" : status === "error" ? "Error — retry" : "Purge orphaned awards"}
    </button>
  );
}

function AwardModal({
  competition, users, adminPw, month, onClose, onDone,
}: {
  competition: CompFull;
  users: SimpleUser[];
  adminPw: string;
  month: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const [selected, setSelected]   = useState<Set<string>>(new Set());
  const [prizes, setPrizes]       = useState<Record<string, string>>({});
  const [notes, setNotes]         = useState<Record<string, string>>({});
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState("");
  const [search, setSearch]       = useState("");
  const [awardMonth, setAwardMonth] = useState(month);

  const defaultPrize = String((competition.prizeCents) / 100);

  const alreadyAwarded = new Set(
    competition.awards.filter(a => a.month === awardMonth || competition.awards.some(x => x.userId === a.userId && x.month === awardMonth)).map(a => a.userId)
  );
  const alreadyAwardedThisMonth = new Set(
    competition.awards.filter(a => a.month === awardMonth).map(a => a.userId)
  );

  const filtered = users.filter(u =>
    u.username.toLowerCase().includes(search.toLowerCase())
  );

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function submit() {
    if (selected.size === 0) { setError("Select at least one winner"); return; }
    setSaving(true); setError("");
    const awards = Array.from(selected).map(uid => ({
      userId: uid,
      prizeCents: Math.round(parseFloat(prizes[uid] || defaultPrize) * 100),
      notes: notes[uid] ?? "",
    }));
    try {
      const r = await fetch(`/api/counter/competitions/${competition.id}/awards/bulk`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-admin-secret": adminPw },
        body: JSON.stringify({ awards, month: awardMonth }),
      });
      if (!r.ok) {
        const d = await r.json() as { error?: string };
        setError(d.error ?? "Failed to award winners"); return;
      }
      onDone();
    } catch { setError("Connection error"); }
    finally { setSaving(false); }
  }

  async function deleteAward(awardId: string) {
    await fetch(`/api/counter/competitions/awards/${awardId}`, {
      method: "DELETE", headers: { "x-admin-secret": adminPw },
    });
    onDone();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div className="w-full max-w-lg bg-[#0d1b30] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center gap-2 px-6 py-4 border-b border-white/8 shrink-0">
          <Trophy className="w-4 h-4 text-amber-400" />
          <div className="flex-1 min-w-0">
            <p className="font-bold text-white text-sm truncate">{competition.name}</p>
            <p className="text-[11px] text-white/30">Award winners — default prize: <span className="text-amber-300 font-bold">{fmt$((competition.prizeCents))}</span></p>
          </div>
          <button onClick={onClose} className="text-white/25 hover:text-white/60 transition shrink-0"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto">
          {/* Month + search */}
          <div className="px-6 pt-4 pb-3 flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <label className="text-[11px] font-bold text-white/35 uppercase tracking-widest shrink-0">Award Month</label>
              <input type="month" value={awardMonth} onChange={e => setAwardMonth(e.target.value)}
                className="bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-3 py-1.5 text-sm text-white focus:outline-none transition" />
            </div>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)}
              placeholder="Search agents…"
              className="w-full bg-white/5 border border-white/10 focus:border-sky-500/40 rounded-xl px-4 py-2 text-sm text-white placeholder-white/20 focus:outline-none transition" />
            <div className="flex items-center gap-2 text-xs text-white/30">
              <span>{selected.size} selected</span>
              <button onClick={() => setSelected(new Set(filtered.map(u => u.id)))}
                className="text-sky-400 hover:text-sky-300 transition">Select all</button>
              <span>·</span>
              <button onClick={() => setSelected(new Set())}
                className="text-white/30 hover:text-white/60 transition">Clear</button>
            </div>
          </div>

          {/* Agent list */}
          <div className="px-6 pb-4 flex flex-col gap-2">
            {filtered.map(u => {
              const isChecked = selected.has(u.id);
              const alreadyThis = alreadyAwardedThisMonth.has(u.id);
              return (
                <div key={u.id} className={`rounded-xl border transition-colors ${isChecked ? "border-amber-500/40 bg-amber-500/5" : "border-white/8 bg-white/2 hover:bg-white/4"}`}>
                  <div className="flex items-center gap-3 px-4 py-3">
                    <button type="button" onClick={() => toggle(u.id)}
                      className={`w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition-colors ${isChecked ? "bg-amber-500 border-amber-400" : "border-white/20 hover:border-white/40"}`}>
                      {isChecked && <Check className="w-3 h-3 text-white" />}
                    </button>
                    <div className="flex-1 min-w-0">
                      <span className="text-sm font-semibold text-white">{u.username}</span>
                      <span className={`ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${
                        u.plan === "RMS" ? "bg-sky-500/15 border-sky-500/30 text-sky-300" :
                        u.plan === "Kuber" ? "bg-violet-500/15 border-violet-500/30 text-violet-300" :
                        u.plan === "Kuber New" ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" :
                        "bg-amber-500/15 border-amber-500/30 text-amber-300"
                      }`}>{u.plan}</span>
                      {alreadyThis && <span className="ml-2 text-[10px] text-amber-400/80">already awarded this month</span>}
                    </div>
                  </div>
                  {isChecked && (
                    <div className="px-4 pb-3 flex flex-col gap-2">
                      <div className="flex gap-2">
                        <div className="flex-1 flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Prize ($)</label>
                          <input type="number" min="0" step="0.01"
                            value={prizes[u.id] ?? defaultPrize}
                            onChange={e => setPrizes(p => ({ ...p, [u.id]: e.target.value }))}
                            className="w-full bg-white/5 border border-white/10 focus:border-amber-500/40 rounded-lg px-3 py-1.5 text-sm text-white focus:outline-none transition" />
                        </div>
                        <div className="flex-1 flex flex-col gap-1">
                          <label className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Notes (optional)</label>
                          <input type="text"
                            value={notes[u.id] ?? ""}
                            onChange={e => setNotes(n => ({ ...n, [u.id]: e.target.value }))}
                            placeholder="e.g. 1st place"
                            className="w-full bg-white/5 border border-white/10 focus:border-sky-500/40 rounded-lg px-3 py-1.5 text-sm text-white placeholder-white/20 focus:outline-none transition" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {filtered.length === 0 && <p className="text-sm text-white/20 text-center py-6">No agents found</p>}
          </div>

          {/* Existing awards */}
          {competition.awards.length > 0 && (
            <div className="px-6 pb-5">
              <p className="text-[11px] font-bold text-white/25 uppercase tracking-widest mb-2">Existing Awards (all months)</p>
              <div className="flex flex-col gap-1.5">
                {competition.awards.map(a => (
                  <div key={a.id} className="flex items-center gap-2 bg-white/3 border border-white/8 rounded-lg px-3 py-2">
                    <span className="text-sm text-white/70 font-semibold">{a.username}</span>
                    <span className="text-xs text-white/30">{a.month}</span>
                    <span className="text-amber-300 font-bold text-sm">{fmt$(a.prizeCents)}</span>
                    {a.notes && <span className="text-white/25 text-xs truncate">{a.notes}</span>}
                    <button onClick={() => deleteAward(a.id)} className="ml-auto text-white/20 hover:text-rose-400 transition">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/8 shrink-0">
          {error && <p className="text-rose-400 text-xs mb-3">{error}</p>}
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-white/40 hover:bg-white/5 transition">Cancel</button>
            <button onClick={submit} disabled={saving || selected.size === 0}
              className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white transition flex items-center justify-center gap-1.5">
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trophy className="w-3.5 h-3.5" />}
              {saving ? "Awarding…" : `Award ${selected.size} winner${selected.size !== 1 ? "s" : ""}`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CompetitionManagement({ adminPw }: { adminPw: string }) {
  const [month, setMonth]             = useState(() => new Date().toISOString().slice(0, 7));
  const [comps, setComps]             = useState<CompFull[]>([]);
  const [users, setUsers]             = useState<SimpleUser[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState("");
  const [compModal, setCompModal]     = useState<Partial<CompFull> | null>(null);
  const [awardComp, setAwardComp]     = useState<CompFull | null>(null);
  const [saving, setSaving]           = useState(false);
  const [modalError, setModalError]   = useState("");
  const [deleteComp, setDeleteComp]   = useState<CompFull | null>(null);

  const headers = { "Content-Type": "application/json", "x-admin-secret": adminPw };

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [cr, ur] = await Promise.all([
        fetch(`/api/counter/competitions?month=${month}`, { headers: { "x-admin-secret": adminPw } }),
        fetch("/api/counter/admin/users", { headers: { "x-admin-secret": adminPw } }),
      ]);
      if (cr.ok) setComps(await cr.json() as CompFull[]);
      if (ur.ok) setUsers(await ur.json() as SimpleUser[]);
    } catch { setError("Failed to load data"); }
    finally { setLoading(false); }
  }, [month, adminPw]);

  useEffect(() => { void load(); }, [load]);

  async function handleSave(vals: Parameters<typeof CompModal>[0]["onSave"] extends (v: infer V) => void ? V : never) {
    setSaving(true); setModalError("");
    try {
      const isEdit = !!compModal?.id;
      const url    = isEdit ? `/api/counter/competitions/${compModal!.id}` : "/api/counter/competitions";
      const r = await fetch(url, { method: isEdit ? "PATCH" : "POST", headers, body: JSON.stringify(vals) });
      const d = await r.json() as { error?: string };
      if (!r.ok) { setModalError(d.error ?? "Failed to save"); return; }
      setCompModal(null);
      await load();
    } catch { setModalError("Connection error"); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!deleteComp) return;
    await fetch(`/api/counter/competitions/${deleteComp.id}`, { method: "DELETE", headers: { "x-admin-secret": adminPw } });
    setDeleteComp(null);
    await load();
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Toolbar */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex items-center gap-2 bg-[#0d1b30] border border-white/8 rounded-xl px-3 py-2">
          <Calendar className="w-4 h-4 text-white/30" />
          <input type="month" value={month} onChange={e => setMonth(e.target.value)}
            className="bg-transparent text-sm text-white outline-none" />
        </div>
        <button onClick={() => load()}
          className="w-8 h-8 flex items-center justify-center rounded-xl border border-white/8 text-white/30 hover:text-white/70 hover:bg-white/5 transition">
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
        <button onClick={() => { setModalError(""); setCompModal({}); }}
          className="ml-auto flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-500 rounded-xl text-xs font-bold text-white transition">
          <Plus className="w-3.5 h-3.5" /> New Competition
        </button>
      </div>

      {error && <p className="text-rose-400 text-sm text-center py-4">{error}</p>}

      {loading && (
        <div className="text-center py-16 text-white/30">
          <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />Loading competitions…
        </div>
      )}

      {!loading && comps.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-white/20">
          <Trophy className="w-8 h-8" />
          <p className="text-sm">No competitions yet</p>
          <button onClick={() => { setModalError(""); setCompModal({}); }}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/25 rounded-xl text-xs font-bold text-amber-300 transition">
            <Plus className="w-3.5 h-3.5" /> Create first competition
          </button>
          <PurgeOrphanedAwardsButton adminPw={adminPw} />
        </div>
      )}

      {!loading && comps.map(c => {
        const thisMonthAwards = c.awards.filter(a => a.month === month);
        return (
          <div key={c.id} className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
            {/* Header row */}
            <div className="flex items-center gap-3 px-5 py-4 border-b border-white/5">
              <Trophy className={`w-5 h-5 shrink-0 ${c.isActive ? "text-amber-400" : "text-white/15"}`} />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-white">{c.name}</p>
                {c.description && <p className="text-xs text-white/30 mt-0.5 truncate">{c.description}</p>}
                <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${c.isActive ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300" : "bg-white/5 border-white/10 text-white/20"}`}>
                    {c.isActive ? "Active" : "Inactive"}
                  </span>
                  <span className="text-xs text-white/30">Prize: <span className="text-amber-300 font-bold">{fmt$(c.prizeCents)}</span></span>
                  {c.month && <span className="text-xs text-white/25">Month: {c.month}</span>}
                  {c.criteriaType !== "manual" && (
                    <span className="text-xs text-sky-300/60">Criteria: {c.criteriaType} ≥ {c.criteriaValue}</span>
                  )}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button onClick={() => { setAwardComp(c); }}
                  title="Award winners"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 hover:bg-amber-500/20 transition">
                  <Trophy className="w-3.5 h-3.5" /> Award Winners
                </button>
                <button onClick={() => { setModalError(""); setCompModal(c); }}
                  title="Edit"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-white/25 hover:text-sky-400 hover:bg-sky-500/10 border border-transparent hover:border-sky-500/20 transition">
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setDeleteComp(c)}
                  title="Delete"
                  className="w-8 h-8 flex items-center justify-center rounded-lg text-white/25 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Awards for this month */}
            <div className="px-5 py-3">
              <p className="text-[10px] font-bold text-white/20 uppercase tracking-wider mb-2">
                Winners — {month} {thisMonthAwards.length === 0 ? "(none yet)" : `(${thisMonthAwards.length})`}
              </p>
              {thisMonthAwards.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {thisMonthAwards.map((a, i) => (
                    <div key={a.id} className="flex items-center gap-2 bg-amber-500/8 border border-amber-500/20 rounded-xl px-3 py-1.5">
                      <span className="text-[10px] font-bold text-amber-300/60">#{i+1}</span>
                      <span className="text-sm font-semibold text-white">{a.username}</span>
                      <span className="text-amber-300 text-xs font-bold">{fmt$(a.prizeCents)}</span>
                      {a.notes && <span className="text-white/25 text-[11px]">{a.notes}</span>}
                    </div>
                  ))}
                </div>
              ) : (
                <button onClick={() => setAwardComp(c)}
                  className="text-xs text-amber-400/60 hover:text-amber-300 transition">
                  + Award winners for {month}
                </button>
              )}
            </div>
          </div>
        );
      })}

      {/* Create / Edit modal */}
      {compModal !== null && (
        <CompModal
          initial={compModal}
          onSave={handleSave}
          onClose={() => setCompModal(null)}
          saving={saving}
          error={modalError}
        />
      )}

      {/* Award winners modal */}
      {awardComp && (
        <AwardModal
          competition={awardComp}
          users={users}
          adminPw={adminPw}
          month={month}
          onClose={() => setAwardComp(null)}
          onDone={async () => { setAwardComp(null); await load(); }}
        />
      )}

      {/* Delete confirmation */}
      {deleteComp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
          <div className="w-full max-w-sm bg-[#0d1b30] border border-rose-500/20 rounded-2xl shadow-2xl p-6 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span className="font-bold text-white text-sm">Delete Competition</span>
            </div>
            <p className="text-sm text-white/50">
              Delete <span className="text-white font-semibold">{deleteComp.name}</span>? All awards will also be removed.
            </p>
            <div className="flex gap-2">
              <button onClick={() => setDeleteComp(null)} className="flex-1 py-2.5 rounded-xl text-xs font-bold border border-white/10 text-white/40 hover:bg-white/5 transition">Cancel</button>
              <button onClick={handleDelete}
                className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-500 text-white transition flex items-center justify-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Page root ──────────────────────────────────────────────────── */
export default function Admin() {
  const [adminPw, setAdminPw] = useState<string | null>(() => sessionStorage.getItem("admin-pw"));
  const [tab, setTab] = useState<"analytics" | "users" | "trends" | "competitions">("analytics");

  function handleAuth(pw: string) {
    sessionStorage.setItem("admin-pw", pw);
    setAdminPw(pw);
  }

  if (!adminPw) return <AuthGate onAuth={handleAuth} />;

  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-6xl mx-auto px-4 py-10 flex flex-col gap-8">
        {/* Header */}
        <div className="flex items-center gap-3">
          <Shield className="w-6 h-6 text-sky-400" />
          <div>
            <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
            <p className="text-sm text-white/30">System-wide management and metrics</p>
          </div>
          <button onClick={() => { sessionStorage.removeItem("admin-pw"); setAdminPw(null); }}
            className="ml-auto flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-white/30 hover:text-red-400 border border-white/8 hover:border-red-500/20 transition">
            <Lock className="w-3 h-3" /> Lock
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 bg-white/3 border border-white/8 rounded-xl p-1 w-fit">
          <button onClick={() => setTab("analytics")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${tab === "analytics" ? "bg-sky-600/20 text-sky-300 border border-sky-500/25" : "text-white/35 hover:text-white/60 hover:bg-white/5"}`}>
            <BarChart2 className="w-3.5 h-3.5" /> Analytics
          </button>
          <button onClick={() => setTab("trends")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${tab === "trends" ? "bg-sky-600/20 text-sky-300 border border-sky-500/25" : "text-white/35 hover:text-white/60 hover:bg-white/5"}`}>
            <TrendingUp className="w-3.5 h-3.5" /> Trends
          </button>
          <button onClick={() => setTab("users")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${tab === "users" ? "bg-sky-600/20 text-sky-300 border border-sky-500/25" : "text-white/35 hover:text-white/60 hover:bg-white/5"}`}>
            <Users className="w-3.5 h-3.5" /> Users
          </button>
          <button onClick={() => setTab("competitions")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition ${tab === "competitions" ? "bg-amber-600/20 text-amber-300 border border-amber-500/25" : "text-white/35 hover:text-white/60 hover:bg-white/5"}`}>
            <Trophy className="w-3.5 h-3.5" /> Competitions
          </button>
        </div>

        {tab === "analytics"   && <Dashboard adminPw={adminPw} />}
        {tab === "trends"      && <AgentTrends adminPw={adminPw} />}
        {tab === "users"       && <UserManagement adminPw={adminPw} />}
        {tab === "competitions" && <CompetitionManagement adminPw={adminPw} />}
      </div>
    </div>
  );
}
