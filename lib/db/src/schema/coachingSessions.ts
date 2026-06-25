import { pgTable, text, integer, timestamp, uuid } from "drizzle-orm/pg-core";
import { counterUsersTable } from "./counterUsers";

export const coachingSessionsTable = pgTable("coaching_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  agentId: uuid("agent_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
  coachId: uuid("coach_id").references(() => counterUsersTable.id, { onDelete: "set null" }),
  coachName: text("coach_name").notNull().default(""),
  callDate: text("call_date").notNull(),
  callReference: text("call_reference").notNull().default(""),
  scoreCompliance: integer("score_compliance").notNull().default(0),
  scoreCommunication: integer("score_communication").notNull().default(0),
  scoreProductKnowledge: integer("score_product_knowledge").notNull().default(0),
  scoreObjectionHandling: integer("score_objection_handling").notNull().default(0),
  scoreClosing: integer("score_closing").notNull().default(0),
  overallScore: integer("overall_score").notNull().default(0),
  strengths: text("strengths").notNull().default(""),
  improvements: text("improvements").notNull().default(""),
  actionItems: text("action_items").notNull().default(""),
  isPublished: integer("is_published").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type CoachingSession = typeof coachingSessionsTable.$inferSelect;
