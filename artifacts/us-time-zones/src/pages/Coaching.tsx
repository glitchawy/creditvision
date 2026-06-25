import { useState, useEffect, useCallback } from "react";
import {
  ClipboardList, Plus, X, ChevronDown, Calendar, Edit2, Trash2,
  Eye, EyeOff, RefreshCw, Lock, Shield, User,
} from "lucide-react";

const SESSION_KEY = "counter-session-v1";
interface Session { id: string; username: string; plan?: string; token?: string; }

interface CoachingSession {
  id: string; agentId: string; agentUsername: string;
  coachId: string | null; coachName: string;
  callDate: string; callReference: string;
  scoreCompliance: number; scoreCommunication: number; scoreProductKnowledge: number;
  scoreObjectionHandling: number; scoreClosing: number; overallScore: number;
  strengths: string; improvements: string; actionItems: string;
  isPublished: number; createdAt: string;
}
interface Agent { id: string; username: string; plan: string; }

const CATEGORIES = [
  { key: "scoreCompliance"       as const, label: "Compliance"         },
  { key: "scoreCommunication"    as const, label: "Communication"      },
  { key: "scoreProductKnowledge" as const, label: "Product Knowledge"  },
  { key: "scoreObjectionHandling"as const, label: "Objection Handling" },
  { key: "scoreClosing"          as const, label: "Closing Skills"     },
];
type CatKey = typeof CATEGORIES[number]["key"];

function scoreCls(s: number) {
  if (s >= 5) return { text: "text-sky-400",     bg: "bg-sky-500/15 border-sky-500/25"     };
  if (s >= 4) return { text: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/25" };
  if (s >= 3) return { text: "text-yellow-400",  bg: "bg-yellow-500/15 border-yellow-500/25"  };
  if (s >= 2) return { text: "text-orange-400",  bg: "bg-orange-500/15 border-orange-500/25"  };
  return        { text: "text-red-400",           bg: "bg-red-500/15 border-red-500/25"        };
}

function ScoreSelector({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex gap-1.5">
      {[1,2,3,4,5].map(n => {
        const cls = scoreCls(n);
        return (
          <button key={n} type="button" onClick={() => onChange(n)}
            className={`w-9 h-9 rounded-lg text-sm font-bold border transition
              ${value === n ? `${cls.bg} ${cls.text}` : "bg-white/3 border-white/10 text-white/30 hover:bg-white/8 hover:text-white/60"}`}>
            {n}
          </button>
        );
      })}
    </div>
  );
}

function SessionCard({ s, canManage, onEdit, onDelete, onTogglePublish }: {
  s: CoachingSession; canManage: boolean;
  onEdit: () => void; onDelete: () => void; onTogglePublish: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const cls = scoreCls(s.overallScore);
  return (
    <div className={`bg-[#0d1b30] border rounded-2xl overflow-hidden ${s.isPublished ? "border-white/10" : "border-amber-500/20"}`}>
      <div className="flex items-center gap-3 px-5 py-4 cursor-pointer" onClick={() => setExpanded(e => !e)}>
        <div className={`w-12 h-12 rounded-xl border flex flex-col items-center justify-center shrink-0 ${cls.bg}`}>
          <span className={`text-xl font-black leading-none ${cls.text}`}>{s.overallScore || "—"}</span>
          <span className="text-[9px] text-white/25">/ 5</span>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-white text-sm">{s.agentUsername}</span>
            {!s.isPublished && (
              <span className="text-[9px] font-bold uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/20 px-1.5 py-0.5 rounded-full">Draft</span>
            )}
          </div>
          <div className="flex items-center gap-3 mt-0.5 text-xs text-white/35 flex-wrap">
            <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{s.callDate}</span>
            {s.callReference && <span>{s.callReference}</span>}
            <span className="flex items-center gap-1"><User className="w-3 h-3" />{s.coachName || "Admin"}</span>
          </div>
        </div>
        <div className="hidden md:flex items-center gap-1.5 mr-2">
          {CATEGORIES.map(c => {
            const cc = scoreCls(s[c.key]);
            return (
              <div key={c.key} title={c.label} className={`w-7 h-7 rounded-lg border flex items-center justify-center text-xs font-bold ${cc.bg} ${cc.text}`}>
                {s[c.key] || "—"}
              </div>
            );
          })}
        </div>
        {canManage && (
          <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
            <button onClick={onTogglePublish} title={s.isPublished ? "Unpublish" : "Publish to agent"}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/25 hover:text-sky-400 hover:bg-sky-500/10 transition">
              {s.isPublished ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            </button>
            <button onClick={onEdit}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/25 hover:text-emerald-400 hover:bg-emerald-500/10 transition">
              <Edit2 className="w-3.5 h-3.5" />
            </button>
            <button onClick={onDelete}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/25 hover:text-red-400 hover:bg-red-500/10 transition">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <ChevronDown className={`w-4 h-4 text-white/20 transition-transform shrink-0 ${expanded ? "rotate-180" : ""}`} />
      </div>
      {expanded && (
        <div className="border-t border-white/8 px-5 py-4 flex flex-col gap-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {CATEGORIES.map(c => {
              const cc = scoreCls(s[c.key]);
              return (
                <div key={c.key} className={`flex flex-col items-center p-3 rounded-xl border ${cc.bg}`}>
                  <span className={`text-2xl font-black ${cc.text}`}>{s[c.key] || "—"}</span>
                  <span className="text-[10px] text-white/35 text-center mt-1 leading-tight">{c.label}</span>
                </div>
              );
            })}
          </div>
          {s.strengths && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-400/60 mb-1">Strengths</p>
              <p className="text-sm text-white/65 leading-relaxed whitespace-pre-wrap">{s.strengths}</p>
            </div>
          )}
          {s.improvements && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-amber-400/60 mb-1">Areas for Improvement</p>
              <p className="text-sm text-white/65 leading-relaxed whitespace-pre-wrap">{s.improvements}</p>
            </div>
          )}
          {s.actionItems && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400/60 mb-1">Action Items</p>
              <p className="text-sm text-white/65 leading-relaxed whitespace-pre-wrap">{s.actionItems}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SessionModal({ session, agents, editTarget, adminPw, onClose, onSaved }: {
  session: Session | null; agents: Agent[]; editTarget: CoachingSession | null;
  adminPw: string | null; onClose: () => void; onSaved: () => void;
}) {
  const [agentId, setAgentId]     = useState(editTarget?.agentId ?? "");
  const [callDate, setCallDate]   = useState(editTarget?.callDate ?? new Date().toLocaleDateString("en-CA"));
  const [callRef, setCallRef]     = useState(editTarget?.callReference ?? "");
  const [scores, setScores]       = useState<Record<CatKey, number>>({
    scoreCompliance: editTarget?.scoreCompliance ?? 0,
    scoreCommunication: editTarget?.scoreCommunication ?? 0,
    scoreProductKnowledge: editTarget?.scoreProductKnowledge ?? 0,
    scoreObjectionHandling: editTarget?.scoreObjectionHandling ?? 0,
    scoreClosing: editTarget?.scoreClosing ?? 0,
  });
  const [strengths, setStrengths]       = useState(editTarget?.strengths ?? "");
  const [improvements, setImprovements] = useState(editTarget?.improvements ?? "");
  const [actionItems, setActionItems]   = useState(editTarget?.actionItems ?? "");
  const [isPublished, setIsPublished]   = useState(editTarget ? editTarget.isPublished === 1 : false);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState("");

  function hdrs() {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (adminPw) h["x-admin-secret"] = adminPw;
    else if (session?.token) h["Authorization"] = `Bearer ${session.token}`;
    return h;
  }

  async function save() {
    if (!agentId || !callDate) { setError("Agent and call date are required"); return; }
    setSaving(true); setError("");
    try {
      const body = { agentId, callDate, callReference: callRef, ...scores, strengths, improvements, actionItems, isPublished };
      const url    = editTarget ? `/api/coaching/sessions/${editTarget.id}` : "/api/coaching/sessions";
      const method = editTarget ? "PATCH" : "POST";
      const res = await fetch(url, { method, headers: hdrs(), body: JSON.stringify(body) });
      if (!res.ok) { const d = await res.json() as { error?: string }; setError(d.error ?? "Save failed"); return; }
      onSaved();
    } catch { setError("Network error"); }
    finally { setSaving(false); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="bg-[#0d1b30] border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-5 border-b border-white/8 sticky top-0 bg-[#0d1b30] z-10">
          <h2 className="font-bold text-white text-lg">{editTarget ? "Edit Coaching Session" : "New Coaching Session"}</h2>
          <button onClick={onClose} className="w-8 h-8 rounded-lg flex items-center justify-center text-white/30 hover:text-white hover:bg-white/8 transition">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 py-5 flex flex-col gap-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Agent <span className="text-red-400">*</span></label>
              <select value={agentId} onChange={e => setAgentId(e.target.value)}
                className="bg-[#0f2035] border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-sky-500 transition">
                <option value="">— Select agent —</option>
                {agents.map(a => <option key={a.id} value={a.id}>{a.username} ({a.plan})</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Call Date <span className="text-red-400">*</span></label>
              <input type="date" value={callDate} onChange={e => setCallDate(e.target.value)}
                className="bg-[#0f2035] border border-white/10 rounded-xl px-3 py-2 text-white text-sm focus:outline-none focus:border-sky-500 transition" />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">Call Reference (optional)</label>
            <input value={callRef} onChange={e => setCallRef(e.target.value)}
              placeholder="e.g. call ID or client initials"
              className="bg-[#0f2035] border border-white/10 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-sky-500 transition" />
          </div>
          <div className="flex flex-col gap-3">
            <p className="text-[10px] font-bold uppercase tracking-widest text-white/40">Category Scores (1 = Poor · 5 = Excellent)</p>
            {CATEGORIES.map(c => (
              <div key={c.key} className="flex items-center gap-3 flex-wrap">
                <span className="text-sm text-white/55 w-40 shrink-0">{c.label}</span>
                <ScoreSelector value={scores[c.key]} onChange={v => setScores(prev => ({ ...prev, [c.key]: v }))} />
              </div>
            ))}
          </div>
          {([
            { field: "strengths"   as const, label: "Strengths",              ph: "What did the agent do well?"                    },
            { field: "improvements"as const, label: "Areas for Improvement",  ph: "What specific behaviors need to change?"         },
            { field: "actionItems" as const, label: "Action Items",            ph: "Concrete steps for the agent to take before next call" },
          ] as const).map(({ field, label, ph }) => (
            <div key={field} className="flex flex-col gap-1.5">
              <label className="text-[10px] font-bold uppercase tracking-widest text-white/40">{label}</label>
              <textarea rows={3} placeholder={ph}
                value={field === "strengths" ? strengths : field === "improvements" ? improvements : actionItems}
                onChange={e => { if (field === "strengths") setStrengths(e.target.value); else if (field === "improvements") setImprovements(e.target.value); else setActionItems(e.target.value); }}
                className="bg-[#0f2035] border border-white/10 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-sky-500 transition resize-none" />
            </div>
          ))}
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setIsPublished(p => !p)}
              className={`w-11 h-6 rounded-full border relative transition-all ${isPublished ? "bg-emerald-500 border-emerald-600" : "bg-white/5 border-white/15"}`}>
              <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${isPublished ? "left-[22px]" : "left-0.5"}`} />
            </button>
            <span className="text-sm text-white/55">
              {isPublished ? <span className="text-emerald-400 font-semibold">Published — visible to agent</span> : "Draft — hidden from agent"}
            </span>
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button onClick={onClose} className="flex-1 py-2.5 rounded-xl border border-white/10 text-white/40 text-sm font-semibold hover:bg-white/5 transition">
              Cancel
            </button>
            <button onClick={save} disabled={saving}
              className="flex-1 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold transition disabled:opacity-40">
              {saving ? "Saving…" : editTarget ? "Update Session" : "Create Session"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Coaching() {
  const session = (() => {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) ?? "") as Session; } catch { return null; }
  })();

  const [adminPw, setAdminPw]       = useState<string | null>(() => sessionStorage.getItem("admin-pw"));
  const [adminInput, setAdminInput] = useState("");
  const [adminError, setAdminError] = useState("");
  const [sessions, setSessions]     = useState<CoachingSession[]>([]);
  const [agents, setAgents]         = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<string | null>(null);
  const [month, setMonth]           = useState(() => new Date().toISOString().slice(0, 7));
  const [loading, setLoading]       = useState(false);
  const [showModal, setShowModal]   = useState(false);
  const [editTarget, setEditTarget] = useState<CoachingSession | null>(null);

  const isQA = session?.plan === "QA";
  const canManage = isQA || !!adminPw;

  function hdrs(json = false) {
    const h: Record<string, string> = {};
    if (json) h["Content-Type"] = "application/json";
    if (adminPw) h["x-admin-secret"] = adminPw;
    else if (session?.token) h["Authorization"] = `Bearer ${session.token}`;
    return h;
  }

  const fetchSessions = useCallback(async () => {
    setLoading(true);
    try {
      const p = new URLSearchParams({ month });
      if (selectedAgent) p.set("agentId", selectedAgent);
      const res = await fetch(`/api/coaching/sessions?${p}`, { headers: hdrs() });
      if (res.ok) setSessions(await res.json() as CoachingSession[]);
    } finally { setLoading(false); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedAgent, month, session?.token, adminPw]);

  const fetchAgents = useCallback(async () => {
    if (!canManage) return;
    const res = await fetch("/api/coaching/agents", { headers: hdrs() });
    if (res.ok) setAgents(await res.json() as Agent[]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage, session?.token, adminPw]);

  useEffect(() => { void fetchSessions(); }, [fetchSessions]);
  useEffect(() => { void fetchAgents(); }, [fetchAgents]);

  async function deleteSession(id: string) {
    if (!confirm("Delete this coaching session? This cannot be undone.")) return;
    await fetch(`/api/coaching/sessions/${id}`, { method: "DELETE", headers: hdrs() });
    void fetchSessions();
  }

  async function togglePublish(s: CoachingSession) {
    await fetch(`/api/coaching/sessions/${s.id}`, {
      method: "PATCH", headers: hdrs(true),
      body: JSON.stringify({ isPublished: !s.isPublished }),
    });
    void fetchSessions();
  }

  function handleAdminLogin() {
    if (!adminInput.trim()) { setAdminError("Enter the admin password"); return; }
    sessionStorage.setItem("admin-pw", adminInput.trim());
    setAdminPw(adminInput.trim());
    setAdminError("");
  }

  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-5xl mx-auto px-4 py-10 flex flex-col gap-8">

        {/* Header */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
            <ClipboardList className="w-5 h-5 text-sky-400" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">QA Coaching</h1>
            <p className="text-sm text-white/35">{canManage ? "Review and score agent call sessions" : "Your coaching feedback and scores"}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            {isQA && (
              <span className="text-[10px] font-black uppercase tracking-widest text-violet-400 bg-violet-500/10 border border-violet-500/20 rounded-full px-2.5 py-1">
                QA Agent
              </span>
            )}
            {adminPw && !isQA && (
              <button onClick={() => { sessionStorage.removeItem("admin-pw"); setAdminPw(null); }}
                className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-full px-2.5 py-1 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 transition">
                <Lock className="w-2.5 h-2.5" /> Admin · Lock
              </button>
            )}
          </div>
        </div>

        {/* Admin unlock panel */}
        {!isQA && !adminPw && (
          <div className="bg-[#0d1b30] border border-amber-500/20 rounded-2xl p-5 flex flex-col gap-3">
            <div className="flex items-center gap-2.5">
              <Shield className="w-4 h-4 text-amber-400" />
              <p className="text-sm font-semibold text-amber-300/80">Admin Access</p>
            </div>
            <p className="text-xs text-white/40">Enter the admin password to create and manage coaching sessions. Agents can view their own published sessions below.</p>
            <div className="flex gap-2">
              <input type="password" value={adminInput} onChange={e => setAdminInput(e.target.value)}
                onKeyDown={e => e.key === "Enter" && handleAdminLogin()}
                placeholder="Admin password"
                className="flex-1 bg-[#0f2035] border border-white/10 rounded-xl px-3 py-2 text-white text-sm placeholder-white/20 focus:outline-none focus:border-amber-500 transition" />
              <button onClick={handleAdminLogin}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold transition">Unlock</button>
            </div>
            {adminError && <p className="text-red-400 text-xs">{adminError}</p>}
          </div>
        )}

        {/* Filters + action */}
        <div className="flex items-center gap-3 flex-wrap">
          {canManage && agents.length > 0 && (
            <select value={selectedAgent ?? ""} onChange={e => setSelectedAgent(e.target.value || null)}
              className="bg-[#0d1b30] border border-white/8 rounded-xl px-3 py-2 text-sm text-white focus:outline-none focus:border-sky-500 transition">
              <option value="">All agents</option>
              {agents.map(a => <option key={a.id} value={a.id}>{a.username} ({a.plan})</option>)}
            </select>
          )}
          <div className="flex items-center gap-2 bg-[#0d1b30] border border-white/8 rounded-xl px-3 py-2">
            <Calendar className="w-4 h-4 text-white/30" />
            <input type="month" value={month} onChange={e => setMonth(e.target.value)}
              className="bg-transparent text-sm text-white outline-none" />
          </div>
          <button onClick={() => void fetchSessions()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/8 text-white/35 hover:text-white hover:bg-white/5 transition text-sm">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {canManage && (
            <button onClick={() => { setEditTarget(null); setShowModal(true); }}
              className="ml-auto flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold transition">
              <Plus className="w-4 h-4" /> New Session
            </button>
          )}
        </div>

        {/* Sessions list */}
        {loading ? (
          <div className="text-center py-16 text-white/25">Loading…</div>
        ) : sessions.length === 0 ? (
          <div className="text-center py-16 flex flex-col items-center gap-3">
            <ClipboardList className="w-10 h-10 text-white/10" />
            <p className="text-white/30 text-sm">No coaching sessions found for this period</p>
            {canManage && (
              <button onClick={() => { setEditTarget(null); setShowModal(true); }}
                className="mt-2 flex items-center gap-2 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-bold transition">
                <Plus className="w-4 h-4" /> Create first session
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {sessions.map(s => (
              <SessionCard key={s.id} s={s} canManage={canManage}
                onEdit={() => { setEditTarget(s); setShowModal(true); }}
                onDelete={() => void deleteSession(s.id)}
                onTogglePublish={() => void togglePublish(s)} />
            ))}
          </div>
        )}
      </div>

      {showModal && (
        <SessionModal
          session={session} agents={agents} editTarget={editTarget} adminPw={adminPw}
          onClose={() => setShowModal(false)}
          onSaved={() => { setShowModal(false); void fetchSessions(); }}
        />
      )}
    </div>
  );
}
