import { Router } from "express";
import { db } from "@workspace/db";
import { enrollmentVerificationsTable, insertEnrollmentVerificationSchema } from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { logger } from "../lib/logger.js";

const router = Router();

/* POST /api/verifications — save a completed verification */
router.post("/verifications", async (req, res) => {
  const parsed = insertEnrollmentVerificationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid payload", issues: parsed.error.issues });
    return;
  }

  const [row] = await db
    .insert(enrollmentVerificationsTable)
    .values(parsed.data)
    .returning();

  logger.info({ id: row.id, enrollmentId: row.enrollmentId, result: row.overallResult }, "verification saved");
  res.status(201).json(row);
});

/* GET /api/verifications — list verifications, optional ?enrollmentId= and ?agentUsername= filters */
router.get("/verifications", async (req, res) => {
  const { enrollmentId, agentUsername } = req.query as {
    enrollmentId?: string;
    agentUsername?: string;
  };

  const conditions = [
    enrollmentId ? eq(enrollmentVerificationsTable.enrollmentId, enrollmentId) : undefined,
    agentUsername ? eq(enrollmentVerificationsTable.agentUsername, agentUsername) : undefined,
  ].filter(Boolean) as Parameters<typeof and>;

  const rows = await db
    .select()
    .from(enrollmentVerificationsTable)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(enrollmentVerificationsTable.createdAt))
    .limit(200);

  res.json(rows);
});

/* GET /api/verifications/:id — single record by DB uuid */
router.get("/verifications/:id", async (req, res) => {
  const rows = await db
    .select()
    .from(enrollmentVerificationsTable)
    .where(eq(enrollmentVerificationsTable.id, req.params.id))
    .limit(1);

  if (!rows.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(rows[0]);
});

export default router;
