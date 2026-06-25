import { Router } from "express";
import type { Request, Response, NextFunction } from "express";
import { eq, and, like, desc } from "drizzle-orm";
import jwt from "jsonwebtoken";
import { type AgentJwtPayload, type AuthenticatedRequest } from "../lib/require-agent-auth.js";
import { db, counterUsersTable, coachingSessionsTable } from "@workspace/db";

const router = Router();

function checkAdmin(req: Request): boolean {
  const s = process.env["ADMIN_PASSWORD"] || process.env["SESSION_SECRET"];
  return !!s && req.headers["x-admin-secret"] === s;
}

async function getCallerInfo(req: Request): Promise<{ id: string; username: string; plan: string } | null> {
  if (checkAdmin(req)) return { id: "admin", username: "Admin", plan: "admin" };
  const auth = req.headers["authorization"];
  if (!auth?.startsWith("Bearer ")) return null;
  const secret = process.env["SESSION_SECRET"];
  if (!secret) return null;
  try {
    const p = jwt.verify(auth.slice(7), secret) as AgentJwtPayload;
    const [u] = await db.select({ id: counterUsersTable.id, username: counterUsersTable.username, plan: counterUsersTable.plan })
      .from(counterUsersTable).where(eq(counterUsersTable.id, p.sub));
    return u ?? null;
  } catch { return null; }
}

function isQAOrAdmin(plan: string) { return plan === "QA" || plan === "admin"; }

async function requireQAOrAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const caller = await getCallerInfo(req);
  if (!caller || !isQAOrAdmin(caller.plan)) {
    res.status(403).json({ error: "QA or admin access required" }); return;
  }
  const a = req as AuthenticatedRequest;
  a.agentId = caller.id;
  a.agentUsername = caller.username;
  next();
}

async function requireAnyAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const caller = await getCallerInfo(req);
  if (!caller) {
    res.status(401).json({ error: "Unauthorized" }); return;
  }
  const a = req as AuthenticatedRequest;
  a.agentId = caller.id;
  a.agentUsername = caller.username;
  next();
}

/* ── GET /coaching/agents — list all agents for QA dropdown */
router.get("/coaching/agents", requireQAOrAdmin, async (_req, res) => {
  const agents = await db.select({
    id: counterUsersTable.id,
    username: counterUsersTable.username,
    plan: counterUsersTable.plan,
  }).from(counterUsersTable).orderBy(counterUsersTable.username);
  res.json(agents);
});

/* ── GET /coaching/sessions — list sessions */
router.get("/coaching/sessions", requireAnyAuth, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const caller = await getCallerInfo(req);
  if (!caller) { res.status(401).json({ error: "Unauthorized" }); return; }

  const queryAgentId = req.query["agentId"] as string | undefined;
  const month = req.query["month"] as string | undefined;

  const conds: Parameters<typeof and>[0][] = [];
  if (!isQAOrAdmin(caller.plan)) {
    conds.push(eq(coachingSessionsTable.agentId, authReq.agentId));
    conds.push(eq(coachingSessionsTable.isPublished, 1));
  } else if (queryAgentId) {
    conds.push(eq(coachingSessionsTable.agentId, queryAgentId));
  }
  if (month) conds.push(like(coachingSessionsTable.callDate, `${month}%`));

  const sessions = await db.select({
    id: coachingSessionsTable.id,
    agentId: coachingSessionsTable.agentId,
    agentUsername: counterUsersTable.username,
    coachId: coachingSessionsTable.coachId,
    coachName: coachingSessionsTable.coachName,
    callDate: coachingSessionsTable.callDate,
    callReference: coachingSessionsTable.callReference,
    scoreCompliance: coachingSessionsTable.scoreCompliance,
    scoreCommunication: coachingSessionsTable.scoreCommunication,
    scoreProductKnowledge: coachingSessionsTable.scoreProductKnowledge,
    scoreObjectionHandling: coachingSessionsTable.scoreObjectionHandling,
    scoreClosing: coachingSessionsTable.scoreClosing,
    overallScore: coachingSessionsTable.overallScore,
    strengths: coachingSessionsTable.strengths,
    improvements: coachingSessionsTable.improvements,
    actionItems: coachingSessionsTable.actionItems,
    isPublished: coachingSessionsTable.isPublished,
    createdAt: coachingSessionsTable.createdAt,
  }).from(coachingSessionsTable)
    .innerJoin(counterUsersTable, eq(coachingSessionsTable.agentId, counterUsersTable.id))
    .where(conds.length ? and(...conds) : undefined)
    .orderBy(desc(coachingSessionsTable.callDate));

  res.json(sessions);
});

/* ── POST /coaching/sessions — create session */
router.post("/coaching/sessions", requireQAOrAdmin, async (req, res) => {
  const authReq = req as AuthenticatedRequest;
  const b = req.body as {
    agentId?: string; callDate?: string; callReference?: string;
    scoreCompliance?: number; scoreCommunication?: number; scoreProductKnowledge?: number;
    scoreObjectionHandling?: number; scoreClosing?: number;
    strengths?: string; improvements?: string; actionItems?: string; isPublished?: boolean;
  };
  if (!b.agentId || !b.callDate) { res.status(400).json({ error: "agentId and callDate are required" }); return; }

  const scores = [b.scoreCompliance ?? 0, b.scoreCommunication ?? 0, b.scoreProductKnowledge ?? 0, b.scoreObjectionHandling ?? 0, b.scoreClosing ?? 0];
  const nonZero = scores.filter(s => s > 0);
  const overallScore = nonZero.length ? Math.round(nonZero.reduce((a, c) => a + c, 0) / nonZero.length) : 0;

  const coachIsAdmin = authReq.agentId === "admin";
  const coachId = coachIsAdmin ? null : authReq.agentId;
  const coachName = authReq.agentUsername;

  const [session] = await db.insert(coachingSessionsTable).values({
    agentId: b.agentId,
    coachId,
    coachName,
    callDate: b.callDate,
    callReference: b.callReference ?? "",
    scoreCompliance: b.scoreCompliance ?? 0,
    scoreCommunication: b.scoreCommunication ?? 0,
    scoreProductKnowledge: b.scoreProductKnowledge ?? 0,
    scoreObjectionHandling: b.scoreObjectionHandling ?? 0,
    scoreClosing: b.scoreClosing ?? 0,
    overallScore,
    strengths: b.strengths ?? "",
    improvements: b.improvements ?? "",
    actionItems: b.actionItems ?? "",
    isPublished: b.isPublished ? 1 : 0,
  }).returning();
  res.status(201).json(session);
});

/* ── PATCH /coaching/sessions/:id — update session */
router.patch("/coaching/sessions/:id", requireQAOrAdmin, async (req, res) => {
  const id = req.params["id"] as string;
  const [existing] = await db.select().from(coachingSessionsTable).where(eq(coachingSessionsTable.id, id));
  if (!existing) { res.status(404).json({ error: "Session not found" }); return; }

  const b = req.body as Record<string, unknown>;
  const set: Record<string, unknown> = { updatedAt: new Date() };

  for (const f of ["callDate","callReference","strengths","improvements","actionItems"])
    if (b[f] != null) set[f] = b[f];
  for (const f of ["scoreCompliance","scoreCommunication","scoreProductKnowledge","scoreObjectionHandling","scoreClosing"])
    if (b[f] != null) set[f] = b[f];
  if ("isPublished" in b) set["isPublished"] = b["isPublished"] ? 1 : 0;

  const sc = (set["scoreCompliance"] ?? existing.scoreCompliance) as number;
  const sm = (set["scoreCommunication"] ?? existing.scoreCommunication) as number;
  const sp = (set["scoreProductKnowledge"] ?? existing.scoreProductKnowledge) as number;
  const so = (set["scoreObjectionHandling"] ?? existing.scoreObjectionHandling) as number;
  const sk = (set["scoreClosing"] ?? existing.scoreClosing) as number;
  const nonZero = [sc, sm, sp, so, sk].filter(x => x > 0);
  set["overallScore"] = nonZero.length ? Math.round(nonZero.reduce((a, c) => a + c, 0) / nonZero.length) : 0;

  const [updated] = await db.update(coachingSessionsTable).set(set)
    .where(eq(coachingSessionsTable.id, id)).returning();
  res.json(updated);
});

/* ── DELETE /coaching/sessions/:id — delete session */
router.delete("/coaching/sessions/:id", requireQAOrAdmin, async (req, res) => {
  await db.delete(coachingSessionsTable).where(eq(coachingSessionsTable.id, req.params["id"] as string));
  res.json({ ok: true });
});

export default router;
