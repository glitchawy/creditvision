import { Router } from "express";
import rateLimit from "express-rate-limit";
import { eq, and, count, desc, sql } from "drizzle-orm";
import {
  db,
  callbacksTable,
  callbackPushSubscriptionsTable,
  callbackReminderDeliveriesTable,
} from "@workspace/db";
import { logger } from "../lib/logger.js";
import { requireAgentAuth, type AuthenticatedRequest } from "../lib/require-agent-auth.js";
import { configureCallbackPush } from "../lib/callback-push.js";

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
const MAX_PUSH_SUBSCRIPTIONS_PER_AGENT = 10;
const pushSubscriptionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many notification setup requests. Please try again later." },
});

function isTrustedPushEndpoint(value: string): boolean {
  if (value.length > 4096) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
      return false;
    }
    const hostname = url.hostname.toLowerCase();
    return hostname === "fcm.googleapis.com"
      || hostname === "updates.push.services.mozilla.com"
      || hostname === "push.services.mozilla.com"
      || hostname === "web.push.apple.com"
      || hostname.endsWith(".notify.windows.com");
  } catch {
    return false;
  }
}

router.get("/counter/callbacks/push/config", requireAgentAuth, async (req, res): Promise<void> => {
  const agentId = (req as AuthenticatedRequest).agentId;
  try {
    const subscriptions = await db.select({ id: callbackPushSubscriptionsTable.id })
      .from(callbackPushSubscriptionsTable)
      .where(eq(callbackPushSubscriptionsTable.agentId, agentId));
    res.json({ publicKey: configureCallbackPush(), subscribed: subscriptions.length > 0 });
  } catch (err) {
    req.log.error({ err }, "callback push config error");
    res.status(500).json({ error: "Failed to load notification settings" });
  }
});

router.post(
  "/counter/callbacks/push/subscriptions",
  requireAgentAuth,
  pushSubscriptionLimiter,
  async (req, res): Promise<void> => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const { endpoint, keys } = req.body as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof endpoint !== "string" || !isTrustedPushEndpoint(endpoint)
    || typeof keys?.p256dh !== "string" || keys.p256dh.length > 512
    || typeof keys.auth !== "string" || keys.auth.length > 512) {
    res.status(400).json({ error: "Invalid push subscription" });
    return;
  }
  const p256dh = keys.p256dh;
  const auth = keys.auth;
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${agentId}))`);
      const [existing] = await tx.select({
        id: callbackPushSubscriptionsTable.id,
        agentId: callbackPushSubscriptionsTable.agentId,
      }).from(callbackPushSubscriptionsTable)
        .where(eq(callbackPushSubscriptionsTable.endpoint, endpoint));
      const [total] = await tx.select({ value: count() })
        .from(callbackPushSubscriptionsTable)
        .where(eq(callbackPushSubscriptionsTable.agentId, agentId));
      if (existing?.agentId !== agentId && Number(total?.value ?? 0) >= MAX_PUSH_SUBSCRIPTIONS_PER_AGENT) {
        return { limitReached: true, id: undefined };
      }
      const [subscription] = await tx.insert(callbackPushSubscriptionsTable).values({
        agentId,
        endpoint,
        p256dh,
        auth,
        userAgent: req.get("user-agent") ?? "",
      }).onConflictDoUpdate({
        target: callbackPushSubscriptionsTable.endpoint,
        set: { agentId, p256dh, auth, userAgent: req.get("user-agent") ?? "", updatedAt: new Date() },
      }).returning({ id: callbackPushSubscriptionsTable.id });
      return { limitReached: false, id: subscription?.id };
    });
    if (result.limitReached) {
      res.status(409).json({ error: "Notification limit reached. Remove an old browser before adding another." });
      return;
    }
    res.status(201).json({ id: result.id, subscribed: true });
  } catch (err) {
    req.log.error({ err }, "callback push subscription save error");
    res.status(500).json({ error: "Failed to enable notifications" });
  }
});

router.delete("/counter/callbacks/push/subscriptions", requireAgentAuth, async (req, res): Promise<void> => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const { endpoint } = req.body as { endpoint?: unknown };
  if (typeof endpoint !== "string") {
    res.status(400).json({ error: "Push endpoint is required" });
    return;
  }
  try {
    await db.delete(callbackPushSubscriptionsTable).where(and(
      eq(callbackPushSubscriptionsTable.agentId, agentId),
      eq(callbackPushSubscriptionsTable.endpoint, endpoint),
    ));
    res.json({ subscribed: false });
  } catch (err) {
    req.log.error({ err }, "callback push subscription delete error");
    res.status(500).json({ error: "Failed to disable notifications" });
  }
});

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
    if (scheduledAt !== undefined || status === "pending") {
      await db.delete(callbackReminderDeliveriesTable)
        .where(eq(callbackReminderDeliveriesTable.callbackId, updated.id));
    }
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
