import { Router, type Request, type Response, type NextFunction } from "express";
import { eq, asc, desc, max } from "drizzle-orm";
import { db, queuesTable, queueAgentsTable, queueCallsTable } from "@workspace/db";
import { requireAgentAuth } from "../lib/require-agent-auth.js";

const router = Router();

function requireQueueAdmin(req: Request, res: Response, next: NextFunction) {
  const secret = process.env["ADMIN_PASSWORD"] || process.env["SESSION_SECRET"];
  if (!secret || req.headers["x-admin-secret"] !== secret) {
    res.status(403).json({ error: "Admin access required to modify queues" });
    return;
  }
  next();
}

/* ─── List all queues (summary) ─────────────────────────────── */
router.get("/queues", requireAgentAuth, async (_req, res) => {
  const queues = await db.select().from(queuesTable).orderBy(asc(queuesTable.createdAt));
  const result = await Promise.all(
    queues.map(async (q) => {
      const [agents, calls] = await Promise.all([
        db
          .select()
          .from(queueAgentsTable)
          .where(eq(queueAgentsTable.queueId, q.id))
          .orderBy(asc(queueAgentsTable.position)),
        db
          .select({ id: queueCallsTable.id })
          .from(queueCallsTable)
          .where(eq(queueCallsTable.queueId, q.id)),
      ]);
      return {
        id: q.id,
        name: q.name,
        createdAt: q.createdAt,
        agentCount: agents.length,
        historyCount: calls.length,
        currentAgent: agents[0]?.name ?? null,
      };
    }),
  );
  res.json(result);
});

/* ─── Create a queue ─────────────────────────────────────────── */
router.post("/queues", requireAgentAuth, requireQueueAdmin, async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
  const [q] = await db.insert(queuesTable).values({ name: name.trim() }).returning();
  res.status(201).json({ ...q, agentCount: 0, currentAgent: null });
});

/* ─── Delete a queue ─────────────────────────────────────────── */
router.delete("/queues/:id", requireAgentAuth, requireQueueAdmin, async (req, res) => {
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
  const history = await db
    .select()
    .from(queueCallsTable)
    .where(eq(queueCallsTable.queueId, q.id))
    .orderBy(desc(queueCallsTable.takenAt));
  res.json({ id: q.id, name: q.name, agents, history });
});

/* ─── Add an agent ───────────────────────────────────────────── */
router.post("/queues/:id/agents", requireAgentAuth, requireQueueAdmin, async (req, res) => {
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
router.delete("/queues/:id/agents/:agentId", requireAgentAuth, requireQueueAdmin, async (req, res) => {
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

/* ─── Reorder agents — admins only ───────────────────────────── */
router.post("/queues/:id/reorder", requireAgentAuth, requireQueueAdmin, async (req, res) => {
  const queueId = req.params["id"] as string;
  const { agentIds } = req.body as { agentIds?: unknown };

  if (
    !Array.isArray(agentIds) ||
    agentIds.some((agentId) => typeof agentId !== "string") ||
    new Set(agentIds).size !== agentIds.length
  ) {
    res.status(400).json({ error: "agentIds must be a list of unique agent IDs" });
    return;
  }

  const agents = await db
    .select()
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, queueId));
  const agentIdSet = new Set(agents.map((agent) => agent.id));
  if (agents.length !== agentIds.length || agentIds.some((agentId) => !agentIdSet.has(agentId))) {
    res.status(400).json({ error: "agentIds must contain every agent in this queue exactly once" });
    return;
  }

  await db.transaction(async (tx) => {
    for (const [position, agentId] of agentIds.entries()) {
      await tx
        .update(queueAgentsTable)
        .set({ position })
        .where(eq(queueAgentsTable.id, agentId));
    }
  });

  const updated = await db
    .select()
    .from(queueAgentsTable)
    .where(eq(queueAgentsTable.queueId, queueId))
    .orderBy(asc(queueAgentsTable.position));
  res.json({ agents: updated });
});

/* ─── Acknowledge — admins only; regular agents have read-only access ── */
router.post("/queues/:id/acknowledge", requireAgentAuth, requireQueueAdmin, async (req, res) => {
  const queueId = req.params["id"] as string;
  const { agentId } = req.body as { agentId?: string };
  if (!agentId) { res.status(400).json({ error: "agentId is required" }); return; }

  const result = await db.transaction(async (tx) => {
    const agents = await tx
      .select()
      .from(queueAgentsTable)
      .where(eq(queueAgentsTable.queueId, queueId))
      .orderBy(asc(queueAgentsTable.position));
    if (!agents.length) throw new Error("NO_AGENTS");

    const acknowledgedIndex = agents.findIndex((agent) => agent.id === agentId);
    if (acknowledgedIndex === -1) throw new Error("AGENT_NOT_IN_QUEUE");

    const acknowledged = agents[acknowledgedIndex];
    const newOrder = [
      ...agents.slice(0, acknowledgedIndex),
      ...agents.slice(acknowledgedIndex + 1),
      acknowledged,
    ];

    for (const [position, agent] of newOrder.entries()) {
      await tx
        .update(queueAgentsTable)
        .set({ position })
        .where(eq(queueAgentsTable.id, agent.id));
    }

    await tx.insert(queueCallsTable).values({
      queueId,
      agentId: acknowledged.id,
      agentName: acknowledged.name,
    });

    const updated = await tx
      .select()
      .from(queueAgentsTable)
      .where(eq(queueAgentsTable.queueId, queueId))
      .orderBy(asc(queueAgentsTable.position));
    return { agents: updated, acknowledgedAgent: acknowledged.name };
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message === "NO_AGENTS") {
      res.status(400).json({ error: "No agents in queue" });
      return null;
    }
    if (error instanceof Error && error.message === "AGENT_NOT_IN_QUEUE") {
      res.status(404).json({ error: "Agent is not in this queue" });
      return null;
    }
    throw error;
  });
  if (!result) return;
  res.json(result);
});

export default router;
