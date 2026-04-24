import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Phone, UserPlus, Trash2, History, ChevronDown, ChevronUp, ArrowRight } from "lucide-react";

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

interface QueueState {
  agents: Agent[];
  history: CallRecord[];
}

async function fetchQueue(): Promise<QueueState> {
  const res = await fetch("/api/queue");
  if (!res.ok) throw new Error("Failed to fetch queue");
  return res.json();
}

async function addAgent(name: string): Promise<Agent> {
  const res = await fetch("/api/queue/agents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error("Failed to add agent");
  return res.json();
}

async function removeAgent(id: string): Promise<void> {
  const res = await fetch(`/api/queue/agents/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to remove agent");
}

async function acknowledge(): Promise<void> {
  const res = await fetch("/api/queue/acknowledge", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  });
  if (!res.ok) throw new Error("Failed to acknowledge");
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export default function CallQueue() {
  const qc = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["queue"],
    queryFn: fetchQueue,
    refetchInterval: 2000,
  });

  const addMutation = useMutation({
    mutationFn: addAgent,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const removeMutation = useMutation({
    mutationFn: removeAgent,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const ackMutation = useMutation({
    mutationFn: acknowledge,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const [newName, setNewName] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const agents = data?.agents ?? [];
  const history = data?.history ?? [];
  const current = agents[0] ?? null;
  const upNext = agents.slice(1);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    addMutation.mutate(newName.trim());
    setNewName("");
  }

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-12 pt-6">
      <div className="max-w-2xl mx-auto flex flex-col gap-8">

        {isError && (
          <div className="bg-red-900/30 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3">
            Cannot connect to the queue server. Make sure the API server is running.
          </div>
        )}

        {/* Current agent — the one who should take the call */}
        <section>
          <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">
            Current — Take This Call
          </div>

          {isLoading && (
            <div className="bg-[#0f1f38] border border-white/10 rounded-2xl p-8 text-center text-white/30 text-sm">
              Loading…
            </div>
          )}

          {!isLoading && !current && (
            <div className="bg-[#0f1f38] border border-white/10 rounded-2xl p-8 text-center">
              <Phone className="w-8 h-8 text-white/15 mx-auto mb-3" />
              <div className="text-white/40 text-sm">No agents in the queue yet.</div>
              <div className="text-white/25 text-xs mt-1">Add agents below to start the rotation.</div>
            </div>
          )}

          {current && (
            <div className="bg-gradient-to-br from-green-900/40 to-emerald-900/20 border-2 border-green-500/50 rounded-2xl p-6 flex items-center justify-between gap-4 shadow-lg shadow-green-900/20">
              <div className="flex items-center gap-4">
                <div className="w-14 h-14 rounded-full bg-green-500/20 border-2 border-green-500/50 flex items-center justify-center text-green-400 text-2xl font-bold select-none">
                  {current.name.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="text-2xl font-extrabold text-white tracking-tight">{current.name}</div>
                  <div className="text-green-400 text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                    <span className="inline-block w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                    Your turn to take the call
                  </div>
                </div>
              </div>
              <button
                onClick={() => ackMutation.mutate()}
                disabled={ackMutation.isPending}
                className="bg-green-500 hover:bg-green-400 active:bg-green-600 disabled:opacity-50 text-white font-bold px-6 py-3.5 rounded-xl transition shadow-lg shadow-green-900/40 flex items-center gap-2 whitespace-nowrap"
              >
                <Phone className="w-5 h-5" />
                {ackMutation.isPending ? "Confirming…" : "I took this call"}
              </button>
            </div>
          )}
        </section>

        {/* Up next — the rest of the rotation */}
        {upNext.length > 0 && (
          <section>
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest mb-3">
              Up Next — In Order
            </div>
            <div className="flex flex-col gap-2">
              {upNext.map((agent, i) => (
                <div
                  key={agent.id}
                  className="bg-[#0f1f38] border border-white/8 rounded-xl px-5 py-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <span className="text-white/30 text-sm font-bold w-5 text-center">{i + 2}</span>
                    <div className="w-8 h-8 rounded-full bg-white/8 flex items-center justify-center text-white/60 font-bold text-sm">
                      {agent.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-white/80 font-semibold">{agent.name}</span>
                  </div>
                  <button
                    onClick={() => removeMutation.mutate(agent.id)}
                    className="text-white/20 hover:text-red-400 transition p-1 rounded-lg"
                    title="Remove from queue"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Add agent form */}
        <section>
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
              After each call the agent moves to the back — rotation continues automatically.
            </p>
          )}
        </section>

        {/* Call history */}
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
    </div>
  );
}
