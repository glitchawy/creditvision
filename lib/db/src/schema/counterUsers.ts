import { pgTable, text, integer, timestamp, uuid, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const counterUsersTable = pgTable("counter_users", {
  id: uuid("id").primaryKey().defaultRandom(),
  username: text("username").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  plan: text("plan").notNull().default("RMS"), // "RMS" | "Kuber" | "Kuber New" | "Both" | "QA"
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const counterDailyStatsTable = pgTable(
  "counter_daily_stats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
    date: text("date").notNull(), // "YYYY-MM-DD"
    callCount: integer("call_count").notNull().default(0),
    talkSeconds: integer("talk_seconds").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("counter_daily_stats_user_date").on(t.userId, t.date)],
);

export const insertCounterUserSchema = createInsertSchema(counterUsersTable).omit({ id: true, createdAt: true });
export type InsertCounterUser = z.infer<typeof insertCounterUserSchema>;
export type CounterUser = typeof counterUsersTable.$inferSelect;

export const insertCounterDailyStatSchema = createInsertSchema(counterDailyStatsTable).omit({ id: true, updatedAt: true });
export type InsertCounterDailyStat = z.infer<typeof insertCounterDailyStatSchema>;
export type CounterDailyStat = typeof counterDailyStatsTable.$inferSelect;
