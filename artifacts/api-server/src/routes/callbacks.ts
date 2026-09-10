import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db, callbacksTable } from "@workspace/db";
import { logger } from "../lib/logger.js";
import { requireAgentAuth, type AuthenticatedRequest } from "../lib/require-agent-auth.js";

const router = Router();
const US_STATES = new Set([
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut",
  "Delaware", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa",
  "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan",
  "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire",
  "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio",
  "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota",
  "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "Washington DC",
  "West Virginia", "Wisconsin", "Wyoming",
]);
const TIMEZONES = new Set(["ET", "CT", "MT", "PT", "AKT", "HT", "AZT"]);

/* GET /counter/callbacks — agent's own callbacks */
router.get("/counter/callbacks", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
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
router.post("/counter/callbacks", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const { clientName, state, timezone, scheduledAt, note } = req.body as {
    clientName?: string; state?: string; timezone?: string; scheduledAt?: string; note?: string;
  };
  if (!clientName?.trim() || !state?.trim() || !scheduledAt?.trim()) {
    res.status(400).json({ error: "Client name, state, callback date, and callback time are required" });
    return;
  }
  if (!US_STATES.has(state.trim())) {
    res.status(400).json({ error: "Please select a valid U.S. state" });
    return;
  }
  if (!timezone || !TIMEZONES.has(timezone)) {
    res.status(400).json({ error: "Invalid callback timezone" });
    return;
  }
  const scheduledDate = new Date(scheduledAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    res.status(400).json({ error: "Invalid callback date and time" });
    return;
  }
  try {
    const [row] = await db.insert(callbacksTable).values({
      agentId,
      clientName: clientName.trim(),
      state: state.trim(),
      phone: "",
      timezone,
      scheduledAt: scheduledDate.toISOString(),
      note: note?.trim() ?? "",
    }).returning();
    res.status(201).json(row);
  } catch (err) {
    logger.error({ err }, "callback create error");
    res.status(500).json({ error: "Failed to create callback" });
  }
});

/* PATCH /counter/callbacks/:id — update status or callback details */
router.patch("/counter/callbacks/:id", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const callbackId = req.params["id"] as string;
  const { status, clientName, state, timezone, scheduledAt, note } = req.body as {
    status?: string;
    clientName?: string;
    state?: string;
    timezone?: string;
    scheduledAt?: string;
    note?: string;
  };
  try {
    let updated;
    if (clientName !== undefined || state !== undefined || scheduledAt !== undefined) {
      if (!clientName?.trim() || !state?.trim() || !scheduledAt?.trim()) {
        res.status(400).json({ error: "Client name, state, callback date, and callback time are required" });
        return;
      }
      if (!US_STATES.has(state.trim())) {
        res.status(400).json({ error: "Please select a valid U.S. state" });
        return;
      }
      if (!timezone || !TIMEZONES.has(timezone)) {
        res.status(400).json({ error: "Invalid callback timezone" });
        return;
      }
      const scheduledDate = new Date(scheduledAt);
      if (Number.isNaN(scheduledDate.getTime())) {
        res.status(400).json({ error: "Invalid callback date and time" });
        return;
      }
      [updated] = await db.update(callbacksTable)
        .set({
          clientName: clientName.trim(),
          state: state.trim(),
          timezone,
          scheduledAt: scheduledDate.toISOString(),
          note: note?.trim() ?? "",
        })
        .where(and(eq(callbacksTable.id, callbackId), eq(callbacksTable.agentId, agentId)))
        .returning();
    } else {
      if (!status || !["pending", "done", "missed"].includes(status)) {
        res.status(400).json({ error: "status must be pending | done | missed" });
        return;
      }
      [updated] = await db.update(callbacksTable)
        .set({ status })
        .where(and(eq(callbacksTable.id, callbackId), eq(callbacksTable.agentId, agentId)))
        .returning();
    }
    if (!updated) { res.status(404).json({ error: "Callback not found" }); return; }
    res.json(updated);
  } catch (err) {
    logger.error({ err }, "callback update error");
    res.status(500).json({ error: "Failed to update callback" });
  }
});

/* DELETE /counter/callbacks/:id */
router.delete("/counter/callbacks/:id", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const callbackId = req.params["id"] as string;
  try {
    const [deleted] = await db.delete(callbacksTable)
      .where(and(eq(callbacksTable.id, callbackId), eq(callbacksTable.agentId, agentId)))
      .returning();
    if (!deleted) { res.status(404).json({ error: "Callback not found" }); return; }
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "callback delete error");
    res.status(500).json({ error: "Failed to delete callback" });
  }
});

export default router;
