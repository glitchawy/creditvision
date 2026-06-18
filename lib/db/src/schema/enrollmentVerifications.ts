import { pgTable, text, timestamp, uuid, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const enrollmentVerificationsTable = pgTable("enrollment_verifications", {
  id: uuid("id").primaryKey().defaultRandom(),
  enrollmentId: text("enrollment_id").notNull(),
  backendId: text("backend_id").notNull(),
  backendName: text("backend_name").notNull(),
  overallResult: text("overall_result").notNull(), // "pass" | "warn" | "fail"
  answers: jsonb("answers").notNull(),
  agentUsername: text("agent_username"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertEnrollmentVerificationSchema = createInsertSchema(
  enrollmentVerificationsTable,
).omit({ id: true, createdAt: true });

export const selectEnrollmentVerificationSchema = createSelectSchema(
  enrollmentVerificationsTable,
);

export type InsertEnrollmentVerification = z.infer<typeof insertEnrollmentVerificationSchema>;
export type EnrollmentVerification = typeof enrollmentVerificationsTable.$inferSelect;
