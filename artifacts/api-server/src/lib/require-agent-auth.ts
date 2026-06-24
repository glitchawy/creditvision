import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

export interface AgentJwtPayload {
  sub: string;
  username: string;
}

export function signAgentToken(payload: AgentJwtPayload): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is not set");
  return jwt.sign(payload, secret, { expiresIn: "12h" });
}

export function requireAgentAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers["authorization"];
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  const token = authHeader.slice(7);
  const secret = process.env.SESSION_SECRET;
  if (!secret) {
    res.status(500).json({ error: "Server misconfiguration" });
    return;
  }
  try {
    const payload = jwt.verify(token, secret) as AgentJwtPayload;
    (req as Request & { agentId: string }).agentId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired session" });
  }
}
