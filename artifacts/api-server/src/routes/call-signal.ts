import { Router } from "express";
import { requireAgentAuth } from "../lib/require-agent-auth.js";

interface SignalState {
  event: "call_start" | "call_end";
  updatedAt: number;
}

const router = Router();
const signals = new Map<string, SignalState>();

setInterval(() => {
  const now = Date.now();
  for (const [userId, state] of signals.entries()) {
    if (now - state.updatedAt > 600_000) signals.delete(userId);
  }
}, 300_000);

router.post("/counter/call-signal", (req, res) => {
  const { userId, event } = req.body as { userId?: string; event?: string };
  if (!userId?.trim()) {
    res.status(400).json({ error: "userId is required" });
    return;
  }
  if (event !== "call_start" && event !== "call_end") {
    res.status(400).json({ error: "event must be call_start or call_end" });
    return;
  }
  signals.set(userId.trim(), { event, updatedAt: Date.now() });
  res.json({ ok: true });
});

router.get("/counter/call-signal/:userId", requireAgentAuth, (req, res) => {
  const state = signals.get(req.params["userId"] as string);
  if (!state || Date.now() - state.updatedAt > 60_000) {
    res.json({ event: "idle", updatedAt: 0 });
    return;
  }
  res.json(state);
});

export default router;
