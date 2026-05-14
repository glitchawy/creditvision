import { Router } from "express";
import { eq, and, desc } from "drizzle-orm";
import { scrypt, randomBytes, timingSafeEqual } from "crypto";
import { promisify } from "util";
import { db, counterUsersTable, counterDailyStatsTable } from "@workspace/db";

const scryptAsync = promisify(scrypt);
const router = Router();

/* ─── Password helpers ───────────────────────────────────────── */
async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const buf = (await scryptAsync(password, salt, 64)) as Buffer;
  return `${buf.toString("hex")}.${salt}`;
}

async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [hash, salt] = stored.split(".");
  const hashBuf = Buffer.from(hash, "hex");
  const derivedBuf = (await scryptAsync(password, salt, 64)) as Buffer;
  return timingSafeEqual(hashBuf, derivedBuf);
}

function todayKey(): string {
  return new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD
}

/* ─── Register ───────────────────────────────────────────────── */
router.post("/counter/register", async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username?.trim() || !password?.trim()) {
    res.status(400).json({ error: "username and password are required" });
    return;
  }
  const exists = await db
    .select({ id: counterUsersTable.id })
    .from(counterUsersTable)
    .where(eq(counterUsersTable.username, username.trim().toLowerCase()));
  if (exists.length) { res.status(409).json({ error: "Username already taken" }); return; }

  const passwordHash = await hashPassword(password);
  const [user] = await db
    .insert(counterUsersTable)
    .values({ username: username.trim().toLowerCase(), passwordHash })
    .returning({ id: counterUsersTable.id, username: counterUsersTable.username });
  res.status(201).json(user);
});

/* ─── Login ──────────────────────────────────────────────────── */
router.post("/counter/login", async (req, res) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username?.trim() || !password?.trim()) {
    res.status(400).json({ error: "username and password are required" });
    return;
  }
  const [user] = await db
    .select()
    .from(counterUsersTable)
    .where(eq(counterUsersTable.username, username.trim().toLowerCase()));
  if (!user) { res.status(401).json({ error: "Invalid username or password" }); return; }

  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) { res.status(401).json({ error: "Invalid username or password" }); return; }

  res.json({ id: user.id, username: user.username });
});

/* ─── Get today's stats ──────────────────────────────────────── */
router.get("/counter/users/:userId/today", async (req, res) => {
  const date = todayKey();
  const [row] = await db
    .select()
    .from(counterDailyStatsTable)
    .where(
      and(
        eq(counterDailyStatsTable.userId, req.params.userId),
        eq(counterDailyStatsTable.date, date),
      ),
    );
  res.json(row ?? { userId: req.params.userId, date, callCount: 0, talkSeconds: 0 });
});

/* ─── Upsert today's stats ───────────────────────────────────── */
router.put("/counter/users/:userId/today", async (req, res) => {
  const { callCount, talkSeconds } = req.body as { callCount?: number; talkSeconds?: number };
  if (callCount == null || talkSeconds == null) {
    res.status(400).json({ error: "callCount and talkSeconds are required" });
    return;
  }
  const date = todayKey();
  const [row] = await db
    .insert(counterDailyStatsTable)
    .values({ userId: req.params.userId, date, callCount, talkSeconds })
    .onConflictDoUpdate({
      target: [counterDailyStatsTable.userId, counterDailyStatsTable.date],
      set: { callCount, talkSeconds, updatedAt: new Date() },
    })
    .returning();
  res.json(row);
});

/* ─── Get history (past days, newest first) ──────────────────── */
router.get("/counter/users/:userId/history", async (req, res) => {
  const today = todayKey();
  const rows = await db
    .select()
    .from(counterDailyStatsTable)
    .where(eq(counterDailyStatsTable.userId, req.params.userId))
    .orderBy(desc(counterDailyStatsTable.date));
  // Exclude today (returned separately)
  res.json(rows.filter((r) => r.date !== today));
});

export default router;
