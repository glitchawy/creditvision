import { Router } from "express";
import { randomUUID } from "crypto";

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

interface Queue {
  id: string;
  name: string;
  createdAt: string;
  agents: Agent[];
  history: CallRecord[];
}

const queues: Map<string, Queue> = new Map();

// Create a default queue on startup
const defaultId = randomUUID();
queues.set(defaultId, {
  id: defaultId,
  name: "Main Queue",
  createdAt: new Date().toISOString(),
  agents: [],
  history: [],
});

const router = Router();

// List all queues (summary)
router.get("/queues", (_req, res) => {
  const list = Array.from(queues.values()).map(({ id, name, createdAt, agents, history }) => ({
    id,
    name,
    createdAt,
    agentCount: agents.length,
    historyCount: history.length,
    currentAgent: agents[0]?.name ?? null,
  }));
  res.json(list);
});

// Create a new queue
router.post("/queues", (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
  const queue: Queue = {
    id: randomUUID(),
    name: name.trim(),
    createdAt: new Date().toISOString(),
    agents: [],
    history: [],
  };
  queues.set(queue.id, queue);
  res.status(201).json(queue);
});

// Delete a queue
router.delete("/queues/:id", (req, res) => {
  if (!queues.has(req.params.id)) { res.status(404).json({ error: "Not found" }); return; }
  queues.delete(req.params.id);
  res.status(204).end();
});

// Get a single queue's full state
router.get("/queues/:id", (req, res) => {
  const q = queues.get(req.params.id);
  if (!q) { res.status(404).json({ error: "Not found" }); return; }
  res.json(q);
});

// Add an agent to a queue
router.post("/queues/:id/agents", (req, res) => {
  const q = queues.get(req.params.id);
  if (!q) { res.status(404).json({ error: "Not found" }); return; }
  const { name } = req.body as { name?: string };
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
  const agent: Agent = { id: randomUUID(), name: name.trim(), addedAt: new Date().toISOString() };
  q.agents.push(agent);
  res.status(201).json(agent);
});

// Remove an agent from a queue
router.delete("/queues/:id/agents/:agentId", (req, res) => {
  const q = queues.get(req.params.id);
  if (!q) { res.status(404).json({ error: "Not found" }); return; }
  const idx = q.agents.findIndex((a) => a.id === req.params.agentId);
  if (idx === -1) { res.status(404).json({ error: "Agent not found" }); return; }
  q.agents.splice(idx, 1);
  res.status(204).end();
});

// Current agent acknowledges they took the call → rotates to back
router.post("/queues/:id/acknowledge", (req, res) => {
  const q = queues.get(req.params.id);
  if (!q) { res.status(404).json({ error: "Not found" }); return; }
  if (q.agents.length === 0) { res.status(400).json({ error: "No agents in queue" }); return; }
  const current = q.agents[0];
  const record: CallRecord = { id: randomUUID(), agentName: current.name, takenAt: new Date().toISOString() };
  q.history.unshift(record);
  q.agents = [...q.agents.slice(1), current];
  res.json({ record, agents: q.agents });
});

// Legacy single-queue endpoints → proxy to the first queue
router.get("/queue", (_req, res) => {
  const first = queues.values().next().value;
  res.json(first ? { agents: first.agents, history: first.history } : { agents: [], history: [] });
});

export default router;
