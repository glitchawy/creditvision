import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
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
