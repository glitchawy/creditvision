import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { queuesTable } from "./queues";

export const queueCallsTable = pgTable("queue_calls", {
  id: uuid("id").primaryKey().defaultRandom(),
  queueId: uuid("queue_id").notNull().references(() => queuesTable.id, { onDelete: "cascade" }),
  agentId: uuid("agent_id"),
  agentName: text("agent_name").notNull(),
  takenAt: timestamp("taken_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertQueueCallSchema = createInsertSchema(queueCallsTable).omit({ id: true, takenAt: true });
export type InsertQueueCall = z.infer<typeof insertQueueCallSchema>;
export type QueueCall = typeof queueCallsTable.$inferSelect;