import { Router } from "express";
import { eq, and, desc, sum, count } from "drizzle-orm";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import {
  db,
  counterUsersTable,
  counterDailyStatsTable,
  counterEnrollmentsTable,
} from "@workspace/db";

const scryptAsync = promisify(scrypt);
const router = Router();

/* ─── Helpers ────────────────────────────────────────────────── */
async function hashPassword(p: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(p, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function verifyPassword(p: string, stored: string): Promise<boolean> {
  const [hash, salt] = stored.split(".");
  const hashBuf = Buffer.from(hash, "hex");
  const derivedBuf = (await scryptAsync(p, salt, 64)) as Buffer;
  return timingSafeEqual(hashBuf, derivedBuf);
}

function todayKey(): string { return new Date().toLocaleDateString("en-CA"); }
function monthKey(): string { return todayKey().slice(0, 7); }

const DAILY_CALL_MIN = 100;
const DAILY_TALK_MIN = 9000; // 2.5 hours in seconds

function calcBonus(
  dealCount: number,
  totalDebtCents: number,
  final5Count: number,
  todayCallCount: number,
  todayTalkSeconds: number,
) {
  const totalDebt = totalDebtCents / 100;
  const enrolledDollarBonus = Math.floor(totalDebt / 25000) * 50;
  const perDealBonus = dealCount * 35;
  let dealCountBonus = 0;
  if (dealCount >= 9) dealCountBonus = 500;
  else if (dealCount >= 7) dealCountBonus = 350;
  else if (dealCount >= 5) dealCountBonus = 200;
  else if (dealCount >= 3) dealCountBonus = 100;
  let pushBonus = 0;
  if (final5Count >= 3) pushBonus = 200;
  else if (final5Count >= 2) pushBonus = 100;
  const total = enrolledDollarBonus + perDealBonus + dealCountBonus + pushBonus;

  // All three gates must pass for bonus eligibility:
  // 1. Monthly: minimum $25k enrolled debt
  // 2. Monthly: minimum 2 deals
  // 3. Daily: 100+ calls AND 2.5h+ talk time today
  const monthlyMet      = totalDebt >= 25000 && dealCount >= 2;
  const todayActivityMet = todayCallCount >= DAILY_CALL_MIN && todayTalkSeconds >= DAILY_TALK_MIN;
  const eligible        = monthlyMet && todayActivityMet;

  return { enrolledDollarBonus, perDealBonus, dealCountBonus, pushBonus, total, eligible, monthlyMet, todayActivityMet };
}

function final5DayCount(enrollments: { enrolledAt: Date | string }[]): number {
  const now = new Date();
  const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const cutoff = new Date(now.getFullYear(), now.getMonth(), lastDay - 4);
  cutoff.setHours(0, 0, 0, 0);
  return enrollments.filter((e) => new Date(e.enrolledAt) >= cutoff).length;
}

/* ─── Auth ───────────────────────────────────────────────────── */
router.post("/counter/register", async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username?.trim() || !password?.trim()) {
    res.status(400).json({ error: "username and password are required" }); return;
  }
  const exists = await db.select({ id: counterUsersTable.id }).from(counterUsersTable)
    .where(eq(counterUsersTable.username, username.trim().toLowerCase()));
  if (exists.length) { res.status(409).json({ error: "Username already taken" }); return; }
  const passwordHash = await hashPassword(password);
  const [user] = await db.insert(counterUsersTable)
    .values({ username: username.trim().toLowerCase(), passwordHash })
    .returning({ id: counterUsersTable.id, username: counterUsersTable.username });
  res.status(201).json(user);
});

router.post("/counter/login", async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username?.trim() || !password?.trim()) {
    res.status(400).json({ error: "username and password are required" }); return;
  }
  const [user] = await db.select().from(counterUsersTable)
    .where(eq(counterUsersTable.username, username.trim().toLowerCase()));
  if (!user) { res.status(401).json({ error: "Invalid username or password" }); return; }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) { res.status(401).json({ error: "Invalid username or password" }); return; }
  res.json({ id: user.id, username: user.username });
});

/* ─── Daily stats ────────────────────────────────────────────── */
router.get("/counter/users/:userId/today", async (req, res) => {
  const date = todayKey();
  const [row] = await db.select().from(counterDailyStatsTable)
    .where(and(eq(counterDailyStatsTable.userId, req.params.userId), eq(counterDailyStatsTable.date, date)));
  res.json(row ?? { userId: req.params.userId, date, callCount: 0, talkSeconds: 0 });
});

router.put("/counter/users/:userId/today", async (req, res) => {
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

router.get("/counter/users/:userId/history", async (req, res) => {
  const today = todayKey();
  const rows = await db.select().from(counterDailyStatsTable)
    .where(eq(counterDailyStatsTable.userId, req.params.userId))
    .orderBy(desc(counterDailyStatsTable.date));
  res.json(rows.filter((r) => r.date !== today));
});

/* ─── Enrollments ────────────────────────────────────────────── */
router.get("/counter/users/:userId/enrollments", async (req, res) => {
  const month = (req.query.month as string) || monthKey();
  const [rows, todayStats] = await Promise.all([
    db.select().from(counterEnrollmentsTable)
      .where(and(
        eq(counterEnrollmentsTable.userId, req.params.userId),
        eq(counterEnrollmentsTable.month, month),
      ))
      .orderBy(desc(counterEnrollmentsTable.enrolledAt)),
    db.select().from(counterDailyStatsTable)
      .where(and(
        eq(counterDailyStatsTable.userId, req.params.userId),
        eq(counterDailyStatsTable.date, todayKey()),
      )).then((r) => r[0] ?? null),
  ]);
  const totalDebtCents = rows.reduce((s, r) => s + r.enrolledAmountCents, 0);
  const f5 = final5DayCount(rows);
  const bonus = calcBonus(rows.length, totalDebtCents, f5, todayStats?.callCount ?? 0, todayStats?.talkSeconds ?? 0);
  res.json({ enrollments: rows, totalDebtCents, dealCount: rows.length, final5DayCount: f5, bonus });
});

router.post("/counter/users/:userId/enrollments", async (req, res) => {
  const { amountDollars } = req.body as { amountDollars?: number };
  if (!amountDollars || amountDollars <= 0) {
    res.status(400).json({ error: "amountDollars must be a positive number" }); return;
  }
  const month = monthKey();
  const [row] = await db.insert(counterEnrollmentsTable)
    .values({ userId: req.params.userId, enrolledAmountCents: Math.round(amountDollars * 100), month })
    .returning();
  res.status(201).json(row);
});

router.delete("/counter/enrollments/:id", async (req, res) => {
  const deleted = await db.delete(counterEnrollmentsTable)
    .where(eq(counterEnrollmentsTable.id, req.params.id)).returning();
  if (!deleted.length) { res.status(404).json({ error: "Not found" }); return; }
  res.status(204).end();
});

/* ─── Leaderboard ────────────────────────────────────────────── */
router.get("/counter/leaderboard", async (req, res) => {
  const month = (req.query.month as string) || monthKey();
  const today = todayKey();

  const users = await db.select({ id: counterUsersTable.id, username: counterUsersTable.username })
    .from(counterUsersTable);

  const entries = await Promise.all(users.map(async (user) => {
    const [todayStats] = await db.select().from(counterDailyStatsTable)
      .where(and(eq(counterDailyStatsTable.userId, user.id), eq(counterDailyStatsTable.date, today)));

    const enrollments = await db.select().from(counterEnrollmentsTable)
      .where(and(eq(counterEnrollmentsTable.userId, user.id), eq(counterEnrollmentsTable.month, month)));

    const totalDebtCents = enrollments.reduce((s, e) => s + e.enrolledAmountCents, 0);
    const f5 = final5DayCount(enrollments);
    const bonus = calcBonus(enrollments.length, totalDebtCents, f5, todayStats?.callCount ?? 0, todayStats?.talkSeconds ?? 0);

    return {
      userId: user.id,
      username: user.username,
      todayCallCount: todayStats?.callCount ?? 0,
      todayTalkSeconds: todayStats?.talkSeconds ?? 0,
      monthDealCount: enrollments.length,
      monthEnrolledDebtCents: totalDebtCents,
      estimatedBonus: bonus.total,
      bonusEligible: bonus.eligible,
      monthlyMet: bonus.monthlyMet,
      todayActivityMet: bonus.todayActivityMet,
    };
  }));

  entries.sort((a, b) =>
    b.monthEnrolledDebtCents - a.monthEnrolledDebtCents ||
    b.monthDealCount - a.monthDealCount ||
    b.todayCallCount - a.todayCallCount,
  );

  res.json(entries.map((e, i) => ({ ...e, rank: i + 1 })));
});

export default router;
