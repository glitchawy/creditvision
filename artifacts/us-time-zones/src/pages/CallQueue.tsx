import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Phone, UserPlus, Trash2, History, ChevronDown, ChevronUp,
  ArrowRight, Plus, Layers, X, Pencil, Lock, ShieldCheck, GripVertical,
} from "lucide-react";

/* ─── Types ─────────────────────────────────────────────────── */
interface QueueSummary {
  id: string;
  name: string;
  createdAt: string;
  agentCount: number;
  historyCount: number;
  currentAgent: string | null;
}

interface Agent {
  id: string;
  name: string;
  addedAt: string;
}

interface CallRecord {
  id: string;
  agentName: string;
  takenAt: string;
}

interface QueueDetail {
  id: string;
  name: string;
  agents: Agent[];
  history: CallRecord[];
}

/* ─── API helpers ────────────────────────────────────────────── */
function getQueueToken(): string | null {
  try {
    const s = JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { token?: string };
    return s?.token ?? null;
  } catch { return null; }
}
function queueAuthHeader(): Record<string, string> {
  const token = getQueueToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function queueAdminHeader(): Record<string, string> {
  try {
    const adminPassword = sessionStorage.getItem("admin-pw");
    return adminPassword ? { "x-admin-secret": adminPassword } : {};
  } catch { return {}; }
}

function hasQueueAdminAccess(): boolean {
  try { return Boolean(sessionStorage.getItem("admin-pw")); } catch { return false; }
}

async function verifyQueueAdminPassword(password: string): Promise<string | null> {
  const r = await fetch("/api/counter/admin/verify", {
    headers: { "x-admin-secret": password },
  });
  if (r.ok) return null;
  if (r.status === 429) return "Too many attempts — please wait a few minutes and try again.";
  return "Incorrect admin password.";
}

function clearQueueSession() {
  localStorage.removeItem("counter-session-v1");
  window.dispatchEvent(new Event("storage"));
}

async function queueRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(`/api${path}`, {
    ...init,
    headers: {
      ...queueAuthHeader(),
      ...queueAdminHeader(),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  if (r.status === 401) {
    clearQueueSession();
    throw new Error("Your session expired. Please sign in again.");
  }
  return r;
}

async function fetchQueues(): Promise<QueueSummary[]> {
  const r = await queueRequest("/queues");
  if (!r.ok) throw new Error("Failed to fetch queues");
  return r.json();
}

async function createQueue(name: string): Promise<QueueSummary> {
  const r = await queueRequest("/queues", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...queueAuthHeader() },
    body: JSON.stringify({ name }),
  });
  if (!r.ok) throw new Error("Failed to create queue");
  return r.json();
}

async function deleteQueue(id: string): Promise<void> {
  await queueRequest(`/queues/${id}`, { method: "DELETE" });
}

async function fetchQueueDetail(id: string): Promise<QueueDetail> {
  const r = await queueRequest(`/queues/${id}`);
  if (!r.ok) throw new Error("Failed to fetch queue");
  return r.json();
}

async function addAgent(queueId: string, name: string): Promise<Agent> {
  const r = await queueRequest(`/queues/${queueId}/agents`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!r.ok) throw new Error("Failed to add agent");
  return r.json();
}

async function removeAgent(queueId: string, agentId: string): Promise<void> {
  await queueRequest(`/queues/${queueId}/agents/${agentId}`, { method: "DELETE" });
}

async function acknowledge(queueId: string, agentId: string): Promise<void> {
  const r = await queueRequest(`/queues/${queueId}/acknowledge`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentId }),
  });
  if (!r.ok) {
    const data = await r.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? "Failed to acknowledge call");
  }
}

async function reorderAgents(queueId: string, agentIds: string[]): Promise<void> {
  const r = await queueRequest(`/queues/${queueId}/reorder`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentIds }),
  });
  if (!r.ok) {
    const data = await r.json().catch(() => ({})) as { error?: string };
    throw new Error(data.error ?? "Failed to reorder queue");
  }
}

/* ─── Helpers ────────────────────────────────────────────────── */
function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function timeAgo(iso: string) {
  const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
}

/* ─── Queue detail panel ─────────────────────────────────────── */
function QueuePanel({ queueId, isAdmin }: { queueId: string; isAdmin: boolean }) {
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["queue", queueId],
    queryFn: () => fetchQueueDetail(queueId),
    refetchInterval: 2000,
  });

  const addMutation = useMutation({
    mutationFn: (name: string) => addAgent(queueId, name),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue", queueId] });
      qc.invalidateQueries({ queryKey: ["queues"] });
    },
  });

  const removeMutation = useMutation({
    mutationFn: (agentId: string) => removeAgent(queueId, agentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue", queueId] });
      qc.invalidateQueries({ queryKey: ["queues"] });
    },
  });

  const ackMutation = useMutation({
    mutationFn: (agentId: string) => acknowledge(queueId, agentId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue", queueId] });
      qc.invalidateQueries({ queryKey: ["queues"] });
    },
  });

  const [newName, setNewName] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [draggedAgentId, setDraggedAgentId] = useState<string | null>(null);
  const [dragOverAgentId, setDragOverAgentId] = useState<string | null>(null);
  const [reorderError, setReorderError] = useState("");

  const reorderMutation = useMutation({
    mutationFn: (agentIds: string[]) => reorderAgents(queueId, agentIds),
    onSuccess: () => {
      setReorderError("");
      qc.invalidateQueries({ queryKey: ["queue", queueId] });
      qc.invalidateQueries({ queryKey: ["queues"] });
    },
    onError: (error: Error) => {
      setReorderError(error.message);
    },
  });

  if (isLoading) return <div className="py-20 text-center text-white/30 text-sm">Loading…</div>;
  if (!data) return null;

  const { agents, history } = data;
  const current = agents[0] ?? null;
  const upNext = agents.slice(1);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    addMutation.mutate(newName.trim());
    setNewName("");
  }

  function handleDragStart(e: React.DragEvent<HTMLDivElement>, agentId: string) {
    if (!isAdmin || reorderMutation.isPending) {
      e.preventDefault();
      return;
    }
    setReorderError("");
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", agentId);
    setDraggedAgentId(agentId);
  }

  function handleDragOver(e: React.DragEvent<HTMLDivElement>, agentId: string) {
    if (!isAdmin || !draggedAgentId || draggedAgentId === agentId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverAgentId(agentId);
  }

  function handleDrop(e: React.DragEvent<HTMLDivElement>, targetAgentId: string) {
    e.preventDefault();
    const sourceAgentId = draggedAgentId ?? e.dataTransfer.getData("text/plain");
    setDragOverAgentId(null);
    setDraggedAgentId(null);
    if (!isAdmin || !sourceAgentId || sourceAgentId === targetAgentId || reorderMutation.isPending) return;

    const reorderedIds = agents.map((agent) => agent.id);
    const sourceIndex = reorderedIds.indexOf(sourceAgentId);
    const targetIndex = reorderedIds.indexOf(targetAgentId);
    if (sourceIndex === -1 || targetIndex === -1) return;
    const [movedId] = reorderedIds.splice(sourceIndex, 1);
    reorderedIds.splice(sourceIndex < targetIndex ? targetIndex - 1 : targetIndex, 0, movedId);
    reorderMutation.mutate(reorderedIds);
  }

  function handleDragEnd() {
    setDraggedAgentId(null);
    setDragOverAgentId(null);
  }

  return (
    <div className="flex flex-col gap-8">
      {reorderError && (
        <div className="bg-red-900/30 border border-red-500/30 text-red-300 text-sm rounded-xl px-4 py-3">
          Could not save the new queue order: {reorderError}
        </div>
      )}
      {/* Current agent */}
      <section>
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">
          Current — First in Rotation
        </div>
        {!current ? (
          <div className="bg-[#0f1f38] border border-white/10 rounded-2xl p-8 text-center">
            <Phone className="w-8 h-8 text-white/15 mx-auto mb-3" />
            <div className="text-white/40 text-sm">No agents in this queue yet.</div>
            <div className="text-white/25 text-xs mt-1">Add agents below to start the rotation.</div>
          </div>
        ) : (
           <div
             draggable={isAdmin && !reorderMutation.isPending}
             onDragStart={(e) => handleDragStart(e, current.id)}
             onDragOver={(e) => handleDragOver(e, current.id)}
             onDrop={(e) => handleDrop(e, current.id)}
             onDragEnd={handleDragEnd}
             className={`bg-gradient-to-br from-green-900/40 to-emerald-900/20 border-2 border-green-500/50 rounded-2xl p-6 flex items-center justify-between gap-4 shadow-lg shadow-green-900/20 ${
               isAdmin ? "cursor-grab active:cursor-grabbing" : ""
             } ${dragOverAgentId === current.id ? "ring-2 ring-sky-400 ring-offset-2 ring-offset-[#070e1a]" : ""}`}
           >
            <div className="flex items-center gap-4">
               {isAdmin && <GripVertical className="w-5 h-5 text-white/25 shrink-0" aria-label="Drag to reorder" />}
              <div className="w-14 h-14 rounded-full bg-green-500/20 border-2 border-green-500/50 flex items-center justify-center text-green-400 text-2xl font-bold select-none">
                {current.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <div className="text-2xl font-extrabold text-white tracking-tight">{current.name}</div>
                <div className="text-green-400 text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                  <span className="inline-block w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                  First priority — admin can acknowledge
                </div>
              </div>
            </div>
            {isAdmin && (
              <button
                onClick={() => ackMutation.mutate(current.id)}
                disabled={ackMutation.isPending}
                className="bg-green-500 hover:bg-green-400 active:bg-green-600 disabled:opacity-50 text-white font-bold px-6 py-3.5 rounded-xl transition shadow-lg shadow-green-900/40 flex items-center gap-2 whitespace-nowrap"
              >
                <Phone className="w-5 h-5" />
                {ackMutation.isPending ? "Confirming…" : "I took this call"}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Up next */}
      {upNext.length > 0 && (
        <section>
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">
             Up Next — In Order
          </div>
          <div className="flex flex-col gap-2">
            {upNext.map((agent, i) => (
               <div
                 key={agent.id}
                 draggable={isAdmin && !reorderMutation.isPending}
                 onDragStart={(e) => handleDragStart(e, agent.id)}
                 onDragOver={(e) => handleDragOver(e, agent.id)}
                 onDrop={(e) => handleDrop(e, agent.id)}
                 onDragEnd={handleDragEnd}
                 className={`bg-[#0f1f38] border border-white/8 rounded-xl px-5 py-3.5 flex items-center justify-between gap-3 ${
                   isAdmin ? "cursor-grab active:cursor-grabbing" : ""
                 } ${dragOverAgentId === agent.id ? "ring-2 ring-sky-400 ring-offset-2 ring-offset-[#070e1a]" : ""}`}
               >
                <div className="flex items-center gap-3">
                   {isAdmin && <GripVertical className="w-4 h-4 text-white/25 shrink-0" aria-label="Drag to reorder" />}
                  <span className="text-white/30 text-sm font-bold w-5 text-center">{i + 2}</span>
                  <div className="w-8 h-8 rounded-full bg-white/8 flex items-center justify-center text-white/60 font-bold text-sm">
                    {agent.name.charAt(0).toUpperCase()}
                  </div>
                  <span className="text-white/80 font-semibold">{agent.name}</span>
                </div>
                 <div className="flex items-center gap-2">
                   {isAdmin && (
                     <button
                       onClick={() => ackMutation.mutate(agent.id)}
                       disabled={ackMutation.isPending}
                       className="bg-sky-600/80 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold px-3 py-2 rounded-lg transition flex items-center gap-1.5 whitespace-nowrap"
                     >
                       <Phone className="w-3.5 h-3.5" />
                       Take call
                     </button>
                   )}
                   {isAdmin && (
                     <button
                       onClick={() => removeMutation.mutate(agent.id)}
                       className="text-white/20 hover:text-red-400 transition p-1 rounded-lg"
                       title="Remove from queue"
                     >
                       <Trash2 className="w-4 h-4" />
                     </button>
                   )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Add agent — admin only */}
      {isAdmin && <section>
        <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">
          Add Agent to Rotation
        </div>
        <form onSubmit={handleAdd} className="flex gap-2">
          <input
            className="flex-1 bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/25 focus:outline-none focus:border-sky-500 transition"
            placeholder="Agent name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            required
          />
          <button
            type="submit"
            disabled={addMutation.isPending || !newName.trim()}
            className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold px-5 py-3 rounded-xl transition flex items-center gap-2 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            {addMutation.isPending ? "Adding…" : "Add"}
          </button>
        </form>
        {agents.length > 0 && (
             <p className="text-white/25 text-xs mt-2 flex items-center gap-1">
            <ArrowRight className="w-3 h-3" />
            {isAdmin
               ? "Drag agents to change positions. Acknowledged agents move to the back; the first position stays unchanged when someone else takes it."
              : "Read-only view. Admins manage the rotation and acknowledge calls; you can watch the current turn and history here."}
          </p>
        )}
      </section>}

      {!isAdmin && (
        <div className="bg-sky-500/8 border border-sky-500/20 rounded-xl px-4 py-3 text-sky-200/70 text-xs">
          Read-only view. Admins manage the rotation and acknowledge calls; you can watch the current turn and call history here.
        </div>
      )}

      {/* History */}
      {history.length > 0 && (
        <section>
          <button
            onClick={() => setShowHistory((v) => !v)}
            className="flex items-center gap-2 text-white/40 hover:text-white transition mb-3 w-full"
          >
            <History className="w-4 h-4" />
            <span className="text-xs font-bold uppercase tracking-widest">
              Call History ({history.length})
            </span>
            {showHistory ? <ChevronUp className="w-3 h-3 ml-auto" /> : <ChevronDown className="w-3 h-3 ml-auto" />}
          </button>
          {showHistory && (
            <div className="flex flex-col gap-1.5">
              {history.map((record, i) => (
                <div key={record.id} className="bg-[#0f1f38]/60 border border-white/5 rounded-xl px-5 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-white/20 text-xs w-5 text-right">{i + 1}</span>
                    <div className="w-7 h-7 rounded-full bg-white/5 flex items-center justify-center text-white/40 font-bold text-xs">
                      {record.agentName.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-white/60 font-semibold text-sm">{record.agentName}</span>
                  </div>
                  <div className="text-white/30 text-xs text-right">
                    <div>{formatTime(record.takenAt)}</div>
                    <div>{timeAgo(record.takenAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/* ─── Main page ──────────────────────────────────────────────── */
export default function CallQueue() {
  const qc = useQueryClient();
  const [isAdmin, setIsAdmin] = useState(hasQueueAdminAccess);
  const [adminPassword, setAdminPassword] = useState("");
  const [unlockError, setUnlockError] = useState("");
  const [unlocking, setUnlocking] = useState(false);

  const { data: queues = [], isError } = useQuery({
    queryKey: ["queues"],
    queryFn: fetchQueues,
    refetchInterval: 2000,
  });

  const createMutation = useMutation({
    mutationFn: createQueue,
    onSuccess: (q) => {
      qc.invalidateQueries({ queryKey: ["queues"] });
      setSelectedId(q.id);
      setShowNewForm(false);
      setNewQueueName("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteQueue,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queues"] }),
  });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showNewForm, setShowNewForm] = useState(false);
  const [newQueueName, setNewQueueName] = useState("");

  // Auto-select first queue when data loads
  const activeId = selectedId ?? queues[0]?.id ?? null;
  const activeQueue = queues.find((q) => q.id === activeId);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newQueueName.trim()) return;
    createMutation.mutate(newQueueName.trim());
  }

  function handleDelete(id: string) {
    deleteMutation.mutate(id);
    if (selectedId === id) setSelectedId(queues.find((q) => q.id !== id)?.id ?? null);
  }

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    if (!adminPassword.trim() || unlocking) return;
    setUnlocking(true);
    setUnlockError("");
    try {
      const error = await verifyQueueAdminPassword(adminPassword);
      if (error) {
        setUnlockError(error);
        return;
      }
      sessionStorage.setItem("admin-pw", adminPassword);
      setAdminPassword("");
      setIsAdmin(true);
    } catch {
      setUnlockError("Could not connect to the server.");
    } finally {
      setUnlocking(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-12 pt-6">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">

        {isError && (
          <div className="bg-red-900/30 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3">
            Cannot connect to the queue server. Make sure the API server is running.
          </div>
        )}

        {!isAdmin && (
          <section className="bg-[#0a1628] border border-amber-500/20 rounded-2xl p-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center shrink-0">
                <Lock className="w-4 h-4 text-amber-400" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-white/80">Admin acknowledgment controls are locked</div>
                <div className="text-xs text-white/35 mt-1">
                  Enter the admin password to reveal the options for acknowledging calls. Everyone else can continue viewing the live queue.
                </div>
                <form onSubmit={handleUnlock} className="flex flex-col sm:flex-row gap-2 mt-3">
                  <input
                    type="password"
                    value={adminPassword}
                    onChange={(e) => setAdminPassword(e.target.value)}
                    placeholder="Admin password"
                    autoComplete="current-password"
                    className="flex-1 bg-[#070e1a] border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none focus:border-amber-500/50"
                  />
                  <button
                    type="submit"
                    disabled={unlocking || !adminPassword.trim()}
                    className="bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white font-bold px-4 py-2.5 rounded-xl transition text-sm flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {unlocking ? "Verifying…" : "Unlock Acknowledge"}
                  </button>
                </form>
                {unlockError && <div className="text-rose-400 text-xs mt-2">{unlockError}</div>}
              </div>
            </div>
          </section>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[250px_minmax(0,1fr)] gap-6 items-start">
          {/* Live queue-turn sidebar */}
          <aside className="lg:sticky lg:top-20">
            <div className="bg-[#0a1628] border border-white/8 rounded-2xl p-4">
              <div className="flex items-center justify-between gap-3 mb-1">
                <div className="flex items-center gap-2 text-white/70">
                  <Layers className="w-4 h-4 text-sky-400" />
                  <span className="text-xs font-bold uppercase tracking-widest">Live Queue Turns</span>
                </div>
                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" title="Live updates" />
              </div>
              <div className="text-[10px] text-white/30 mb-4">All queues · updates every 2 seconds</div>

              {queues.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-3 py-6 text-center text-xs text-white/30">
                  No queues added yet.
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  {queues.map((q) => {
                    const isActive = q.id === activeId;
                    return (
                      <button
                        key={q.id}
                        onClick={() => setSelectedId(q.id)}
                        className={`w-full text-left rounded-xl border px-3 py-3 transition ${
                          isActive
                            ? "bg-sky-500/12 border-sky-500/35"
                            : "bg-[#0f1f38] border-white/8 hover:border-sky-500/25 hover:bg-white/5"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className={`text-sm font-bold truncate ${isActive ? "text-white" : "text-white/70"}`}>{q.name}</span>
                          <span className="text-[10px] font-bold text-white/30 shrink-0">
                            {q.agentCount} agent{q.agentCount !== 1 ? "s" : ""}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-[10px] uppercase tracking-wider text-white/30">Current turn</span>
                          <span className={`text-xs font-semibold truncate ${q.currentAgent ? "text-emerald-400" : "text-white/25"}`}>
                            {q.currentAgent ?? "No agents"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </aside>

          <main className="min-w-0 flex flex-col gap-6">
            {/* Queue selector */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-white/50">
                  <Layers className="w-4 h-4" />
                  <span className="text-xs font-bold uppercase tracking-widest">Queues</span>
                </div>
                 {isAdmin && (
                   <button
                     onClick={() => { setShowNewForm((v) => !v); setNewQueueName(""); }}
                     className="flex items-center gap-1.5 text-xs font-semibold text-sky-400 hover:text-sky-300 transition px-3 py-1.5 rounded-lg bg-sky-500/10 hover:bg-sky-500/20"
                   >
                     {showNewForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                     {showNewForm ? "Cancel" : "New Queue"}
                   </button>
                 )}
              </div>

              {/* New queue form */}
              {showNewForm && (
                <form onSubmit={handleCreate} className="flex gap-2">
                  <input
                    autoFocus
                    className="flex-1 bg-[#0f1f38] border border-sky-500/40 rounded-xl px-4 py-2.5 text-white placeholder-white/25 text-sm focus:outline-none focus:border-sky-500 transition"
                    placeholder="Queue name (e.g. Sales Team)"
                    value={newQueueName}
                    onChange={(e) => setNewQueueName(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    disabled={createMutation.isPending || !newQueueName.trim()}
                    className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-semibold px-4 py-2.5 rounded-xl transition text-sm flex items-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    {createMutation.isPending ? "Creating…" : "Create"}
                  </button>
                </form>
              )}

              {/* Queue tabs */}
              <div className="flex flex-wrap gap-2">
                {queues.map((q) => {
                  const isActive = q.id === activeId;
                  return (
                    <div key={q.id} className="flex items-center gap-0">
                      <button
                        onClick={() => setSelectedId(q.id)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-l-xl text-sm font-semibold transition border-y border-l ${
                          isActive
                            ? "bg-sky-600 border-sky-500 text-white"
                            : "bg-[#0f1f38] border-white/10 text-white/50 hover:text-white hover:bg-white/8"
                        }`}
                      >
                        <Pencil className="w-3 h-3 opacity-50" />
                        {q.name}
                        {q.agentCount > 0 && (
                          <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold ${isActive ? "bg-white/20" : "bg-white/10"}`}>
                            {q.agentCount}
                          </span>
                        )}
                      </button>
                      {isAdmin && queues.length > 1 && (
                        <button
                          onClick={() => handleDelete(q.id)}
                          className={`px-2 py-2 rounded-r-xl border-y border-r text-xs transition ${
                            isActive
                              ? "bg-sky-600 border-sky-500 text-white/50 hover:text-white"
                              : "bg-[#0f1f38] border-white/10 text-white/20 hover:text-red-400"
                          }`}
                          title="Delete queue"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Active queue header */}
            {activeQueue && (
              <div className="border-b border-white/8 pb-2">
                <h2 className="text-xl font-extrabold text-white">{activeQueue.name}</h2>
                <p className="text-white/30 text-xs mt-0.5">
                  {activeQueue.agentCount} agent{activeQueue.agentCount !== 1 ? "s" : ""} ·{" "}
                  {activeQueue.historyCount} call{activeQueue.historyCount !== 1 ? "s" : ""} handled
                  {activeQueue.currentAgent && (
                    <> · <span className="text-green-400 font-semibold">up now: {activeQueue.currentAgent}</span></>
                  )}
                </p>
              </div>
            )}

            {/* Queue panel */}
            {activeId ? (
               <QueuePanel key={activeId} queueId={activeId} isAdmin={isAdmin} />
            ) : (
              <div className="py-20 text-center text-white/30 text-sm">
                Create your first queue to get started.
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
