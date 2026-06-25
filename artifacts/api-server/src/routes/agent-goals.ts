import { Router } from "express";
import type { Request, Response } from "express";
import { eq } from "drizzle-orm";
import { db, agentGoalsTable, counterUsersTable } from "@workspace/db";
import { logger } from "../lib/logger.js";
import { adminSecretLimiter } from "../lib/rate-limiters.js";

const router = Router();

function requireAdmin(req: Request, res: Response): boolean {
  const secret = process.env["ADMIN_PASSWORD"] || process.env["SESSION_SECRET"];
  if (!secret || req.headers["x-admin-secret"] !== secret) {
    res.status(403).json({ error: "Forbidden" }); return false;
  }
  return true;
}

/* GET /admin/agent-goals — all agent goals (admin) */
router.get("/admin/agent-goals", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const users = await db.select({ id: counterUsersTable.id, username: counterUsersTable.username })
    .from(counterUsersTable).orderBy(counterUsersTable.username);
  const goals = await db.select().from(agentGoalsTable);
  const goalsMap = new Map(goals.map(g => [g.userId, g]));
  const result = users.map(u => ({
    userId: u.id,
    username: u.username,
    dailyCallTarget: goalsMap.get(u.id)?.dailyCallTarget ?? 100,
    dailyTalkMinTarget: goalsMap.get(u.id)?.dailyTalkMinTarget ?? 150,
    monthlyDealTarget: goalsMap.get(u.id)?.monthlyDealTarget ?? 5,
  }));
  res.json(result);
});

/* PUT /admin/agent-goals/:userId — set goals for one agent (admin) */
router.put("/admin/agent-goals/:userId", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const userId = req.params["userId"] as string;
  const { dailyCallTarget, dailyTalkMinTarget, monthlyDealTarget } = req.body as {
    dailyCallTarget?: number; dailyTalkMinTarget?: number; monthlyDealTarget?: number;
  };
  if (dailyCallTarget == null || dailyTalkMinTarget == null || monthlyDealTarget == null) {
    res.status(400).json({ error: "dailyCallTarget, dailyTalkMinTarget, and monthlyDealTarget are required" }); return;
  }
  const [row] = await db.insert(agentGoalsTable)
    .values({ userId, dailyCallTarget, dailyTalkMinTarget, monthlyDealTarget })
    .onConflictDoUpdate({
      target: [agentGoalsTable.userId],
      set: { dailyCallTarget, dailyTalkMinTarget, monthlyDealTarget, updatedAt: new Date() },
    }).returning();
  logger.info({ userId, dailyCallTarget, dailyTalkMinTarget, monthlyDealTarget }, "agent goals updated");
  res.json(row);
});

export default router;
