import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { db, announcementsTable } from "@workspace/db";
import { logger } from "../lib/logger.js";

const router = Router();

router.get("/counter/announcements", async (_req, res) => {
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

router.post("/counter/admin/announcements", async (req, res) => {
  if (req.headers["x-admin-secret"] !== process.env.ADMIN_PASSWORD) {
    res.status(403).json({ error: "Unauthorized" }); return;
  }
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

router.delete("/counter/admin/announcements/:id", async (req, res) => {
  if (req.headers["x-admin-secret"] !== process.env.ADMIN_PASSWORD) {
    res.status(403).json({ error: "Unauthorized" }); return;
  }
  try {
    await db.update(announcementsTable).set({ isActive: false }).where(eq(announcementsTable.id, req.params.id));
    res.json({ ok: true });
  } catch (err) {
    logger.error({ err }, "delete announcement error");
    res.status(500).json({ error: "Failed to dismiss announcement" });
  }
});

export default router;
