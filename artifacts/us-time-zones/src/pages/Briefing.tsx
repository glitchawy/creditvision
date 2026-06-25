import { useState, useEffect, useCallback } from "react";
import { useLocation } from "wouter";
import { Clock, PhoneCall, DollarSign, Trophy, Megaphone, ArrowLeft, RefreshCw } from "lucide-react";

const SESSION_KEY = "counter-session-v1";
interface Session { id: string; username: string; plan?: string; token?: string; }

interface LeaderboardEntry {
  userId: string; username: string; plan: string;
  todayCallCount: number; todayTalkSeconds: number;
  monthDealCount: number; monthEnrolledDebtCents: number;
}
interface Announcement { id: string; message: string; createdAt: string; }

function fmtClockTime(d: Date) {
  return d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true });
}
function fmtDate(d: Date) {
  return d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" });
}
function fmtDur(s: number) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}
function fmtMoney(cents: number) {
  return "$" + Math.round(cents / 100).toLocaleString("en-US");
}

const MEDAL = ["🥇", "🥈", "🥉"];

export default function Briefing() {
  const [, navigate] = useLocation();
  const session = (() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "") as Session; } catch { return null; }
  })();

  const [now, setNow] = useState(new Date());
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [lastRefresh, setLastRefresh] = useState(new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const fetchData = useCallback(async () => {
    const h: Record<string, string> = session?.token ? { Authorization: `Bearer ${session.token}` } : {};
    const [lbRes, annRes] = await Promise.allSettled([
      fetch("/api/counter/leaderboard", { headers: h }),
      fetch("/api/counter/announcements", { headers: h }),
    ]);
    if (lbRes.status === "fulfilled" && lbRes.value.ok)
      setLeaderboard(await lbRes.value.json() as LeaderboardEntry[]);
    if (annRes.status === "fulfilled" && annRes.value.ok)
      setAnnouncements(await annRes.value.json() as Announcement[]);
    setLastRefresh(new Date());
  }, [session?.token]);

  useEffect(() => {
    void fetchData();
    const t = setInterval(() => void fetchData(), 30_000);
    return () => clearInterval(t);
  }, [fetchData]);

  const top5        = leaderboard.slice(0, 5);
  const totalCalls  = leaderboard.reduce((s, a) => s + a.todayCallCount, 0);
  const totalTalk   = leaderboard.reduce((s, a) => s + a.todayTalkSeconds, 0);
  const totalDeals  = leaderboard.reduce((s, a) => s + a.monthDealCount, 0);
  const totalDebt   = leaderboard.reduce((s, a) => s + a.monthEnrolledDebtCents, 0);
  const activeAnn   = announcements.slice(0, 4);

  const statCards = [
    { icon: PhoneCall,  label: "Calls Today",       value: totalCalls.toLocaleString(), colorText: "text-sky-400",     colorBg: "bg-sky-500/8 border-sky-500/15"       },
    { icon: Clock,      label: "Total Talk Time",    value: fmtDur(totalTalk),           colorText: "text-violet-400",  colorBg: "bg-violet-500/8 border-violet-500/15" },
    { icon: Trophy,     label: "Deals This Month",   value: totalDeals.toLocaleString(), colorText: "text-emerald-400", colorBg: "bg-emerald-500/8 border-emerald-500/15"},
    { icon: DollarSign, label: "Debt Enrolled",      value: fmtMoney(totalDebt),         colorText: "text-amber-400",   colorBg: "bg-amber-500/8 border-amber-500/15"   },
  ];

  return (
    <div className="min-h-screen bg-[#020a18] text-white flex flex-col">
      {/* Top bar */}
      <div className="flex items-center justify-between px-6 pt-4 pb-2 border-b border-white/5">
        <button onClick={() => navigate("/")}
          className="flex items-center gap-1.5 text-white/20 hover:text-white/50 text-sm transition">
          <ArrowLeft className="w-3.5 h-3.5" /> Portal
        </button>
        <span className="text-[10px] font-bold uppercase tracking-widest text-white/20">Morning Briefing</span>
        <button onClick={() => void fetchData()}
          className="flex items-center gap-1.5 text-[11px] text-white/20 hover:text-white/45 transition">
          <RefreshCw className="w-3 h-3" />
          {lastRefresh.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}
        </button>
      </div>

      <div className="flex-1 px-6 pb-8 flex flex-col gap-6 max-w-6xl mx-auto w-full">
        {/* Live clock */}
        <div className="text-center py-6">
          <div className="text-7xl md:text-8xl font-black text-white tracking-tight tabular-nums leading-none drop-shadow-2xl">
            {fmtClockTime(now)}
          </div>
          <div className="mt-3 text-white/35 text-lg font-medium">{fmtDate(now)}</div>
        </div>

        {/* Team stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {statCards.map(({ icon: Icon, label, value, colorText, colorBg }) => (
            <div key={label} className={`border rounded-2xl p-5 text-center ${colorBg}`}>
              <Icon className={`w-5 h-5 ${colorText} mx-auto mb-2.5`} />
              <div className="text-3xl md:text-4xl font-black text-white leading-none">{value}</div>
              <div className="text-xs text-white/35 mt-2 font-medium">{label}</div>
            </div>
          ))}
        </div>

        {/* Leaderboard + Announcements */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 flex-1">

          {/* Leaderboard */}
          <div className="bg-[#060f1e] border border-white/8 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Trophy className="w-4 h-4 text-amber-400" />
              <h2 className="font-bold text-white text-sm uppercase tracking-widest">Top Performers</h2>
            </div>
            <div className="flex flex-col gap-0">
              {top5.length === 0 ? (
                <p className="text-white/25 text-sm py-4 text-center">No data yet — check back soon</p>
              ) : top5.map((a, i) => (
                <div key={a.userId} className="flex items-center gap-3 py-3 border-b border-white/5 last:border-0">
                  <span className="text-xl w-8 text-center shrink-0">
                    {MEDAL[i] ?? <span className="text-white/30 text-sm font-bold">{i + 1}</span>}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-white text-base truncate">{a.username}</p>
                    <p className="text-xs text-white/35 mt-0.5">{a.todayCallCount.toLocaleString()} calls · {fmtDur(a.todayTalkSeconds)} talk</p>
                  </div>
                  {a.monthDealCount > 0 && (
                    <div className="text-sm font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-xl whitespace-nowrap">
                      {a.monthDealCount} deal{a.monthDealCount !== 1 ? "s" : ""}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Announcements */}
          <div className="bg-[#060f1e] border border-white/8 rounded-2xl p-5 flex flex-col gap-4">
            <div className="flex items-center gap-2">
              <Megaphone className="w-4 h-4 text-sky-400" />
              <h2 className="font-bold text-white text-sm uppercase tracking-widest">Announcements</h2>
            </div>
            <div className="flex flex-col gap-3">
              {activeAnn.length === 0 ? (
                <p className="text-white/25 text-sm py-4 text-center">No announcements at this time</p>
              ) : activeAnn.map(ann => (
                <div key={ann.id} className="p-4 bg-sky-500/5 border border-sky-500/12 rounded-xl">
                  <p className="text-sm text-white/75 leading-relaxed">{ann.message}</p>
                </div>
              ))}
            </div>
          </div>

        </div>
      </div>
    </div>
  );
}
