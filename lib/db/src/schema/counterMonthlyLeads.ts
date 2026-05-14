import { pgTable, integer, timestamp, uuid, text, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { counterUsersTable } from "./counterUsers";

export const counterMonthlyLeadsTable = pgTable(
  "counter_monthly_leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
    month: text("month").notNull(), // "YYYY-MM"
    leadsAssigned: integer("leads_assigned").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("counter_monthly_leads_user_month").on(t.userId, t.month)],
);

export const insertCounterMonthlyLeadsSchema = createInsertSchema(counterMonthlyLeadsTable).omit({ id: true, updatedAt: true });
export type InsertCounterMonthlyLeads = z.infer<typeof insertCounterMonthlyLeadsSchema>;
export type CounterMonthlyLeads = typeof counterMonthlyLeadsTable.$inferSelect;
