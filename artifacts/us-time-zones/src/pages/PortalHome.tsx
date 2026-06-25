import { useLocation } from "wouter";
import {
  Clock, PhoneCall, BarChart2, Trophy, Mic2, BookOpen,
  ArrowRight, Users, Zap, Star, CalendarClock, GraduationCap, BarChart3,
  Megaphone, X, ChevronLeft, ChevronRight, Phone, Timer, TrendingUp,
  DollarSign, Flame,
} from "lucide-react";
import { useState, useEffect } from "react";

/* ── Types ─────────────────────────────────────────────────────── */
interface Session  { id: string; username: string; plan?: string; token?: string; }
interface Announcement { id: string; message: string; postedAt: string; }
interface TodayStats   { callCount: number; talkSeconds: number; }
interface Goals        { dailyCallTarget: number; dailyTalkMinTarget: number; monthlyDealTarget: number; }
interface EnrollData   { dealCount: number; totalDebtCents: number; bonus: { eligible?: boolean; estimated?: number } | null; }
interface HistoryRow   { date: string; callCount: number; talkSeconds: number; }

/* ── App list ──────────────────────────────────────────────────── */
const APPS = [
  { path: "/time-zones",  label: "Time Zones",        description: "Live US time zone clocks with safe-to-call status and phone TZ detector.",          icon: Clock,        color: "from-sky-600/30 to-sky-800/10 border-sky-500/25",       iconColor: "text-sky-400",    badge: null },
  { path: "/queue",       label: "Call Queue",         description: "View and manage the live call queue. See who's waiting and assign callbacks.",       icon: PhoneCall,    color: "from-violet-600/30 to-violet-800/10 border-violet-500/25", iconColor: "text-violet-400", badge: null },
  { path: "/counter",     label: "Call Counter",       description: "Track daily calls and talk time, view pace projections, and end-of-shift reports.",  icon: BarChart2,    color: "from-emerald-600/30 to-emerald-800/10 border-emerald-500/25", iconColor: "text-emerald-400", badge: null },
  { path: "/leaderboard", label: "Leaderboard",        description: "Real-time agent rankings, performance streaks, and team competition stats.",         icon: Trophy,       color: "from-amber-600/30 to-amber-800/10 border-amber-500/25",   iconColor: "text-amber-400",  badge: "Live" },
  { path: "/tts",         label: "Text to Speech",     description: "Convert scripts and call phrases to audio for training and playback.",               icon: Mic2,         color: "from-rose-600/30 to-rose-800/10 border-rose-500/25",      iconColor: "text-rose-400",   badge: null },
  { path: "/knowledge",   label: "Knowledge",          description: "Enrollment guidelines, AI objection handler, verification checklists, and search.",  icon: BookOpen,     color: "from-teal-600/30 to-teal-800/10 border-teal-500/25",      iconColor: "text-teal-400",   badge: "AI" },
  { path: "/callbacks",   label: "Callback Scheduler", description: "Schedule timezone-aware callbacks and get alerted when they're due.",                icon: CalendarClock,color: "from-violet-600/30 to-indigo-800/10 border-indigo-500/25", iconColor: "text-indigo-400", badge: null },
  { path: "/trainer",     label: "Agent Trainer",      description: "Interactive quizzes covering Level Debt, A&S rules, no-fly creditors, and compliance.", icon: GraduationCap, color: "from-amber-600/30 to-yellow-800/10 border-yellow-500/25", iconColor: "text-yellow-400", badge: "Quiz" },
  { path: "/admin",       label: "Admin Analytics",    description: "Full analytics: KPIs, agent goals, conversion rate, enrollment trends, verifications.", icon: BarChart3,   color: "from-sky-600/30 to-cyan-800/10 border-cyan-500/25",      iconColor: "text-cyan-400",   badge: "Admin" },
];
const SLIDES = Math.ceil(APPS.length / 3);

/* ── Helpers ───────────────────────────────────────────────────── */
function fmtTime(s: number) {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function fmt$(cents: number) {
  return "$" + (cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 });
}

/* ── Sparkline ─────────────────────────────────────────────────── */
function Sparkline({ data, color = "#38bdf8" }: { data: number[]; color?: string }) {
  if (data.length < 2) return <div className="h-8 w-24 bg-white/3 rounded" />;
  const max = Math.max(...data, 1);
  const W = 120; const H = 32;
  const pts = data.map((v, i) =>
    `${(i / (data.length - 1)) * W},${H - (v / max) * (H - 2) - 1}`
  ).join(" ");
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="overflow-visible">
      <polyline fill="none" stroke={color} strokeWidth="1.5"
        strokeLinejoin="round" strokeLinecap="round" points={pts} />
    </svg>
  );
}

/* ── Goal bar ──────────────────────────────────────────────────── */
function GoalBar({ value, max, color = "bg-sky-500" }: { value: number; max: number; color?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div className="w-full h-1.5 bg-white/8 rounded-full overflow-hidden mt-1.5">
      <div className={`h-full rounded-full transition-all ${color}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

/* ── Broadcast board ───────────────────────────────────────────── */
function BroadcastBoard({ dismissed, onDismiss }: { dismissed: Set<string>; onDismiss: (id: string) => void }) {
  const [items, setItems] = useState<Announcement[]>([]);
  useEffect(() => {
    const token = (() => { try { return (JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { token?: string }).token; } catch { return undefined; } })();
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
    fetch("/api/counter/announcements", { headers })
      .then(r => r.ok ? r.json() : [])
      .then((d: unknown) => setItems(Array.isArray(d) ? (d as Announcement[]) : []))
      .catch(() => {});
  }, []);
  const visible = items.filter(a => !dismissed.has(a.id));
  if (!visible.length) return null;
  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-3">
        <Megaphone className="w-4 h-4 text-amber-400" />
        <h2 className="text-xs font-bold uppercase tracking-widest text-amber-400/70">Team Broadcasts</h2>
      </div>
      <div className="flex flex-col gap-2">
        {visible.map(a => (
          <div key={a.id} className="flex items-start gap-3 bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3.5">
            <p className="text-amber-200/80 text-sm flex-1 leading-relaxed">{a.message}</p>
            <button onClick={() => onDismiss(a.id)} className="text-amber-400/40 hover:text-amber-300 transition shrink-0 mt-0.5">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── My Stats ──────────────────────────────────────────────────── */
function MyStats({ session }: { session: Session }) {
  const [, navigate] = useLocation();
  const [today,   setToday]   = useState<TodayStats | null>(null);
  const [goals,   setGoals]   = useState<Goals>({ dailyCallTarget: 100, dailyTalkMinTarget: 150, monthlyDealTarget: 5 });
  const [enroll,  setEnroll]  = useState<EnrollData | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);

  const month = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    const id = session.id;
    const token = session.token;
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
    void Promise.all([
      fetch(`/api/counter/users/${id}/today`, { headers }).then(r => r.ok ? r.json() as Promise<TodayStats> : null),
      fetch(`/api/counter/users/${id}/goals`, { headers }).then(r => r.ok ? r.json() as Promise<Goals> : null),
      fetch(`/api/counter/users/${id}/enrollments?month=${month}`, { headers }).then(r => r.ok ? r.json() as Promise<EnrollData> : null),
      fetch(`/api/counter/users/${id}/history`, { headers }).then(r => r.ok ? r.json() as Promise<HistoryRow[]> : []),
    ]).then(([t, g, e, h]) => {
      if (t) setToday(t);
      if (g) setGoals(g);
      if (e) setEnroll(e);
      if (h) setHistory(h as HistoryRow[]);
    }).catch(() => {});
  }, [session.id, session.token, month]);

  /* streak — consecutive days with >0 calls going back from yesterday */
  const streak = (() => {
    const sorted = [...history].sort((a, b) => b.date.localeCompare(a.date));
    let count = 0;
    const expected = new Date();
    expected.setDate(expected.getDate() - 1);
    for (const row of sorted) {
      const exp = expected.toISOString().slice(0, 10);
      if (row.date === exp && row.callCount > 0) {
        count++;
        expected.setDate(expected.getDate() - 1);
      } else { break; }
    }
    return count;
  })();

  /* 14-day call sparkline including today */
  const sparkData = [
    ...[...history].sort((a, b) => a.date.localeCompare(b.date)).slice(-13).map(d => d.callCount),
    today?.callCount ?? 0,
  ];

  const calls  = today?.callCount  ?? 0;
  const talk   = today?.talkSeconds ?? 0;
  const deals  = enroll?.dealCount ?? 0;
  const debt   = enroll?.totalDebtCents ?? 0;
  const bonusEligible = enroll?.bonus?.eligible ?? false;
  const bonusEst      = enroll?.bonus?.estimated ?? 0;

  const callPct = Math.min(100, (calls / goals.dailyCallTarget) * 100);
  const talkPct = Math.min(100, ((talk / 60) / goals.dailyTalkMinTarget) * 100);
  const dealPct = Math.min(100, (deals / goals.monthlyDealTarget) * 100);

  return (
    <div className="mb-10">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-xs font-bold uppercase tracking-widest text-white/30">My Stats</h2>
        <span className="text-[10px] text-white/20">{month}</span>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-3">
        {/* Calls today */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <Phone className="w-4 h-4 text-sky-400" />
            <span className="text-[10px] text-white/20">{Math.round(callPct)}%</span>
          </div>
          <p className="text-2xl font-bold text-white leading-none">{calls}</p>
          <p className="text-[10px] text-white/30 mt-1">Calls Today</p>
          <GoalBar value={calls} max={goals.dailyCallTarget} color={callPct >= 100 ? "bg-emerald-500" : "bg-sky-500"} />
          <p className="text-[9px] text-white/18 mt-1">goal: {goals.dailyCallTarget}</p>
        </div>

        {/* Talk time */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <Timer className="w-4 h-4 text-violet-400" />
            <span className="text-[10px] text-white/20">{Math.round(talkPct)}%</span>
          </div>
          <p className="text-2xl font-bold text-white leading-none">{fmtTime(talk)}</p>
          <p className="text-[10px] text-white/30 mt-1">Talk Time</p>
          <GoalBar value={talk / 60} max={goals.dailyTalkMinTarget} color={talkPct >= 100 ? "bg-emerald-500" : "bg-violet-500"} />
          <p className="text-[9px] text-white/18 mt-1">goal: {goals.dailyTalkMinTarget}m</p>
        </div>

        {/* Month deals */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="w-4 h-4 text-emerald-400" />
            <span className="text-[10px] text-white/20">{Math.round(dealPct)}%</span>
          </div>
          <p className="text-2xl font-bold text-white leading-none">{deals}</p>
          <p className="text-[10px] text-white/30 mt-1">Deals (Month)</p>
          <GoalBar value={deals} max={goals.monthlyDealTarget} color={dealPct >= 100 ? "bg-emerald-500" : "bg-amber-400"} />
          <p className="text-[9px] text-white/18 mt-1">goal: {goals.monthlyDealTarget}</p>
        </div>

        {/* Debt + bonus */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-4">
          <div className="flex items-center justify-between mb-2">
            <DollarSign className="w-4 h-4 text-amber-400" />
            {bonusEligible && (
              <span className="text-[9px] font-bold text-emerald-400 border border-emerald-500/20 bg-emerald-500/8 rounded-full px-1.5 py-0.5">
                Eligible
              </span>
            )}
          </div>
          <p className="text-2xl font-bold text-white leading-none">{fmt$(debt)}</p>
          <p className="text-[10px] text-white/30 mt-1">Debt Enrolled</p>
          {bonusEst > 0 && (
            <p className="text-xs text-amber-400 font-bold mt-2">
              Est. bonus: ${bonusEst.toLocaleString("en-US", { maximumFractionDigits: 0 })}
            </p>
          )}
        </div>
      </div>

      {/* Streak + sparkline */}
      <div className="bg-[#0d1b30] border border-white/8 rounded-2xl px-5 py-4 flex items-center gap-5">
        {streak > 0 && (
          <div className="flex items-center gap-2 shrink-0 pr-4 border-r border-white/8">
            <Flame className="w-5 h-5 text-orange-400" />
            <div>
              <p className="text-white font-bold text-lg leading-none">{streak}</p>
              <p className="text-[10px] text-white/30">day streak</p>
            </div>
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-white/25 mb-2 uppercase tracking-wider">14-day call trend</p>
          <Sparkline data={sparkData} />
        </div>
        <button
          onClick={() => navigate("/counter")}
          className="text-xs font-semibold text-sky-400/50 hover:text-sky-300 transition shrink-0">
          Full stats →
        </button>
      </div>
    </div>
  );
}

/* ── App Carousel ──────────────────────────────────────────────── */
function AppCarousel() {
  const [, navigate] = useLocation();
  const [slide, setSlide] = useState(0);

  const prev = () => setSlide(s => Math.max(0, s - 1));
  const next = () => setSlide(s => Math.min(SLIDES - 1, s + 1));

  return (
    <div>
      {/* Header row */}
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xs font-bold uppercase tracking-widest text-white/30">Your Tools</h2>
        <div className="flex items-center gap-2">
          {/* Dot indicators */}
          <div className="flex items-center gap-1.5 mr-2">
            {Array.from({ length: SLIDES }, (_, i) => (
              <button
                key={i}
                onClick={() => setSlide(i)}
                className={`rounded-full transition-all duration-300 ${
                  i === slide ? "w-5 h-2 bg-sky-400" : "w-2 h-2 bg-white/15 hover:bg-white/30"
                }`}
              />
            ))}
          </div>
          {/* Arrow buttons */}
          <button
            onClick={prev} disabled={slide === 0}
            className="w-8 h-8 rounded-xl flex items-center justify-center border border-white/8 text-white/30 hover:text-white/70 hover:bg-white/5 disabled:opacity-20 disabled:cursor-not-allowed transition">
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            onClick={next} disabled={slide === SLIDES - 1}
            className="w-8 h-8 rounded-xl flex items-center justify-center border border-white/8 text-white/30 hover:text-white/70 hover:bg-white/5 disabled:opacity-20 disabled:cursor-not-allowed transition">
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sliding viewport */}
      <div className="overflow-hidden">
        <div
          className="flex transition-transform duration-500 ease-in-out"
          style={{ transform: `translateX(-${slide * 100}%)` }}>
          {Array.from({ length: SLIDES }, (_, si) => (
            <div key={si} className="w-full flex-shrink-0 grid grid-cols-1 sm:grid-cols-3 gap-4">
              {APPS.slice(si * 3, si * 3 + 3).map(({ path, label, description, icon: Icon, color, iconColor, badge }) => (
                <button
                  key={path}
                  onClick={() => navigate(path)}
                  className={`group relative text-left bg-gradient-to-br ${color} border rounded-2xl p-6 transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl hover:shadow-black/40 focus:outline-none focus:ring-2 focus:ring-sky-500/40`}>
                  {badge && (
                    <span className="absolute top-4 right-4 text-[9px] font-bold uppercase tracking-widest bg-white/10 text-white/60 border border-white/10 rounded-full px-2 py-0.5">
                      {badge}
                    </span>
                  )}
                  <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center mb-4 transition-transform duration-200 group-hover:scale-110">
                    <Icon className={`w-6 h-6 ${iconColor}`} />
                  </div>
                  <h3 className="text-base font-bold text-white mb-1.5">{label}</h3>
                  <p className="text-white/45 text-sm leading-relaxed">{description}</p>
                  <div className="flex items-center gap-1 mt-4 text-white/25 group-hover:text-white/50 transition">
                    <span className="text-xs font-semibold">Open</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                  </div>
                </button>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* Slide counter */}
      <p className="text-center text-[10px] text-white/15 mt-4">
        {slide + 1} / {SLIDES}
      </p>
    </div>
  );
}

/* ── Page root ─────────────────────────────────────────────────── */
export default function PortalHome() {
  const [time, setTime] = useState(new Date());
  const [session, setSession] = useState<Session | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(sessionStorage.getItem("dismissed-ann") ?? "[]")); }
    catch { return new Set(); }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem("counter-session-v1");
      if (raw) setSession(JSON.parse(raw) as Session);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  function dismissAnn(id: string) {
    const next = new Set(dismissed); next.add(id);
    setDismissed(next);
    sessionStorage.setItem("dismissed-ann", JSON.stringify([...next]));
  }

  const greeting = (() => {
    const h = time.getHours();
    if (h < 12) return "Good morning";
    if (h < 17) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div className="min-h-screen bg-[#070e1a]">
      {/* Hero header */}
      <div className="relative border-b border-white/6 bg-gradient-to-br from-[#0d1b30] via-[#070e1a] to-[#070e1a] overflow-hidden">
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 -left-24 w-96 h-96 bg-sky-500/8 rounded-full blur-3xl" />
          <div className="absolute top-0 right-0 w-72 h-72 bg-violet-500/6 rounded-full blur-3xl" />
        </div>
        <div className="relative max-w-6xl mx-auto px-6 py-10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold uppercase tracking-widest text-sky-400/60">
                  {time.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
                </span>
              </div>
              <h1 className="text-3xl font-bold text-white">
                {session ? `${greeting}, ${session.username}` : "Agent Portal"}
              </h1>
              <p className="text-white/40 mt-1 text-sm">
                {session
                  ? `${session.plan ? `${session.plan} · ` : ""}Select a tool below to get started.`
                  : "Sign in via Call Counter to unlock personalized tracking."}
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/8 rounded-xl px-4 py-2.5">
                <Users className="w-4 h-4 text-sky-400" />
                <span className="text-xs text-white/60">Team Active</span>
              </div>
              <div className="flex items-center gap-1.5 bg-white/5 border border-white/8 rounded-xl px-4 py-2.5">
                <Zap className="w-4 h-4 text-amber-400" />
                <span className="text-xs text-white/60">
                  {time.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}
                </span>
              </div>
              {session?.plan && (
                <div className="flex items-center gap-1.5 bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-2.5">
                  <Star className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-xs font-bold text-amber-400">{session.plan}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="max-w-6xl mx-auto px-6 py-10 flex flex-col gap-0">
        {/* Broadcasts */}
        <BroadcastBoard dismissed={dismissed} onDismiss={dismissAnn} />

        {/* My Stats (logged-in only) */}
        {session && <MyStats session={session} />}

      </div>
    </div>
  );
}
