import { pgTable, text, integer, timestamp, uuid, unique } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { counterUsersTable } from "./counterUsers";

export const agentGoalsTable = pgTable(
  "agent_goals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
    dailyCallTarget: integer("daily_call_target").notNull().default(100),
    dailyTalkMinTarget: integer("daily_talk_min_target").notNull().default(150), // minutes
    monthlyDealTarget: integer("monthly_deal_target").notNull().default(5),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("agent_goals_user_unique").on(t.userId)],
);

export const insertAgentGoalSchema = createInsertSchema(agentGoalsTable).omit({ id: true, updatedAt: true });
export type InsertAgentGoal = z.infer<typeof insertAgentGoalSchema>;
export type AgentGoal = typeof agentGoalsTable.$inferSelect;
