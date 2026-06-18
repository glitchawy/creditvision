import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Home from "@/pages/Home";
import CallQueue from "@/pages/CallQueue";
import CallCounter from "@/pages/CallCounter";
import Leaderboard from "@/pages/Leaderboard";
import TextToSpeech from "@/pages/TextToSpeech";
import Knowledge from "@/pages/Knowledge";
import Admin from "@/pages/Admin";
import { Clock, PhoneCall, BarChart2, Trophy, Mic2, BookOpen, Shield } from "lucide-react";

const queryClient = new QueryClient();

function TabNav() {
  const [location, navigate] = useLocation();
  const tabs = [
    { path: "/",            label: "Time Zones",     icon: Clock },
    { path: "/queue",       label: "Call Queue",     icon: PhoneCall },
    { path: "/counter",     label: "Call Counter",   icon: BarChart2 },
    { path: "/leaderboard", label: "Leaderboard",    icon: Trophy },
    { path: "/tts",         label: "Text to Speech", icon: Mic2 },
    { path: "/knowledge",   label: "Knowledge",      icon: BookOpen },
  ];
  return (
    <div className="sticky top-0 z-50 bg-[#070e1a]/95 backdrop-blur border-b border-white/8">
      <div className="max-w-7xl mx-auto px-4 flex items-center gap-1 py-2">
        {tabs.map(({ path, label, icon: Icon }) => {
          const active = path === "/" ? location === "/" : location.startsWith(path);
          return (
            <button key={path} onClick={() => navigate(path)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition
                ${active ? "bg-sky-600 text-white shadow-lg shadow-sky-900/40" : "text-white/50 hover:text-white hover:bg-white/8"}`}>
              <Icon className="w-4 h-4" />
              {label}
            </button>
          );
        })}
        {/* Admin — subtle icon-only button */}
        <button onClick={() => navigate("/admin")}
          title="Admin Analytics"
          className={`ml-auto flex items-center justify-center w-9 h-9 rounded-xl transition
            ${location.startsWith("/admin") ? "bg-sky-600 text-white" : "text-white/20 hover:text-white/60 hover:bg-white/8"}`}>
          <Shield className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function Router() {
  return (
    <>
      <TabNav />
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/queue" component={CallQueue} />
        <Route path="/counter" component={CallCounter} />
        <Route path="/leaderboard" component={Leaderboard} />
        <Route path="/tts" component={TextToSpeech} />
        <Route path="/knowledge" component={Knowledge} />
        <Route path="/admin" component={Admin} />
        <Route component={NotFound} />
      </Switch>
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
