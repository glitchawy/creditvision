import { Router } from "express";
import type { Request, Response } from "express";
import { eq, and, desc, gte, like, ne } from "drizzle-orm";
import { adminSecretLimiter } from "../lib/rate-limiters.js";
import {
  db,
  counterUsersTable,
  counterDailyStatsTable,
  counterEnrollmentsTable,
  counterMonthlyLeadsTable,
  counterCompetitionsTable,
  counterCompetitionAwardsTable,
  enrollmentVerificationsTable,
  agentGoalsTable,
} from "@workspace/db";
import {
  todayKey, monthKey, final5DayCount, calcRmsBonus, calcKuberBonus, calcKuberNewBonus, calcKuberNewChampionAwards,
} from "../lib/bonus-calc.js";
import { logger } from "../lib/logger.js";

const router = Router();
type Plan = "RMS" | "Kuber" | "Kuber New" | "Both";

function requireAdmin(req: Request, res: Response): boolean {
  const secret = process.env["ADMIN_PASSWORD"] || process.env["SESSION_SECRET"];
  if (!secret || req.headers["x-admin-secret"] !== secret) {
    res.status(403).json({ error: "Forbidden" }); return false;
  }
  return true;
}

function dateMinus30(): string {
  const d = new Date();
  d.setDate(d.getDate() - 30);
  return d.toISOString().slice(0, 10);
}

/* GET /admin/analytics — full analytics payload */
router.get("/admin/analytics", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;

  const month = (req.query.month as string) || monthKey();
  const today = todayKey();

  const [
    users,
    allEnrollments,
    allDailyStats,
    competitions,
    awards,
    verifications,
    allLeads,
    allGoals,
  ] = await Promise.all([
    db.select().from(counterUsersTable).orderBy(counterUsersTable.username),
    db.select().from(counterEnrollmentsTable)
      .where(eq(counterEnrollmentsTable.month, month))
      .orderBy(desc(counterEnrollmentsTable.enrolledAt)),
    db.select().from(counterDailyStatsTable)
      .where(gte(counterDailyStatsTable.date, dateMinus30()))
      .orderBy(desc(counterDailyStatsTable.date)),
    db.select().from(counterCompetitionsTable)
      .orderBy(desc(counterCompetitionsTable.createdAt)),
    db.select({
      id: counterCompetitionAwardsTable.id,
      competitionId: counterCompetitionAwardsTable.competitionId,
      userId: counterCompetitionAwardsTable.userId,
      username: counterUsersTable.username,
      month: counterCompetitionAwardsTable.month,
      prizeCents: counterCompetitionAwardsTable.prizeCents,
      notes: counterCompetitionAwardsTable.notes,
      awardedAt: counterCompetitionAwardsTable.awardedAt,
    }).from(counterCompetitionAwardsTable)
      .innerJoin(counterUsersTable, eq(counterCompetitionAwardsTable.userId, counterUsersTable.id))
      .where(eq(counterCompetitionAwardsTable.month, month)),
    db.select().from(enrollmentVerificationsTable)
      .orderBy(desc(enrollmentVerificationsTable.createdAt))
      .limit(1000),
    db.select().from(counterMonthlyLeadsTable)
      .where(eq(counterMonthlyLeadsTable.month, month)),
    db.select().from(agentGoalsTable),
  ]);

  const userMap  = new Map(users.map(u => [u.id, u.username]));
  const goalsMap = new Map(allGoals.map(g => [g.userId, g]));

  const todayStatsByUser = new Map(
    allDailyStats.filter(s => s.date === today).map(s => [s.userId, s])
  );
  const enrollmentsByUser = new Map<string, typeof allEnrollments>();
  for (const e of allEnrollments) {
    const arr = enrollmentsByUser.get(e.userId) ?? [];
    arr.push(e);
    enrollmentsByUser.set(e.userId, arr);
  }
  const leadsByUser = new Map(allLeads.map(l => [l.userId, l.leadsAssigned]));
  const compBonusMap = new Map<string, number>();
  for (const a of awards) {
    compBonusMap.set(a.userId, (compBonusMap.get(a.userId) ?? 0) + a.prizeCents);
  }
  const kuberNewChampionAwards = calcKuberNewChampionAwards(users
    .filter((user) => user.plan === "Kuber New")
    .map((user) => {
      const userEnrollments = enrollmentsByUser.get(user.id) ?? [];
      return {
        userId: user.id,
        dealCount: userEnrollments.length,
        debtCents: userEnrollments.reduce((sum, enrollment) => sum + enrollment.enrolledAmountCents, 0),
      };
    }));

  const agentStats = users.map(user => {
    const plan = user.plan as Plan;
    const todayStats = todayStatsByUser.get(user.id) ?? null;
    const enrollments = enrollmentsByUser.get(user.id) ?? [];
    const leadsAssigned = leadsByUser.get(user.id) ?? 0;
    const calls = todayStats?.callCount ?? 0;
    const talk  = todayStats?.talkSeconds ?? 0;

    const rmsE   = plan === "Both" ? enrollments.filter(e => e.planAssigned !== "Kuber")
                 : plan === "RMS"  ? enrollments : [];
    const kuberE = plan === "Both" ? enrollments.filter(e => e.planAssigned === "Kuber")
                 : plan === "Kuber" ? enrollments : [];
    const kuberNewE = plan === "Kuber New" ? enrollments : [];

    const rmsDebtCents   = rmsE.reduce((s, e) => s + e.enrolledAmountCents, 0);
    const kuberDebtCents = kuberE.reduce((s, e) => s + e.enrolledAmountCents, 0);
    const kuberNewDebtCents = kuberNewE.reduce((s, e) => s + e.enrolledAmountCents, 0);
    const rmsF5   = final5DayCount(rmsE);
    const kuberF5 = final5DayCount(kuberE);

    const rmsBonus   = (plan === "RMS"   || plan === "Both") ? calcRmsBonus(rmsE.length, rmsDebtCents, rmsF5, calls, talk) : null;
    const kuberBonus = (plan === "Kuber" || plan === "Both") ? calcKuberBonus(kuberE.length, leadsAssigned, kuberF5, calls, talk) : null;
    const kuberNewBonus = plan === "Kuber New"
      ? calcKuberNewBonus(kuberNewE.length, kuberNewDebtCents, kuberNewChampionAwards.get(user.id))
      : null;
    const compBonusCents = compBonusMap.get(user.id) ?? 0;

    const goals = goalsMap.get(user.id);
    return {
      id: user.id,
      username: user.username,
      plan: user.plan,
      monthDealCount: enrollments.length,
      rmsDealCount: rmsE.length,
      kuberDealCount: kuberE.length,
      kuberNewDealCount: kuberNewE.length,
      monthDebtCents: rmsDebtCents + kuberDebtCents + kuberNewDebtCents,
      rmsDebtCents,
      kuberDebtCents,
      kuberNewDebtCents,
      leadsAssigned,
      todayCallCount: calls,
      todayTalkSeconds: talk,
      estimatedBonus: (rmsBonus?.total ?? 0) + (kuberBonus?.total ?? 0) + (kuberNewBonus?.total ?? 0) + compBonusCents / 100,
      competitionBonusCents: compBonusCents,
      bonusEligible: (rmsBonus ?? kuberBonus ?? kuberNewBonus)?.eligible ?? false,
      rmsBonus,
      kuberBonus,
      kuberNewBonus,
      goals: {
        dailyCallTarget:    goals?.dailyCallTarget    ?? 100,
        dailyTalkMinTarget: goals?.dailyTalkMinTarget ?? 150,
        monthlyDealTarget:  goals?.monthlyDealTarget  ?? 5,
      },
    };
  });

  agentStats.sort((a, b) =>
    b.estimatedBonus - a.estimatedBonus ||
    b.monthDebtCents - a.monthDebtCents ||
    b.monthDealCount - a.monthDealCount
  );

  const enrichedEnrollments = allEnrollments.map(e => ({
    ...e,
    username: userMap.get(e.userId) ?? "unknown",
  }));

  // Daily aggregates across all agents
  const dailyAggMap = new Map<string, { date: string; totalCalls: number; totalTalkSeconds: number }>();
  for (const s of allDailyStats) {
    const ex = dailyAggMap.get(s.date) ?? { date: s.date, totalCalls: 0, totalTalkSeconds: 0 };
    ex.totalCalls += s.callCount;
    ex.totalTalkSeconds += s.talkSeconds;
    dailyAggMap.set(s.date, ex);
  }
  const dailyAgg = Array.from(dailyAggMap.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Enrollment counts per day for the month
  const enrByDay = new Map<string, number>();
  for (const e of allEnrollments) {
    const day = new Date(e.enrolledAt).toISOString().slice(0, 10);
    enrByDay.set(day, (enrByDay.get(day) ?? 0) + 1);
  }
  const enrollmentsByDay = Array.from(enrByDay.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => a.date.localeCompare(b.date));

  // Verification summaries
  const byResult = { pass: 0, warn: 0, fail: 0 };
  const byBackendMap = new Map<string, number>();
  const byAgentMap = new Map<string, { username: string; total: number; pass: number; warn: number; fail: number }>();
  for (const v of verifications) {
    const r = v.overallResult as "pass" | "warn" | "fail";
    byResult[r] = (byResult[r] ?? 0) + 1;
    byBackendMap.set(v.backendName, (byBackendMap.get(v.backendName) ?? 0) + 1);
    const agent = v.agentUsername ?? "unknown";
    const ex = byAgentMap.get(agent) ?? { username: agent, total: 0, pass: 0, warn: 0, fail: 0 };
    ex.total++; ex[r]++;
    byAgentMap.set(agent, ex);
  }

  const overview = {
    totalAgents: users.length,
    totalEnrollments: allEnrollments.length,
    totalDebtCents: enrichedEnrollments.reduce((s, e) => s + e.enrolledAmountCents, 0),
    totalEstimatedBonus: agentStats.reduce((s, a) => s + a.estimatedBonus, 0),
    totalCallsToday: agentStats.reduce((s, a) => s + a.todayCallCount, 0),
    totalTalkSecondsToday: agentStats.reduce((s, a) => s + a.todayTalkSeconds, 0),
    totalVerifications: verifications.length,
    activeCompetitions: competitions.filter(c => c.isActive).length,
  };

  logger.info({ month, agents: users.length }, "admin analytics fetched");

  res.json({
    month,
    overview,
    agents: agentStats.map((a, i) => ({ ...a, rank: i + 1 })),
    enrollments: enrichedEnrollments,
    enrollmentsByDay,
    dailyAgg,
    competitions: competitions.map(c => ({ ...c, awards: awards.filter(a => a.competitionId === c.id) })),
    verifications: {
      total: verifications.length,
      byResult,
      byBackend: Array.from(byBackendMap.entries()).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      byAgent: Array.from(byAgentMap.values()).sort((a, b) => b.total - a.total),
      recent: verifications.slice(0, 100),
    },
  });
});

/* GET /admin/agent-trends — per-agent daily stats for trend charts */
router.get("/admin/agent-trends", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const month = (req.query["month"] as string) || monthKey();

  const [users, dailyStats, enrollments] = await Promise.all([
    db.select({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan })
      .from(counterUsersTable),
    db.select({
      userId: counterDailyStatsTable.userId,
      date: counterDailyStatsTable.date,
      callCount: counterDailyStatsTable.callCount,
      talkSeconds: counterDailyStatsTable.talkSeconds,
    }).from(counterDailyStatsTable)
      .where(like(counterDailyStatsTable.date, `${month}%`)),
    db.select({
      userId: counterEnrollmentsTable.userId,
      enrolledAmountCents: counterEnrollmentsTable.enrolledAmountCents,
      enrolledAt: counterEnrollmentsTable.enrolledAt,
    }).from(counterEnrollmentsTable)
      .where(eq(counterEnrollmentsTable.month, month)),
  ]);

  const agentTrends = users
    .filter(u => u.plan !== "QA")
    .map(u => {
      const agentStats = dailyStats.filter(s => s.userId === u.id);
      const agentEnrollments = enrollments.filter(e => e.userId === u.id);
      return {
        id: u.id,
        username: u.username,
        plan: u.plan,
        dailyStats: agentStats.map(s => ({
          date: s.date,
          callCount: s.callCount,
          talkSeconds: s.talkSeconds,
        })),
        enrollmentCount: agentEnrollments.length,
        totalDebtCents: agentEnrollments.reduce((s, e) => s + e.enrolledAmountCents, 0),
      };
    });

  res.json({ month, agents: agentTrends });
});

export default router;
