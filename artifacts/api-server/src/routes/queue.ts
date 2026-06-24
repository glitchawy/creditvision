import { Router } from "express";
import { eq, asc, max } from "drizzle-orm";
import { db, queuesTable, queueAgentsTable } from "@workspace/db";
import { requireAgentAuth } from "../lib/require-agent-auth.js";

const router = Router();

/* ─── List all queues (summary) ─────────────────────────────── */
router.get("/queues", requireAgentAuth, async (_req, res) => {
  const queues = await db.select().from(queuesTable).orderBy(asc(queuesTable.createdAt));
  const result = await Promise.all(
    queues.map(async (q) => {
      const agents = await db
        .select()
        .from(queueAgentsTable)
        .where(eq(queueAgentsTable.queueId, q.id))
        .orderBy(asc(queueAgentsTable.position));
      return {
        id: q.id,
        name: q.name,
        createdAt: q.createdAt,
        agentCount: agents.length,
        currentAgent: agents[0]?.name ?? null,
      };
    }),
  );
  res.json(result);
});

/* ─── Create a queue ─────────────────────────────────────────── */
router.post("/queues", requireAgentAuth, async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
  const [q] = await db.insert(queuesTable).values({ name: name.trim() }).returning();
  res.status(201).json({ ...q, agentCount: 0, currentAgent: null });
});

/* ─── Delete a queue ─────────────────────────────────────────── */
router.delete("/queues/:id", requireAgentAuth, async (req, res) => {
  const queueId = req.params["id"] as string;
  const deleted = await db.delete(queuesTable).where(eq(queuesTable.id, queueId)).returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).end();
});

/* ─── Get a single queue's full state ───────────────────────── */
router.get("/queues/:id", requireAgentAuth, async (req, res) => {
  const queueId = req.params["id"] as string;
  const [q] = await db.select().from(queuesTable).where(eq(queuesTable.id, queueId));
  if (!q) { res.status(404).json({ error: "Not found" }); return; }
  const agents = await db
    .select()
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, q.id))
    .orderBy(asc(queueAgentsTable.position));
  res.json({ id: q.id, name: q.name, agents, history: [] });
});

/* ─── Add an agent ───────────────────────────────────────────── */
router.post("/queues/:id/agents", requireAgentAuth, async (req, res) => {
  const queueId = req.params["id"] as string;
  const [q] = await db.select().from(queuesTable).where(eq(queuesTable.id, queueId));
  if (!q) { res.status(404).json({ error: "Not found" }); return; }
  const { name } = req.body as { name?: string };
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }

  const [{ maxPos }] = await db
    .select({ maxPos: max(queueAgentsTable.position) })
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, q.id));
  const position = (maxPos ?? -1) + 1;

  const [agent] = await db
    .insert(queueAgentsTable)
    .values({ queueId: q.id, name: name.trim(), position })
    .returning();
  res.status(201).json(agent);
});

/* ─── Remove an agent ────────────────────────────────────────── */
router.delete("/queues/:id/agents/:agentId", requireAgentAuth, async (req, res) => {
  const queueId = req.params["id"] as string;
  const agentParamId = req.params["agentId"] as string;
  const deleted = await db
    .delete(queueAgentsTable)
    .where(eq(queueAgentsTable.id, agentParamId))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Agent not found" }); return; }
  const remaining = await db
    .select()
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, queueId))
    .orderBy(asc(queueAgentsTable.position));
  await Promise.all(
    remaining.map((a, i) =>
      db.update(queueAgentsTable).set({ position: i }).where(eq(queueAgentsTable.id, a.id)),
    ),
  );
  res.status(204).end();
});

/* ─── Acknowledge — rotate current agent to back ─────────────── */
router.post("/queues/:id/acknowledge", requireAgentAuth, async (req, res) => {
  const queueId = req.params["id"] as string;
  const agents = await db
    .select()
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, queueId))
    .orderBy(asc(queueAgentsTable.position));
  if (!agents.length) { res.status(400).json({ error: "No agents in queue" }); return; }

  const [current, ...rest] = agents;
  const newOrder = [...rest, current];
  await Promise.all(
    newOrder.map((a, i) =>
      db.update(queueAgentsTable).set({ position: i }).where(eq(queueAgentsTable.id, a.id)),
    ),
  );
  const updated = await db
    .select()
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, queueId))
    .orderBy(asc(queueAgentsTable.position));
  res.json({ agents: updated });
});

export default router;
