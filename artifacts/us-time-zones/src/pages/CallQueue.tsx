import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Phone, PhoneCall, PhoneOff, Plus, CheckCircle, Clock, Trash2, ChevronDown, ChevronUp, User } from "lucide-react";

interface QueueEntry {
  id: string;
  callerName: string;
  notes?: string;
  addedAt: string;
  status: "waiting" | "taken" | "completed";
  takenBy?: string;
  takenAt?: string;
  completedAt?: string;
}

async function fetchQueue(): Promise<QueueEntry[]> {
  const res = await fetch("/api/queue");
  if (!res.ok) throw new Error("Failed to fetch queue");
  return res.json();
}

async function addCaller(data: { callerName: string; notes?: string }): Promise<QueueEntry> {
  const res = await fetch("/api/queue", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to add caller");
  return res.json();
}

async function takeCaller(id: string, agentName: string): Promise<QueueEntry> {
  const res = await fetch(`/api/queue/${id}/take`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ agentName }),
  });
  if (!res.ok) throw new Error("Failed to take call");
  return res.json();
}

async function completeCaller(id: string): Promise<QueueEntry> {
  const res = await fetch(`/api/queue/${id}/complete`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!res.ok) throw new Error("Failed to complete call");
  return res.json();
}

async function deleteCaller(id: string): Promise<void> {
  const res = await fetch(`/api/queue/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to delete entry");
}

function timeAgo(iso: string): string {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
}

export default function CallQueue() {
  const qc = useQueryClient();

  const { data: queue = [], isLoading, isError } = useQuery({
    queryKey: ["queue"],
    queryFn: fetchQueue,
    refetchInterval: 3000,
  });

  const addMutation = useMutation({
    mutationFn: addCaller,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const takeMutation = useMutation({
    mutationFn: ({ id, agentName }: { id: string; agentName: string }) => takeCaller(id, agentName),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const completeMutation = useMutation({
    mutationFn: completeCaller,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCaller,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["queue"] }),
  });

  const [callerName, setCallerName] = useState("");
  const [notes, setNotes] = useState("");
  const [takingId, setTakingId] = useState<string | null>(null);
  const [agentName, setAgentName] = useState("");
  const [showCompleted, setShowCompleted] = useState(false);

  const waiting = queue.filter((e) => e.status === "waiting");
  const taken = queue.filter((e) => e.status === "taken");
  const completed = queue.filter((e) => e.status === "completed");

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!callerName.trim()) return;
    addMutation.mutate({ callerName: callerName.trim(), notes: notes.trim() || undefined });
    setCallerName("");
    setNotes("");
  }

  function handleTake(id: string) {
    if (!agentName.trim()) return;
    takeMutation.mutate({ id, agentName: agentName.trim() });
    setTakingId(null);
    setAgentName("");
  }

  return (
    <div className="min-h-screen bg-[#070e1a] text-white px-4 pb-12">
      <div className="max-w-3xl mx-auto">

        {/* Add Caller Form */}
        <div className="bg-[#0f1f38] border border-white/10 rounded-2xl p-6 mb-8">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Plus className="w-5 h-5 text-sky-400" />
            Add Caller to Queue
          </h2>
          <form onSubmit={handleAdd} className="flex flex-col gap-3">
            <input
              className="bg-[#0a1628] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-sky-500 transition"
              placeholder="Caller name *"
              value={callerName}
              onChange={(e) => setCallerName(e.target.value)}
              required
            />
            <input
              className="bg-[#0a1628] border border-white/15 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-sky-500 transition"
              placeholder="Notes (optional)"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <button
              type="submit"
              disabled={addMutation.isPending || !callerName.trim()}
              className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-xl px-6 py-3 transition flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {addMutation.isPending ? "Adding…" : "Add to Queue"}
            </button>
          </form>
        </div>

        {isError && (
          <div className="text-red-400 text-sm mb-4 px-2">
            Could not connect to the queue server. Make sure the API server is running.
          </div>
        )}

        {/* Waiting Section */}
        <section className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <Clock className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold text-white">Waiting</h2>
            <span className="bg-amber-500/20 text-amber-400 text-xs font-bold px-2 py-0.5 rounded-full">
              {waiting.length}
            </span>
          </div>

          {isLoading && (
            <div className="text-white/40 text-sm py-8 text-center">Loading queue…</div>
          )}

          {!isLoading && waiting.length === 0 && (
            <div className="text-white/30 text-sm py-8 text-center border border-white/5 rounded-2xl">
              No callers waiting right now.
            </div>
          )}

          <div className="flex flex-col gap-3">
            {waiting.map((entry, i) => (
              <div key={entry.id} className="bg-[#0f1f38] border border-amber-500/20 rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-full bg-amber-500/20 text-amber-400 text-sm font-bold flex items-center justify-center shrink-0">
                      {i + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-white text-base truncate">{entry.callerName}</div>
                      {entry.notes && (
                        <div className="text-white/50 text-sm mt-0.5 truncate">{entry.notes}</div>
                      )}
                      <div className="text-white/30 text-xs mt-1">
                        Added {formatTime(entry.addedAt)} · {timeAgo(entry.addedAt)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => deleteMutation.mutate(entry.id)}
                      className="text-white/20 hover:text-red-400 transition p-1 rounded-lg"
                      title="Remove from queue"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => { setTakingId(entry.id); setAgentName(""); }}
                      className="bg-green-600 hover:bg-green-500 text-white text-sm font-semibold px-4 py-2 rounded-xl transition flex items-center gap-2"
                    >
                      <Phone className="w-4 h-4" />
                      Take Call
                    </button>
                  </div>
                </div>

                {/* Inline agent name input */}
                {takingId === entry.id && (
                  <div className="mt-4 flex gap-2 items-center border-t border-white/10 pt-4">
                    <User className="w-4 h-4 text-white/40 shrink-0" />
                    <input
                      autoFocus
                      className="flex-1 bg-[#0a1628] border border-white/15 rounded-xl px-3 py-2 text-white placeholder-white/30 text-sm focus:outline-none focus:border-green-500 transition"
                      placeholder="Your name (agent)"
                      value={agentName}
                      onChange={(e) => setAgentName(e.target.value)}
                      onKeyDown={(e) => { if (e.key === "Enter") handleTake(entry.id); if (e.key === "Escape") setTakingId(null); }}
                    />
                    <button
                      onClick={() => handleTake(entry.id)}
                      disabled={!agentName.trim() || takeMutation.isPending}
                      className="bg-green-600 hover:bg-green-500 disabled:opacity-40 text-white text-sm font-semibold px-4 py-2 rounded-xl transition"
                    >
                      Confirm
                    </button>
                    <button
                      onClick={() => setTakingId(null)}
                      className="text-white/30 hover:text-white text-sm px-2 py-2 transition"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* In Progress Section */}
        <section className="mb-8">
          <div className="flex items-center gap-3 mb-4">
            <PhoneCall className="w-5 h-5 text-green-400" />
            <h2 className="text-lg font-bold text-white">In Progress</h2>
            <span className="bg-green-500/20 text-green-400 text-xs font-bold px-2 py-0.5 rounded-full">
              {taken.length}
            </span>
          </div>

          {taken.length === 0 && (
            <div className="text-white/30 text-sm py-8 text-center border border-white/5 rounded-2xl">
              No calls in progress.
            </div>
          )}

          <div className="flex flex-col gap-3">
            {taken.map((entry) => (
              <div key={entry.id} className="bg-[#0f1f38] border border-green-500/25 rounded-2xl p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center shrink-0">
                      <PhoneCall className="w-4 h-4 text-green-400" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-white text-base truncate">{entry.callerName}</div>
                      {entry.notes && (
                        <div className="text-white/50 text-sm mt-0.5 truncate">{entry.notes}</div>
                      )}
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="bg-green-500/20 text-green-400 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                          <User className="w-3 h-3" />
                          {entry.takenBy}
                        </span>
                        <span className="text-white/30 text-xs">
                          · since {entry.takenAt ? formatTime(entry.takenAt) : ""}
                        </span>
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => completeMutation.mutate(entry.id)}
                    disabled={completeMutation.isPending}
                    className="bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-sm font-semibold px-4 py-2 rounded-xl transition flex items-center gap-2 shrink-0"
                  >
                    <CheckCircle className="w-4 h-4" />
                    Done
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Completed Section */}
        {completed.length > 0 && (
          <section>
            <button
              onClick={() => setShowCompleted((v) => !v)}
              className="flex items-center gap-3 mb-4 text-white/50 hover:text-white transition"
            >
              <PhoneOff className="w-4 h-4" />
              <span className="text-sm font-semibold">Completed ({completed.length})</span>
              {showCompleted ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showCompleted && (
              <div className="flex flex-col gap-3">
                {completed.map((entry) => (
                  <div key={entry.id} className="bg-[#0f1f38]/60 border border-white/5 rounded-2xl p-4 opacity-70">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <CheckCircle className="w-5 h-5 text-white/30 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-white/70 truncate">{entry.callerName}</div>
                          <div className="text-white/30 text-xs mt-0.5">
                            Handled by <span className="text-white/50">{entry.takenBy}</span>
                            {entry.completedAt && ` · completed ${timeAgo(entry.completedAt)}`}
                          </div>
                        </div>
                      </div>
                      <button
                        onClick={() => deleteMutation.mutate(entry.id)}
                        className="text-white/20 hover:text-red-400 transition p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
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
