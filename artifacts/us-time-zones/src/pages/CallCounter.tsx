import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { useLocation } from "wouter";
import {
  Phone, Plus, Clock, Target, Trash2, TrendingUp,
  LogIn, UserPlus, LogOut, History, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  DollarSign, Trophy, CheckCircle, XCircle, AlertCircle, ListChecks, Settings, X,
  Award, Pencil, Shield, Calendar, MessageSquare, Flame, FileText, BarChart3, Megaphone,
  Loader2, RefreshCw,
} from "lucide-react";

/* ─── Constants ─────────────────────────────────────────────── */
const TARGET_SECONDS = 9000;   // 2h 30m
const TARGET_CALLS   = 100;
const SESSION_KEY    = "counter-session-v1";

/* ─── Types ─────────────────────────────────────────────────── */
type Plan = "RMS" | "Kuber" | "Kuber New" | "Both" | "QA";
interface Session { id: string; username: string; plan: Plan; token?: string; }
interface TalkEntry { id: string; seconds: number; loggedAt: string; }
interface TodayStats { callCount: number; talkSeconds: number; }
interface DayRecord  { date: string; callCount: number; talkSeconds: number; }
interface Enrollment {
  id: string; userId: string; enrolledAmountCents: number; month: string; enrolledAt: string;
  planAssigned: "RMS" | "Kuber"; notes?: string | null;
}
interface RmsBonus {
  enrolledDollarBonus: number; perDealBonus: number; dealCountBonus: number;
  pushBonus: number; total: number; eligible: boolean; monthlyMet: boolean;
}
interface KuberBonus {
  conversionRate: number; perEnrollmentRate: number; conversionBonus: number;
  volumeBonus: number; acceleratorBonus: number; pushBonus: number;
  total: number; eligible: boolean; monthlyMet: boolean;
}
interface KuberNewBonus {
  enrollmentBonus: number; productionBonus: number;
  dealsChampionBonus: number; debtChampionBonus: number; championBonus: number;
  total: number; eligible: boolean; monthlyMet: boolean; todayActivityMet: boolean;
  qualifiedFundedEnrollments: number; enrolledDebtCents: number;
}
interface EnrollmentSummary {
  enrollments: Enrollment[];
  totalDebtCents: number;
  dealCount: number;
  rmsDealCount: number;
  kuberDealCount: number;
  final5DayCount: number;
  leadsAssigned: number;
  plan: Plan;
  rmsBonus: RmsBonus | null;
  kuberBonus: KuberBonus | null;
  kuberNewBonus: KuberNewBonus | null;
  bonus: RmsBonus | KuberBonus | KuberNewBonus;
}

interface CompetitionAward {
  id: string; competitionId: string; userId: string; username: string;
  month: string; prizeCents: number; notes: string; awardedAt: string;
}
interface Competition {
  id: string; name: string; description: string; prizeCents: number;
  month: string | null; isActive: boolean; createdAt: string;
  criteriaType: string; criteriaValue: number;
  awards: CompetitionAward[];
}

const CRITERIA_LABELS: Record<string, string> = {
  manual:              "Open — admin picks winners",
  // Minimum threshold — must meet or exceed to be eligible
  min_calls_today:     "Min. {n} calls today",
  min_calls_month:     "Min. {n} calls this month",
  min_deals:           "Min. {n} total deals this month",
  min_rms_deals:       "Min. {n} RMS deals this month",
  min_kuber_deals:     "Min. {n} Kuber deals this month",
  min_debt_dollars:    "Min. ${n} enrolled debt this month",
  min_conversion:      "Min. {n}% Kuber conversion rate",
  // Maximum — winner is whoever has the most (no threshold)
  max_calls_today:     "Most calls today wins",
  max_calls_month:     "Most calls this month wins",
  max_deals:           "Most total deals wins",
  max_rms_deals:       "Most RMS deals wins",
  max_kuber_deals:     "Most Kuber deals wins",
  max_debt_dollars:    "Highest enrolled debt wins",
  max_conversion:      "Highest conversion rate wins",
  // Top N — only the top N ranked reps are eligible
  top_n_calls_today:   "Top {n} reps by calls today",
  top_n_calls_month:   "Top {n} reps by calls this month",
  top_n_deals:         "Top {n} reps by total deals",
  top_n_debt:          "Top {n} reps by enrolled debt",
};

const MAX_TYPES = new Set([
  "max_calls_today","max_calls_month","max_deals",
  "max_rms_deals","max_kuber_deals","max_debt_dollars","max_conversion",
]);
const TOP_N_TYPES = new Set([
  "top_n_calls_today","top_n_calls_month","top_n_deals","top_n_debt",
]);
const NEEDS_VALUE = (t: string) => !MAX_TYPES.has(t) && t !== "manual";

function criteriaLabel(type: string, value: number): string | null {
  if (type === "manual") return null;
  const tpl = CRITERIA_LABELS[type] ?? type;
  return tpl.replace("{n}", String(value));
}

interface LeaderboardUser {
  userId: string; username: string; plan: string;
  todayCallCount: number; monthDealCount: number;
  rmsDealCount: number; kuberDealCount: number;
  monthEnrolledDebtCents: number;
  kuberBonus: { conversionRate?: number } | null;
}

function getUserStat(u: LeaderboardUser, criteriaType: string): number {
  switch (criteriaType) {
    case "min_calls_today": case "max_calls_today": case "top_n_calls_today": return u.todayCallCount;
    case "min_deals":       case "max_deals":       case "top_n_deals":       return u.monthDealCount;
    case "min_rms_deals":   case "max_rms_deals":                             return u.rmsDealCount;
    case "min_kuber_deals": case "max_kuber_deals":                           return u.kuberDealCount;
    case "min_debt_dollars":case "max_debt_dollars":case "top_n_debt":        return u.monthEnrolledDebtCents / 100;
    case "min_conversion":  case "max_conversion":                            return u.kuberBonus?.conversionRate ?? 0;
    default: return 0;
  }
}

function getStatSuffix(criteriaType: string): string {
  switch (criteriaType) {
    case "min_calls_today": case "max_calls_today": case "top_n_calls_today": return "calls today";
    case "min_calls_month": case "max_calls_month": case "top_n_calls_month": return "calls/mo";
    case "min_deals":       case "max_deals":       case "top_n_deals":       return "deals";
    case "min_rms_deals":   case "max_rms_deals":                             return "RMS deals";
    case "min_kuber_deals": case "max_kuber_deals":                           return "Kuber deals";
    case "min_debt_dollars":case "max_debt_dollars":case "top_n_debt":        return "$ debt";
    case "min_conversion":  case "max_conversion":                            return "% CVR";
    default: return "";
  }
}

function isEligible(u: LeaderboardUser, criteriaType: string, criteriaValue: number, users: LeaderboardUser[]): boolean | null {
  if (criteriaType === "manual") return null;
  const stat = getUserStat(u, criteriaType);
  if (MAX_TYPES.has(criteriaType)) {
    const max = Math.max(...users.map((x) => getUserStat(x, criteriaType)));
    return stat === max;
  }
  if (TOP_N_TYPES.has(criteriaType)) {
    const sorted = [...users].sort((a, b) => getUserStat(b, criteriaType) - getUserStat(a, criteriaType));
    const rank = sorted.findIndex((x) => x.userId === u.userId);
    return rank !== -1 && rank < criteriaValue;
  }
  // min_ types
  if (criteriaType === "min_debt_dollars") return stat >= criteriaValue;
  return stat >= criteriaValue;
}

/* ─── API helpers ────────────────────────────────────────────── */
class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "ApiError";
  }
}

function getToken(): string | null {
  try {
    const s = JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { token?: string };
    return s?.token ?? null;
  } catch { return null; }
}
function authHeader(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function apiPost(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new ApiError(r.status, data.error ?? "Request failed");
  return data;
}
async function apiPut(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new ApiError(r.status, data.error ?? "Request failed");
  return data;
}
async function apiGet(path: string) {
  const r = await fetch(`/api${path}`, { headers: authHeader() });
  const data = await r.json();
  if (!r.ok) throw new ApiError(r.status, data.error ?? "Request failed");
  return data;
}
async function apiDelete(path: string) {
  await fetch(`/api${path}`, { method: "DELETE", headers: authHeader() });
}
async function apiPatch(path: string, body: object) {
  const r = await fetch(`/api${path}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeader() },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new ApiError(r.status, data.error ?? "Request failed");
  return data;
}
async function apiAdminPost(path: string, body: object, secret: string) {
  const r = await fetch(`/api${path}`, {
    method: "POST", headers: { "Content-Type": "application/json", "X-Admin-Secret": secret },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}
async function apiAdminPatch(path: string, body: object, secret: string) {
  const r = await fetch(`/api${path}`, {
    method: "PATCH", headers: { "Content-Type": "application/json", "X-Admin-Secret": secret },
    body: JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error ?? "Request failed");
  return data;
}
async function apiAdminDelete(path: string, secret: string) {
  const r = await fetch(`/api${path}`, { method: "DELETE", headers: { "X-Admin-Secret": secret } });
  if (!r.ok) { const data = await r.json(); throw new Error(data.error ?? "Request failed"); }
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
function fmtEgp(usd: number, rate: number) {
  return "E£" + Math.round(usd * rate).toLocaleString("en-US");
}
function currentMonth() { return new Date().toLocaleDateString("en-CA").slice(0, 7); }
function formatMonthLabel(m: string) {
  return new Date(m + "-15").toLocaleDateString("en-US", { month: "long", year: "numeric" });
}
function prevMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, "0")}`;
}
function nextMonth(m: string) {
  const [y, mo] = m.split("-").map(Number);
  return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
}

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
function BonusPlanSection({ label, color, eligible, monthlyMet, rows, total, egpRate, children }: {
  label: string; color: string; eligible: boolean; monthlyMet: boolean;
  rows: { label: string; amount: number }[]; total: number; egpRate: number | null; children?: React.ReactNode;
}) {
  return (
    <div className={`rounded-xl border p-4 flex flex-col gap-3 ${eligible ? "bg-[#0a1f0a] border-green-500/25" : "bg-[#070e1a] border-white/5"}`}>
      <div className="flex items-center justify-between">
        <span className={`text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full ${color}`}>{label}</span>
        <div className={`flex items-center gap-1 text-xs font-bold ${eligible ? "text-green-400" : "text-white/30"}`}>
          {eligible ? <CheckCircle className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
          {eligible ? "Eligible" : "Not eligible"}
        </div>
      </div>
      {/* Monthly gate */}
      <div className={`flex flex-wrap gap-3 rounded-lg px-3 py-2 border text-xs ${monthlyMet ? "bg-green-900/15 border-green-500/20" : "bg-white/4 border-white/6"}`}>
        <span className={`text-[10px] font-bold uppercase tracking-wider w-full ${monthlyMet ? "text-green-400/60" : "text-white/25"}`}>Monthly requirements</span>
        {children}
      </div>
      {/* Line items */}
      {rows.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          {rows.map((row) => (
            <div key={row.label} className="flex items-center justify-between text-xs">
              <span className="text-white/45">{row.label}</span>
              <span className="text-white font-bold">${row.amount}</span>
            </div>
          ))}
          <div className="border-t border-white/8 pt-2 flex items-center justify-between">
            <span className="text-sm font-bold text-white">Subtotal</span>
            <div className="flex flex-col items-end gap-0.5">
              <span className="text-xl font-extrabold text-yellow-400">${total.toLocaleString()}</span>
              {egpRate && <span className="text-xs text-white/35 tabular-nums">≈ {fmtEgp(total, egpRate)}</span>}
            </div>
          </div>
        </div>
      ) : (
        <div className="text-white/25 text-xs">Log enrollments to see your breakdown.</div>
      )}
    </div>
  );
}

function BonusCard({ summary, competitionBonusCents = 0, egpRate = null, egpUpdated = "" }: {
  summary: EnrollmentSummary; competitionBonusCents?: number; egpRate?: number | null; egpUpdated?: string;
}) {
  const { dealCount, rmsDealCount, kuberDealCount, totalDebtCents, final5DayCount, leadsAssigned, plan, rmsBonus, kuberBonus, kuberNewBonus } = summary;
  const rmsCount   = plan === "Both" ? rmsDealCount   : dealCount;
  const kuberCount = plan === "Both" ? kuberDealCount : dealCount;
  const baseBonusTotal = (rmsBonus?.total ?? 0) + (kuberBonus?.total ?? 0) + (kuberNewBonus?.total ?? 0);
  const competitionBonus = competitionBonusCents / 100;
  const grandTotal = baseBonusTotal + competitionBonus;
  const anyEligible = rmsBonus?.eligible || kuberBonus?.eligible || kuberNewBonus?.eligible;

  const rmsRows = rmsBonus ? [
    { label: `Per-deal ($35 × ${rmsCount})`, amount: rmsBonus.perDealBonus },
    { label: `Enrolled debt (${fmtMoney(totalDebtCents)} ÷ $25k × $50)`, amount: rmsBonus.enrolledDollarBonus },
    { label: `Deal count bonus (${rmsCount} deals)`, amount: rmsBonus.dealCountBonus },
    { label: `Final 5-day push (${final5DayCount} enrollments)`, amount: rmsBonus.pushBonus },
  ].filter((r) => r.amount > 0) : [];

  const kuberRows = kuberBonus ? [
    { label: `Conversion bonus ($${kuberBonus.perEnrollmentRate} × ${kuberCount})`, amount: kuberBonus.conversionBonus },
    { label: `Volume bonus (${kuberCount} enrollments)`, amount: kuberBonus.volumeBonus },
    { label: `Accelerator (${kuberBonus.conversionRate}% rate)`, amount: kuberBonus.acceleratorBonus },
    { label: `Final 5-day push (${final5DayCount} enrollments)`, amount: kuberBonus.pushBonus },
  ].filter((r) => r.amount > 0) : [];

  const kuberNewRows = kuberNewBonus ? [
    { label: `Qualified funded enrollments ($25 × ${dealCount})`, amount: kuberNewBonus.enrollmentBonus },
    { label: `Monthly production milestone (${fmtMoney(totalDebtCents)} debt)`, amount: kuberNewBonus.productionBonus },
    { label: "Monthly Deals Champion — highest enrollment count", amount: kuberNewBonus.dealsChampionBonus },
    { label: "Monthly Debt Champion — highest enrolled debt", amount: kuberNewBonus.debtChampionBonus },
  ].filter((r) => r.amount > 0) : [];

  return (
    <div className={`rounded-2xl border p-5 flex flex-col gap-4 ${anyEligible ? "bg-[#0a1f0a] border-green-500/30" : "bg-[#0d1b30] border-white/8"}`}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
          <Trophy className="w-3.5 h-3.5 text-yellow-400" /> Estimated Monthly Bonus
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {egpRate ? (
            <div className="flex items-center gap-1.5 bg-emerald-500/8 border border-emerald-500/20 rounded-full px-3 py-1 text-[11px] text-emerald-300/80">
              <span className="font-bold tabular-nums">1 USD = {egpRate.toFixed(2)} EGP</span>
              {egpUpdated && <span className="text-emerald-400/40">· {egpUpdated}</span>}
            </div>
          ) : (
            <span className="text-[11px] text-white/20 italic">fetching rate…</span>
          )}
          <div className={`flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full ${anyEligible ? "bg-green-500/15 text-green-400" : "bg-white/8 text-white/30"}`}>
            {anyEligible ? <CheckCircle className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
            {anyEligible ? "Bonus eligible" : "Not yet eligible"}
          </div>
        </div>
      </div>

      {/* RMS section */}
      {rmsBonus && (
        <BonusPlanSection
          label="RMS Plan" color="bg-sky-500/15 text-sky-300"
          eligible={rmsBonus.eligible} monthlyMet={rmsBonus.monthlyMet}
          rows={rmsRows} total={rmsBonus.total} egpRate={egpRate}
        >
          <span className={`flex items-center gap-1 font-semibold ${totalDebtCents >= 2500000 ? "text-green-400" : "text-white/40"}`}>
            {totalDebtCents >= 2500000 ? <CheckCircle className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
            $25k debt
          </span>
          <span className={`flex items-center gap-1 font-semibold ${dealCount >= 2 ? "text-green-400" : "text-white/40"}`}>
            {dealCount >= 2 ? <CheckCircle className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
            2 deals min
          </span>
        </BonusPlanSection>
      )}

      {/* Kuber section */}
      {kuberBonus && (
        <BonusPlanSection
          label="Kuber Plan" color="bg-violet-500/15 text-violet-300"
          eligible={kuberBonus.eligible} monthlyMet={kuberBonus.monthlyMet}
          rows={kuberRows} total={kuberBonus.total} egpRate={egpRate}
        >
          <span className={`flex items-center gap-1 font-semibold ${kuberBonus.conversionRate >= 10 ? "text-violet-300" : "text-white/35"}`}>
            {kuberBonus.conversionRate >= 10 ? <CheckCircle className="w-3 h-3 text-violet-400" /> : <AlertCircle className="w-3 h-3 text-white/25" />}
            {kuberBonus.conversionRate.toFixed(1)}% conversion
            {kuberBonus.conversionRate >= 10
              ? <span className="text-[10px] text-violet-400/70 font-normal ml-0.5">· rate bonus unlocked</span>
              : <span className="text-[10px] text-white/25 font-normal ml-0.5">· reach 10%+ for rate bonus</span>}
          </span>
          {leadsAssigned === 0 && (
            <span className="text-amber-400/70 text-[10px] w-full">Enter your leads assigned count below to track conversion</span>
          )}
        </BonusPlanSection>
      )}

      {/* Kuber New section */}
      {kuberNewBonus && (
        <BonusPlanSection
          label="Kuber New Plan" color="bg-emerald-500/15 text-emerald-300"
          eligible={kuberNewBonus.eligible} monthlyMet={kuberNewBonus.monthlyMet}
          rows={kuberNewRows} total={kuberNewBonus.total} egpRate={egpRate}
        >
          <span className={`flex items-center gap-1 font-semibold ${dealCount > 0 ? "text-green-400" : "text-white/40"}`}>
            {dealCount > 0 ? <CheckCircle className="w-3 h-3" /> : <AlertCircle className="w-3 h-3" />}
            {dealCount} qualified funded enrollment{dealCount !== 1 ? "s" : ""}
          </span>
          <span className="text-white/35 text-[10px] w-full">
            Subject to first-draft, retention, quality, and compliance verification.
          </span>
        </BonusPlanSection>
      )}

      {/* Competition prizes line */}
      {competitionBonus > 0 && (
        <div className="flex flex-col gap-1.5 bg-yellow-500/5 border border-yellow-500/15 rounded-xl px-4 py-3">
          <div className="text-[10px] font-bold uppercase tracking-widest text-yellow-400/60 flex items-center gap-1.5">
            <Award className="w-3 h-3" /> Competition Prizes
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-white/70">Awarded this month</span>
            <span className="text-lg font-extrabold text-yellow-400">+${competitionBonus.toLocaleString()}</span>
          </div>
        </div>
      )}

      {/* Grand total for Both */}
      {plan === "Both" && (rmsRows.length > 0 || kuberRows.length > 0 || competitionBonus > 0) && (
        <div className="border-t border-white/10 pt-3 flex items-center justify-between">
          <span className="font-bold text-white text-sm">Combined Total</span>
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-2xl font-extrabold text-yellow-400">${grandTotal.toLocaleString()}</span>
            {egpRate && (
              <span className="text-sm font-bold text-emerald-400/80 tabular-nums">≈ {fmtEgp(grandTotal, egpRate)}</span>
            )}
          </div>
        </div>
      )}

      {plan !== "Both" && (rmsRows.length > 0 || kuberRows.length > 0 || kuberNewRows.length > 0 || competitionBonus > 0) && (
        <div className="border-t border-white/8 pt-2 flex items-center justify-between">
          <span className="font-bold text-white">Total Estimated Bonus</span>
          <div className="flex flex-col items-end gap-0.5">
            <span className="text-2xl font-extrabold text-yellow-400">${grandTotal.toLocaleString()}</span>
            {egpRate && (
              <span className="text-sm font-bold text-emerald-400/80 tabular-nums">≈ {fmtEgp(grandTotal, egpRate)}</span>
            )}
          </div>
        </div>
      )}

      {rmsRows.length === 0 && kuberRows.length === 0 && kuberNewRows.length === 0 && competitionBonus === 0 && (
        <div className="text-white/25 text-sm">Log enrollments below to see your bonus breakdown.</div>
      )}

      <p className="text-white/20 text-xs">Subject to backend verification, eligibility review, and compliance standards.</p>
    </div>
  );
}

/* ─── Bonus structure reference card ────────────────────────── */
function TierRow({ left, right, highlight = false }: { left: string; right: string; highlight?: boolean }) {
  return (
    <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-xs ${highlight ? "bg-yellow-500/8 text-yellow-300" : "text-white/55"}`}>
      <span>{left}</span>
      <span className={`font-bold tabular-nums ${highlight ? "text-yellow-300" : "text-white/80"}`}>{right}</span>
    </div>
  );
}
function TierGroup({ title, color, children }: { title: string; color: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className={`text-[9px] font-extrabold uppercase tracking-[0.15em] px-3 mb-1 ${color}`}>{title}</div>
      {children}
    </div>
  );
}

function BonusStructureCard({ plan }: { plan: Plan }) {
  const [open, setOpen] = useState(false);
  const planColor = plan === "Kuber" ? "bg-violet-500/15 text-violet-300"
    : plan === "Kuber New" ? "bg-emerald-500/15 text-emerald-300"
    : plan === "Both" ? "bg-amber-500/15 text-amber-300"
    : "bg-sky-500/15 text-sky-300";

  return (
    <section className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
      <button onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-white/3 transition text-left">
        <div className="flex items-center gap-2">
          <Trophy className="w-3.5 h-3.5 text-yellow-400/60" />
          <span className="text-xs font-bold text-white/40 uppercase tracking-widest">Bonus Structure</span>
          <span className={`text-[9px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full ${planColor}`}>{plan}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-white/25" /> : <ChevronDown className="w-4 h-4 text-white/25" />}
      </button>

      {open && (
        <div className="px-6 pb-6 flex flex-col gap-6 border-t border-white/5 pt-5">

          {/* ── RMS ── */}
          {(plan === "RMS" || plan === "Both") && (
            <div className="flex flex-col gap-3">
              {plan === "Both" && (
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-sky-400/70 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-sky-500 inline-block" /> RMS Plan
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Per Enrollment" color="text-sky-400/60">
                    <TierRow left="Every deal closed" right="$35 / deal" />
                    <TierRow left="Every $25,000 enrolled debt" right="+$50" />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Deal Count Bonus" color="text-sky-400/60">
                    <TierRow left="3 deals" right="$100" />
                    <TierRow left="5 deals" right="$200" />
                    <TierRow left="7 deals" right="$350" />
                    <TierRow left="9+ deals" right="$500" highlight />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 sm:col-span-2 flex flex-col gap-0.5">
                  <TierGroup title="Final 5-Day Push (last 5 days of month)" color="text-sky-400/60">
                    <TierRow left="2+ enrollments in last 5 days" right="$100" />
                    <TierRow left="3+ enrollments in last 5 days" right="$200" highlight />
                  </TierGroup>
                </div>
              </div>
              <div className="bg-white/3 border border-white/5 rounded-xl px-4 py-2.5 text-xs text-white/35">
                <span className="text-white/50 font-semibold">Eligibility requirements:</span> $25,000+ enrolled debt · 2+ deals · 100 daily calls · 2h 30m talk time
              </div>
            </div>
          )}

          {/* ── Kuber ── */}
          {(plan === "Kuber" || plan === "Both") && (
            <div className="flex flex-col gap-3">
              {plan === "Both" && (
                <div className="text-[10px] font-extrabold uppercase tracking-widest text-violet-400/70 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-violet-500 inline-block" /> Kuber Plan
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Per-Enrollment (by conversion rate)" color="text-violet-400/60">
                    <TierRow left="10%–11.9% rate" right="$25 / deal" />
                    <TierRow left="12%–13.9% rate" right="$40 / deal" />
                    <TierRow left="14%–15.9% rate" right="$55 / deal" />
                    <TierRow left="16%+ rate" right="$70 / deal" highlight />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Volume Bonus" color="text-violet-400/60">
                    <TierRow left="5 enrollments" right="$100" />
                    <TierRow left="7 enrollments" right="$150" />
                    <TierRow left="9 enrollments" right="$200" />
                    <TierRow left="11 enrollments" right="$300" />
                    <TierRow left="13 enrollments" right="$450" />
                    <TierRow left="15+ enrollments" right="$600" highlight />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Conversion Accelerator (monthly)" color="text-violet-400/60">
                    <TierRow left="13% conversion rate" right="$100" />
                    <TierRow left="14% conversion rate" right="$200" />
                    <TierRow left="15% conversion rate" right="$300" />
                    <TierRow left="16% conversion rate" right="$500" highlight />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Final 5-Day Push" color="text-violet-400/60">
                    <TierRow left="3+ enrollments in last 5 days" right="$100" />
                    <TierRow left="5+ enrollments in last 5 days" right="$200" highlight />
                  </TierGroup>
                </div>
              </div>
              <div className="bg-white/3 border border-white/5 rounded-xl px-4 py-2.5 text-xs text-white/35">
                <span className="text-white/50 font-semibold">Eligibility requirements:</span> At least 1 enrollment · 100 daily calls · 2h 30m talk time
                <span className="block mt-1 text-violet-400/50">10%+ conversion rate unlocks additional per-enrollment &amp; accelerator bonuses</span>
              </div>
            </div>
          )}

          {/* ── Kuber New ── */}
          {plan === "Kuber New" && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Qualified Funded Enrollments" color="text-emerald-400/60">
                    <TierRow left="Every qualified funded enrollment" right="$25 / enrollment" highlight />
                    <TierRow left="Maximum" right="No cap" />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 flex flex-col gap-0.5">
                  <TierGroup title="Monthly Production Bonus" color="text-emerald-400/60">
                    <TierRow left="$50,000 debt" right="$25" />
                    <TierRow left="$75,000 debt" right="$50" />
                    <TierRow left="$100,000 debt" right="$75" />
                    <TierRow left="$125,000 debt" right="$100" />
                    <TierRow left="$150,000 debt" right="$150" />
                    <TierRow left="$175,000 debt" right="$200" />
                    <TierRow left="Every additional $25,000" right="+$50" highlight />
                  </TierGroup>
                </div>
                <div className="bg-[#0a1628] border border-white/5 rounded-xl p-3 sm:col-span-2 flex flex-col gap-0.5">
                  <TierGroup title="Monthly Sales Champion Awards" color="text-yellow-400/60">
                    <TierRow left="Highest qualified enrolled debt" right="$250" />
                    <TierRow left="Most qualified funded enrollments" right="$250" highlight />
                  </TierGroup>
                </div>
              </div>
              <div className="bg-white/3 border border-white/5 rounded-xl px-4 py-2.5 text-xs text-white/35">
                Champion awards are calculated automatically from Kuber New monthly totals. Bonuses are paid after the 15th of the following month, after first-draft, retention, quality, and compliance verification.
              </div>
            </div>
          )}

        </div>
      )}
    </section>
  );
}

/* ─── Auth form ──────────────────────────────────────────────── */
const PLAN_OPTIONS: { value: Plan; label: string; desc: string; color: string }[] = [
  { value: "RMS",   label: "RMS",   desc: "Deal-based + enrolled debt bonuses",     color: "border-sky-500/60 bg-sky-500/10 text-sky-300" },
  { value: "Kuber", label: "Kuber", desc: "Conversion rate + volume bonuses",        color: "border-violet-500/60 bg-violet-500/10 text-violet-300" },
  { value: "Kuber New", label: "Kuber New", desc: "$25 funded enrollment + debt milestones", color: "border-emerald-500/60 bg-emerald-500/10 text-emerald-300" },
  { value: "Both",  label: "Both",  desc: "Enrolled in both incentive plans",        color: "border-amber-500/60 bg-amber-500/10 text-amber-300" },
];

function AuthForm({ onAuth }: { onAuth: (s: Session) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState(""), [password, setPassword] = useState("");
  const [plan, setPlan] = useState<Plan>("RMS");
  const [error, setError] = useState(""), [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const body = mode === "register" ? { username, password, plan } : { username, password };
      const session: Session = await apiPost(
        mode === "login" ? "/counter/login" : "/counter/register", body,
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
            {/* Plan selector — only on register */}
            {mode === "register" && (
              <div className="flex flex-col gap-2">
                <label className="text-xs text-white/40 font-semibold uppercase tracking-wider">Incentive Plan</label>
                <div className="flex flex-col gap-2">
                  {PLAN_OPTIONS.map((opt) => (
                    <button key={opt.value} type="button" onClick={() => setPlan(opt.value)}
                      className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition ${plan === opt.value ? opt.color : "border-white/10 bg-white/3 text-white/40 hover:border-white/20"}`}>
                      <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center ${plan === opt.value ? "border-current" : "border-white/20"}`}>
                        {plan === opt.value && <div className="w-2 h-2 rounded-full bg-current" />}
                      </div>
                      <div>
                        <div className="text-sm font-bold leading-tight">{opt.label}</div>
                        <div className="text-[11px] opacity-70 mt-0.5">{opt.desc}</div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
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

function GoalPanel({ today, enrollSummary, session }: { today: TodayStats; enrollSummary: EnrollmentSummary | null; session: Session }) {
  const callsDone  = today.callCount >= TARGET_CALLS;
  const talkDone   = today.talkSeconds >= TARGET_SECONDS;
  const dealCount     = enrollSummary?.dealCount ?? 0;
  const rmsDealCount  = enrollSummary?.rmsDealCount ?? dealCount;
  const kuberDealCount = enrollSummary?.kuberDealCount ?? dealCount;
  const totalDebt     = enrollSummary?.totalDebtCents ?? 0;
  const leadsAssigned = enrollSummary?.leadsAssigned ?? 0;
  const plan          = session.plan;
  // For "Both" users use plan-specific counts; single-plan users use total
  const rmsCount   = plan === "Both" ? rmsDealCount   : dealCount;
  const kuberCount = plan === "Both" ? kuberDealCount : dealCount;
  const convRate   = leadsAssigned > 0 ? (kuberCount / leadsAssigned) * 100 : 0;
  const f5         = enrollSummary?.final5DayCount ?? 0;

  const debtDone = totalDebt >= 2_500_000;
  const dealMin  = rmsCount >= 2;
  const convDone = convRate >= 10;

  const dailyGoals = [
    { done: callsDone, label: "100 outbound calls", detail: `${TARGET_CALLS - today.callCount} more needed`, urgent: true },
    { done: talkDone,  label: "2h 30m talk time",   detail: `${fmtDuration(TARGET_SECONDS - today.talkSeconds)} still needed`, urgent: true },
  ];
  const monthlyGoals = plan === "RMS" ? [
    { done: debtDone, label: "$25,000 enrolled debt",   detail: `${fmtMoney(2_500_000 - totalDebt)} more needed`, urgent: false },
    { done: dealMin,  label: "2 deals minimum",         detail: `${2 - rmsCount} more deal${2 - rmsCount !== 1 ? "s" : ""} needed`, urgent: false },
  ] : plan === "Kuber" ? [
    { done: kuberCount > 0, label: "At least 1 enrollment", detail: "Log enrollments below", urgent: false },
  ] : plan === "Kuber New" ? [
    { done: dealCount > 0, label: "Qualified funded enrollment", detail: "Log enrollments below", urgent: false },
  ] : [
    { done: debtDone, label: `$25k debt · RMS (${rmsCount} deals)`, detail: `${fmtMoney(2_500_000 - totalDebt)} more needed`, urgent: false },
    { done: dealMin,  label: "2 RMS deals minimum",                  detail: `${2 - rmsCount} more needed`, urgent: false },
    { done: kuberCount > 0, label: "At least 1 Kuber enrollment",   detail: "Log enrollments below", urgent: false },
  ];

  const allGoals  = [...monthlyGoals];
  const doneCount = allGoals.filter((g) => g.done).length;
  const allDone   = doneCount === allGoals.length;

  const RMS_DEAL_TIERS  = [3, 5, 7, 9] as const;
  const KUBER_VOL_TIERS = [5, 7, 9, 11, 13, 15] as const;
  const RMS_TIER_BONUS: Record<number, number>   = { 3: 100, 5: 200, 7: 350, 9: 500 };
  const KUBER_VOL_BONUS: Record<number, number>  = { 5: 100, 7: 150, 9: 200, 11: 300, 13: 450, 15: 600 };

  const nextRmsTier   = RMS_DEAL_TIERS.find((t)  => rmsCount < t) ?? null;
  const nextKuberTier = KUBER_VOL_TIERS.find((t) => kuberCount < t) ?? null;

  const nextDebtMilestone = (Math.floor(totalDebt / 2_500_000) + 1) * 2_500_000;
  const debtIntoSlot = totalDebt % 2_500_000;
  const nextKuberNewDebtMilestone = totalDebt < 5_000_000
    ? 5_000_000
    : (Math.floor(totalDebt / 2_500_000) + 1) * 2_500_000;
  const kuberNewDebtProgressStart = totalDebt < 5_000_000 ? 0 : Math.floor(totalDebt / 2_500_000) * 2_500_000;
  const kuberNewDebtSlotSize = totalDebt < 5_000_000 ? 5_000_000 : 2_500_000;

  return (
    <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
          <ListChecks className="w-3.5 h-3.5" /> Goal Tracker
        </div>
        <div className={`text-xs font-bold px-2.5 py-1 rounded-full ${allDone ? "bg-green-500/15 text-green-400" : "bg-white/8 text-white/40"}`}>
          {doneCount}/{allGoals.length}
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
            {allGoals.length - doneCount} goal{allGoals.length - doneCount !== 1 ? "s" : ""} still needed for bonus eligibility
          </div>
        </div>
      )}

      {/* Monthly eligibility */}
      <div>
        <div className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
          <DollarSign className="w-3 h-3" /> Monthly Eligibility
        </div>
        <div className="flex flex-col gap-2">
          {monthlyGoals.map((g) => <GoalItem key={g.label} {...g} />)}
        </div>
      </div>

      {/* Bonus milestones */}
      <div>
        <div className="text-[10px] font-bold text-white/25 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
          <Trophy className="w-3 h-3 text-yellow-400/60" /> Bonus Milestones
        </div>
        <div className="flex flex-col gap-2">

          {/* RMS: Deal count tiers */}
          {(plan === "RMS" || plan === "Both") && (
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">RMS deal count bonus</span>
              {nextRmsTier ? (
                <span className="text-xs text-white/30">{rmsCount}/{nextRmsTier}</span>
              ) : (
                <span className="text-xs text-yellow-400 font-bold">Max! +$500</span>
              )}
            </div>
            {nextRmsTier && (
              <>
                <div className="h-1.5 bg-white/6 rounded-full overflow-hidden mb-1.5">
                  <div className="h-full bg-sky-500 rounded-full transition-all duration-500"
                    style={{ width: `${(rmsCount / nextRmsTier) * 100}%` }} />
                </div>
                <div className="text-white/30 text-xs">
                  {nextRmsTier - rmsCount} more deal{nextRmsTier - rmsCount !== 1 ? "s" : ""} → unlock +${RMS_TIER_BONUS[nextRmsTier]}
                </div>
              </>
            )}
            <div className="flex gap-1 mt-2">
              {RMS_DEAL_TIERS.map((t) => (
                <div key={t} className={`flex-1 h-1 rounded-full ${rmsCount >= t ? "bg-yellow-400" : "bg-white/8"}`} />
              ))}
            </div>
          </div>
          )}

          {/* Kuber: Volume tiers */}
          {(plan === "Kuber" || plan === "Both") && (
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">Kuber volume bonus</span>
              {nextKuberTier ? (
                <span className="text-xs text-white/30">{kuberCount}/{nextKuberTier}</span>
              ) : (
                <span className="text-xs text-yellow-400 font-bold">Max! +$600</span>
              )}
            </div>
            {nextKuberTier && (
              <>
                <div className="h-1.5 bg-white/6 rounded-full overflow-hidden mb-1.5">
                  <div className="h-full bg-violet-500 rounded-full transition-all duration-500"
                    style={{ width: `${(kuberCount / nextKuberTier) * 100}%` }} />
                </div>
                <div className="text-white/30 text-xs">
                  {nextKuberTier - kuberCount} more enrollment{nextKuberTier - kuberCount !== 1 ? "s" : ""} → unlock +${KUBER_VOL_BONUS[nextKuberTier]}
                </div>
              </>
            )}
            <div className="flex gap-0.5 mt-2">
              {KUBER_VOL_TIERS.map((t) => (
                <div key={t} className={`flex-1 h-1 rounded-full ${kuberCount >= t ? "bg-violet-400" : "bg-white/8"}`} />
              ))}
            </div>
          </div>
          )}

          {/* Kuber: Conversion rate progress */}
          {(plan === "Kuber" || plan === "Both") && leadsAssigned > 0 && (
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">Conversion rate</span>
              <span className={`text-xs font-bold ${convRate >= 16 ? "text-yellow-400" : convRate >= 10 ? "text-green-400" : "text-red-400"}`}>
                {convRate.toFixed(1)}%
              </span>
            </div>
            <div className="flex justify-between text-[10px] text-white/25 mt-1">
              {[10, 12, 14, 16].map((r) => (
                <span key={r} className={convRate >= r ? "text-violet-400 font-bold" : ""}>{r}%</span>
              ))}
            </div>
          </div>
          )}

          {/* RMS: Enrolled debt progress */}
          {(plan === "RMS" || plan === "Both") && (
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">RMS next +$50 bonus</span>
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
          )}

          {/* Kuber New: Enrolled debt milestones */}
          {plan === "Kuber New" && (
          <div className="bg-[#0a1628] border border-white/5 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-white/55 text-xs font-semibold">Kuber New production milestone</span>
              <span className="text-emerald-400 text-xs font-bold">{fmtMoney(totalDebt)}</span>
            </div>
            <div className="h-1.5 bg-white/6 rounded-full overflow-hidden mb-1.5">
              <div className="h-full bg-emerald-500 rounded-full transition-all duration-500"
                style={{ width: `${Math.min(100, ((totalDebt - kuberNewDebtProgressStart) / kuberNewDebtSlotSize) * 100)}%` }} />
            </div>
            <div className="text-white/30 text-xs">
              {fmtMoney(Math.max(0, nextKuberNewDebtMilestone - totalDebt))} more to reach the next production milestone
            </div>
          </div>
          )}

          {/* Final 5-day push — thresholds differ by plan */}
          {plan !== "Kuber New" && (() => {
            const thresh100 = plan === "Kuber" ? 3 : 2;
            const thresh200 = plan === "Kuber" ? 5 : 3;
            const earned200 = f5 >= thresh200;
            const earned100 = f5 >= thresh100;
            return (
              <div className={`border rounded-xl px-4 py-3 ${earned200 ? "bg-yellow-900/20 border-yellow-500/30" : earned100 ? "bg-amber-900/15 border-amber-500/25" : "bg-[#0a1628] border-white/5"}`}>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-white/55 text-xs font-semibold">Final 5-Day Push</span>
                  <span className={`text-xs font-bold ${earned200 ? "text-yellow-400" : earned100 ? "text-amber-400" : "text-white/25"}`}>
                    {f5}/{thresh100}
                  </span>
                </div>
                <div className="text-white/35 text-xs leading-relaxed">
                  {earned200 ? "🎉 +$200 bonus earned!"
                    : earned100 ? `✓ +$100 earned · ${thresh200 - f5} more = +$200`
                    : f5 > 0 ? `${f5} enrollment${f5 !== 1 ? "s" : ""} · ${thresh100 - f5} more = +$100`
                    : `${thresh100}+ enrollments last 5 days = $100 · ${thresh200}+ = $200`}
                </div>
              </div>
            );
          })()}

        </div>
      </div>
    </div>
  );
}

/* ─── Competitions section ───────────────────────────────────── */
function CompetitionsSection({ competitions, month, adminSecret, onRefresh }: {
  competitions: Competition[]; month: string; adminSecret: string; onRefresh: () => void;
}) {
  const isAdmin = !!adminSecret;
  const [addOpen, setAddOpen]     = useState(false);
  const [editComp, setEditComp]   = useState<Competition | null>(null);
  const [awardComp, setAwardComp] = useState<Competition | null>(null);
  const [users, setUsers]         = useState<LeaderboardUser[]>([]);
  const [savingName, setSavingName]               = useState("");
  const [savingDesc, setSavingDesc]               = useState("");
  const [savingPrizeCents, setSavingPrizeCents]   = useState("");
  const [savingMonth, setSavingMonth]             = useState(month);
  const [savingActive, setSavingActive]           = useState(true);
  const [savingCriteriaType, setSavingCriteriaType] = useState("manual");
  const [savingCriteriaValue, setSavingCriteriaValue] = useState("");
  const [awardUserIds, setAwardUserIds]           = useState<Set<string>>(new Set());
  const [awardPrizeCents, setAwardPrizeCents]     = useState("");
  const [awardNotes, setAwardNotes]               = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr]       = useState("");

  useEffect(() => {
    if (isAdmin && users.length === 0) {
      apiGet("/counter/leaderboard").then((d: LeaderboardUser[]) => setUsers(d)).catch(() => {});
    }
  }, [isAdmin]);

  function resetForm(c?: Competition) {
    setSavingName(c?.name ?? ""); setSavingDesc(c?.description ?? "");
    setSavingPrizeCents(c ? String(c.prizeCents / 100) : "");
    setSavingMonth(c?.month ?? month); setSavingActive(c?.isActive ?? true);
    setSavingCriteriaType(c?.criteriaType ?? "manual");
    setSavingCriteriaValue(c?.criteriaValue ? String(c.criteriaValue) : "");
    setErr("");
  }

  async function handleSaveComp() {
    const name = savingName.trim();
    if (!name) { setErr("Name is required"); return; }
    const prizeCents = Math.round(parseFloat(savingPrizeCents || "0") * 100);
    setSaving(true); setErr("");
    try {
      const criteriaValue = parseInt(savingCriteriaValue || "0", 10) || 0;
      const payload = {
        name, description: savingDesc, prizeCents, month: savingMonth || null, isActive: savingActive,
        criteriaType: savingCriteriaType, criteriaValue,
      };
      if (editComp) {
        await apiAdminPatch(`/counter/competitions/${editComp.id}`, payload, adminSecret);
        setEditComp(null);
      } else {
        await apiAdminPost("/counter/competitions", payload, adminSecret);
        setAddOpen(false);
      }
      resetForm(); onRefresh();
    } catch (e: unknown) { setErr(e instanceof Error ? e.message : "Failed to save"); }
    finally { setSaving(false); }
  }

  async function handleDeleteComp(id: string) {
    if (!confirm("Delete this competition and all its awards?")) return;
    try { await apiAdminDelete(`/counter/competitions/${id}`, adminSecret); onRefresh(); } catch { /* ignore */ }
  }

  async function handleAward() {
    if (!awardComp || awardUserIds.size === 0 || !awardPrizeCents) return;
    const prizeCents = Math.round(parseFloat(awardPrizeCents) * 100);
    setSaving(true); setErr("");
    try {
      const awards = Array.from(awardUserIds).map(userId => ({ userId, prizeCents, notes: awardNotes }));
      const awardMonth = awardComp.month ?? month;
      await apiAdminPost(`/counter/competitions/${awardComp.id}/awards/bulk`,
        { awards, month: awardMonth }, adminSecret);
      setAwardComp(null); setAwardUserIds(new Set()); setAwardPrizeCents(""); setAwardNotes(""); onRefresh();
    } catch (e: unknown) { setErr(e instanceof Error ? e.message : "Failed to award"); }
    finally { setSaving(false); }
  }

  async function handleRevoke(awardId: string) {
    try { await apiAdminDelete(`/counter/competitions/awards/${awardId}`, adminSecret); onRefresh(); } catch { /* ignore */ }
  }

  const compForm = (
    <div className="flex flex-col gap-3 bg-white/3 border border-white/10 rounded-xl p-4 mt-2">
      {err && <p className="text-red-400 text-xs">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Name *</label>
          <input value={savingName} onChange={(e) => setSavingName(e.target.value)} placeholder="e.g. First to 10 enrollments"
            className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500 transition" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Prize ($)</label>
          <input type="number" min={0} value={savingPrizeCents} onChange={(e) => setSavingPrizeCents(e.target.value)} placeholder="500"
            className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500 transition" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Month</label>
          <input type="month" value={savingMonth} onChange={(e) => setSavingMonth(e.target.value)}
            className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white/70 text-sm focus:outline-none focus:border-yellow-500 transition [color-scheme:dark]" />
        </div>
        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Description</label>
          <input value={savingDesc} onChange={(e) => setSavingDesc(e.target.value)} placeholder="Optional details"
            className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500 transition" />
        </div>
        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Eligibility Criteria</label>
          <div className="flex gap-2">
            <select value={savingCriteriaType} onChange={(e) => setSavingCriteriaType(e.target.value)}
              className="flex-1 bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-yellow-500 transition">
              <option value="manual">Open — admin picks winners</option>
              <optgroup label="── Minimum threshold ──">
                <option value="min_calls_today">Min. calls today</option>
                <option value="min_calls_month">Min. calls this month</option>
                <option value="min_deals">Min. total deals</option>
                <option value="min_rms_deals">Min. RMS deals</option>
                <option value="min_kuber_deals">Min. Kuber deals</option>
                <option value="min_debt_dollars">Min. enrolled debt ($)</option>
                <option value="min_conversion">Min. Kuber conversion (%)</option>
              </optgroup>
              <optgroup label="── Most wins ──">
                <option value="max_calls_today">Most calls today wins</option>
                <option value="max_calls_month">Most calls this month wins</option>
                <option value="max_deals">Most total deals wins</option>
                <option value="max_rms_deals">Most RMS deals wins</option>
                <option value="max_kuber_deals">Most Kuber deals wins</option>
                <option value="max_debt_dollars">Highest enrolled debt wins</option>
                <option value="max_conversion">Highest conversion rate wins</option>
              </optgroup>
              <optgroup label="── Top N eligible ──">
                <option value="top_n_calls_today">Top N by calls today</option>
                <option value="top_n_calls_month">Top N by calls this month</option>
                <option value="top_n_deals">Top N by total deals</option>
                <option value="top_n_debt">Top N by enrolled debt</option>
              </optgroup>
            </select>
            {NEEDS_VALUE(savingCriteriaType) && (
              <input type="number" min={0} value={savingCriteriaValue}
                onChange={(e) => setSavingCriteriaValue(e.target.value)}
                placeholder={TOP_N_TYPES.has(savingCriteriaType) ? "N" : "0"}
                className="w-24 bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500 transition" />
            )}
          </div>
          {savingCriteriaType !== "manual" && (
            <p className="text-white/30 text-[10px] mt-0.5">
              {CRITERIA_LABELS[savingCriteriaType]?.replace("{n}", savingCriteriaValue || "N") ?? ""}
            </p>
          )}
        </div>
        <label className="col-span-2 flex items-center gap-2 cursor-pointer select-none">
          <input type="checkbox" checked={savingActive} onChange={(e) => setSavingActive(e.target.checked)} className="accent-yellow-500" />
          <span className="text-sm text-white/60">Active (visible to all)</span>
        </label>
      </div>
      <div className="flex gap-2">
        <button onClick={handleSaveComp} disabled={saving}
          className="flex-1 bg-yellow-600 hover:bg-yellow-500 disabled:opacity-40 text-white font-bold py-2 rounded-xl text-sm transition">
          {saving ? "Saving…" : editComp ? "Update" : "Create"}
        </button>
        <button onClick={() => { setAddOpen(false); setEditComp(null); resetForm(); }}
          className="px-4 py-2 rounded-xl text-white/40 hover:text-white/70 hover:bg-white/5 text-sm transition">Cancel</button>
      </div>
    </div>
  );

  const awardForm = awardComp && (
    <div className="flex flex-col gap-3 bg-amber-500/5 border border-amber-500/20 rounded-xl p-4 mt-2">
      <div className="text-xs font-bold text-amber-400/80 uppercase tracking-widest">Award for: {awardComp.name}</div>
      {err && <p className="text-red-400 text-xs">{err}</p>}
      <div className="grid grid-cols-2 gap-2">
        <div className="col-span-2 flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">User</label>
          {(() => {
            const ct = awardComp.criteriaType;
            const cv = awardComp.criteriaValue;
            const showStats = ct !== "manual";
            const sorted = showStats
              ? [...users].sort((a, b) => getUserStat(b, ct) - getUserStat(a, ct))
              : users;
            const suffix = getStatSuffix(ct);
            return (
              <div className="flex flex-col gap-1.5">
                {sorted.map((u, i) => {
                  const eligible = isEligible(u, ct, cv, users);
                  const stat = showStats ? getUserStat(u, ct) : null;
                  const statDisplay = stat != null
                    ? (ct.includes("debt") ? `$${Math.round(stat).toLocaleString()} ${suffix}` : ct.includes("conversion") ? `${stat.toFixed(1)}${suffix}` : `${stat} ${suffix}`)
                    : null;
                  const isSelected = awardUserIds.has(u.userId);
                  const rankLabel = MAX_TYPES.has(ct) || TOP_N_TYPES.has(ct) ? `#${i + 1}` : null;
                  return (
                    <button key={u.userId} type="button"
                      onClick={() => setAwardUserIds(prev => {
                        const next = new Set(prev);
                        next.has(u.userId) ? next.delete(u.userId) : next.add(u.userId);
                        return next;
                      })}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-sm transition ${
                        isSelected
                          ? "bg-amber-500/15 border-amber-500/40 text-white"
                          : eligible === true
                          ? "bg-green-500/6 border-green-500/20 text-white/80 hover:bg-green-500/12"
                          : eligible === false
                          ? "bg-white/2 border-white/6 text-white/35 hover:bg-white/4"
                          : "bg-white/3 border-white/10 text-white/70 hover:bg-white/6"
                      }`}>
                      <div className="flex items-center gap-2">
                        <span className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${isSelected ? "bg-amber-500 border-amber-400" : "border-white/25"}`}>
                          {isSelected && <span className="text-white text-[8px] font-black leading-none">✓</span>}
                        </span>
                        {rankLabel && <span className="text-[10px] font-bold text-white/30 w-5">{rankLabel}</span>}
                        <span className="font-semibold">@{u.username}</span>
                        <span className="text-[10px] text-white/35">{u.plan}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {statDisplay && <span className="text-[11px] font-semibold text-white/50">{statDisplay}</span>}
                        {eligible === true  && <span className="text-[10px] text-green-400 font-bold">✓ eligible</span>}
                        {eligible === false && <span className="text-[10px] text-red-400/60">✗</span>}
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Prize ($)</label>
          <input type="number" min={0} value={awardPrizeCents} onChange={(e) => setAwardPrizeCents(e.target.value)}
            placeholder={awardComp.prizeCents > 0 ? String(awardComp.prizeCents / 100) : "0"}
            className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-amber-500 transition" />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Note</label>
          <input value={awardNotes} onChange={(e) => setAwardNotes(e.target.value)} placeholder="e.g. 1st place"
            className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-amber-500 transition" />
        </div>
      </div>
      <div className="flex gap-2">
        <button onClick={handleAward} disabled={saving || awardUserIds.size === 0 || !awardPrizeCents}
          className="flex-1 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold py-2 rounded-xl text-sm transition">
          {saving ? "Awarding…" : awardUserIds.size > 0 ? `Award ${awardUserIds.size} Winner${awardUserIds.size > 1 ? "s" : ""}` : "Award Prize"}
        </button>
        <button onClick={() => { setAwardComp(null); setErr(""); }}
          className="px-4 py-2 rounded-xl text-white/40 hover:text-white/70 hover:bg-white/5 text-sm transition">Cancel</button>
      </div>
    </div>
  );

  const activeComps   = competitions.filter((c) => c.isActive);
  const inactiveComps = competitions.filter((c) => !c.isActive);

  return (
    <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
          <Award className="w-3.5 h-3.5 text-yellow-400" /> Competitions
        </div>
        {isAdmin && !addOpen && !editComp && (
          <button onClick={() => { setAddOpen(true); resetForm(); }}
            className="flex items-center gap-1.5 text-xs font-bold bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 border border-yellow-500/20 px-3 py-1.5 rounded-xl transition">
            <Plus className="w-3 h-3" /> Add Competition
          </button>
        )}
      </div>

      {isAdmin && addOpen && !editComp && compForm}

      {competitions.length === 0 && !addOpen && (
        <div className="text-white/25 text-sm text-center py-2">No competitions this month.</div>
      )}

      {[...activeComps, ...inactiveComps].map((comp) => (
        <div key={comp.id} className={`rounded-xl border p-4 flex flex-col gap-3 ${comp.isActive ? "bg-yellow-900/6 border-yellow-500/20" : "bg-white/2 border-white/6 opacity-55"}`}>
          {editComp?.id === comp.id ? compForm : (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-bold text-white text-sm">{comp.name}</span>
                    {!comp.isActive && <span className="text-[9px] font-bold uppercase text-white/30 bg-white/8 px-1.5 py-0.5 rounded-full">Ended</span>}
                  </div>
                  {comp.description && <div className="text-white/40 text-xs mt-0.5">{comp.description}</div>}
                  <div className="flex items-center gap-3 mt-1.5 text-xs flex-wrap">
                    {comp.prizeCents > 0 && <span className="text-yellow-400 font-bold">${(comp.prizeCents / 100).toLocaleString()} prize</span>}
                    {comp.month && <span className="text-white/30">{comp.month}</span>}
                    {criteriaLabel(comp.criteriaType, comp.criteriaValue) && (
                      <span className="text-sky-400/70 bg-sky-500/8 border border-sky-500/15 px-2 py-0.5 rounded-full text-[10px] font-semibold">
                        {criteriaLabel(comp.criteriaType, comp.criteriaValue)}
                      </span>
                    )}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex gap-1 flex-shrink-0">
                    <button onClick={() => { setEditComp(comp); setAddOpen(false); resetForm(comp); }}
                      className="text-white/30 hover:text-white/70 p-1.5 rounded-lg hover:bg-white/5 transition">
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDeleteComp(comp.id)}
                      className="text-white/30 hover:text-red-400 p-1.5 rounded-lg hover:bg-white/5 transition">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {comp.awards.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[10px] text-white/30 uppercase tracking-wider font-semibold">Winners</div>
                  {comp.awards.map((award, i) => (
                    <div key={award.id} className="flex items-center justify-between bg-yellow-500/6 border border-yellow-500/15 rounded-lg px-3 py-2">
                      <div className="flex items-center gap-2">
                        <span className="text-yellow-400/60 text-xs font-bold">#{i + 1}</span>
                        <span className="text-white/80 text-sm font-semibold">@{award.username}</span>
                        {award.notes && <span className="text-white/35 text-xs">— {award.notes}</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-yellow-400 font-bold text-sm">${(award.prizeCents / 100).toLocaleString()}</span>
                        {isAdmin && (
                          <button onClick={() => handleRevoke(award.id)} className="text-white/20 hover:text-red-400 transition p-1 rounded">
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {isAdmin && comp.isActive && awardComp?.id !== comp.id && (
                <button onClick={() => { setAwardComp(comp); setAwardUserIds(new Set()); setAwardPrizeCents(comp.prizeCents > 0 ? String(comp.prizeCents / 100) : ""); setErr(""); }}
                  className="self-start flex items-center gap-1.5 text-xs text-amber-400/70 hover:text-amber-300 hover:bg-amber-500/8 border border-amber-500/15 px-3 py-1.5 rounded-xl transition">
                  <Trophy className="w-3 h-3" /> Award Prize
                </button>
              )}
              {awardComp?.id === comp.id && awardForm}
            </>
          )}
        </div>
      ))}
    </section>
  );
}

/* ─── Main counter app ───────────────────────────────────────── */
const CHECKLIST_GROUPS = [
  { group: "Pre-Call",           color: "text-sky-400",     items: [
    { id: "c01", text: "Verify state-specific calling hours (check time zone)" },
    { id: "c02", text: "Remove any client DNC-requested numbers" },
  ]},
  { group: "Introduction",       color: "text-violet-400",  items: [
    { id: "c03", text: "Introduced yourself and company name" },
    { id: "c04", text: "Confirmed speaking with the right person" },
  ]},
  { group: "Qualification",      color: "text-amber-400",   items: [
    { id: "c05", text: "Confirmed financial hardship" },
    { id: "c06", text: "Verified: Name, DOB, SSN last 4" },
    { id: "c07", text: "Confirmed eligible debt (credit cards, personal loans, medical)" },
    { id: "c08", text: "No federal student loans, auto, or mortgage debt" },
    { id: "c09", text: "Total unsecured debt ≥ $7,500 confirmed" },
    { id: "c10", text: "Verified income source or documented hardship" },
    { id: "c11", text: "Confirmed client is 18+" },
  ]},
  { group: "Pitch & Compliance", color: "text-emerald-400", items: [
    { id: "c12", text: "Explained program timeline and process" },
    { id: "c13", text: "Disclosed service fee (20–27% of enrolled debt)" },
    { id: "c14", text: "Set clear expectations on credit score impact" },
    { id: "c15", text: "No pressure tactics or misleading statements used" },
  ]},
  { group: "Closing",            color: "text-rose-400",    items: [
    { id: "c16", text: "Obtained verbal authorization for enrollment" },
    { id: "c17", text: "Confirmed next steps and follow-up date" },
  ]},
  { group: "Post-Call",          color: "text-white/35",    items: [
    { id: "c18", text: "Logged call disposition in CRM" },
    { id: "c19", text: "Scheduled follow-up callback if needed" },
  ]},
] as const;

function LiveChecklist({ checked, onToggle, onReset }: {
  checked: Set<string>; onToggle: (id: string) => void; onReset: () => void;
}) {
  const total = CHECKLIST_GROUPS.reduce((s, g) => s + g.items.length, 0);
  const done  = checked.size;
  const pct   = Math.round((done / total) * 100);
  return (
    <div className="bg-[#0d1b30] border border-white/10 rounded-2xl p-5 flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <ListChecks className="w-4 h-4 text-emerald-400" />
        <span className="font-bold text-white text-sm flex-1">Live Call Checklist</span>
        <span className="text-xs text-white/35 tabular-nums">{done}/{total}</span>
        <button onClick={onReset}
          className="flex items-center gap-1 text-xs text-white/25 hover:text-amber-400 transition px-2 py-1 rounded-lg hover:bg-amber-500/8">
          <X className="w-3 h-3" /> Reset
        </button>
      </div>
      <div className="h-1.5 bg-white/5 rounded-full overflow-hidden">
        <div className="h-full bg-emerald-500 rounded-full transition-all duration-300" style={{ width: `${pct}%` }} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {CHECKLIST_GROUPS.map(g => (
          <div key={g.group} className="flex flex-col gap-2">
            <p className={`text-[10px] font-bold uppercase tracking-widest ${g.color}`}>{g.group}</p>
            {g.items.map(item => {
              const isChecked = checked.has(item.id);
              return (
                <label key={item.id}
                  className={`flex items-start gap-2.5 cursor-pointer rounded-xl px-2 py-1.5 transition ${isChecked ? "bg-emerald-500/5" : "hover:bg-white/3"}`}>
                  <button type="button" onClick={() => onToggle(item.id)}
                    className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition
                      ${isChecked ? "bg-emerald-500 border-emerald-400" : "border-white/20 hover:border-white/40"}`}>
                    {isChecked && <CheckCircle className="w-3 h-3 text-white" />}
                  </button>
                  <span onClick={() => onToggle(item.id)}
                    className={`text-xs leading-snug transition ${isChecked ? "text-white/30 line-through" : "text-white/60 hover:text-white/80"}`}>
                    {item.text}
                  </span>
                </label>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function CounterApp({ session, onLogout, onSessionUpdate }: { session: Session; onLogout: () => void; onSessionUpdate: (s: Session) => void }) {
  const [today, setToday] = useState<TodayStats>({ callCount: 0, talkSeconds: 0 });
  const [entries, setEntries] = useState<TalkEntry[]>([]);
  const [history, setHistory] = useState<DayRecord[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [enrollSummary, setEnrollSummary] = useState<EnrollmentSummary | null>(null);
  const [enrollLoading, setEnrollLoading] = useState(false);
  const [enrollLoadError, setEnrollLoadError] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [enrollDate, setEnrollDate] = useState(() => new Date().toLocaleDateString("en-CA")); // YYYY-MM-DD
  const [enrollPlan, setEnrollPlan] = useState<"RMS" | "Kuber">("RMS"); // only used for "Both" users
  const [enrollError, setEnrollError] = useState("");
  const [hours, setHours] = useState("0"), [minutes, setMinutes] = useState("0"), [seconds, setSeconds] = useState("0");
  const [shake, setShake] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteText, setNoteText] = useState("");
  const [confirmResetCalls, setConfirmResetCalls] = useState(false);
  const [confirmResetTalk, setConfirmResetTalk] = useState(false);
  const [leadsInput, setLeadsInput] = useState("");
  const [leadsSaving, setLeadsSaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editNewUser, setEditNewUser] = useState("");
  const [editNewPass, setEditNewPass] = useState("");
  const [editCurPass, setEditCurPass] = useState("");
  const [editError, setEditError] = useState("");
  const [editSaving, setEditSaving] = useState(false);
  const [callBulkInput, setCallBulkInput] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(currentMonth());
  const [egpRate, setEgpRate]       = useState<number | null>(null);
  const [egpUpdated, setEgpUpdated] = useState("");
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [adminSecret, setAdminSecret] = useState("");
  const [adminUnlocked, setAdminUnlocked] = useState(false);
  const [adminVerifying, setAdminVerifying] = useState(false);
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminInput, setAdminInput] = useState("");
  const [adminError, setAdminError] = useState("");
  const [showChecklist, setShowChecklist] = useState(false);
  const [checkedItems, setCheckedItems] = useState<Set<string>>(new Set());
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const todayRef  = useRef<TodayStats>({ callCount: 0, talkSeconds: 0 });
  const prevCallCountRef = useRef(0);
  const celebratedRef = useRef(new Set<string>());

  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);
  const [shiftReportOpen, setShiftReportOpen] = useState(false);
  const [agentGoals, setAgentGoals] = useState<{ dailyCallTarget: number; dailyTalkMinTarget: number } | null>(null);
  const [announcementMsg, setAnnouncementMsg] = useState("");
  const [announcementPosting, setAnnouncementPosting] = useState(false);

  const isKuber    = session.plan === "Kuber" || session.plan === "Both";
  const isPastMonth = selectedMonth !== currentMonth();
  const [location, navigate] = useLocation();
  const view: "counter" | "enrollments" = location.startsWith("/enrollments") ? "enrollments" : "counter";

  const loadEnrollments = useCallback(() => {
    setEnrollLoading(true);
    setEnrollLoadError("");
    apiGet(`/counter/users/${session.id}/enrollments?month=${selectedMonth}`)
      .then((d: EnrollmentSummary) => { setEnrollSummary(d); setEnrollLoadError(""); })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status === 401) { onLogout(); return; }
        setEnrollLoadError("Could not load enrollments. Check your connection.");
      })
      .finally(() => setEnrollLoading(false));
  }, [session.id, selectedMonth, onLogout]);

  const loadCompetitions = useCallback(() => {
    apiGet(`/counter/competitions?month=${selectedMonth}`).then(setCompetitions).catch(() => {});
  }, [selectedMonth]);

  async function saveNote(id: string) {
    try {
      await apiPatch(`/counter/enrollments/${id}/notes`, { notes: noteText });
      setEditingNoteId(null);
      loadEnrollments();
    } catch { /* */ }
  }

  async function handleAdminUnlock() {
    if (!adminInput.trim()) return;
    setAdminVerifying(true); setAdminError("");
    try {
      const r = await fetch("/api/counter/admin/verify", {
        headers: { "X-Admin-Secret": adminInput.trim() },
      });
      if (r.ok) {
        setAdminSecret(adminInput.trim());
        setAdminUnlocked(true);
        setAdminModalOpen(false);
      } else if (r.status === 429) {
        setAdminError("Too many attempts — please wait a few minutes and try again.");
      } else {
        setAdminError("Incorrect admin secret. Please check and try again.");
      }
    } catch {
      setAdminError("Could not connect to server. Please try again.");
    } finally {
      setAdminVerifying(false);
    }
  }

  useEffect(() => {
    const fetchRate = async () => {
      try {
        const r = await fetch("https://api.exchangerate-api.com/v4/latest/USD");
        const d = await r.json();
        if (d.rates?.EGP) {
          setEgpRate(d.rates.EGP);
          setEgpUpdated(new Date().toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }));
        }
      } catch {}
    };
    fetchRate();
    const rateInterval = setInterval(fetchRate, 60_000);
    return () => clearInterval(rateInterval);
  }, []);

  useEffect(() => {
    const handle401 = (err: unknown) => { if (err instanceof ApiError && err.status === 401) onLogout(); };
    apiGet(`/counter/users/${session.id}/today`).then((d) => setToday({ callCount: d.callCount, talkSeconds: d.talkSeconds })).catch(handle401);
    apiGet(`/counter/users/${session.id}/history`).then(setHistory).catch(handle401);
    loadEnrollments();
    loadCompetitions();
  }, [session.id, loadEnrollments, loadCompetitions, onLogout]);

  useEffect(() => { todayRef.current = today; }, [today]);

  // Load agent's personal goals
  useEffect(() => {
    apiGet(`/counter/users/${session.id}/goals`)
      .then(d => d && setAgentGoals({ dailyCallTarget: d.dailyCallTarget ?? 100, dailyTalkMinTarget: d.dailyTalkMinTarget ?? 150 }))
      .catch(() => {});
  }, [session.id]);

  // Milestone celebrations (50% calls, 100% calls, 100% talk)
  useEffect(() => {
    const milestones: Array<{ key: string; test: boolean; msg: string }> = [
      { key: "calls50", test: today.callCount >= TARGET_CALLS * 0.5 && today.callCount < TARGET_CALLS, msg: "🎉 Halfway there — 50 calls logged!" },
      { key: "calls100", test: today.callCount >= TARGET_CALLS, msg: "🏆 100 calls hit! Daily goal smashed!" },
      { key: "talk100", test: today.talkSeconds >= TARGET_SECONDS, msg: "🎙️ 2h 30m talk time complete!" },
    ];
    for (const m of milestones) {
      if (m.test && !celebratedRef.current.has(m.key)) {
        celebratedRef.current.add(m.key);
        setCelebrationMsg(m.msg);
        // Play multi-tone chime
        try {
          const ctx = new AudioContext();
          const notes = m.key === "calls100" ? [523, 659, 784, 1047] : [659, 784];
          notes.forEach((freq, i) => {
            const osc = ctx.createOscillator(); const gain = ctx.createGain();
            osc.connect(gain); gain.connect(ctx.destination);
            osc.type = "sine"; osc.frequency.value = freq;
            const t = ctx.currentTime + i * 0.18;
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
            osc.start(t); osc.stop(t + 0.5);
          });
        } catch { /* no-op */ }
        setTimeout(() => setCelebrationMsg(null), 4000);
      }
    }
  }, [today.callCount, today.talkSeconds]);

  // Streak: consecutive past days where both targets were met
  const streak = useMemo(() => {
    const sorted = [...history].sort((a, b) => b.date.localeCompare(a.date));
    let count = 0;
    for (const day of sorted) {
      if (day.callCount >= TARGET_CALLS && day.talkSeconds >= TARGET_SECONDS) count++;
      else break;
    }
    return count;
  }, [history]);

  // Chime when daily call goal is first hit
  useEffect(() => {
    const prev = prevCallCountRef.current;
    prevCallCountRef.current = today.callCount;
    if (prev > 0 && prev < TARGET_CALLS && today.callCount >= TARGET_CALLS) {
      try {
        const ctx = new AudioContext();
        ([0, 0.15, 0.3] as const).forEach((delay, i) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain); gain.connect(ctx.destination);
          osc.type = "sine";
          osc.frequency.value = [523, 659, 784][i];
          gain.gain.setValueAtTime(0.25, ctx.currentTime + delay);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + delay + 0.6);
          osc.start(ctx.currentTime + delay);
          osc.stop(ctx.currentTime + delay + 0.6);
        });
      } catch { /* no-op */ }
    }
  }, [today.callCount]);

  useEffect(() => {
    const handle = () => {
      const { callCount, talkSeconds } = todayRef.current;
      fetch(`/api/counter/users/${session.id}/today`, {
        method: "PUT", keepalive: true,
        headers: { "Content-Type": "application/json", ...authHeader() },
        body: JSON.stringify({ callCount, talkSeconds }),
      });
    };
    window.addEventListener("beforeunload", handle);
    return () => window.removeEventListener("beforeunload", handle);
  }, [session.id]);

  const syncToServer = useCallback((callCount: number, talkSeconds: number) => {
    if (syncTimer.current) clearTimeout(syncTimer.current);
    setSyncing(true);
    syncTimer.current = setTimeout(async () => {
      try { await apiPut(`/counter/users/${session.id}/today`, { callCount, talkSeconds }); }
      finally { setSyncing(false); }
    }, 300);
  }, [session.id]);

  function updateCalls(delta: number) {
    setToday((prev) => {
      const next = { ...prev, callCount: Math.max(0, prev.callCount + delta) };
      syncToServer(next.callCount, next.talkSeconds);
      return next;
    });
    if (delta > 0) { setShake(true); setTimeout(() => setShake(false), 400); }
  }

  function resetCalls() {
    setToday((prev) => {
      const next = { ...prev, callCount: 0 };
      syncToServer(next.callCount, next.talkSeconds);
      return next;
    });
    setConfirmResetCalls(false);
  }

  function resetTalkTime() {
    setEntries([]);
    setToday((prev) => {
      const next = { ...prev, talkSeconds: 0 };
      syncToServer(next.callCount, next.talkSeconds);
      return next;
    });
    setConfirmResetTalk(false);
  }

  function logTalkTime(e: React.FormEvent) {
    e.preventDefault();
    const h = Math.max(0, parseInt(hours) || 0), m = Math.max(0, parseInt(minutes) || 0), s = Math.max(0, parseInt(seconds) || 0);
    const secs = h * 3600 + m * 60 + s;
    if (!secs) return;
    const entry: TalkEntry = { id: crypto.randomUUID(), seconds: secs, loggedAt: new Date().toISOString() };
    setEntries((prev) => [...prev, entry]);
    setToday((t) => {
      const next = { ...t, talkSeconds: t.talkSeconds + secs };
      syncToServer(next.callCount, next.talkSeconds);
      return next;
    });
    setHours("0"); setMinutes("0"); setSeconds("0");
  }

  function removeEntry(id: string) {
    const entry = entries.find((e) => e.id === id);
    if (!entry) return;
    setEntries((prev) => prev.filter((e) => e.id !== id));
    setToday((t) => {
      const next = { ...t, talkSeconds: Math.max(0, t.talkSeconds - entry.seconds) };
      syncToServer(next.callCount, next.talkSeconds);
      return next;
    });
  }

  async function logEnrollment(e: React.FormEvent) {
    e.preventDefault();
    const amount = parseFloat(amountInput.replace(/,/g, ""));
    if (!amount || amount <= 0) { setEnrollError("Enter a valid dollar amount"); return; }
    setEnrollError("");
    try {
      await apiPost(`/counter/users/${session.id}/enrollments`, {
        amountDollars: amount,
        date: enrollDate,
        ...(session.plan === "Both" && { planAssigned: enrollPlan }),
      });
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

  async function saveLeads(e: React.FormEvent) {
    e.preventDefault();
    const n = parseInt(leadsInput);
    if (isNaN(n) || n < 0) return;
    setLeadsSaving(true);
    try {
      await apiPut(`/counter/users/${session.id}/leads`, { leadsAssigned: n, month: selectedMonth });
      setLeadsInput("");
      loadEnrollments();
    } finally { setLeadsSaving(false); }
  }

  const callPct = today.callCount / TARGET_CALLS;
  const talkPct = today.talkSeconds / TARGET_SECONDS;
  const callColor = today.callCount >= TARGET_CALLS ? "#22c55e" : callPct >= 0.8 ? "#f59e0b" : "#38bdf8";
  const talkColor = today.talkSeconds >= TARGET_SECONDS ? "#22c55e" : talkPct >= 0.8 ? "#f59e0b" : "#a78bfa";
  const remaining = Math.max(0, TARGET_SECONDS - today.talkSeconds);

  const paceProjection = useMemo(() => {
    if (today.callCount <= 0 || isPastMonth) return null;
    const now = new Date();
    const startOfDay = new Date(now); startOfDay.setHours(8, 0, 0, 0);
    const elapsedHours = Math.max(0.25, (Date.now() - startOfDay.getTime()) / 3_600_000);
    const callsPerHour = today.callCount / elapsedHours;
    if (callsPerHour < 0.5) return null;
    const remainingCalls = Math.max(0, TARGET_CALLS - today.callCount);
    if (remainingCalls === 0) return { met: true, callsPerHour: Math.round(callsPerHour), finishTime: null };
    const msToFinish = (remainingCalls / callsPerHour) * 3_600_000;
    const finishTime = new Date(Date.now() + msToFinish);
    const endOfDay = new Date(now); endOfDay.setHours(17, 0, 0, 0);
    const onPace = finishTime <= endOfDay;
    return { met: false, callsPerHour: Math.round(callsPerHour), finishTime, onPace };
  }, [today.callCount, isPastMonth]);

  const trendData = useMemo(() => {
    const sorted = [...history].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
    return sorted;
  }, [history]);

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-16 pt-6">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">

        {/* Header — full width */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">
              {view === "enrollments" ? "Enrollments" : "Call Counter"}{syncing && <span className="ml-2 text-xs font-normal text-white/30 align-middle"> saving…</span>}
            </h1>
            <p className="text-white/35 text-sm mt-0.5 flex items-center flex-wrap gap-1.5">
              {new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
              <span className="text-xs bg-white/8 px-2 py-0.5 rounded-full">@{session.username}</span>
              <span className={`text-[10px] font-extrabold uppercase tracking-widest px-2 py-0.5 rounded-full ${
                session.plan === "Kuber" ? "bg-violet-500/15 text-violet-300"
                : session.plan === "Kuber New" ? "bg-emerald-500/15 text-emerald-300"
                : session.plan === "Both" ? "bg-amber-500/15 text-amber-300"
                : "bg-sky-500/15 text-sky-300"}`}>
                {session.plan}
              </span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Streak badge */}
            {streak > 0 && (
              <div className="flex items-center gap-1.5 bg-orange-500/10 border border-orange-500/25 px-3 py-1.5 rounded-xl">
                <Flame className="w-3.5 h-3.5 text-orange-400" />
                <span className="text-xs font-bold text-orange-300">{streak} day streak</span>
              </div>
            )}
            {/* Month switcher */}
            <div className="flex items-center gap-1 bg-[#0d1b30] border border-white/10 rounded-xl px-1 py-1">
              <button onClick={() => setSelectedMonth(prevMonth(selectedMonth))}
                className="p-1.5 rounded-lg hover:bg-white/8 text-white/40 hover:text-white/70 transition">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1.5 px-2">
                <Calendar className="w-3 h-3 text-white/30" />
                <input type="month" value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  max={currentMonth()}
                  className="bg-transparent text-white text-xs font-semibold focus:outline-none [color-scheme:dark] cursor-pointer" />
              </div>
              <button onClick={() => { if (selectedMonth < currentMonth()) setSelectedMonth(nextMonth(selectedMonth)); }}
                disabled={selectedMonth >= currentMonth()}
                className="p-1.5 rounded-lg hover:bg-white/8 text-white/40 hover:text-white/70 disabled:opacity-25 disabled:cursor-not-allowed transition">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <button onClick={() => { setAdminModalOpen(true); setAdminInput(""); setAdminError(""); }}
              title={adminUnlocked ? "Admin mode active" : "Admin login"}
              className={`flex items-center gap-1.5 text-xs transition px-3 py-2 rounded-lg hover:bg-white/8 ${adminUnlocked ? "text-yellow-400/70 hover:text-yellow-300" : "text-white/20 hover:text-white/50"}`}>
              <Shield className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => { setEditOpen(true); setEditError(""); setEditNewUser(""); setEditNewPass(""); setEditCurPass(""); }}
              className="flex items-center gap-1.5 text-xs text-white/30 hover:text-white/70 transition px-3 py-2 rounded-lg hover:bg-white/8">
              <Settings className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setShiftReportOpen(true)}
              title="End-of-shift report"
              className="flex items-center gap-1.5 text-xs text-white/30 hover:text-sky-400 transition px-3 py-2 rounded-lg hover:bg-white/8">
              <FileText className="w-3.5 h-3.5" />
            </button>
            <button onClick={onLogout} className="flex items-center gap-1.5 text-xs text-white/30 hover:text-white/70 transition px-3 py-2 rounded-lg hover:bg-white/8">
              <LogOut className="w-3.5 h-3.5" /> Sign out
            </button>
          </div>
        </div>

        {/* Admin unlock modal */}
        {adminModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
            <div className="bg-[#0d1b30] border border-white/10 rounded-2xl p-6 w-full max-w-sm flex flex-col gap-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-base text-white flex items-center gap-2">
                  <Shield className="w-4 h-4 text-yellow-400" />
                  {adminUnlocked ? "Admin Mode Active" : "Admin Login"}
                </h2>
                <button onClick={() => setAdminModalOpen(false)} className="text-white/30 hover:text-white/70 transition">
                  <X className="w-4 h-4" />
                </button>
              </div>
              {adminUnlocked ? (
                <div className="flex flex-col gap-3">
                  <p className="text-green-400 text-sm flex items-center gap-2">
                    <CheckCircle className="w-4 h-4" /> Admin mode is active
                  </p>
                  <button onClick={() => { setAdminUnlocked(false); setAdminSecret(""); setAdminModalOpen(false); }}
                    className="bg-red-900/40 hover:bg-red-900/60 border border-red-500/20 text-red-400 font-bold rounded-xl py-2.5 text-sm transition">
                    Lock Admin Mode
                  </button>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  <p className="text-white/35 text-xs">Enter the admin secret to manage competitions.</p>
                  <input type="password" value={adminInput} onChange={(e) => setAdminInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") handleAdminUnlock(); }}
                    placeholder="Admin secret"
                    className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500 transition" />
                  {adminError && <p className="text-red-400 text-xs">{adminError}</p>}
                  <button onClick={handleAdminUnlock}
                    disabled={!adminInput.trim() || adminVerifying}
                    className="bg-yellow-600 hover:bg-yellow-500 disabled:opacity-40 text-white font-bold rounded-xl py-2.5 text-sm transition">
                    {adminVerifying ? "Verifying…" : "Unlock Admin"}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Edit credentials modal */}
        {editOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
            <div className="bg-[#0d1b30] border border-white/10 rounded-2xl p-6 w-full max-w-sm flex flex-col gap-4 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-base text-white flex items-center gap-2">
                  <Settings className="w-4 h-4 text-sky-400" /> Edit Account
                </h2>
                <button onClick={() => setEditOpen(false)} className="text-white/30 hover:text-white/70 transition">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-white/35 text-xs">Leave a field blank to keep it unchanged. Current password is always required.</p>
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">New Username</label>
                  <input value={editNewUser} onChange={(e) => setEditNewUser(e.target.value)}
                    placeholder={`current: @${session.username}`}
                    className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-sky-500 transition" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">New Password</label>
                  <input type="password" value={editNewPass} onChange={(e) => setEditNewPass(e.target.value)}
                    placeholder="leave blank to keep current"
                    className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-sky-500 transition" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Current Password <span className="text-red-400">*</span></label>
                  <input type="password" value={editCurPass} onChange={(e) => setEditCurPass(e.target.value)}
                    placeholder="required to confirm changes"
                    className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-sky-500 transition" />
                </div>
                {editError && <p className="text-red-400 text-xs">{editError}</p>}
                <button
                  disabled={editSaving || !editCurPass.trim()}
                  onClick={async () => {
                    setEditError(""); setEditSaving(true);
                    try {
                      const res = await fetch(`/api/counter/users/${session.id}`, {
                        method: "PATCH",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ newUsername: editNewUser || undefined, newPassword: editNewPass || undefined, currentPassword: editCurPass }),
                      });
                      if (!res.ok) { const d = await res.json(); setEditError(d.error ?? "Update failed"); return; }
                      const updated = await res.json();
                      const newSession = { ...session, username: updated.username };
                      localStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
                      onSessionUpdate(newSession);
                      setEditOpen(false);
                    } catch { setEditError("Network error, please try again"); }
                    finally { setEditSaving(false); }
                  }}
                  className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold rounded-xl py-2.5 text-sm transition">
                  {editSaving ? "Saving…" : "Save Changes"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Past-month read-only banner */}
        {isPastMonth && (
          <div className="flex items-center gap-3 bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3 text-amber-300/80 text-sm">
            <Calendar className="w-4 h-4 shrink-0 text-amber-400/70" />
            <div>
              <span className="font-bold">Viewing {formatMonthLabel(selectedMonth)}</span>
              <span className="text-amber-400/50 ml-2 text-xs">Enrollments are editable — today's call &amp; talk tracking is locked to the current month</span>
            </div>
            <button onClick={() => setSelectedMonth(currentMonth())}
              className="ml-auto text-xs bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/25 text-amber-300 font-semibold px-3 py-1.5 rounded-lg transition whitespace-nowrap">
              Go to current month
            </button>
          </div>
        )}

        {/* View switcher */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-1 bg-white/5 rounded-xl p-1 w-fit">
            <button onClick={() => navigate("/counter")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${view === "counter" ? "bg-[#0d1b30] text-white shadow border border-white/8" : "text-white/35 hover:text-white/60"}`}>
              <Phone className="w-3.5 h-3.5" /> Call Counter
            </button>
            <button onClick={() => navigate("/enrollments")}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition ${view === "enrollments" ? "bg-[#0d1b30] text-white shadow border border-white/8" : "text-white/35 hover:text-white/60"}`}>
              <DollarSign className="w-3.5 h-3.5" /> Enrollments
            </button>
          </div>
          <button onClick={() => setShowChecklist(c => !c)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition
              ${showChecklist ? "bg-emerald-600/15 text-emerald-300 border-emerald-500/25" : "border-white/8 text-white/35 hover:text-white/60 hover:bg-white/5"}`}>
            <ListChecks className="w-3.5 h-3.5" />
            Checklist
            {checkedItems.size > 0 && (
              <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full">
                {checkedItems.size}/19
              </span>
            )}
          </button>
        </div>
        {showChecklist && (
          <LiveChecklist
            checked={checkedItems}
            onToggle={id => setCheckedItems(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; })}
            onReset={() => setCheckedItems(new Set())}
          />
        )}

        {/* Two-column: main content + sticky goal sidebar */}
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_300px] gap-6 items-start">
        <div className="flex flex-col gap-8">

        {view === "counter" && (<>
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
            {/* Pace projector */}
            {paceProjection && !isPastMonth && (
              <div className={`text-[11px] font-semibold text-center leading-tight ${
                paceProjection.met ? "text-green-400/55"
                : paceProjection.onPace ? "text-sky-400/55"
                : "text-amber-400/70"}`}>
                {paceProjection.met
                  ? `✓ ${paceProjection.callsPerHour}/hr pace today`
                  : paceProjection.finishTime
                    ? `${paceProjection.callsPerHour}/hr · goal ~${paceProjection.finishTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}${!paceProjection.onPace ? " ⚠️" : ""}`
                    : null}
              </div>
            )}
            {!isPastMonth && (
            <>
            <button onClick={() => updateCalls(1)}
              className="w-full bg-sky-600 hover:bg-sky-500 active:bg-sky-700 text-white font-bold py-3 rounded-xl transition flex items-center justify-center gap-2 text-sm">
              <Plus className="w-4 h-4" /> I took a call
            </button>
            <form onSubmit={(e) => { e.preventDefault(); const n = parseInt(callBulkInput); if (n > 0) { updateCalls(n); setCallBulkInput(""); } }}
              className="flex gap-1.5 w-full">
              <input type="number" min={1} placeholder="Add # calls…" value={callBulkInput}
                onChange={(e) => setCallBulkInput(e.target.value)}
                className="flex-1 bg-[#0f1f38] border border-white/10 rounded-lg px-3 py-2 text-white text-sm text-center placeholder-white/20 focus:outline-none focus:border-sky-500 transition tabular-nums" />
              <button type="submit" disabled={!callBulkInput || parseInt(callBulkInput) <= 0}
                className="bg-sky-600/70 hover:bg-sky-600 disabled:opacity-30 text-white font-bold px-3 py-2 rounded-lg transition text-xs whitespace-nowrap">
                Add
              </button>
            </form>
            {today.callCount > 0 && (
              <div className="flex items-center gap-3">
                <button onClick={() => updateCalls(-1)} className="text-white/20 hover:text-white/50 text-xs transition">undo last</button>
                <span className="text-white/10">·</span>
                {confirmResetCalls ? (
                  <span className="flex items-center gap-1.5">
                    <button onClick={resetCalls} className="text-red-400 hover:text-red-300 text-xs font-bold transition">Confirm reset</button>
                    <button onClick={() => setConfirmResetCalls(false)} className="text-white/20 hover:text-white/40 text-xs transition">cancel</button>
                  </span>
                ) : (
                  <button onClick={() => setConfirmResetCalls(true)} className="text-white/20 hover:text-red-400/60 text-xs transition">reset to 0</button>
                )}
              </div>
            )}
            </>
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
            {today.talkSeconds > 0 && (
              confirmResetTalk ? (
                <span className="flex items-center gap-1.5">
                  <button onClick={resetTalkTime} className="text-red-400 hover:text-red-300 text-xs font-bold transition">Confirm reset</button>
                  <button onClick={() => setConfirmResetTalk(false)} className="text-white/20 hover:text-white/40 text-xs transition">cancel</button>
                </span>
              ) : (
                <button onClick={() => setConfirmResetTalk(true)} className="text-white/20 hover:text-red-400/60 text-xs transition">reset to 0</button>
              )
            )}
          </div>
        </div>

        {/* ── Trend Chart ────────────────────────────────────────── */}
        {trendData.length >= 2 && (
          <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
                <BarChart3 className="w-3.5 h-3.5 text-sky-400/60" /> 7-Day Trend
              </div>
              <div className="flex items-center gap-3 text-[10px] text-white/30">
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-emerald-500/50 inline-block" /> Goal met</span>
                <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-sky-500/30 inline-block" /> Partial</span>
              </div>
            </div>
            <div className="flex items-end gap-1 h-16 pt-1">
              {trendData.map((day) => {
                const pct = Math.min(1, day.callCount / TARGET_CALLS);
                const met = day.callCount >= TARGET_CALLS;
                const dayNum = day.date.slice(-2).replace(/^0/, "");
                return (
                  <div key={day.date} className="flex-1 flex flex-col items-center gap-1 group" title={`${day.date}: ${day.callCount} calls, ${Math.round(day.talkSeconds / 60)}m talk`}>
                    <div className="w-full flex flex-col justify-end" style={{ height: "48px" }}>
                      <div
                        className={`w-full rounded-t-sm transition-all ${met ? "bg-emerald-500/55" : "bg-sky-500/30"}`}
                        style={{ height: `${Math.max(3, pct * 48)}px` }}
                      />
                    </div>
                    <span className="text-[9px] text-white/25 group-hover:text-white/50 transition">{dayNum}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center gap-4 text-[11px] text-white/30">
              <span>Calls past 7 days: <span className="text-white/60 font-semibold">{trendData.reduce((s, d) => s + d.callCount, 0)}</span></span>
              <span>Avg/day: <span className="text-white/60 font-semibold">{Math.round(trendData.reduce((s, d) => s + d.callCount, 0) / trendData.length)}</span></span>
              <span>Goals met: <span className="text-emerald-400/70 font-semibold">{trendData.filter(d => d.callCount >= TARGET_CALLS).length}/{trendData.length}</span></span>
            </div>
          </section>
        )}

        {/* ── Section 2: Log talk time ──────────────────────────── */}
        {!isPastMonth && (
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
        )}
        </>)}

        {view === "enrollments" && (<>
        {/* ── Section 3: Enrollment tracker ────────────────────── */}
        <section className="bg-[#0d1b30] border border-white/8 rounded-2xl p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
              <DollarSign className="w-3.5 h-3.5 text-emerald-400" /> Enrollments — {formatMonthLabel(selectedMonth)}
              {enrollLoading && <Loader2 className="w-3 h-3 animate-spin text-white/25 ml-1" />}
            </div>
            {enrollSummary && (
              <div className="flex items-center gap-3 text-xs text-white/40">
                {session.plan === "Both" ? (
                  <>
                    <span className="flex items-center gap-1">
                      <span className="text-[9px] font-extrabold uppercase bg-sky-500/15 text-sky-300 px-1.5 py-0.5 rounded-full">RMS</span>
                      <span className="font-bold text-white/60">{enrollSummary.rmsDealCount} deals</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <span className="text-[9px] font-extrabold uppercase bg-violet-500/15 text-violet-300 px-1.5 py-0.5 rounded-full">Kuber</span>
                      <span className="font-bold text-white/60">{enrollSummary.kuberDealCount} deals</span>
                    </span>
                    <span className="font-bold text-emerald-400">{fmtMoney(enrollSummary.totalDebtCents)} RMS debt</span>
                  </>
                ) : (
                  <>
                    <span className="font-bold text-white/60">{enrollSummary.dealCount} deals</span>
                    <span className="font-bold text-emerald-400">{fmtMoney(enrollSummary.totalDebtCents)}</span>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Log enrollment form */}
          <form onSubmit={logEnrollment} className="flex flex-col gap-2">
            {/* Plan toggle — only for "Both" users */}
            {session.plan === "Both" && (
              <div className="flex gap-1.5 p-1 bg-white/5 rounded-xl">
                {(["RMS", "Kuber"] as const).map((p) => (
                  <button key={p} type="button" onClick={() => setEnrollPlan(p)}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold transition ${
                      enrollPlan === p
                        ? p === "RMS" ? "bg-sky-600 text-white" : "bg-violet-600 text-white"
                        : "text-white/35 hover:text-white/60"
                    }`}>
                    {p}
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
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
              <input
                type="date"
                value={enrollDate}
                onChange={(e) => setEnrollDate(e.target.value)}
                className="bg-[#0f1f38] border border-white/15 rounded-xl px-3 py-3 text-white/70 focus:outline-none focus:border-emerald-500 transition text-sm font-semibold [color-scheme:dark]"
              />
              <button type="submit" disabled={!amountInput.trim()}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl transition flex items-center gap-2 whitespace-nowrap">
                <Plus className="w-4 h-4" /> Log Deal
              </button>
            </div>
          </form>
          {enrollError && <div className="text-red-400 text-xs">{enrollError}</div>}
          {enrollLoadError && (
            <div className="flex items-center gap-3 bg-red-500/8 border border-red-500/20 rounded-xl px-4 py-3 text-red-400/80 text-xs">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1">{enrollLoadError}</span>
              <button onClick={loadEnrollments} className="flex items-center gap-1 text-red-300 hover:text-red-200 font-semibold transition">
                <RefreshCw className="w-3 h-3" /> Retry
              </button>
            </div>
          )}

          {/* Leads assigned — Kuber / Both users only */}
          {isKuber && (
            <div className="flex flex-col gap-2 border-t border-white/6 pt-4">
              <div className="text-[10px] font-bold text-violet-400/70 uppercase tracking-widest">Kuber — Leads Assigned for {formatMonthLabel(selectedMonth)}</div>
              <div className="flex items-center gap-3 text-xs text-white/40">
                <span>Current: <span className="text-violet-300 font-bold">{enrollSummary?.leadsAssigned ?? 0}</span> leads</span>
                {enrollSummary && enrollSummary.leadsAssigned > 0 && (
                  <span>→ <span className="text-violet-300 font-bold">{enrollSummary.kuberBonus?.conversionRate.toFixed(1) ?? "0.0"}%</span> conversion rate</span>
                )}
              </div>
              {isPastMonth && (
                <div className="text-[11px] text-amber-400/80 bg-amber-500/10 border border-amber-500/20 rounded-lg px-3 py-2">
                  You're viewing {formatMonthLabel(selectedMonth)} — updates here only change this month's leads count, not the current month.
                </div>
              )}
              <form onSubmit={saveLeads} className="flex gap-2">
                <input type="number" min={0} placeholder={`Total leads assigned for ${formatMonthLabel(selectedMonth)}`}
                  value={leadsInput} onChange={(e) => setLeadsInput(e.target.value)}
                  className="flex-1 bg-[#0f1f38] border border-violet-500/30 rounded-xl px-4 py-3 text-white placeholder-white/20 focus:outline-none focus:border-violet-500 transition font-semibold" />
                <button type="submit" disabled={leadsSaving || !leadsInput}
                  className="bg-violet-700 hover:bg-violet-600 disabled:opacity-40 text-white font-bold px-5 py-3 rounded-xl transition whitespace-nowrap">
                  {leadsSaving ? "Saving…" : "Update"}
                </button>
              </form>
            </div>
          )}

          {/* Enrollment list */}
          {enrollSummary && enrollSummary.enrollments.length > 0 && (
            <div className="flex flex-col gap-1.5">
              {enrollSummary.enrollments.map((en, i) => (
                <div key={en.id} className="flex flex-col bg-[#0a1628] border border-white/5 rounded-xl px-4 py-2.5 gap-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-white/20 text-xs w-4 text-right">{i + 1}</span>
                      <DollarSign className="w-3.5 h-3.5 text-emerald-500/60" />
                      <span className="text-white/70 font-semibold text-sm">{fmtMoney(en.enrolledAmountCents)}</span>
                      {session.plan === "Both" && (
                        <span className={`text-[9px] font-extrabold uppercase tracking-widest px-1.5 py-0.5 rounded-full ${
                          en.planAssigned === "Kuber" ? "bg-violet-500/15 text-violet-300" : "bg-sky-500/15 text-sky-300"
                        }`}>{en.planAssigned}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-white/25 text-xs">
                        {new Date(en.enrolledAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </span>
                      {!isPastMonth && editingNoteId !== en.id && (
                        <button onClick={() => { setEditingNoteId(en.id); setNoteText(en.notes ?? ""); }}
                          className="text-white/15 hover:text-sky-400 transition p-1 rounded" title="Add/edit note">
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button onClick={() => removeEnrollment(en.id)} className="text-white/15 hover:text-red-400 transition p-1 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {/* Note display */}
                  {editingNoteId === en.id ? (
                    <div className="flex gap-2 pl-7">
                      <input
                        autoFocus
                        value={noteText}
                        onChange={e => setNoteText(e.target.value)}
                        onKeyDown={e => { if (e.key === "Enter") saveNote(en.id); if (e.key === "Escape") setEditingNoteId(null); }}
                        placeholder="Add a note…"
                        className="flex-1 bg-white/5 border border-white/15 rounded-lg px-3 py-1.5 text-white/70 text-xs placeholder-white/20 focus:outline-none focus:border-sky-500/40 transition"
                      />
                      <button onClick={() => saveNote(en.id)} className="text-sky-400 hover:text-sky-300 text-xs font-bold px-2 transition">Save</button>
                      <button onClick={() => setEditingNoteId(null)} className="text-white/20 hover:text-white/50 text-xs transition">✕</button>
                    </div>
                  ) : en.notes ? (
                    <div className="pl-7 text-xs text-white/35 italic flex items-center gap-1">
                      <MessageSquare className="w-3 h-3 text-white/20 shrink-0" />
                      {en.notes}
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          )}
          {!enrollLoading && !enrollLoadError && enrollSummary && enrollSummary.enrollments.length === 0 && (
            <div className="text-white/25 text-sm text-center py-2">No enrollments logged this month yet.</div>
          )}
          {!enrollLoading && !enrollLoadError && !enrollSummary && (
            <div className="flex items-center gap-2 text-white/20 text-xs py-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading…
            </div>
          )}
        </section>

        {/* ── Section 4: Bonus calculator ───────────────────────── */}
        {enrollSummary && (
          <BonusCard
            summary={enrollSummary}
            competitionBonusCents={competitions
              .flatMap((c) => c.awards)
              .filter((a) => a.userId === session.id)
              .reduce((s, a) => s + a.prizeCents, 0)}
            egpRate={egpRate}
            egpUpdated={egpUpdated}
          />
        )}

        {/* ── Section 4b: Competitions ───────────────────────────── */}
        <CompetitionsSection
          competitions={competitions}
          month={selectedMonth}
          adminSecret={adminUnlocked ? adminSecret : ""}
          onRefresh={loadCompetitions}
        />

        {/* ── Section 4c: Bonus structure reference ─────────────── */}
        <BonusStructureCard plan={session.plan} />
        </>)}

        {view === "counter" && (<>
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
        </>)}

        </div>{/* end main column */}

        {/* ── Sticky goal sidebar ───────────────────────────────── */}
        <div className="sticky top-20 flex flex-col gap-4">
          <GoalPanel today={today} enrollSummary={enrollSummary} session={session} />

          {/* Agent's personal goals (if set by admin) */}
          {agentGoals && (agentGoals.dailyCallTarget !== TARGET_CALLS || agentGoals.dailyTalkMinTarget !== 150) && (
            <div className="bg-[#0d1b30] border border-sky-500/15 rounded-2xl p-4 flex flex-col gap-2">
              <div className="text-[10px] font-bold uppercase tracking-widest text-sky-400/50 flex items-center gap-1.5">
                <Target className="w-3 h-3" /> Personal Targets
              </div>
              <div className="flex flex-col gap-1 text-xs">
                <div className="flex justify-between">
                  <span className="text-white/40">Calls / day</span>
                  <span className={`font-bold ${today.callCount >= agentGoals.dailyCallTarget ? "text-emerald-400" : "text-white/70"}`}>
                    {today.callCount} / {agentGoals.dailyCallTarget}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/40">Talk / day</span>
                  <span className={`font-bold ${Math.round(today.talkSeconds / 60) >= agentGoals.dailyTalkMinTarget ? "text-emerald-400" : "text-white/70"}`}>
                    {Math.round(today.talkSeconds / 60)}m / {agentGoals.dailyTalkMinTarget}m
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        </div>{/* end two-column grid */}
      </div>

      {/* ── Milestone celebration toast ──────────────────────────── */}
      {celebrationMsg && (
        <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 bg-[#0d2a0d] border border-emerald-500/40 text-emerald-200 px-6 py-4 rounded-2xl shadow-2xl shadow-emerald-900/30 animate-bounce pointer-events-none">
          <span className="text-xl">{celebrationMsg.slice(0, 2)}</span>
          <span className="font-bold text-sm">{celebrationMsg.slice(3)}</span>
        </div>
      )}

      {/* ── End-of-Shift Report modal ────────────────────────────── */}
      {shiftReportOpen && (() => {
        const callsMet = today.callCount >= TARGET_CALLS;
        const talkMet = today.talkSeconds >= TARGET_SECONDS;
        const deals = enrollSummary?.dealCount ?? 0;
        const debt = enrollSummary ? `$${(enrollSummary.totalDebtCents / 100).toLocaleString()}` : "—";
        const reportText = [
          `📋 End-of-Shift Report — ${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}`,
          `Agent: @${session.username} (${session.plan})`,
          "",
          `Calls made: ${today.callCount} / ${TARGET_CALLS} ${callsMet ? "✓" : "✗"}`,
          `Talk time:  ${fmtDuration(today.talkSeconds)} / 2h 30m ${talkMet ? "✓" : "✗"}`,
          `Deals:      ${deals}`,
          `Debt enrolled: ${debt}`,
          streak > 0 ? `Streak:     ${streak} day${streak !== 1 ? "s" : ""}` : "",
          "",
          callsMet && talkMet ? "🏆 Both daily targets hit!" : !callsMet && !talkMet ? "⚠️ Targets not reached today." : "✅ Partial — one target met.",
        ].filter(Boolean).join("\n");
        return (
          <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShiftReportOpen(false)}>
            <div className="bg-[#0a1628] border border-white/12 rounded-2xl p-6 max-w-md w-full flex flex-col gap-4 shadow-2xl" onClick={e => e.stopPropagation()}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-sky-400" />
                  <span className="font-bold text-white">End-of-Shift Report</span>
                </div>
                <button onClick={() => setShiftReportOpen(false)} className="text-white/30 hover:text-white/70 transition"><X className="w-4 h-4" /></button>
              </div>
              <pre className="text-sm text-white/70 bg-[#0f1f38] border border-white/8 rounded-xl p-4 font-mono leading-relaxed whitespace-pre-wrap select-all">{reportText}</pre>
              <div className="flex gap-2">
                <button onClick={() => { navigator.clipboard.writeText(reportText); }} className="flex-1 bg-sky-600 hover:bg-sky-500 text-white font-bold py-2.5 rounded-xl text-sm transition flex items-center justify-center gap-2">
                  <MessageSquare className="w-3.5 h-3.5" /> Copy Report
                </button>
                <button onClick={() => setShiftReportOpen(false)} className="px-4 text-white/40 hover:text-white/70 transition text-sm">Close</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── Admin: Post Announcement ─────────────────────────────── */}
      {adminUnlocked && !isPastMonth && (
        <div className="fixed bottom-20 left-6 z-40 flex flex-col gap-2 max-w-xs w-full">
          <div className="bg-[#0a1628] border border-amber-500/20 rounded-2xl p-4 flex flex-col gap-3 shadow-xl">
            <div className="flex items-center gap-2">
              <Megaphone className="w-3.5 h-3.5 text-amber-400" />
              <span className="text-xs font-bold text-amber-300/80 uppercase tracking-widest">Broadcast</span>
            </div>
            <div className="flex gap-2">
              <input
                value={announcementMsg}
                onChange={e => setAnnouncementMsg(e.target.value)}
                placeholder="Message for all agents…"
                maxLength={200}
                className="flex-1 bg-[#0f1f38] border border-white/15 rounded-lg px-3 py-2 text-white text-xs placeholder-white/20 focus:outline-none focus:border-amber-500/50 transition"
              />
              <button
                disabled={announcementPosting || !announcementMsg.trim()}
                onClick={async () => {
                  if (!announcementMsg.trim()) return;
                  setAnnouncementPosting(true);
                  try {
                    await fetch("/api/counter/admin/announcements", {
                      method: "POST",
                      headers: { "Content-Type": "application/json", "x-admin-secret": adminSecret },
                      body: JSON.stringify({ message: announcementMsg.trim() }),
                    });
                    setAnnouncementMsg("");
                  } catch { /* */ }
                  finally { setAnnouncementPosting(false); }
                }}
                className="bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold px-3 py-2 rounded-lg text-xs transition whitespace-nowrap">
                {announcementPosting ? "…" : "Post"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─── Root export ────────────────────────────────────────────── */
export default function CallCounter() {
  const [session, setSession] = useState<Session | null>(() => {
    try {
      const r = localStorage.getItem(SESSION_KEY);
      if (!r) return null;
      const s = JSON.parse(r) as Partial<Session>;
      if (!s.token) { localStorage.removeItem(SESSION_KEY); return null; }
      return { id: s.id ?? "", username: s.username ?? "", plan: (s.plan as Plan) ?? "RMS", token: s.token };
    } catch { return null; }
  });
  function handleAuth(s: Session) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); setSession(s); }
  function handleLogout() { localStorage.removeItem(SESSION_KEY); setSession(null); }
  if (!session) return <AuthForm onAuth={handleAuth} />;
  return <CounterApp session={session} onLogout={handleLogout} onSessionUpdate={handleAuth} />;
}
