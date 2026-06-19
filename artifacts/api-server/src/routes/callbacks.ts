import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db, callbacksTable } from "@workspace/db";
import { logger } from "../lib/logger.js";

const router = Router();

function getAgentId(req: Parameters<Parameters<typeof router.get>[1]>[0]): string | null {
  const id = req.headers["x-agent-id"];
  return typeof id === "string" && id.length > 0 ? id : null;
}

/* GET /counter/callbacks — agent's callbacks */
router.get("/counter/callbacks", async (req, res) => {
  const agentId = getAgentId(req);
  if (!agentId) { res.status(401).json({ error: "x-agent-id required" }); return; }
  try {
    const rows = await db.select().from(callbacksTable)
      .where(eq(callbacksTable.agentId, agentId))
      .orderBy(desc(callbacksTable.scheduledAt));
    res.json(rows);
  } catch (err) {
    logger.error({ err }, "callbacks fetch error");
    res.status(500).json({ error: "Failed to load callbacks" });
  }
});

/* POST /counter/callbacks — create a callback */
router.post("/counter/callbacks", async (req, res) => {
  const agentId = getAgentId(req);
  if (!agentId) { res.status(401).json({ error: "x-agent-id required" }); return; }
  const { clientName, phone, timezone, scheduledAt, note } = req.body as {
    clientName?: string; phone?: string; timezone?: string; scheduledAt?: string; note?: string;
  };
  if (!clientName?.trim() || !phone?.trim() || !scheduledAt?.trim()) {
    res.status(400).json({ error: "clientName, phone, scheduledAt required" }); return;
  }
  try {
    const [row] = await db.insert(callbacksTable).values({
      agentId, clientName: clientName.trim(), phone: phone.trim(),
      timezone: timezone ?? "ET", scheduledAt: scheduledAt.trim(), note: note?.trim() ?? "",
    }).returning();
    res.json(row);
  } catch (err) {
    logger.error({ err }, "callback create error");
    res.status(500).json({ error: "Failed to create callback" });
  }
});

/* PATCH /counter/callbacks/:id — update status */
router.patch("/counter/callbacks/:id", async (req, res) => {
  const agentId = getAgentId(req);
  if (!agentId) { res.status(401).json({ error: "x-agent-id required" }); return; }
  const { status } = req.body as { status?: string };
  if (!status || !["pending", "done", "missed"].includes(status)) {
    res.status(400).json({ error: "status must be pending | done | missed" }); return;
  }
  try {
    await db.update(callbacksTable)
      .set({ status })
      .where(and(eq(callbacksTable.id, req.params.id), eq(callbacksTable.agentId, agentId)));
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "callback update error");
    res.status(500).json({ error: "Failed to update callback" });
  }
});

/* DELETE /counter/callbacks/:id */
router.delete("/counter/callbacks/:id", async (req, res) => {
  const agentId = getAgentId(req);
  if (!agentId) { res.status(401).json({ error: "x-agent-id required" }); return; }
  try {
    await db.delete(callbacksTable)
      .where(and(eq(callbacksTable.id, req.params.id), eq(callbacksTable.agentId, agentId)));
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "callback delete error");
    res.status(500).json({ error: "Failed to delete callback" });
  }
});

export default router;
