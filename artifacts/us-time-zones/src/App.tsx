import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useState, useEffect } from "react";
import NotFound from "@/pages/not-found";
import PortalHome from "@/pages/PortalHome";
import Home from "@/pages/Home";
import CallQueue from "@/pages/CallQueue";
import CallCounter from "@/pages/CallCounter";
import Leaderboard from "@/pages/Leaderboard";
import TextToSpeech from "@/pages/TextToSpeech";
import Knowledge from "@/pages/Knowledge";
import Admin from "@/pages/Admin";
import {
  Clock, PhoneCall, BarChart2, Trophy, Mic2, BookOpen, Shield,
  BookMarked, X, ChevronRight, LayoutGrid, LogOut, User,
} from "lucide-react";

const queryClient = new QueryClient();

/* ── Session ─────────────────────────────────────────────────── */
interface Session { id: string; username: string; plan?: string; }

function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  useEffect(() => {
    function load() {
      try {
        const raw = localStorage.getItem("counter-session-v1");
        setSession(raw ? (JSON.parse(raw) as Session) : null);
      } catch { setSession(null); }
    }
    load();
    window.addEventListener("storage", load);
    return () => window.removeEventListener("storage", load);
  }, []);
  return session;
}

/* ── Announcement Banner ─────────────────────────────────────── */
interface Announcement { id: string; message: string; postedAt: string; }

function AnnouncementBanner() {
  const [items, setItems] = useState<Announcement[]>([]);
  const [dismissed, setDismissed] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(sessionStorage.getItem("dismissed-ann") ?? "[]")); }
    catch { return new Set(); }
  });

  useEffect(() => {
    fetch("/api/counter/announcements")
      .then(r => r.ok ? r.json() : [])
      .then((d: unknown) => setItems(Array.isArray(d) ? (d as Announcement[]) : []))
      .catch(() => {});
  }, []);

  const visible = items.filter(a => !dismissed.has(a.id));
  if (!visible.length) return null;

  function dismiss(id: string) {
    const next = new Set(dismissed); next.add(id);
    setDismissed(next);
    sessionStorage.setItem("dismissed-ann", JSON.stringify([...next]));
  }

  return (
    <div className="flex flex-col">
      {visible.map(a => (
        <div key={a.id} className="flex items-center gap-3 bg-amber-500/12 border-b border-amber-500/20 px-4 py-2.5">
          <span className="text-amber-400 text-[11px] font-bold uppercase tracking-widest shrink-0">📢 Notice</span>
          <p className="text-amber-200/85 text-sm flex-1">{a.message}</p>
          <button onClick={() => dismiss(a.id)} className="text-amber-400/50 hover:text-amber-300 transition shrink-0">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ── Sticky Quick-Reference Panel ────────────────────────────── */
const QUICK_REF = [
  {
    title: "Fees & Programs",
    rows: [
      { k: "Level Debt (RMS)", v: "24% fee · 36–48 mo" },
      { k: "Kuber", v: "20% fee · 24–36 mo" },
      { k: "Pinnacle Legal PC", v: "27% fee · same rules as Level" },
    ],
  },
  {
    title: "Eligibility",
    rows: [
      { k: "Min debt", v: "$7,500 unsecured" },
      { k: "Eligible", v: "Credit cards, personal loans, medical, collections" },
      { k: "Ineligible", v: "Student loans, auto, mortgage, IRS/taxes" },
      { k: "Hardship req.", v: "Must show financial hardship" },
      { k: "Min age", v: "18+" },
    ],
  },
  {
    title: "Call Hours (local time)",
    rows: [
      { k: "Eastern",  v: "8 AM – 9 PM" },
      { k: "Central",  v: "8 AM – 9 PM" },
      { k: "Mountain", v: "8 AM – 9 PM" },
      { k: "Pacific",  v: "8 AM – 9 PM" },
      { k: "Alaska / Hawaii", v: "8 AM – 9 PM local" },
    ],
  },
  {
    title: "Verification Checklist",
    rows: [
      { k: "ID", v: "Full name, DOB, SSN last 4" },
      { k: "Debt confirmation", v: "Creditor, balance, account type" },
      { k: "Income", v: "Verifiable income or documented hardship" },
      { k: "Authorization", v: "Record verbal authorization on all calls" },
    ],
  },
];

function QuickRefPanel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(o => !o)}
        title="Quick Reference"
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2 bg-[#0d1b30] hover:bg-[#132238] border border-white/15 hover:border-sky-500/40 text-white/50 hover:text-white px-3 py-2.5 rounded-xl shadow-xl transition group"
      >
        <BookMarked className="w-4 h-4 text-sky-400/70 group-hover:text-sky-300" />
        <span className="text-xs font-bold hidden sm:block">Quick Ref</span>
        <ChevronRight className={`w-3 h-3 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 bg-black/30 z-40" onClick={() => setOpen(false)} />
          <div className="fixed bottom-0 right-0 w-full sm:w-[360px] max-h-[80vh] bg-[#0a1628] border-t border-l border-white/10 z-50 rounded-tl-2xl flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center gap-2 px-5 py-4 border-b border-white/8 shrink-0">
              <BookMarked className="w-4 h-4 text-sky-400" />
              <span className="text-sm font-bold text-white">Quick Reference</span>
              <button onClick={() => setOpen(false)} className="ml-auto text-white/30 hover:text-white/70 transition">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto flex flex-col gap-5 p-5">
              {QUICK_REF.map(section => (
                <div key={section.title}>
                  <h3 className="text-[10px] font-bold uppercase tracking-widest text-sky-400/60 mb-2.5">{section.title}</h3>
                  <div className="flex flex-col gap-1.5">
                    {section.rows.map(row => (
                      <div key={row.k} className="flex items-start justify-between gap-4">
                        <span className="text-white/40 text-xs shrink-0">{row.k}</span>
                        <span className="text-white/75 text-xs text-right">{row.v}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* ── Navigation ──────────────────────────────────────────────── */
function TopBar() {
  const [location, navigate] = useLocation();
  const session = useSession();

  const tabs = [
    { path: "/time-zones", label: "Time Zones",     icon: Clock },
    { path: "/queue",      label: "Call Queue",     icon: PhoneCall },
    { path: "/counter",    label: "Call Counter",   icon: BarChart2 },
    { path: "/leaderboard",label: "Leaderboard",    icon: Trophy },
    { path: "/tts",        label: "Text to Speech", icon: Mic2 },
    { path: "/knowledge",  label: "Knowledge",      icon: BookOpen },
  ];

  const isPortal = location === "/";

  function signOut() {
    localStorage.removeItem("counter-session-v1");
    window.dispatchEvent(new Event("storage"));
    navigate("/");
  }

  return (
    <div className="sticky top-0 z-50 bg-[#070e1a]/95 backdrop-blur border-b border-white/8">
      <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 py-2">

        {/* Portal home button */}
        <button
          onClick={() => navigate("/")}
          title="Portal Home"
          className={`flex items-center justify-center w-9 h-9 rounded-xl transition shrink-0 mr-1
            ${isPortal ? "bg-sky-600 text-white" : "text-white/30 hover:text-white/70 hover:bg-white/8"}`}
        >
          <LayoutGrid className="w-4 h-4" />
        </button>

        {/* Divider */}
        <div className="w-px h-5 bg-white/10 mr-1 shrink-0" />

        {/* Page tabs */}
        <div className="flex items-center gap-1 flex-1 overflow-x-auto scrollbar-none min-w-0">
          {tabs.map(({ path, label, icon: Icon }) => {
            const active = location.startsWith(path);
            return (
              <button key={path} onClick={() => navigate(path)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition whitespace-nowrap shrink-0
                  ${active ? "bg-sky-600 text-white shadow-lg shadow-sky-900/40" : "text-white/50 hover:text-white hover:bg-white/8"}`}>
                <Icon className="w-4 h-4" />
                <span className="hidden md:block">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Account info */}
        <div className="flex items-center gap-2 shrink-0 ml-2">
          {session ? (
            <>
              {session.plan && (
                <span className="hidden sm:block text-[10px] font-bold uppercase tracking-widest text-amber-400/70 border border-amber-500/20 bg-amber-500/8 rounded-full px-2.5 py-1">
                  {session.plan}
                </span>
              )}
              <div className="flex items-center gap-2 bg-white/5 border border-white/8 rounded-xl px-3 py-1.5">
                <div className="w-6 h-6 rounded-full bg-sky-600/60 flex items-center justify-center shrink-0">
                  <span className="text-[10px] font-bold text-white uppercase">
                    {session.username.charAt(0)}
                  </span>
                </div>
                <span className="text-xs font-semibold text-white/70 hidden sm:block max-w-[100px] truncate">
                  {session.username}
                </span>
                <button onClick={signOut} title="Sign out" className="text-white/25 hover:text-white/60 transition ml-1">
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </>
          ) : (
            <button
              onClick={() => navigate("/counter")}
              className="flex items-center gap-1.5 text-xs font-semibold text-white/40 hover:text-white/70 bg-white/5 border border-white/8 hover:border-white/15 rounded-xl px-3 py-1.5 transition"
            >
              <User className="w-3.5 h-3.5" />
              <span className="hidden sm:block">Sign In</span>
            </button>
          )}

          {/* Admin */}
          <button onClick={() => navigate("/admin")}
            title="Admin Analytics"
            className={`flex items-center justify-center w-9 h-9 rounded-xl transition
              ${location.startsWith("/admin") ? "bg-sky-600 text-white" : "text-white/20 hover:text-white/60 hover:bg-white/8"}`}>
            <Shield className="w-4 h-4" />
          </button>
        </div>

      </div>
    </div>
  );
}

function Router() {
  return (
    <>
      <TopBar />
      <AnnouncementBanner />
      <Switch>
        <Route path="/" component={PortalHome} />
        <Route path="/time-zones" component={Home} />
        <Route path="/queue" component={CallQueue} />
        <Route path="/counter" component={CallCounter} />
        <Route path="/leaderboard" component={Leaderboard} />
        <Route path="/tts" component={TextToSpeech} />
        <Route path="/knowledge" component={Knowledge} />
        <Route path="/admin" component={Admin} />
        <Route component={NotFound} />
      </Switch>
      <QuickRefPanel />
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
