import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useState, useEffect, useRef } from "react";
import NotFound from "@/pages/not-found";
import PortalHome from "@/pages/PortalHome";
import HomePage from "@/pages/Home";
import CallQueue from "@/pages/CallQueue";
import CallCounter from "@/pages/CallCounter";
import Leaderboard from "@/pages/Leaderboard";
import TextToSpeech from "@/pages/TextToSpeech";
import Knowledge from "@/pages/Knowledge";
import Admin from "@/pages/Admin";
import Callbacks from "@/pages/Callbacks";
import Trainer from "@/pages/Trainer";
import {
  Shield, BookMarked, X, ChevronRight, LogOut, User,
  Bot, Send, Loader2, Clock, BarChart2, Trophy, BookOpen, Home, DollarSign,
  Search, ClipboardCheck, MessageCircle, Zap, History,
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

/* ── Floating AI Chat Panel ──────────────────────────────────── */
interface ChatMsg { role: "user" | "assistant"; text: string; }

function AIChatPanel() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<ChatMsg[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  async function send() {
    const q = input.trim();
    if (!q || streaming) return;
    setInput("");
    setMsgs(m => [...m, { role: "user", text: q }]);
    setStreaming(true);
    setMsgs(m => [...m, { role: "assistant", text: "" }]);

    try {
      const resp = await fetch("/api/knowledge/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q }),
      });
      const reader = resp.body?.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (reader) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") break;
          try {
            const { text, error } = JSON.parse(payload) as { text?: string; error?: string };
            if (error) { setMsgs(m => { const c = [...m]; c[c.length - 1] = { role: "assistant", text: "⚠️ " + error }; return c; }); break; }
            if (text) setMsgs(m => { const c = [...m]; c[c.length - 1] = { ...c[c.length - 1], text: c[c.length - 1].text + text }; return c; });
          } catch { /* ignore parse errors */ }
        }
      }
    } catch {
      setMsgs(m => { const c = [...m]; c[c.length - 1] = { role: "assistant", text: "⚠️ Connection error." }; return c; });
    } finally {
      setStreaming(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  function onKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void send(); }
  }

  return (
    <>
      {/* Trigger button — sits above Quick Ref */}
      <button
        onClick={() => setOpen(o => !o)}
        title="AI Assistant"
        className="fixed bottom-[4.75rem] right-6 z-40 flex items-center gap-2 bg-[#0d1b30] hover:bg-[#132238] border border-white/15 hover:border-sky-500/40 text-white/50 hover:text-white px-3 py-2.5 rounded-xl shadow-xl transition group"
      >
        <Bot className="w-4 h-4 text-sky-400/70 group-hover:text-sky-300" />
        <span className="text-xs font-bold hidden sm:block">AI Chat</span>
        <ChevronRight className={`w-3 h-3 transition-transform duration-200 ${open ? "rotate-90" : ""}`} />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 bg-black/30 z-40" onClick={() => setOpen(false)} />
          <div className="fixed bottom-0 right-0 w-full sm:w-[400px] h-[70vh] bg-[#0a1628] border-t border-l border-white/10 z-50 rounded-tl-2xl flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="flex items-center gap-2 px-5 py-4 border-b border-white/8 shrink-0">
              <Bot className="w-4 h-4 text-sky-400" />
              <span className="text-sm font-bold text-white">AI Assistant</span>
              <span className="ml-1 text-[10px] font-bold uppercase tracking-widest text-sky-400/50 border border-sky-500/20 bg-sky-500/8 rounded-full px-2 py-0.5">Enrollment Expert</span>
              <button onClick={() => setOpen(false)} className="ml-auto text-white/30 hover:text-white/70 transition">
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-3">
              {msgs.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-sky-600/20 border border-sky-500/20 flex items-center justify-center">
                    <Bot className="w-6 h-6 text-sky-400" />
                  </div>
                  <p className="text-white/30 text-sm max-w-[260px] leading-relaxed">
                    Ask me anything about enrollment guidelines, creditor rules, or compliance.
                  </p>
                  <div className="flex flex-col gap-2 w-full max-w-[280px] mt-1">
                    {["Is Discover acceptable for Level Debt?", "What's the minimum debt for Arnold & Smith?", "Can I enroll a federal student loan?"].map(q => (
                      <button key={q} onClick={() => { setInput(q); inputRef.current?.focus(); }}
                        className="text-left text-xs text-white/50 hover:text-white/80 bg-white/4 hover:bg-white/8 border border-white/8 rounded-xl px-3 py-2 transition">
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {msgs.map((m, i) => (
                <div key={i} className={`flex gap-2.5 ${m.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
                  <div className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold
                    ${m.role === "user" ? "bg-sky-600/60 text-white" : "bg-white/8 text-white/40"}`}>
                    {m.role === "user" ? "U" : <Bot className="w-3.5 h-3.5" />}
                  </div>
                  <div className={`max-w-[80%] text-sm leading-relaxed px-3.5 py-2.5 rounded-2xl whitespace-pre-wrap
                    ${m.role === "user"
                      ? "bg-sky-600/25 text-white/90 rounded-tr-sm"
                      : "bg-white/6 text-white/75 rounded-tl-sm"}`}>
                    {m.text || (streaming && i === msgs.length - 1 ? <Loader2 className="w-3.5 h-3.5 animate-spin text-white/30" /> : "")}
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="shrink-0 border-t border-white/8 px-4 py-3 flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={onKey}
                placeholder="Ask about enrollment guidelines…"
                rows={1}
                className="flex-1 bg-white/6 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white/80 placeholder-white/25 resize-none focus:outline-none focus:border-sky-500/40 leading-relaxed"
                style={{ maxHeight: "100px", overflowY: "auto" }}
              />
              <button onClick={() => void send()} disabled={!input.trim() || streaming}
                className="shrink-0 w-9 h-9 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-30 disabled:cursor-not-allowed text-white flex items-center justify-center transition">
                {streaming ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </>
      )}
    </>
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

/* ── Knowledge sub-nav ───────────────────────────────────────── */
const KNOWLEDGE_NAV = [
  { id: "_hub",      label: "Hub",               icon: BookOpen,       path: "/knowledge"           },
  { id: "book",      label: "Book of Knowledge",  icon: BookOpen,       path: "/knowledge/book"      },
  { id: "search",    label: "Search",             icon: Search,         path: "/knowledge/search"    },
  { id: "verify",    label: "Verify",             icon: ClipboardCheck, path: "/knowledge/verify"    },
  { id: "ai",        label: "AI Assistant",       icon: MessageCircle,  path: "/knowledge/ai"        },
  { id: "objection", label: "Objections",         icon: Zap,            path: "/knowledge/objection" },
  { id: "history",   label: "History",            icon: History,        path: "/knowledge/history"   },
];

function KnowledgeSubNav() {
  const [location, navigate] = useLocation();
  return (
    <div className="bg-[#060d1c]/80 border-b border-white/[0.05] overflow-x-auto">
      <div className="max-w-4xl mx-auto px-4 flex gap-0.5 py-2">
        {KNOWLEDGE_NAV.map(({ id, label, icon: Icon, path }) => {
          const active =
            id === "_hub"
              ? location === "/knowledge"
              : location === path;
          const isPurple = id === "ai" || id === "objection";
          return (
            <button
              key={id}
              onClick={() => navigate(path)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all border ${
                active
                  ? isPurple
                    ? "bg-violet-500/12 text-violet-300 border-violet-500/20"
                    : "bg-emerald-500/12 text-emerald-300 border-emerald-500/20"
                  : "text-white/35 hover:text-white/65 hover:bg-white/5 border-transparent"
              }`}
            >
              <Icon className="w-3 h-3" />
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ── Nav config ─────────────────────────────────────────────── */
const NAV_LINKS = [
  { path: "/time-zones",          label: "Time Zones",  icon: Clock         },
  { path: "/counter",             label: "Counter",     icon: BarChart2     },
  { path: "/enrollments",         label: "Enrollments", icon: DollarSign    },
  { path: "/leaderboard",         label: "Leaderboard", icon: Trophy        },
  { path: "/knowledge/book",      label: "Book",        icon: BookOpen      },
  { path: "/knowledge/search",    label: "Search",      icon: Search        },
  { path: "/knowledge/verify",    label: "Verify",      icon: ClipboardCheck},
  { path: "/knowledge/ai",        label: "AI Chat",     icon: MessageCircle },
  { path: "/knowledge/objection", label: "Objections",  icon: Zap           },
  { path: "/knowledge/history",   label: "History",     icon: History       },
];

/* ── Navigation ──────────────────────────────────────────────── */
function TopBar() {
  const [location, navigate] = useLocation();
  const session = useSession();
  const [menuOpen, setMenuOpen] = useState(false);

  const isHome = location === "/";

  function signOut() {
    localStorage.removeItem("counter-session-v1");
    window.dispatchEvent(new Event("storage"));
    navigate("/");
  }

  const initials = session?.username ? session.username.slice(0, 2).toUpperCase() : "";

  return (
    <div className="sticky top-0 z-50">
      {/* Main bar */}
      <div className="bg-[#060d1c]/96 backdrop-blur-xl border-b border-white/[0.07]">
        <div className="max-w-7xl mx-auto px-4 h-14 flex items-center gap-3">

          {/* Brand */}
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2.5 shrink-0 group mr-2"
          >
            <div className={`w-8 h-8 rounded-xl flex items-center justify-center transition-all duration-200
              ${isHome ? "bg-sky-500 shadow-lg shadow-sky-500/30" : "bg-sky-600/20 border border-sky-500/20 group-hover:bg-sky-500/30"}`}>
              <Home className={`w-4 h-4 transition-colors ${isHome ? "text-white" : "text-sky-400"}`} />
            </div>
            <span className="text-sm font-bold text-white/80 group-hover:text-white transition hidden sm:block tracking-tight">
              Agent Portal
            </span>
          </button>

          {/* Divider */}
          <div className="w-px h-5 bg-white/8 hidden sm:block shrink-0" />

          {/* Nav links — desktop */}
          <nav className="hidden md:flex items-center gap-0.5 flex-1">
            {NAV_LINKS.map(({ path, label, icon: Icon }) => {
              const active = location.startsWith(path);
              return (
                <button
                  key={path}
                  onClick={() => navigate(path)}
                  className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150
                    ${active
                      ? "text-white bg-white/8"
                      : "text-white/40 hover:text-white/75 hover:bg-white/5"
                    }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${active ? "text-sky-400" : ""}`} />
                  {label}
                  {active && (
                    <span className="absolute bottom-0 left-3 right-3 h-px bg-sky-400/60 rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 md:hidden" />

          {/* Right section */}
          <div className="flex items-center gap-1.5 shrink-0">

            {/* Admin icon */}
            <button
              onClick={() => navigate("/admin")}
              title="Admin Analytics"
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all duration-150
                ${location.startsWith("/admin")
                  ? "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                  : "text-white/25 hover:text-white/60 hover:bg-white/6"}`}
            >
              <Shield className="w-3.5 h-3.5" />
            </button>

            {/* User section */}
            {session ? (
              <div className="flex items-center gap-1.5">
                {session.plan && (
                  <span className="hidden lg:flex items-center text-[9px] font-black uppercase tracking-widest text-amber-400 border border-amber-500/25 bg-amber-500/8 rounded-full px-2 py-0.5">
                    {session.plan}
                  </span>
                )}
                <div className="flex items-center gap-2 bg-white/5 border border-white/8 hover:border-white/15 rounded-xl pl-1 pr-2.5 py-1 transition group cursor-default">
                  <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-sky-500 to-blue-600 flex items-center justify-center shrink-0 shadow-sm">
                    <span className="text-[9px] font-black text-white">{initials}</span>
                  </div>
                  <span className="text-xs font-semibold text-white/65 hidden sm:block max-w-[96px] truncate leading-none">
                    {session.username}
                  </span>
                  <button
                    onClick={signOut}
                    title="Sign out"
                    className="text-white/20 hover:text-rose-400 transition ml-0.5">
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => navigate("/counter")}
                className="flex items-center gap-1.5 text-xs font-semibold text-sky-400/70 hover:text-sky-300 bg-sky-500/8 hover:bg-sky-500/15 border border-sky-500/20 hover:border-sky-500/35 rounded-xl px-3 py-1.5 transition"
              >
                <User className="w-3.5 h-3.5" />
                <span className="hidden sm:block">Sign In</span>
              </button>
            )}

            {/* Mobile menu toggle */}
            <button
              onClick={() => setMenuOpen(o => !o)}
              className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-white/30 hover:text-white/60 hover:bg-white/6 transition"
            >
              <div className="flex flex-col gap-1">
                <span className={`block w-4 h-px bg-current transition-all ${menuOpen ? "rotate-45 translate-y-[5px]" : ""}`} />
                <span className={`block w-4 h-px bg-current transition-all ${menuOpen ? "opacity-0" : ""}`} />
                <span className={`block w-4 h-px bg-current transition-all ${menuOpen ? "-rotate-45 -translate-y-[5px]" : ""}`} />
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Mobile dropdown */}
      {menuOpen && (
        <div className="md:hidden bg-[#060d1c]/98 border-b border-white/8 px-4 py-3 flex flex-col gap-1">
          {NAV_LINKS.map(({ path, label, icon: Icon }) => {
            const active = location.startsWith(path);
            return (
              <button
                key={path}
                onClick={() => { navigate(path); setMenuOpen(false); }}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold text-left transition
                  ${active ? "bg-white/8 text-white" : "text-white/50 hover:bg-white/5 hover:text-white/80"}`}
              >
                <Icon className={`w-4 h-4 ${active ? "text-sky-400" : "text-white/30"}`} />
                {label}
              </button>
            );
          })}
        </div>
      )}

      {/* Active page accent line */}
      {!isHome && (
        <div className="h-px bg-gradient-to-r from-transparent via-sky-500/30 to-transparent" />
      )}
    </div>
  );
}

function Router() {
  const [location] = useLocation();
  return (
    <>
      <TopBar />
      <AnnouncementBanner />
      {location.startsWith("/knowledge") && <KnowledgeSubNav />}
      <Switch>
        <Route path="/" component={PortalHome} />
        <Route path="/time-zones" component={HomePage} />
        <Route path="/queue" component={CallQueue} />
        <Route path="/counter" component={CallCounter} />
        <Route path="/enrollments" component={CallCounter} />
        <Route path="/leaderboard" component={Leaderboard} />
        <Route path="/tts" component={TextToSpeech} />
        <Route path="/knowledge" component={Knowledge} />
        <Route path="/knowledge/:section" component={Knowledge} />
        <Route path="/callbacks" component={Callbacks} />
        <Route path="/trainer" component={Trainer} />
        <Route path="/admin" component={Admin} />
        <Route component={NotFound} />
      </Switch>
      <AIChatPanel />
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
