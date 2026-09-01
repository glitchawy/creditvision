import { pgTable, integer, timestamp, uuid, text } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { counterUsersTable } from "./counterUsers";

export const counterEnrollmentsTable = pgTable("counter_enrollments", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
  enrolledAmountCents: integer("enrolled_amount_cents").notNull(), // dollars * 100
  month: text("month").notNull(), // "YYYY-MM"
  planAssigned: text("plan_assigned").notNull().default("RMS"), // "RMS" | "Kuber" (Kuber New enrollments use Kuber)
  enrolledAt: timestamp("enrolled_at", { withTimezone: true }).notNull().defaultNow(),
  notes: text("notes").default(""),
});

export const insertCounterEnrollmentSchema = createInsertSchema(counterEnrollmentsTable).omit({ id: true, enrolledAt: true });
export type InsertCounterEnrollment = z.infer<typeof insertCounterEnrollmentSchema>;
export type CounterEnrollment = typeof counterEnrollmentsTable.$inferSelect;
