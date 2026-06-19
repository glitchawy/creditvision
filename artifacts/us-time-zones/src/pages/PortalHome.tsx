import { useLocation } from "wouter";
import {
  Clock, PhoneCall, BarChart2, Trophy, Mic2, BookOpen,
  ArrowRight, Users, Zap, Star, CalendarClock, GraduationCap, BarChart3,
  Megaphone, X,
} from "lucide-react";
import { useState, useEffect } from "react";

interface Session { id: string; username: string; plan?: string; }
interface Announcement { id: string; message: string; postedAt: string; }

const APPS = [
  {
    path: "/time-zones",
    label: "Time Zones",
    description: "Live US time zone clocks with safe-to-call status and phone TZ detector.",
    icon: Clock,
    color: "from-sky-600/30 to-sky-800/10 border-sky-500/25",
    iconColor: "text-sky-400",
    badge: null,
  },
  {
    path: "/queue",
    label: "Call Queue",
    description: "View and manage the live call queue. See who's waiting and assign callbacks.",
    icon: PhoneCall,
    color: "from-violet-600/30 to-violet-800/10 border-violet-500/25",
    iconColor: "text-violet-400",
    badge: null,
  },
  {
    path: "/counter",
    label: "Call Counter",
    description: "Track daily calls and talk time, view pace projections, and end-of-shift reports.",
    icon: BarChart2,
    color: "from-emerald-600/30 to-emerald-800/10 border-emerald-500/25",
    iconColor: "text-emerald-400",
    badge: null,
  },
  {
    path: "/leaderboard",
    label: "Leaderboard",
    description: "Real-time agent rankings, performance streaks, and team competition stats.",
    icon: Trophy,
    color: "from-amber-600/30 to-amber-800/10 border-amber-500/25",
    iconColor: "text-amber-400",
    badge: "Live",
  },
  {
    path: "/tts",
    label: "Text to Speech",
    description: "Convert scripts and call phrases to audio for training and playback.",
    icon: Mic2,
    color: "from-rose-600/30 to-rose-800/10 border-rose-500/25",
    iconColor: "text-rose-400",
    badge: null,
  },
  {
    path: "/knowledge",
    label: "Knowledge",
    description: "Enrollment guidelines, AI objection handler, verification checklists, and search.",
    icon: BookOpen,
    color: "from-teal-600/30 to-teal-800/10 border-teal-500/25",
    iconColor: "text-teal-400",
    badge: "AI",
  },
  {
    path: "/callbacks",
    label: "Callback Scheduler",
    description: "Schedule timezone-aware callbacks and get alerted when they're due.",
    icon: CalendarClock,
    color: "from-violet-600/30 to-indigo-800/10 border-indigo-500/25",
    iconColor: "text-indigo-400",
    badge: null,
  },
  {
    path: "/trainer",
    label: "Agent Trainer",
    description: "Interactive quizzes covering Level Debt, A&S rules, no-fly creditors, and compliance.",
    icon: GraduationCap,
    color: "from-amber-600/30 to-yellow-800/10 border-yellow-500/25",
    iconColor: "text-yellow-400",
    badge: "Quiz",
  },
  {
    path: "/admin",
    label: "Admin Analytics",
    description: "Full analytics: KPIs, agent goals, conversion rate, enrollment trends, verifications, and competitions.",
    icon: BarChart3,
    color: "from-sky-600/30 to-cyan-800/10 border-cyan-500/25",
    iconColor: "text-cyan-400",
    badge: "Admin",
  },
];

function BroadcastBoard({ dismissed, onDismiss }: { dismissed: Set<string>; onDismiss: (id: string) => void }) {
  const [items, setItems] = useState<Announcement[]>([]);
  useEffect(() => {
    fetch("/api/counter/announcements")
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

export default function PortalHome() {
  const [, navigate] = useLocation();
  const [session, setSession] = useState<Session | null>(null);
  const [time, setTime] = useState(new Date());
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
                  ? "Select a tool below to get started."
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
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-6 py-10">
        {/* Broadcast board */}
        <BroadcastBoard dismissed={dismissed} onDismiss={dismissAnn} />

        {/* App tiles */}
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xs font-bold uppercase tracking-widest text-white/30">Your Tools</h2>
          {session?.plan && (
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-amber-400/70 border border-amber-500/20 bg-amber-500/8 rounded-full px-2.5 py-1">
              <Star className="w-3 h-3" /> {session.plan}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {APPS.map(({ path, label, description, icon: Icon, color, iconColor, badge }) => (
            <button
              key={path}
              onClick={() => navigate(path)}
              className={`group relative text-left bg-gradient-to-br ${color} border rounded-2xl p-6 transition-all duration-200 hover:scale-[1.02] hover:shadow-2xl hover:shadow-black/40 focus:outline-none focus:ring-2 focus:ring-sky-500/40`}
            >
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
      </div>
    </div>
  );
}
