import { createECDH, createHash } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import webPush from "web-push";
import {
  callbackPushSubscriptionsTable,
  callbackReminderDeliveriesTable,
  callbacksTable,
  db,
} from "@workspace/db";
import { logger } from "./logger.js";

const CHECK_INTERVAL_MS = 30_000;
let timer: NodeJS.Timeout | undefined;
let running = false;

function base64Url(value: Buffer): string {
  return value.toString("base64url");
}

export function configureCallbackPush(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(createHash("sha256").update(`callback-push:${secret}`).digest());
  const publicKey = base64Url(ecdh.getPublicKey(undefined, "uncompressed"));
  const privateKey = base64Url(ecdh.getPrivateKey());
  webPush.setVapidDetails("mailto:notifications@kubernew.com", publicKey, privateKey);
  return publicKey;
}

function currentReminder(scheduledAt: string, now: Date): { milestone: string; body: string } | null {
  const diffMinutes = Math.ceil((new Date(scheduledAt).getTime() - now.getTime()) / 60_000);
  if (diffMinutes > 60) return null;
  if (diffMinutes > 30) return { milestone: "60", body: `Callback in about ${diffMinutes} minutes.` };
  if (diffMinutes > 15) return { milestone: "30", body: `Callback in ${diffMinutes} minutes.` };
  if (diffMinutes > 5) return { milestone: "15", body: `Callback in ${diffMinutes} minutes.` };
  if (diffMinutes > 0) return { milestone: "5", body: `Callback in ${diffMinutes} minute${diffMinutes === 1 ? "" : "s"}.` };
  if (diffMinutes === 0) return { milestone: "due", body: "It is time for this callback." };
  const overdueMinutes = Math.abs(diffMinutes);
  return {
    milestone: `overdue-${Math.floor(overdueMinutes / 10)}`,
    body: `This callback is ${overdueMinutes} minute${overdueMinutes === 1 ? "" : "s"} overdue.`,
  };
}

async function sendClaimedDelivery(input: {
  deliveryId: string;
  callbackId: string;
  agentId: string;
  subscription: typeof callbackPushSubscriptionsTable.$inferSelect;
  payload: string;
}): Promise<void> {
  try {
    await webPush.sendNotification({
      endpoint: input.subscription.endpoint,
      keys: { p256dh: input.subscription.p256dh, auth: input.subscription.auth },
    }, input.payload);
    await db.update(callbackReminderDeliveriesTable)
      .set({ status: "sent", deliveredAt: new Date(), updatedAt: new Date() })
      .where(eq(callbackReminderDeliveriesTable.id, input.deliveryId));
  } catch (error) {
    const statusCode = typeof error === "object" && error && "statusCode" in error
      ? Number(error.statusCode)
      : 0;
    if (statusCode === 404 || statusCode === 410) {
      await db.delete(callbackPushSubscriptionsTable)
        .where(and(
          eq(callbackPushSubscriptionsTable.id, input.subscription.id),
          eq(callbackPushSubscriptionsTable.agentId, input.agentId),
        ));
      logger.info({ subscriptionId: input.subscription.id, statusCode }, "Removed expired callback push subscription");
    } else {
      logger.warn(
        { err: error, callbackId: input.callbackId, subscriptionId: input.subscription.id },
        "Callback push delivery failed; pending delivery retained for retry",
      );
    }
  }
}

async function deliverCallbackReminders(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const now = new Date();
    const staleBefore = new Date(now.getTime() - 5 * 60_000);
    const staleDeliveries = await db.select({
      delivery: callbackReminderDeliveriesTable,
      callback: callbacksTable,
      subscription: callbackPushSubscriptionsTable,
    })
      .from(callbackReminderDeliveriesTable)
      .innerJoin(callbacksTable, eq(callbacksTable.id, callbackReminderDeliveriesTable.callbackId))
      .innerJoin(callbackPushSubscriptionsTable, and(
        eq(callbackPushSubscriptionsTable.id, callbackReminderDeliveriesTable.subscriptionId),
        eq(callbackPushSubscriptionsTable.agentId, callbacksTable.agentId),
      ))
      .where(and(
        eq(callbackReminderDeliveriesTable.status, "pending"),
        eq(callbacksTable.status, "pending"),
        lt(callbackReminderDeliveriesTable.updatedAt, staleBefore),
      ));

    for (const { delivery, callback, subscription } of staleDeliveries) {
      const [reclaimed] = await db.update(callbackReminderDeliveriesTable)
        .set({ updatedAt: now })
        .where(and(
          eq(callbackReminderDeliveriesTable.id, delivery.id),
          eq(callbackReminderDeliveriesTable.status, "pending"),
          lt(callbackReminderDeliveriesTable.updatedAt, staleBefore),
        ))
        .returning({ id: callbackReminderDeliveriesTable.id });
      if (!reclaimed) continue;
      if (delivery.payload === "{}") {
        await db.delete(callbackReminderDeliveriesTable)
          .where(eq(callbackReminderDeliveriesTable.id, reclaimed.id));
        continue;
      }
      await sendClaimedDelivery({
        deliveryId: reclaimed.id,
        callbackId: callback.id,
        agentId: callback.agentId,
        subscription,
        payload: delivery.payload,
      });
    }

    const rows = await db.select({
      callback: callbacksTable,
      subscription: callbackPushSubscriptionsTable,
    })
      .from(callbacksTable)
      .innerJoin(
        callbackPushSubscriptionsTable,
        eq(callbackPushSubscriptionsTable.agentId, callbacksTable.agentId),
      )
      .where(eq(callbacksTable.status, "pending"));

    for (const { callback, subscription } of rows) {
      const reminder = currentReminder(callback.scheduledAt, now);
      if (!reminder) continue;
      const payload = JSON.stringify({
        title: "Callback reminder",
        body: `${callback.clientName}: ${reminder.body}`,
        tag: `callback-${callback.id}-${reminder.milestone}`,
        url: "/callbacks",
      });

      const [claimed] = await db.insert(callbackReminderDeliveriesTable).values({
        callbackId: callback.id,
        subscriptionId: subscription.id,
        milestone: reminder.milestone,
        payload,
      }).onConflictDoNothing().returning({ id: callbackReminderDeliveriesTable.id });
      if (!claimed) continue;
      await sendClaimedDelivery({
        deliveryId: claimed.id,
        callbackId: callback.id,
        agentId: callback.agentId,
        subscription,
        payload,
      });
    }
  } catch (error) {
    logger.error({ err: error }, "Callback reminder scheduler failed");
  } finally {
    running = false;
  }
}

export function startCallbackReminderScheduler(): void {
  if (timer) return;
  configureCallbackPush();
  void deliverCallbackReminders();
  timer = setInterval(() => void deliverCallbackReminders(), CHECK_INTERVAL_MS);
  timer.unref();
  logger.info("Callback push reminder scheduler started");
}