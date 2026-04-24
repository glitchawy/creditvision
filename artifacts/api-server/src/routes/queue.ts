import { Router } from "express";
import { randomUUID } from "crypto";

type QueueStatus = "waiting" | "taken" | "completed";

export interface QueueEntry {
  id: string;
  callerName: string;
  notes?: string;
  addedAt: string;
  status: QueueStatus;
  takenBy?: string;
  takenAt?: string;
  completedAt?: string;
}

const queue: QueueEntry[] = [];

const router = Router();

router.get("/queue", (_req, res) => {
  res.json(queue);
});

router.post("/queue", (req, res) => {
  const { callerName, notes } = req.body as { callerName?: string; notes?: string };
  if (!callerName?.trim()) {
    res.status(400).json({ error: "callerName is required" });
    return;
  }
  const entry: QueueEntry = {
    id: randomUUID(),
    callerName: callerName.trim(),
    notes: notes?.trim() || undefined,
    addedAt: new Date().toISOString(),
    status: "waiting",
  };
  queue.push(entry);
  res.status(201).json(entry);
});

router.patch("/queue/:id/take", (req, res) => {
  const { agentName } = req.body as { agentName?: string };
  if (!agentName?.trim()) {
    res.status(400).json({ error: "agentName is required" });
    return;
  }
  const entry = queue.find((e) => e.id === req.params.id);
  if (!entry) { res.status(404).json({ error: "Not found" }); return; }
  if (entry.status !== "waiting") { res.status(400).json({ error: "Entry is not waiting" }); return; }
  entry.status = "taken";
  entry.takenBy = agentName.trim();
  entry.takenAt = new Date().toISOString();
  res.json(entry);
});

router.patch("/queue/:id/complete", (req, res) => {
  const entry = queue.find((e) => e.id === req.params.id);
  if (!entry) { res.status(404).json({ error: "Not found" }); return; }
  entry.status = "completed";
  entry.completedAt = new Date().toISOString();
  res.json(entry);
});

router.delete("/queue/:id", (req, res) => {
  const idx = queue.findIndex((e) => e.id === req.params.id);
  if (idx === -1) { res.status(404).json({ error: "Not found" }); return; }
  queue.splice(idx, 1);
  res.status(204).end();
});

export default router;
