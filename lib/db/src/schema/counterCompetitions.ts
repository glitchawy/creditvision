import { pgTable, text, integer, timestamp, uuid, boolean } from "drizzle-orm/pg-core";
import { counterUsersTable } from "./counterUsers";

export const counterCompetitionsTable = pgTable("counter_competitions", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  prizeCents: integer("prize_cents").notNull().default(0),
  month: text("month"),
  isActive: boolean("is_active").notNull().default(true),
  // Eligibility criteria: "manual" | "min_deals" | "min_rms_deals" | "min_kuber_deals"
  //   | "min_debt_dollars" | "min_calls_today" | "min_conversion"
  criteriaType: text("criteria_type").notNull().default("manual"),
  criteriaValue: integer("criteria_value").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const counterCompetitionAwardsTable = pgTable("counter_competition_awards", {
  id: uuid("id").primaryKey().defaultRandom(),
  competitionId: uuid("competition_id").notNull().references(() => counterCompetitionsTable.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull().references(() => counterUsersTable.id, { onDelete: "cascade" }),
  month: text("month").notNull(),
  prizeCents: integer("prize_cents").notNull(),
  notes: text("notes").notNull().default(""),
  awardedAt: timestamp("awarded_at", { withTimezone: true }).notNull().defaultNow(),
});

export type Competition = typeof counterCompetitionsTable.$inferSelect;
export type CompetitionAward = typeof counterCompetitionAwardsTable.$inferSelect;
