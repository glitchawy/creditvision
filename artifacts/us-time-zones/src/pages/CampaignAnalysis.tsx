import { useState, useCallback, useMemo, useRef } from "react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
} from "recharts";
import { FileSpreadsheet, AlertTriangle, Users, PhoneCall, Clock, TrendingUp, Filter, Printer, Download } from "lucide-react";

const SESSION_KEY = "counter-session-v1";
function getToken(): string | undefined {
  try { return (JSON.parse(localStorage.getItem(SESSION_KEY) ?? "{}") as { token?: string }).token; }
  catch { return undefined; }
}
async function apiPost(path: string, body: object): Promise<unknown> {
  const token = getToken();
  const r = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  if (r.status === 401) {
    localStorage.removeItem(SESSION_KEY);
    window.dispatchEvent(new Event("storage"));
    throw new Error("Session expired — please sign in again.");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data as { error?: string }).error ?? `HTTP ${r.status}`);
  return data;
}

/* ─── Types ─────────────────────────────────────────────────── */
type CampaignRow = {
  name: string; status: string; stage: string; agent: string;
  daysOld: number; calls: number; inactiveDays: number;
  phone: string; created: string;
};

type ParseResult = { rows: CampaignRow[]; agents: string[]; columns: string[] };

/* ─── Status helpers ─────────────────────────────────────────── */
const isAttempting  = (s: string) => s === "Attempting Contact";
const isBadPhone    = (s: string) => s === "BadPhoneNumber" || s === "Bad Phone Number";
const isNonEnglish  = (s: string) => s === "NON-ENGLISH" || s.toLowerCase().startsWith("non-english");
const isExcluded    = (s: string) => isAttempting(s) || isBadPhone(s) || isNonEnglish(s);
const isNotInterested = (s: string) => s === "Not Interested" || s.toLowerCase().startsWith("not interested");
const isDNQ         = (s: string) => s.toLowerCase().startsWith("dnq");
const isDoNotCall   = (s: string) => s === "Do Not Call";
const isPositive    = (s: string) => ["QC Cleared","Resubmit to Pinnacle","Underwriting","Level - DS Client"].includes(s);
const isCallback    = (s: string) => s === "Requested Callback";
const isAlreadyIn   = (s: string) => s === "Already In program" || s === "Already in a program";

/* ─── Analysis ───────────────────────────────────────────────── */
function analyze(rows: CampaignRow[]) {
  const total = rows.length;
  if (total === 0) return null;

  const connected  = rows.filter(r => !isExcluded(r.status));
  const attempting = rows.filter(r => isAttempting(r.status));
  const sevenPlus  = rows.filter(r => r.inactiveDays >= 7);

  // Stage count (Lead stage specifically)
  const leadStageCount = rows.filter(r => r.stage === "Lead").length;

  // Status summary
  const statusMap = new Map<string, CampaignRow[]>();
  for (const r of rows) {
    const arr = statusMap.get(r.status) ?? [];
    arr.push(r);
    statusMap.set(r.status, arr);
  }
  const statusSummary = [...statusMap.entries()]
    .map(([status, rs]) => ({
      status,
      count: rs.length,
      pct: (rs.length / total) * 100,
      avgInactive: rs.reduce((s, r) => s + r.inactiveDays, 0) / rs.length,
      sevenPlus: rs.filter(r => r.inactiveDays >= 7).length,
    }))
    .sort((a, b) => b.count - a.count);

  // Stage summary
  const stageMap = new Map<string, number>();
  for (const r of rows) if (r.stage) stageMap.set(r.stage, (stageMap.get(r.stage) ?? 0) + 1);
  const stageSummary = [...stageMap.entries()]
    .map(([stage, count]) => ({ stage, count, pct: (count / total) * 100 }))
    .sort((a, b) => b.count - a.count);

  // Action queues
  const missingPhone = rows.filter(r => !r.phone.trim());
  const actionQueues = [
    { queue: "Requested callbacks", count: rows.filter(r => isCallback(r.status)).length, why: "People asked to be contacted again.", action: "Call these first today." },
    { queue: "7+ inactive days",    count: sevenPlus.length,                              why: "Leads are aging and may be going cold.",    action: "Prioritize by highest inactive days." },
    { queue: "Missing phone",       count: missingPhone.length,                           why: "Cannot run normal call cadence.",           action: "Find or correct phone before calls." },
    { queue: "Bad phone number",    count: rows.filter(r => isBadPhone(r.status)).length,  why: "Dialing will fail without a working number.", action: "Research alternate phone or nurture." },
    { queue: "Do Not Call",         count: rows.filter(r => isDoNotCall(r.status)).length, why: "Compliance-sensitive — DNC registry.",      action: "Exclude from calling lists." },
  ];

  // Connected people status
  const connectedMap = new Map<string, number>();
  for (const r of connected) connectedMap.set(r.status, (connectedMap.get(r.status) ?? 0) + 1);
  const connectedStatus = [...connectedMap.entries()]
    .map(([status, count]) => ({
      status, count,
      pctConnected: (count / connected.length) * 100,
      pctAll: (count / total) * 100,
    }))
    .sort((a, b) => b.count - a.count);

  // Team performance rates
  const reachedCount = total - attempting.length;
  const positiveCount = rows.filter(r => isPositive(r.status)).length;
  const disqualCount = rows.filter(r => isDNQ(r.status) || isNotInterested(r.status) || isDoNotCall(r.status)).length;
  const alreadyInCount = rows.filter(r => isAlreadyIn(r.status)).length;
  const badDataCount = missingPhone.length + rows.filter(r => isBadPhone(r.status)).length + rows.filter(r => isNonEnglish(r.status)).length;

  const rates = {
    reachRate:             reachedCount / total,
    connectedRate:         connected.length / total,
    connectedOutcomeRate:  reachedCount > 0 ? connected.length / reachedCount : 0,
    positiveConvRate:      (positiveCount + alreadyInCount) / total,
    callbackRate:          rows.filter(r => isCallback(r.status)).length / total,
    disqualRate:           disqualCount / total,
    badDataRate:           badDataCount / total,
    staleLeadRate:         sevenPlus.length / total,
  };

  // Call activity alert: 3+ days old, ≤2 calls
  const urgentLeads = rows
    .filter(r => r.daysOld >= 3 && r.calls <= 2)
    .map(r => ({ ...r, priority: r.calls <= 1 ? "HIGH" : "MEDIUM" }))
    .sort((a, b) => b.daysOld - a.daysOld || a.calls - b.calls);

  // Call distribution
  const callBuckets = [
    { bucket: "0 calls",   min: 0, max: 0, action: "Immediate outreach required" },
    { bucket: "1-2 calls", min: 1, max: 2, action: "Review if 3+ days old" },
    { bucket: "3-5 calls", min: 3, max: 5, action: "On track" },
    { bucket: "6-10 calls",min: 6, max: 10,action: "Good effort — consider disposition" },
    { bucket: "11+ calls", min: 11, max: Infinity, action: "Heavy contact — evaluate outcome" },
  ];
  const callDist = callBuckets.map(b => {
    const count = rows.filter(r => r.calls >= b.min && r.calls <= b.max).length;
    return { bucket: b.bucket, count, pct: (count / total) * 100, action: b.action };
  });

  // Avg calls by age
  const ageBuckets = [
    { bucket: "0-2 days",  min: 0, max: 2,  assessment: "New leads — build contact" },
    { bucket: "3-5 days",  min: 3, max: 5,  assessment: "Should have 3+ calls" },
    { bucket: "6-7 days",  min: 6, max: 7,  assessment: "Should have 5+ calls" },
    { bucket: "8+ days",   min: 8, max: Infinity, assessment: "Should have 7+ calls or disposition" },
  ];
  const avgCallsByAge = ageBuckets.map(b => {
    const bucket = rows.filter(r => r.daysOld >= b.min && r.daysOld <= b.max);
    const avg = bucket.length > 0 ? bucket.reduce((s, r) => s + r.calls, 0) / bucket.length : 0;
    return { bucket: b.bucket, count: bucket.length, avgCalls: avg, assessment: b.assessment };
  });

  return {
    total, connected: connected.length, leadStageCount,
    sevenPlusCount: sevenPlus.length,
    statusSummary, stageSummary, actionQueues, connectedStatus,
    rates, urgentLeads, callDist, avgCallsByAge,
  };
}

type Analysis = NonNullable<ReturnType<typeof analyze>>;

/* ─── Colours ────────────────────────────────────────────────── */
const STAGE_COLORS: Record<string, string> = {
  Lead: "#38bdf8", Dead: "#f87171", Inactive: "#fb923c",
  Underwriting: "#a78bfa", "Level - DS Client": "#34d399",
};
const stageColor = (s: string) => STAGE_COLORS[s] ?? "#94a3b8";

/* ─── Sub-components ─────────────────────────────────────────── */
function KpiCard({ label, value, icon: Icon, color }: { label: string; value: number | string; icon: React.ElementType; color: string }) {
  return (
    <div className={`flex-1 min-w-0 bg-[#0a1628] border border-white/8 rounded-2xl px-5 py-4 flex items-center gap-4`}>
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0`} style={{ background: `${color}22` }}>
        <Icon className="w-5 h-5" style={{ color }} />
      </div>
      <div>
        <div className="text-2xl font-black text-white">{value}</div>
        <div className="text-[11px] text-white/40 font-semibold uppercase tracking-widest mt-0.5">{label}</div>
      </div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-bold text-white/30 uppercase tracking-widest mb-3">{children}</div>;
}

function Pct({ v }: { v: number }) {
  return <span>{v.toFixed(1)}%</span>;
}

/* ─── Upload Phase ───────────────────────────────────────────── */
function UploadPhase({ onResult }: { onResult: (r: ParseResult) => void }) {
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    setError(""); setLoading(true);
    try {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = "";
      const CHUNK = 8192;
      for (let i = 0; i < bytes.length; i += CHUNK) {
        binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
      }
      const b64 = btoa(binary);
      const result = await apiPost("/campaigns/analyze", { file: b64 }) as ParseResult;
      onResult(result);
    } catch (err: unknown) {
      const msg = err && typeof err === "object" && "message" in err ? String((err as { message: unknown }).message) : "Failed to parse file.";
      setError(msg);
    } finally { setLoading(false); }
  }, [onResult]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const onFile = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  }, [processFile]);

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-6">
      <div className="text-center">
        <div className="text-2xl font-black text-white mb-1">Campaign Analysis</div>
        <div className="text-white/40 text-sm">Upload your LeapTheory / CRM export sheet to generate the full status report</div>
      </div>

      <div
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`w-full max-w-lg border-2 border-dashed rounded-2xl p-12 flex flex-col items-center gap-4 cursor-pointer transition-all
          ${dragging ? "border-sky-500 bg-sky-500/10" : "border-white/15 hover:border-white/30 bg-white/3"}`}
      >
        <input ref={inputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onFile} />
        {loading ? (
          <div className="flex flex-col items-center gap-3">
            <div className="w-10 h-10 border-2 border-sky-500/30 border-t-sky-500 rounded-full animate-spin" />
            <span className="text-white/50 text-sm">Analyzing…</span>
          </div>
        ) : (
          <>
            <div className="w-16 h-16 rounded-2xl bg-sky-500/15 flex items-center justify-center">
              <FileSpreadsheet className="w-8 h-8 text-sky-400" />
            </div>
            <div className="text-center">
              <div className="text-white font-semibold">Drop your Excel file here</div>
              <div className="text-white/40 text-sm mt-1">or click to browse — .xlsx / .xls</div>
            </div>
            <div className="text-[11px] text-white/25 text-center max-w-xs">
              Needs at minimum a <span className="text-white/50">Status</span> column. Automatically detects Stage, Agent, Created date, Days Old, # Calls, Inactive Days, Phone.
            </div>
          </>
        )}
      </div>

      {error && (
        <div className="w-full max-w-lg bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-red-400 text-sm flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}

/* ─── Dashboard ──────────────────────────────────────────────── */
function Dashboard({ data, agents, onReset }: { data: ParseResult; agents: string[]; onReset: () => void }) {
  const [selectedAgent, setSelectedAgent] = useState("All");

  const filteredRows = useMemo(() =>
    selectedAgent === "All" ? data.rows : data.rows.filter(r => r.agent === selectedAgent),
    [data.rows, selectedAgent]);

  const a = useMemo(() => analyze(filteredRows), [filteredRows]);

  if (!a) return null;

  function downloadActionQueueCSV() {
    // Determine which queue(s) each lead belongs to
    const queuedRows: Array<CampaignRow & { queues: string }> = [];
    for (const r of filteredRows) {
      const tags: string[] = [];
      if (isCallback(r.status))      tags.push("Requested Callback");
      if (r.inactiveDays >= 7)       tags.push("7+ Inactive Days");
      if (!r.phone.trim())           tags.push("Missing Phone");
      if (isBadPhone(r.status))      tags.push("Bad Phone Number");
      if (isDoNotCall(r.status))     tags.push("Do Not Call");
      if (tags.length > 0) queuedRows.push({ ...r, queues: tags.join(" | ") });
    }
    if (queuedRows.length === 0) return;

    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csvDownload = (headers: string[], rowArrays: (string | number)[][], filename: string) => {
      const lines = [headers.join(","), ...rowArrays.map(cols => cols.map(escape).join(","))];
      const blob  = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
      const url   = URL.createObjectURL(blob);
      const link  = document.createElement("a");
      link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
    };

    csvDownload(
      ["Action Queue(s)", "Name", "Phone", "Status", "Stage", "Agent", "Days Old", "Calls", "Inactive Days", "Created"],
      queuedRows.map(r => [r.queues, r.name, r.phone, r.status, r.stage, r.agent, r.daysOld, r.calls, r.inactiveDays, r.created]),
      "action-queue-leads.csv"
    );
  }

  function downloadUrgentLeadsCSV() {
    if (a.urgentLeads.length === 0) return;
    const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const lines  = [
      ["Priority", "Full Name", "Agent", "Status", "Stage", "Days Old", "# Calls", "Inactive Days", "Created"].join(","),
      ...a.urgentLeads.map(r =>
        [r.priority, r.name, r.agent, r.status, r.stage, r.daysOld, r.calls, r.inactiveDays, r.created].map(escape).join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "urgent-leads.csv"; link.click(); URL.revokeObjectURL(url);
  }

  const radarData = [
    { metric: "Reach",      value: a.rates.reachRate * 100 },
    { metric: "Connected",  value: a.rates.connectedRate * 100 },
    { metric: "Outcome",    value: a.rates.connectedOutcomeRate * 100 },
    { metric: "Conversion", value: a.rates.positiveConvRate * 100 },
    { metric: "Callbacks",  value: a.rates.callbackRate * 100 },
  ];

  const connBarData = a.connectedStatus.map(s => ({ name: s.status, value: s.count }));
  const allStatusData = a.statusSummary.map(s => ({ name: s.status, value: s.count }));

  return (
    <div id="campaign-print-root" className="flex flex-col gap-6 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="text-xl font-black text-white">Campaign Analysis</div>
          <div className="text-white/40 text-xs mt-0.5">
            Detected columns: {data.columns.slice(0, 8).join(", ")}{data.columns.length > 8 ? ` +${data.columns.length - 8} more` : ""}
          </div>
        </div>
        <div className="flex items-center gap-3 no-print">
          {/* Agent filter */}
          {agents.length > 0 && (
            <div className="flex items-center gap-2 bg-[#0a1628] border border-white/10 rounded-xl px-3 py-2">
              <Filter className="w-3.5 h-3.5 text-white/30" />
              <select
                value={selectedAgent}
                onChange={e => setSelectedAgent(e.target.value)}
                className="bg-transparent text-white text-sm font-semibold outline-none cursor-pointer"
              >
                <option value="All">All Agents</option>
                {agents.map(a => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          )}
          <button
            onClick={() => window.print()}
            className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition"
          >
            <Printer className="w-3.5 h-3.5" /> Save as PDF
          </button>
          <button onClick={onReset} className="text-xs text-white/30 hover:text-white/60 transition px-3 py-2 rounded-xl border border-white/10">
            Upload new file
          </button>
        </div>
        {/* Print-only agent label */}
        {selectedAgent !== "All" && (
          <div className="hidden print:block text-sm text-white/60 mt-1">Agent: <span className="font-bold text-white">{selectedAgent}</span></div>
        )}
      </div>

      {/* Disclaimer */}
      <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3 text-amber-400/80 text-xs leading-relaxed">
        <span className="font-bold">Analysis notes: </span>
        {a.connected} connected leads (excludes Attempting Contact, BadPhoneNumber, NON-ENGLISH). {a.statusSummary.find(s => isAttempting(s.status))?.count ?? 0} leads still in Attempting Contact, so status mix is heavily weighted toward non-contact activity.
      </div>

      {/* KPI row */}
      <div className="flex gap-3 flex-wrap print-avoid-break">
        <KpiCard label="Total Leads"     value={a.total}            icon={Users}      color="#38bdf8" />
        <KpiCard label="Lead Stage"      value={a.leadStageCount}   icon={TrendingUp}  color="#34d399" />
        <KpiCard label="Connected People"value={a.connected}         icon={PhoneCall}   color="#a78bfa" />
        <KpiCard label="7+ Inactive Days"value={a.sevenPlusCount}   icon={Clock}       color="#f87171" />
      </div>

      {/* Status + Stage tables */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print-avoid-break">
        {/* Status summary */}
        <div className="lg:col-span-2 bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Core Status Summary</SectionTitle>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-white/30 text-left border-b border-white/6">
                  <th className="pb-2 pr-4 font-semibold">Status</th>
                  <th className="pb-2 pr-4 font-semibold text-right">Count</th>
                  <th className="pb-2 pr-4 font-semibold text-right">% Leads</th>
                  <th className="pb-2 pr-4 font-semibold text-right">Avg Inactive</th>
                  <th className="pb-2 font-semibold text-right">7+ Inactive</th>
                </tr>
              </thead>
              <tbody>
                {a.statusSummary.map(s => (
                  <tr key={s.status} className="border-b border-white/4 hover:bg-white/3">
                    <td className="py-1.5 pr-4 text-white/80 font-medium">{s.status}</td>
                    <td className="py-1.5 pr-4 text-right text-white font-bold">{s.count}</td>
                    <td className="py-1.5 pr-4 text-right text-white/50"><Pct v={s.pct} /></td>
                    <td className="py-1.5 pr-4 text-right text-white/50">{s.avgInactive.toFixed(1)}</td>
                    <td className="py-1.5 text-right text-white/50">{s.sevenPlus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Stage summary */}
        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Lead Stage</SectionTitle>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-white/30 text-left border-b border-white/6">
                  <th className="pb-2 pr-4 font-semibold">Stage</th>
                  <th className="pb-2 pr-4 font-semibold text-right">Count</th>
                  <th className="pb-2 font-semibold text-right">% Leads</th>
                </tr>
              </thead>
              <tbody>
                {a.stageSummary.map(s => (
                  <tr key={s.stage} className="border-b border-white/4">
                    <td className="py-1.5 pr-4 font-medium" style={{ color: stageColor(s.stage) }}>{s.stage || "—"}</td>
                    <td className="py-1.5 pr-4 text-right text-white font-bold">{s.count}</td>
                    <td className="py-1.5 text-right text-white/50"><Pct v={s.pct} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Mini bar chart */}
          <div className="mt-4 h-36">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.stageSummary} margin={{ top: 4, right: 0, bottom: 20, left: 0 }}>
                <XAxis dataKey="stage" tick={{ fill: "#ffffff55", fontSize: 9 }} angle={-20} textAnchor="end" interval={0} />
                <YAxis hide />
                <Tooltip contentStyle={{ background: "#0f1f38", border: "1px solid #ffffff15", borderRadius: 8, fontSize: 11 }} cursor={{ fill: "#ffffff08" }} />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {a.stageSummary.map(s => <Cell key={s.stage} fill={stageColor(s.stage)} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Action Queues */}
      <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5 print-avoid-break">
        <div className="flex items-center justify-between mb-4">
          <div className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Action Queues</div>
          <button
            onClick={downloadActionQueueCSV}
            className="no-print flex items-center gap-1.5 px-3 py-1.5 bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/25 rounded-lg text-xs font-bold text-sky-300 transition"
          >
            <Download className="w-3 h-3" /> Export CSV
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {a.actionQueues.map(q => (
            <div key={q.queue} className="bg-[#0f1f38] rounded-xl p-4 flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white/70">{q.queue}</span>
                <span className={`text-lg font-black ${q.count > 0 ? "text-amber-400" : "text-white/20"}`}>{q.count}</span>
              </div>
              <div className="text-[10px] text-white/35">{q.why}</div>
              {q.count > 0 && <div className="text-[10px] text-sky-400 font-semibold mt-1">→ {q.action}</div>}
            </div>
          ))}
        </div>
      </div>

      {/* Connected People Status + chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-avoid-break">
        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Connected People Status</SectionTitle>
          <div className="text-[10px] text-white/25 mb-3">Excludes Attempting Contact, BadPhoneNumber, NON-ENGLISH</div>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-white/30 text-left border-b border-white/6">
                <th className="pb-2 pr-3 font-semibold">Status</th>
                <th className="pb-2 pr-3 font-semibold text-right">Count</th>
                <th className="pb-2 pr-3 font-semibold text-right">% Connected</th>
                <th className="pb-2 font-semibold text-right">% All</th>
              </tr>
            </thead>
            <tbody>
              {a.connectedStatus.map(s => (
                <tr key={s.status} className="border-b border-white/4">
                  <td className="py-1.5 pr-3 text-white/80 font-medium">{s.status}</td>
                  <td className="py-1.5 pr-3 text-right text-white font-bold">{s.count}</td>
                  <td className="py-1.5 pr-3 text-right text-white/50"><Pct v={s.pctConnected} /></td>
                  <td className="py-1.5 text-right text-white/50"><Pct v={s.pctAll} /></td>
                </tr>
              ))}
              <tr className="border-t border-white/10">
                <td className="py-2 pr-3 text-white font-bold">Connected Total</td>
                <td className="py-2 pr-3 text-right text-white font-bold">{a.connected}</td>
                <td className="py-2 pr-3 text-right text-white font-bold">100.0%</td>
                <td className="py-2 text-right text-white/50"><Pct v={(a.connected / a.total) * 100} /></td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Connected People by Status — horizontal bar */}
        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Connected People by Status</SectionTitle>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={connBarData} margin={{ top: 0, right: 20, bottom: 0, left: 140 }}>
                <XAxis type="number" tick={{ fill: "#ffffff40", fontSize: 10 }} />
                <YAxis type="category" dataKey="name" tick={{ fill: "#ffffff70", fontSize: 10 }} width={140} />
                <Tooltip contentStyle={{ background: "#0f1f38", border: "1px solid #ffffff15", borderRadius: 8, fontSize: 11 }} cursor={{ fill: "#ffffff08" }} />
                <Bar dataKey="value" fill="#a78bfa" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* All Leads by Status — full horizontal bar */}
      <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5 print-avoid-break">
        <SectionTitle>All Leads by Status</SectionTitle>
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={allStatusData} margin={{ top: 0, right: 30, bottom: 0, left: 210 }}>
              <XAxis type="number" tick={{ fill: "#ffffff40", fontSize: 10 }} />
              <YAxis type="category" dataKey="name" tick={{ fill: "#ffffff70", fontSize: 10 }} width={210} />
              <Tooltip contentStyle={{ background: "#0f1f38", border: "1px solid #ffffff15", borderRadius: 8, fontSize: 11 }} cursor={{ fill: "#ffffff08" }} />
              <Bar dataKey="value" fill="#38bdf8" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Team Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-avoid-break">
        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Team Performance Summary</SectionTitle>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-white/30 text-left border-b border-white/6">
                <th className="pb-2 pr-3 font-semibold">Metric</th>
                <th className="pb-2 pr-3 font-semibold text-right">Value</th>
                <th className="pb-2 font-semibold">What it means</th>
              </tr>
            </thead>
            <tbody>
              {[
                { label: "Reach Rate",                   val: a.rates.reachRate,            desc: "Share of leads no longer in initial outreach" },
                { label: "Connected Rate",               val: a.rates.connectedRate,         desc: "Leads with meaningful dispositions" },
                { label: "Connected Outcome Rate",       val: a.rates.connectedOutcomeRate,  desc: "Among reached leads, share connected" },
                { label: "Positive Conversion Rate",     val: a.rates.positiveConvRate,      desc: "QC Cleared, Resubmit, Underwriting, DS Client" },
                { label: "Callback Opportunity Rate",    val: a.rates.callbackRate,          desc: "Leads who asked for follow-up" },
                { label: "Disqualified / Not Interested",val: a.rates.disqualRate,           desc: "DNQ + Not Interested + Do Not Call" },
                { label: "Bad Data Rate",                val: a.rates.badDataRate,           desc: "Missing phone, BadPhoneNumber, NON-ENGLISH" },
                { label: "Stale Lead Rate",              val: a.rates.staleLeadRate,         desc: "7+ inactive days / Total Leads" },
              ].map(row => (
                <tr key={row.label} className="border-b border-white/4 hover:bg-white/2">
                  <td className="py-2 pr-3 text-white/80 font-semibold">{row.label}</td>
                  <td className="py-2 pr-3 text-right font-black" style={{ color: row.val > 0.5 ? "#34d399" : row.val > 0.15 ? "#f59e0b" : "#94a3b8" }}>
                    <Pct v={row.val * 100} />
                  </td>
                  <td className="py-2 text-white/35">{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Radar chart */}
        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5 flex flex-col">
          <SectionTitle>Team Performance Rates</SectionTitle>
          <div className="flex-1 min-h-0 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} margin={{ top: 10, right: 30, bottom: 10, left: 30 }}>
                <PolarGrid stroke="#ffffff12" />
                <PolarAngleAxis dataKey="metric" tick={{ fill: "#ffffff60", fontSize: 11 }} />
                <Radar dataKey="value" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.15} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Call Activity Alert */}
      {a.urgentLeads.length > 0 && (
        <div className="bg-[#0a1628] border border-amber-500/20 rounded-2xl p-5 print-avoid-break">
          <div className="flex items-center justify-between mb-1">
            <div className="text-[10px] font-bold text-white/30 uppercase tracking-widest">Call Activity Alert — Leads Needing Urgent Follow-Up</div>
            <button
              onClick={downloadUrgentLeadsCSV}
              className="no-print flex items-center gap-1.5 px-3 py-1.5 bg-sky-600/20 hover:bg-sky-600/35 border border-sky-500/25 rounded-lg text-xs font-bold text-sky-300 transition"
            >
              <Download className="w-3 h-3" /> Export CSV
            </button>
          </div>
          <div className="text-[10px] text-white/30 mb-3">3+ days old with ≤2 calls — these are going cold</div>
          <div className="flex gap-6 mb-4 flex-wrap">
            <div>
              <div className="text-lg font-black text-white">{a.urgentLeads.length}</div>
              <div className="text-[10px] text-white/30 uppercase tracking-widest">Needs Action</div>
            </div>
            <div>
              <div className="text-lg font-black text-amber-400"><Pct v={(a.urgentLeads.length / a.total) * 100} /></div>
              <div className="text-[10px] text-white/30 uppercase tracking-widest">% of Total</div>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs min-w-[700px]">
              <thead>
                <tr className="text-white/30 text-left border-b border-white/6">
                  <th className="pb-2 pr-3 font-semibold">Full Name</th>
                  <th className="pb-2 pr-3 font-semibold">Created</th>
                  <th className="pb-2 pr-3 font-semibold text-right">Days Old</th>
                  <th className="pb-2 pr-3 font-semibold text-right"># Calls</th>
                  <th className="pb-2 pr-3 font-semibold">Stage</th>
                  <th className="pb-2 pr-3 font-semibold">Status</th>
                  <th className="pb-2 pr-3 font-semibold text-right">Inactive Days</th>
                  <th className="pb-2 pr-3 font-semibold">Assigned To</th>
                  <th className="pb-2 font-semibold">Priority</th>
                </tr>
              </thead>
              <tbody>
                {a.urgentLeads.map((r, i) => (
                  <tr key={i} className="border-b border-white/4">
                    <td className="py-1.5 pr-3 text-white/80 font-medium">{r.name || "—"}</td>
                    <td className="py-1.5 pr-3 text-white/40">{r.created || "—"}</td>
                    <td className="py-1.5 pr-3 text-right text-white">{r.daysOld}</td>
                    <td className="py-1.5 pr-3 text-right text-white">{r.calls}</td>
                    <td className="py-1.5 pr-3" style={{ color: stageColor(r.stage) }}>{r.stage || "—"}</td>
                    <td className="py-1.5 pr-3 text-white/60">{r.status}</td>
                    <td className="py-1.5 pr-3 text-right text-white/50">{r.inactiveDays} days</td>
                    <td className="py-1.5 pr-3 text-white/60">{r.agent || "—"}</td>
                    <td className="py-1.5">
                      <span className={`font-bold px-2 py-0.5 rounded text-[10px] ${r.priority === "HIGH" ? "bg-red-500/20 text-red-400" : "bg-amber-500/20 text-amber-400"}`}>
                        {r.priority}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Call Distribution + Avg by Age */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-avoid-break">
        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Call Activity Distribution</SectionTitle>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-white/30 text-left border-b border-white/6">
                <th className="pb-2 pr-3 font-semibold"># of Calls</th>
                <th className="pb-2 pr-3 font-semibold text-right">Count</th>
                <th className="pb-2 pr-3 font-semibold text-right">% of Total</th>
                <th className="pb-2 font-semibold">Action Needed</th>
              </tr>
            </thead>
            <tbody>
              {a.callDist.map(row => (
                <tr key={row.bucket} className="border-b border-white/4">
                  <td className="py-1.5 pr-3 text-white/70 font-semibold">{row.bucket}</td>
                  <td className="py-1.5 pr-3 text-right text-white font-bold">{row.count}</td>
                  <td className="py-1.5 pr-3 text-right text-white/50"><Pct v={row.pct} /></td>
                  <td className="py-1.5 text-white/40">{row.action}</td>
                </tr>
              ))}
              <tr className="border-t border-white/10">
                <td className="py-2 pr-3 text-white font-bold">Total</td>
                <td className="py-2 pr-3 text-right text-white font-bold">{a.total}</td>
                <td className="py-2 pr-3 text-right text-white font-bold">100.0%</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>

        <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-5">
          <SectionTitle>Average Calls by Lead Age</SectionTitle>
          <table className="w-full text-xs">
            <thead>
              <tr className="text-white/30 text-left border-b border-white/6">
                <th className="pb-2 pr-3 font-semibold">Lead Age</th>
                <th className="pb-2 pr-3 font-semibold text-right">Count</th>
                <th className="pb-2 pr-3 font-semibold text-right">Avg Calls</th>
                <th className="pb-2 font-semibold">Assessment</th>
              </tr>
            </thead>
            <tbody>
              {a.avgCallsByAge.map(row => (
                <tr key={row.bucket} className="border-b border-white/4">
                  <td className="py-1.5 pr-3 text-white/70 font-semibold">{row.bucket}</td>
                  <td className="py-1.5 pr-3 text-right text-white font-bold">{row.count}</td>
                  <td className="py-1.5 pr-3 text-right text-white font-bold">{row.avgCalls.toFixed(1)}</td>
                  <td className="py-1.5 text-white/40">{row.assessment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ─── Page ───────────────────────────────────────────────────── */
export default function CampaignAnalysis() {
  const [result, setResult] = useState<ParseResult | null>(null);

  return (
    <div className="max-w-7xl mx-auto px-4 py-6">
      {!result
        ? <UploadPhase onResult={setResult} />
        : <Dashboard data={result} agents={result.agents} onReset={() => setResult(null)} />
      }
    </div>
  );
}
