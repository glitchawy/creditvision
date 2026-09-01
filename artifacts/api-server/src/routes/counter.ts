import { Router } from "express";
import type { Request, Response } from "express";
import { eq, and, desc, or, isNull } from "drizzle-orm";
import { scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";
import bcrypt from "bcryptjs";
import { signAgentToken, requireAgentAuth, type AuthenticatedRequest } from "../lib/require-agent-auth.js";
import { adminSecretLimiter, loginLimiter } from "../lib/rate-limiters.js";
import { calcKuberNewBonus, calcKuberNewChampionAwards } from "../lib/bonus-calc.js";
import {
  db,
  counterUsersTable,
  counterDailyStatsTable,
  counterEnrollmentsTable,
  counterMonthlyLeadsTable,
  counterCompetitionsTable,
  counterCompetitionAwardsTable,
  agentGoalsTable,
} from "@workspace/db";

const scryptAsync = promisify(scrypt);
const router = Router();

/* ─── Helpers ────────────────────────────────────────────────── */
async function hashPassword(p: string): Promise<string> {
  return bcrypt.hash(p, 10);
}

async function verifyPassword(p: string, stored: string): Promise<boolean> {
  if (stored.startsWith("$2")) {
    return bcrypt.compare(p, stored);
  }
  // legacy scrypt format: "<hex>.<salt>"
  const [hash, salt] = stored.split(".");
  if (!hash || !salt) return false;
  const hashBuf    = Buffer.from(hash, "hex");
  const derivedBuf = (await scryptAsync(p, salt, 64)) as Buffer;
  return hashBuf.length === derivedBuf.length && timingSafeEqual(hashBuf, derivedBuf);
}

function todayKey(): string {
  // Work day resets at 10:00 AM Eastern (handles DST automatically)
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", hour12: false,
  }).formatToParts(now);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  let date = `${p["year"]}-${p["month"]}-${p["day"]}`;
  if (parseInt(p["hour"] ?? "10") < 10) {
    const d = new Date(`${date}T12:00:00`);
    d.setDate(d.getDate() - 1);
    date = d.toLocaleDateString("en-CA");
  }
  return date;
}
function monthKey(): string { return todayKey().slice(0, 7); }

const DAILY_CALL_MIN  = 100;
const DAILY_TALK_MIN  = 9000; // 2.5 hours in seconds

function final5DayCount(enrollments: { enrolledAt: Date | string }[]): number {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const cutoff  = new Date(now.getFullYear(), now.getMonth(), lastDay - 4);
  cutoff.setHours(0, 0, 0, 0);
  return enrollments.filter((e) => new Date(e.enrolledAt) >= cutoff).length;
}

/* ─── RMS Bonus ──────────────────────────────────────────────── */
function calcRmsBonus(
  dealCount: number,
  totalDebtCents: number,
  final5Count: number,
  todayCallCount: number,
  todayTalkSeconds: number,
) {
  const totalDebt         = totalDebtCents / 100;
  const enrolledDollarBonus = Math.floor(totalDebt / 25000) * 50;
  const perDealBonus      = dealCount * 35;
  let dealCountBonus = 0;
  if (dealCount >= 9)      dealCountBonus = 500;
  else if (dealCount >= 7) dealCountBonus = 350;
  else if (dealCount >= 5) dealCountBonus = 200;
  else if (dealCount >= 3) dealCountBonus = 100;
  let pushBonus = 0;
  if (final5Count >= 3)      pushBonus = 200;
  else if (final5Count >= 2) pushBonus = 100;
  const total = enrolledDollarBonus + perDealBonus + dealCountBonus + pushBonus;

  const monthlyMet       = totalDebt >= 25000 && dealCount >= 2;
  const todayActivityMet = todayCallCount >= DAILY_CALL_MIN && todayTalkSeconds >= DAILY_TALK_MIN;
  const eligible         = monthlyMet && todayActivityMet;

  return { enrolledDollarBonus, perDealBonus, dealCountBonus, pushBonus, total, eligible, monthlyMet, todayActivityMet };
}

/* ─── Kuber Bonus ────────────────────────────────────────────── */
function calcKuberBonus(
  dealCount: number,
  leadsAssigned: number,
  final5Count: number,
  todayCallCount: number,
  todayTalkSeconds: number,
) {
  const conversionRate = leadsAssigned > 0 ? (dealCount / leadsAssigned) * 100 : 0;

  // A. Per-enrollment conversion-based bonus
  let perEnrollmentRate = 0;
  if (conversionRate >= 16)      perEnrollmentRate = 70;
  else if (conversionRate >= 14) perEnrollmentRate = 55;
  else if (conversionRate >= 12) perEnrollmentRate = 40;
  else if (conversionRate >= 10) perEnrollmentRate = 25;
  const conversionBonus = perEnrollmentRate * dealCount;

  // B. Volume bonus
  let volumeBonus = 0;
  if (dealCount >= 15)      volumeBonus = 600;
  else if (dealCount >= 13) volumeBonus = 450;
  else if (dealCount >= 11) volumeBonus = 300;
  else if (dealCount >= 9)  volumeBonus = 200;
  else if (dealCount >= 7)  volumeBonus = 150;
  else if (dealCount >= 5)  volumeBonus = 100;

  // C. Conversion accelerator
  let acceleratorBonus = 0;
  if (conversionRate >= 16)      acceleratorBonus = 500;
  else if (conversionRate >= 15) acceleratorBonus = 300;
  else if (conversionRate >= 14) acceleratorBonus = 200;
  else if (conversionRate >= 13) acceleratorBonus = 100;

  // D. Final 5-day push (Kuber: 3+ = $100, 5+ = $200)
  let pushBonus = 0;
  if (final5Count >= 5)      pushBonus = 200;
  else if (final5Count >= 3) pushBonus = 100;

  const total = conversionBonus + volumeBonus + acceleratorBonus + pushBonus;

  // Conversion rate is a bonus booster, NOT an eligibility gate.
  // Volume bonus and Final 5-day push are always earnable with at least 1 enrollment.
  const monthlyMet       = dealCount > 0;
  const todayActivityMet = todayCallCount >= DAILY_CALL_MIN && todayTalkSeconds >= DAILY_TALK_MIN;
  const eligible         = monthlyMet && todayActivityMet;

  return {
    conversionRate: Math.round(conversionRate * 10) / 10,
    perEnrollmentRate,
    conversionBonus,
    volumeBonus,
    acceleratorBonus,
    pushBonus,
    total,
    eligible,
    monthlyMet,
    todayActivityMet,
  };
}

/* ─── Admin: hash & save a plain-text password ───────────────── */
router.post("/counter/admin/reset-password", adminSecretLimiter, async (req, res) => {
  const secret = process.env.SESSION_SECRET;
  if (!secret || req.headers["x-admin-secret"] !== secret) {
    res.status(401).json({ error: "Unauthorized" }); return;
  }
  const { userId, newPassword } = req.body as { userId?: string; newPassword?: string };
  if (!userId?.trim() || !newPassword?.trim()) {
    res.status(400).json({ error: "userId and newPassword are required" }); return;
  }
  const [user] = await db.select({ id: counterUsersTable.id, username: counterUsersTable.username })
    .from(counterUsersTable).where(eq(counterUsersTable.id, userId.trim()));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  const passwordHash = await hashPassword(newPassword.trim());
  await db.update(counterUsersTable).set({ passwordHash }).where(eq(counterUsersTable.id, user.id));
  res.json({ ok: true, username: user.username });
});

/* ─── Auth ───────────────────────────────────────────────────── */
const VALID_PLANS = ["RMS", "Kuber", "Kuber New", "Both", "QA"] as const;
type Plan = (typeof VALID_PLANS)[number];

router.post("/counter/register", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { username, password, plan } = req.body as { username?: string; password?: string; plan?: string };
  if (!username?.trim() || !password?.trim()) {
    res.status(400).json({ error: "username and password are required" }); return;
  }
  if (!plan || !VALID_PLANS.includes(plan as Plan)) {
    res.status(400).json({ error: "plan must be RMS, Kuber, Kuber New, Both, or QA" }); return;
  }
  const exists = await db.select({ id: counterUsersTable.id }).from(counterUsersTable)
    .where(eq(counterUsersTable.username, username.trim().toLowerCase()));
  if (exists.length) { res.status(409).json({ error: "Username already taken" }); return; }
  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(counterUsersTable)
    .values({ username: username.trim().toLowerCase(), passwordHash, plan })
    .returning({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan });
  res.status(201).json(user);
});

router.post("/counter/login", loginLimiter, async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username?.trim() || !password?.trim()) {
    res.status(400).json({ error: "username and password are required" }); return;
  }
  const [user] = await db.select().from(counterUsersTable)
    .where(eq(counterUsersTable.username, username.trim().toLowerCase()));
  if (!user) { res.status(401).json({ error: "Invalid username or password" }); return; }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) { res.status(401).json({ error: "Invalid username or password" }); return; }
  const token = signAgentToken({ sub: user.id, username: user.username });
  res.json({ id: user.id, username: user.username, plan: user.plan, token });
});

/* ─── Daily stats ────────────────────────────────────────────── */
router.get("/counter/users/:userId/today", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const date = todayKey();
  const [row] = await db.select().from(counterDailyStatsTable)
    .where(and(eq(counterDailyStatsTable.userId, req.params.userId), eq(counterDailyStatsTable.date, date)));
  res.json(row ?? { userId: req.params.userId, date, callCount: 0, talkSeconds: 0 });
});

router.put("/counter/users/:userId/today", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const { callCount, talkSeconds } = req.body as { callCount?: number; talkSeconds?: number };
  if (callCount == null || talkSeconds == null) {
    res.status(400).json({ error: "callCount and talkSeconds are required" }); return;
  }
  const date = todayKey();
  const [row] = await db.insert(counterDailyStatsTable)
    .values({ userId: req.params.userId, date, callCount, talkSeconds })
    .onConflictDoUpdate({
      target: [counterDailyStatsTable.userId, counterDailyStatsTable.date],
      set: { callCount, talkSeconds, updatedAt: new Date() },
    }).returning();
  res.json(row);
});

router.get("/counter/users/:userId/history", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const today = todayKey();
  const rows = await db.select().from(counterDailyStatsTable)
    .where(eq(counterDailyStatsTable.userId, req.params.userId))
    .orderBy(desc(counterDailyStatsTable.date));
  res.json(rows.filter((r) => r.date !== today));
});

/* ─── Monthly leads (Kuber) ──────────────────────────────────── */
router.get("/counter/users/:userId/leads", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const month = (req.query.month as string) || monthKey();
  const [row] = await db.select().from(counterMonthlyLeadsTable)
    .where(and(eq(counterMonthlyLeadsTable.userId, req.params.userId), eq(counterMonthlyLeadsTable.month, month)));
  res.json({ leadsAssigned: row?.leadsAssigned ?? 0, month });
});

router.put("/counter/users/:userId/leads", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const { leadsAssigned, month: requestedMonth } = req.body as { leadsAssigned?: number; month?: string };
  if (leadsAssigned == null || leadsAssigned < 0) {
    res.status(400).json({ error: "leadsAssigned must be a non-negative number" }); return;
  }
  if (requestedMonth != null && !/^\d{4}-\d{2}$/.test(requestedMonth)) {
    res.status(400).json({ error: "month must be in YYYY-MM format" }); return;
  }
  const month = requestedMonth || monthKey();
  const [row] = await db.insert(counterMonthlyLeadsTable)
    .values({ userId: req.params.userId, month, leadsAssigned })
    .onConflictDoUpdate({
      target: [counterMonthlyLeadsTable.userId, counterMonthlyLeadsTable.month],
      set: { leadsAssigned, updatedAt: new Date() },
    }).returning();
  res.json(row);
});

/* ─── Enrollments ────────────────────────────────────────────── */
router.get("/counter/users/:userId/enrollments", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const month = (req.query.month as string) || monthKey();
  const [user, rows, todayStats, leadsRow, kuberNewUsers, monthEnrollments] = await Promise.all([
    db.select({ plan: counterUsersTable.plan }).from(counterUsersTable)
      .where(eq(counterUsersTable.id, req.params.userId)).then((r) => r[0] ?? null),
    db.select().from(counterEnrollmentsTable)
      .where(and(eq(counterEnrollmentsTable.userId, req.params.userId), eq(counterEnrollmentsTable.month, month)))
      .orderBy(desc(counterEnrollmentsTable.enrolledAt)),
    db.select().from(counterDailyStatsTable)
      .where(and(eq(counterDailyStatsTable.userId, req.params.userId), eq(counterDailyStatsTable.date, todayKey())))
      .then((r) => r[0] ?? null),
    db.select().from(counterMonthlyLeadsTable)
      .where(and(eq(counterMonthlyLeadsTable.userId, req.params.userId), eq(counterMonthlyLeadsTable.month, month)))
      .then((r) => r[0] ?? null),
    db.select({ id: counterUsersTable.id, plan: counterUsersTable.plan }).from(counterUsersTable)
      .where(eq(counterUsersTable.plan, "Kuber New")),
    db.select().from(counterEnrollmentsTable)
      .where(eq(counterEnrollmentsTable.month, month)),
  ]);

  const plan          = (user?.plan ?? "RMS") as Plan;
  const calls         = todayStats?.callCount ?? 0;
  const talk          = todayStats?.talkSeconds ?? 0;
  const leadsAssigned = leadsRow?.leadsAssigned ?? 0;

  // For "Both" users split by planAssigned; single-plan users own all rows
  const rmsRows   = plan === "Both" ? rows.filter((r) => r.planAssigned !== "Kuber")
                  : plan === "RMS"  ? rows : [];
  const kuberRows = plan === "Both" ? rows.filter((r) => r.planAssigned === "Kuber")
                  : plan === "Kuber" ? rows : [];
  const kuberNewRows = plan === "Kuber New" ? rows : [];
  const championAwards = calcKuberNewChampionAwards(kuberNewUsers.map((newUser) => {
    const userEnrollments = monthEnrollments.filter((enrollment) => enrollment.userId === newUser.id);
    return {
      userId: newUser.id,
      dealCount: userEnrollments.length,
      debtCents: userEnrollments.reduce((sum, enrollment) => sum + enrollment.enrolledAmountCents, 0),
    };
  })).get(req.params.userId) ?? { dealsChampionBonus: 0, debtChampionBonus: 0 };

  const rmsDebtCents = rmsRows.reduce((s, r) => s + r.enrolledAmountCents, 0);
  const kuberNewDebtCents = kuberNewRows.reduce((s, r) => s + r.enrolledAmountCents, 0);
  const rmsF5        = final5DayCount(rmsRows);
  const kuberF5      = final5DayCount(kuberRows);

  const rmsBonus   = (plan === "RMS"   || plan === "Both") ? calcRmsBonus(rmsRows.length, rmsDebtCents, rmsF5, calls, talk)        : null;
  const kuberBonus = (plan === "Kuber" || plan === "Both") ? calcKuberBonus(kuberRows.length, leadsAssigned, kuberF5, calls, talk) : null;
  const kuberNewBonus = plan === "Kuber New" ? calcKuberNewBonus(kuberNewRows.length, kuberNewDebtCents, championAwards) : null;

  res.json({
    enrollments: rows,
    totalDebtCents: plan === "Kuber New" ? kuberNewDebtCents : rmsDebtCents,
    dealCount: rows.length,
    rmsDealCount: rmsRows.length,
    kuberDealCount: kuberRows.length,
    final5DayCount: rmsF5,
    leadsAssigned,
    plan,
    rmsBonus,
    kuberBonus,
    kuberNewBonus,
    bonus: rmsBonus ?? kuberBonus ?? kuberNewBonus,
  });
});

router.post("/counter/users/:userId/enrollments", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.userId !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const { amountDollars, date, planAssigned } = req.body as { amountDollars?: number; date?: string; planAssigned?: string };
  if (!amountDollars || amountDollars <= 0) {
    res.status(400).json({ error: "amountDollars must be a positive number" }); return;
  }
  // Resolve user plan to determine allowed planAssigned values
  const userRow = await db.select({ plan: counterUsersTable.plan }).from(counterUsersTable)
    .where(eq(counterUsersTable.id, req.params.userId)).then((r) => r[0] ?? null);
  const userPlan = (userRow?.plan ?? "RMS") as Plan;
  // "Both" users may pass planAssigned ("RMS" or "Kuber"); single-plan users always use their own plan
  const assignedPlan: "RMS" | "Kuber" =
    userPlan === "Both"  ? (planAssigned === "Kuber" ? "Kuber" : "RMS")
    : userPlan === "Kuber" || userPlan === "Kuber New" ? "Kuber" : "RMS";

  const dateStr    = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : todayKey();
  const month      = dateStr.slice(0, 7);
  const enrolledAt = new Date(`${dateStr}T12:00:00`);
  const [row] = await db.insert(counterEnrollmentsTable)
    .values({ userId: req.params.userId, enrolledAmountCents: Math.round(amountDollars * 100), month, planAssigned: assignedPlan, enrolledAt })
    .returning();
  res.status(201).json(row);
});

router.delete("/counter/enrollments/:id", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const enrollmentId = req.params["id"] as string;
  const deleted = await db.delete(counterEnrollmentsTable)
    .where(and(eq(counterEnrollmentsTable.id, enrollmentId), eq(counterEnrollmentsTable.userId, agentId)))
    .returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).end();
});

router.patch("/counter/enrollments/:id/notes", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const enrollmentId = req.params["id"] as string;
  const { notes } = req.body as { notes?: string };
  const [row] = await db.update(counterEnrollmentsTable)
    .set({ notes: notes ?? "" })
    .where(and(eq(counterEnrollmentsTable.id, enrollmentId), eq(counterEnrollmentsTable.userId, agentId)))
    .returning();
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row);
});

/* ─── Leaderboard ────────────────────────────────────────────── */
/* ─── Update username / password ─────────────────────────────── */
router.patch("/counter/users/:id", requireAgentAuth, loginLimiter, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  const { id } = req.params;
  if (id !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const { newUsername, newPassword, currentPassword } = req.body as {
    newUsername?: string; newPassword?: string; currentPassword?: string;
  };
  if (!currentPassword?.trim()) { res.status(400).json({ error: "Current password is required" }); return; }

  const [user] = await db.select().from(counterUsersTable).where(eq(counterUsersTable.id, id));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }

  const ok = await verifyPassword(currentPassword, user.passwordHash);
  if (!ok) { res.status(401).json({ error: "Current password is incorrect" }); return; }

  const updates: Partial<typeof counterUsersTable.$inferInsert> = {};

  if (newUsername?.trim()) {
    const taken = await db.select({ id: counterUsersTable.id })
      .from(counterUsersTable)
      .where(eq(counterUsersTable.username, newUsername.trim().toLowerCase()));
    if (taken.length && taken[0].id !== id) { res.status(409).json({ error: "Username already taken" }); return; }
    updates.username = newUsername.trim().toLowerCase();
  }

  if (newPassword?.trim()) {
    updates.passwordHash = await hashPassword(newPassword.trim());
  }

  if (!Object.keys(updates).length) { res.status(400).json({ error: "Nothing to update" }); return; }

  const [updated] = await db.update(counterUsersTable).set(updates).where(eq(counterUsersTable.id, id))
    .returning({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan });

  res.json(updated);
});

router.get("/counter/leaderboard", requireAgentAuth, async (req, res) => {
  const month = (req.query.month as string) || monthKey();
  const today = todayKey();

  const [users, allCompAwards] = await Promise.all([
    db.select({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan })
      .from(counterUsersTable),
    db.select().from(counterCompetitionAwardsTable)
      .where(eq(counterCompetitionAwardsTable.month, month)),
  ]);

  const monthEnrollmentsForChampions = await db.select({
    userId: counterEnrollmentsTable.userId,
    enrolledAmountCents: counterEnrollmentsTable.enrolledAmountCents,
  }).from(counterEnrollmentsTable)
    .where(eq(counterEnrollmentsTable.month, month));
  const kuberNewChampionAwards = calcKuberNewChampionAwards(users
    .filter((user) => user.plan === "Kuber New")
    .map((user) => {
      const userEnrollments = monthEnrollmentsForChampions.filter((enrollment) => enrollment.userId === user.id);
      return {
        userId: user.id,
        dealCount: userEnrollments.length,
        debtCents: userEnrollments.reduce((sum, enrollment) => sum + enrollment.enrolledAmountCents, 0),
      };
    }));

  // Build userId -> total competition bonus cents map
  const compBonusMap = new Map<string, number>();
  for (const award of allCompAwards) {
    compBonusMap.set(award.userId, (compBonusMap.get(award.userId) ?? 0) + award.prizeCents);
  }

  const entries = await Promise.all(users.map(async (user) => {
    const [todayStats, enrollments, leadsRow] = await Promise.all([
      db.select().from(counterDailyStatsTable)
        .where(and(eq(counterDailyStatsTable.userId, user.id), eq(counterDailyStatsTable.date, today)))
        .then((r) => r[0] ?? null),
      db.select().from(counterEnrollmentsTable)
        .where(and(eq(counterEnrollmentsTable.userId, user.id), eq(counterEnrollmentsTable.month, month))),
      db.select().from(counterMonthlyLeadsTable)
        .where(and(eq(counterMonthlyLeadsTable.userId, user.id), eq(counterMonthlyLeadsTable.month, month)))
        .then((r) => r[0] ?? null),
    ]);

    const plan          = user.plan as Plan;
    const calls         = todayStats?.callCount ?? 0;
    const talk          = todayStats?.talkSeconds ?? 0;
    const leadsAssigned = leadsRow?.leadsAssigned ?? 0;

    const rmsEnrollments   = plan === "Both" ? enrollments.filter((e) => e.planAssigned !== "Kuber")
                           : plan === "RMS"  ? enrollments : [];
    const kuberEnrollments = plan === "Both" ? enrollments.filter((e) => e.planAssigned === "Kuber")
                           : plan === "Kuber" ? enrollments : [];
    const kuberNewEnrollments = plan === "Kuber New" ? enrollments : [];

    const totalDebtCents = rmsEnrollments.reduce((s, e) => s + e.enrolledAmountCents, 0);
    const rmsF5          = final5DayCount(rmsEnrollments);
    const kuberF5        = final5DayCount(kuberEnrollments);
    const kuberDebtCents = kuberEnrollments.reduce((s, e) => s + e.enrolledAmountCents, 0);
    const kuberNewDebtCents = kuberNewEnrollments.reduce((s, e) => s + e.enrolledAmountCents, 0);

    const rmsBonus   = (plan === "RMS"   || plan === "Both") ? calcRmsBonus(rmsEnrollments.length, totalDebtCents, rmsF5, calls, talk)           : null;
    const kuberBonus = (plan === "Kuber" || plan === "Both") ? calcKuberBonus(kuberEnrollments.length, leadsAssigned, kuberF5, calls, talk) : null;
    const kuberNewBonus = plan === "Kuber New"
      ? calcKuberNewBonus(kuberNewEnrollments.length, kuberNewDebtCents, kuberNewChampionAwards.get(user.id))
      : null;
    const primary    = rmsBonus ?? kuberBonus ?? kuberNewBonus!;

    const competitionBonusCents = compBonusMap.get(user.id) ?? 0;

    return {
      userId: user.id,
      username: user.username,
      plan: user.plan,
      todayCallCount: calls,
      todayTalkSeconds: talk,
      monthDealCount: enrollments.length,
      rmsDealCount: rmsEnrollments.length,
      kuberDealCount: kuberEnrollments.length,
      rmsEnrolledDebtCents: totalDebtCents,
      kuberEnrolledDebtCents: kuberDebtCents,
      kuberNewEnrolledDebtCents: kuberNewDebtCents,
      monthEnrolledDebtCents: totalDebtCents + kuberDebtCents + kuberNewDebtCents,
      leadsAssigned,
      estimatedBonus: (rmsBonus?.total ?? 0) + (kuberBonus?.total ?? 0) + (kuberNewBonus?.total ?? 0) + competitionBonusCents / 100,
      competitionBonusCents,
      bonusEligible: primary.eligible,
      monthlyMet: primary.monthlyMet,
      todayActivityMet: primary.todayActivityMet,
      rmsBonus,
      kuberBonus,
      kuberNewBonus,
    };
  }));

  entries.sort((a, b) =>
    b.estimatedBonus - a.estimatedBonus ||
    b.monthEnrolledDebtCents - a.monthEnrolledDebtCents ||
    b.monthDealCount - a.monthDealCount ||
    b.todayCallCount - a.todayCallCount,
  );

  res.json(entries.map((e, i) => ({ ...e, rank: i + 1 })));
});

/* ─── Competitions ────────────────────────────────────────────── */
function requireAdmin(req: Request, res: Response): boolean {
  const secret = process.env["ADMIN_PASSWORD"] || process.env["SESSION_SECRET"];
  if (!secret || req.headers["x-admin-secret"] !== secret) {
    res.status(403).json({ error: "Forbidden" }); return false;
  }
  return true;
}

router.get("/counter/admin/verify", adminSecretLimiter, (req, res) => {
  if (!requireAdmin(req, res)) return;
  res.json({ ok: true });
});

/* ─── Admin: user management ─────────────────────────────────── */
router.get("/counter/admin/users", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const users = await db
    .select({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan, createdAt: counterUsersTable.createdAt })
    .from(counterUsersTable)
    .orderBy(counterUsersTable.username);
  res.json(users);
});

router.patch("/counter/admin/users/:id", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = req.params["id"] as string;
  const [existing] = await db.select({ id: counterUsersTable.id }).from(counterUsersTable).where(eq(counterUsersTable.id, id));
  if (!existing) { res.status(404).json({ error: "User not found" }); return; }
  const { username, newPassword, plan } = req.body as { username?: string; newPassword?: string; plan?: string };
  const set: Record<string, unknown> = {};
  if (username?.trim()) {
    const lower = username.trim().toLowerCase();
    const [taken] = await db.select({ id: counterUsersTable.id }).from(counterUsersTable).where(eq(counterUsersTable.username, lower));
    if (taken && taken.id !== id) { res.status(409).json({ error: "Username already taken" }); return; }
    set["username"] = lower;
  }
  if (newPassword?.trim()) set["passwordHash"] = await hashPassword(newPassword.trim());
  if (plan && VALID_PLANS.includes(plan as Plan)) set["plan"] = plan;
  if (!Object.keys(set).length) { res.status(400).json({ error: "Nothing to update" }); return; }
  const [updated] = await db.update(counterUsersTable).set(set).where(eq(counterUsersTable.id, id))
    .returning({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan });
  res.json(updated);
});

router.delete("/counter/admin/users/:id", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = req.params["id"] as string;
  const [user] = await db.select({ id: counterUsersTable.id }).from(counterUsersTable).where(eq(counterUsersTable.id, id));
  if (!user) { res.status(404).json({ error: "User not found" }); return; }
  await db.delete(counterUsersTable).where(eq(counterUsersTable.id, id));
  res.json({ ok: true });
});

router.get("/counter/competitions", async (req, res) => {
  const month = (req.query.month as string) || monthKey();
  const [competitions, awards] = await Promise.all([
    db.select().from(counterCompetitionsTable)
      .where(or(isNull(counterCompetitionsTable.month), eq(counterCompetitionsTable.month, month)))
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
  ]);
  res.json(competitions.map((c) => ({ ...c, awards: awards.filter((a) => a.competitionId === c.id) })));
});

router.post("/counter/competitions", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { name, description, prizeCents, month, isActive, criteriaType, criteriaValue } = req.body as {
    name?: string; description?: string; prizeCents?: number; month?: string;
    isActive?: boolean; criteriaType?: string; criteriaValue?: number;
  };
  if (!name?.trim()) { res.status(400).json({ error: "name is required" }); return; }
  const [row] = await db.insert(counterCompetitionsTable).values({
    name: name.trim(), description: description?.trim() ?? "",
    prizeCents: prizeCents ?? 0, month: month ?? null, isActive: isActive ?? true,
    criteriaType: criteriaType ?? "manual", criteriaValue: criteriaValue ?? 0,
  }).returning();
  res.json(row);
});

router.patch("/counter/competitions/:id", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { name, description, prizeCents, month, isActive, criteriaType, criteriaValue } = req.body as {
    name?: string; description?: string; prizeCents?: number; month?: string | null;
    isActive?: boolean; criteriaType?: string; criteriaValue?: number;
  };
  const set: Record<string, unknown> = {};
  if (name != null) set["name"] = name.trim();
  if (description != null) set["description"] = description.trim();
  if (prizeCents != null) set["prizeCents"] = prizeCents;
  if (month !== undefined) set["month"] = month ?? null;
  if (isActive != null) set["isActive"] = isActive;
  if (criteriaType != null) set["criteriaType"] = criteriaType;
  if (criteriaValue != null) set["criteriaValue"] = criteriaValue;
  const [row] = await db.update(counterCompetitionsTable).set(set)
    .where(eq(counterCompetitionsTable.id, req.params["id"] as string)).returning();
  if (!row) { res.status(404).json({ error: "Not found" }); return; }
  res.json(row);
});

router.delete("/counter/competitions/:id", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const id = req.params["id"] as string;
  // Cascade: remove all awards for this competition before deleting the competition itself
  await db.delete(counterCompetitionAwardsTable).where(eq(counterCompetitionAwardsTable.competitionId, id));
  await db.delete(counterCompetitionsTable).where(eq(counterCompetitionsTable.id, id));
  res.json({ ok: true });
});

/* Delete all awards whose competition no longer exists (orphan cleanup) */
router.delete("/counter/competitions/awards/orphaned", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const allCompIds = (await db.select({ id: counterCompetitionsTable.id }).from(counterCompetitionsTable)).map(r => r.id);
  const allAwards = await db.select({ id: counterCompetitionAwardsTable.id, competitionId: counterCompetitionAwardsTable.competitionId })
    .from(counterCompetitionAwardsTable);
  const orphanIds = allAwards.filter(a => !allCompIds.includes(a.competitionId)).map(a => a.id);
  if (orphanIds.length === 0) { res.json({ deleted: 0 }); return; }
  await Promise.all(orphanIds.map(id => db.delete(counterCompetitionAwardsTable).where(eq(counterCompetitionAwardsTable.id, id))));
  res.json({ deleted: orphanIds.length });
});

router.post("/counter/competitions/:id/awards", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { userId, month, prizeCents, notes } = req.body as {
    userId?: string; month?: string; prizeCents?: number; notes?: string;
  };
  if (!userId || !month || prizeCents == null) {
    res.status(400).json({ error: "userId, month, and prizeCents are required" }); return;
  }
  const [row] = await db.insert(counterCompetitionAwardsTable)
    .values({ competitionId: req.params["id"] as string, userId, month, prizeCents, notes: notes ?? "" })
    .returning();
  res.json(row);
});

router.delete("/counter/competitions/awards/:awardId", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  await db.delete(counterCompetitionAwardsTable)
    .where(eq(counterCompetitionAwardsTable.id, req.params["awardId"] as string));
  res.json({ ok: true });
});

/* Bulk-award multiple winners in one request */
router.post("/counter/competitions/:id/awards/bulk", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { awards, month } = req.body as {
    awards?: { userId: string; prizeCents: number; notes?: string }[];
    month?: string;
  };
  if (!Array.isArray(awards) || awards.length === 0 || !month) {
    res.status(400).json({ error: "awards (non-empty array) and month are required" }); return;
  }
  const compId = req.params["id"] as string;
  const rows = await db.insert(counterCompetitionAwardsTable)
    .values(awards.map(a => ({
      competitionId: compId,
      userId: a.userId,
      month,
      prizeCents: a.prizeCents,
      notes: a.notes ?? "",
    })))
    .returning();
  res.json(rows);
});

/* ── Agent goals — agent self-service read ────────────────────── */
router.get("/counter/users/:id/goals", requireAgentAuth, async (req, res) => {
  const agentId = (req as AuthenticatedRequest).agentId;
  if (req.params.id !== agentId) { res.status(403).json({ error: "Forbidden" }); return; }
  const [goals] = await db
    .select()
    .from(agentGoalsTable)
    .where(eq(agentGoalsTable.userId, req.params.id))
    .limit(1);
  res.json(goals ?? { dailyCallTarget: 100, dailyTalkMinTarget: 150, monthlyDealTarget: 5 });
});

export default router;
