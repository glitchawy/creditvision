import { Router } from "express";
import type { Request, Response } from "express";
import { eq, desc } from "drizzle-orm";
import { db, announcementsTable } from "@workspace/db";
import { logger } from "../lib/logger.js";
import { adminSecretLimiter } from "../lib/rate-limiters.js";
import { requireAgentAuth } from "../lib/require-agent-auth.js";

const router = Router();

function requireAdmin(req: Request, res: Response): boolean {
  const secret = process.env["ADMIN_PASSWORD"] || process.env["SESSION_SECRET"];
  if (!secret || req.headers["x-admin-secret"] !== secret) {
    res.status(403).json({ error: "Forbidden" }); return false;
  }
  return true;
}

router.get("/counter/announcements", requireAgentAuth, async (_req, res) => {
  try {
    const rows = await db
      .select()
      .from(announcementsTable)
      .where(eq(announcementsTable.isActive, true))
      .orderBy(desc(announcementsTable.postedAt));
    res.json(rows);
  } catch (err) {
    logger.error({ err }, "get announcements error");
    res.status(500).json({ error: "Failed to load announcements" });
  }
});

router.post("/counter/admin/announcements", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  const { message } = req.body as { message?: string };
  if (!message?.trim()) { res.status(400).json({ error: "message required" }); return; }
  try {
    const [row] = await db.insert(announcementsTable).values({ message: message.trim() }).returning();
    res.json(row);
  } catch (err) {
    logger.error({ err }, "post announcement error");
    res.status(500).json({ error: "Failed to save announcement" });
  }
});

router.delete("/counter/admin/announcements/:id", adminSecretLimiter, async (req, res) => {
  if (!requireAdmin(req, res)) return;
  try {
    await db.update(announcementsTable).set({ isActive: false }).where(eq(announcementsTable.id, req.params["id"] as string));
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "delete announcement error");
    res.status(500).json({ error: "Failed to dismiss announcement" });
  }
});

export default router;
