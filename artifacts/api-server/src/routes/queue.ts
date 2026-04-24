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

let agents: Agent[] = [];
const history: CallRecord[] = [];

const router = Router();

router.get("/queue", (_req, res) => {
  res.json({ agents, history });
});

router.post("/queue/agents", (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) {
    res.status(400).json({ error: "name is required" });
    return;
  }
  const agent: Agent = {
    id: randomUUID(),
    name: name.trim(),
    addedAt: new Date().toISOString(),
  };
  agents.push(agent);
  res.status(201).json(agent);
});

router.delete("/queue/agents/:id", (req, res) => {
  const idx = agents.findIndex((a) => a.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
  agents.splice(idx, 1);
  res.status(204).end();
});

// Current (first) agent acknowledges they are taking this call
router.post("/queue/acknowledge", (_req, res) => {
  if (agents.length === 0) {
    res.status(400).json({ error: "No agents in queue" });
    return;
  }
  const current = agents[0];
  const record: CallRecord = {
    id: randomUUID(),
    agentName: current.name,
    takenAt: new Date().toISOString(),
  };
  history.unshift(record);
  // Move current agent to end of queue (rotation)
  agents = [...agents.slice(1), current];
  res.json({ record, agents });
});

export default router;
