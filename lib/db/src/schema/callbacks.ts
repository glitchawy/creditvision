import { pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { counterUsersTable } from "./counterUsers";

export const callbacksTable = pgTable("callbacks", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
  clientName: text("client_name").notNull(),
  state: text("state").notNull().default(""),
  phone: text("phone").notNull().default(""),
  timezone: text("timezone").notNull().default("ET"),
  scheduledAt: text("scheduled_at").notNull(), // ISO 8601 instant
  note: text("note").notNull().default(""),
  status: text("status").notNull().default("pending"), // "pending" | "done" | "missed"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertCallbackSchema = createInsertSchema(callbacksTable).omit({ id: true, createdAt: true });
export type InsertCallback = z.infer<typeof insertCallbackSchema>;
export type Callback = typeof callbacksTable.$inferSelect;

export const callbackPushSubscriptionsTable = pgTable("callback_push_subscriptions", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
  endpoint: text("endpoint").notNull(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  userAgent: text("user_agent").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  unique("callback_push_subscriptions_endpoint_unique").on(table.endpoint),
]);

export const callbackReminderDeliveriesTable = pgTable("callback_reminder_deliveries", {
  id: uuid("id").primaryKey().defaultRandom(),
  callbackId: uuid("callback_id").notNull().references(() => callbacksTable.id, { onDelete: "cascade" }),
  subscriptionId: uuid("subscription_id").notNull().references(() => callbackPushSubscriptionsTable.id, { onDelete: "cascade" }),
  milestone: text("milestone").notNull(),
  payload: text("payload").notNull().default("{}"),
  status: text("status").notNull().default("pending"),
  deliveredAt: timestamp("delivered_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
}, (table) => [
  unique("callback_reminder_delivery_unique").on(table.callbackId, table.subscriptionId, table.milestone),
]);

export type CallbackPushSubscription = typeof callbackPushSubscriptionsTable.$inferSelect;
