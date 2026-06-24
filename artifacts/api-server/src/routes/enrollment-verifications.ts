import { Router } from "express";
import { db } from "@workspace/db";
import { enrollmentVerificationsTable, insertEnrollmentVerificationSchema } from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { logger } from "../lib/logger.js";
import { requireAgentAuth, type AuthenticatedRequest } from "../lib/require-agent-auth.js";

const router = Router();

/* POST /api/verifications — save a completed verification */
router.post("/verifications", requireAgentAuth, async (req, res) => {
  const agentUsername = (req as AuthenticatedRequest).agentUsername;

  const parsed = insertEnrollmentVerificationSchema.safeParse({
    ...req.body,
    agentUsername,
  });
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

/* GET /api/verifications — list verifications for the authenticated agent */
router.get("/verifications", requireAgentAuth, async (req, res) => {
  const agentUsername = (req as AuthenticatedRequest).agentUsername;
  const { enrollmentId } = req.query as { enrollmentId?: string };

  const conditions = [
    eq(enrollmentVerificationsTable.agentUsername, agentUsername),
    enrollmentId ? eq(enrollmentVerificationsTable.enrollmentId, enrollmentId) : undefined,
  ].filter(Boolean) as Parameters<typeof and>;

  const rows = await db
    .select()
    .from(enrollmentVerificationsTable)
    .where(and(...conditions))
    .orderBy(desc(enrollmentVerificationsTable.createdAt))
    .limit(200);

  res.json(rows);
});

/* GET /api/verifications/:id — single record by DB uuid */
router.get("/verifications/:id", requireAgentAuth, async (req, res) => {
  const agentUsername = (req as AuthenticatedRequest).agentUsername;
  const verificationId = req.params["id"] as string;

  const rows = await db
    .select()
    .from(enrollmentVerificationsTable)
    .where(and(
      eq(enrollmentVerificationsTable.id, verificationId),
      eq(enrollmentVerificationsTable.agentUsername, agentUsername),
    ))
    .limit(1);

  if (!rows.length) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.json(rows[0]);
});

export default router;
