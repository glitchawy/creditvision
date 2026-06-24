import { Router } from "express";
import rateLimit from "express-rate-limit";
import { openai } from "@workspace/integrations-openai-ai-server";
import { logger } from "../lib/logger.js";
import { requireAgentAuth } from "../lib/require-agent-auth.js";

const router = Router();

const aiRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many requests, please try again later" },
});

const COMMON_OBJECTIONS: Record<string, string> = {
  "too expensive": "Acknowledge the concern, highlight the savings vs current minimums, and explain the program cost is a fraction of what they'd pay in interest.",
  "need to think": "Ask what specific concern they want to think about — often there's a hidden objection. Set a specific callback time.",
  "talk to spouse": "Encourage it. Offer to schedule a 3-way call with the spouse so you can answer both their questions together.",
  "not interested": "Express understanding, then ask one curiosity question: 'Can I ask — what's your current strategy for getting out of debt?'",
  "already working": "Affirm their effort, then ask how the current plan is working and when they expect to be debt-free.",
};

router.post("/objection-handle", requireAgentAuth, aiRateLimit, async (req, res) => {
  const { customerStatement, context } = req.body as { customerStatement?: string; context?: string };
  if (!customerStatement?.trim()) { res.status(400).json({ error: "customerStatement required" }); return; }

  const hint = Object.entries(COMMON_OBJECTIONS).find(([k]) =>
    customerStatement.toLowerCase().includes(k)
  )?.[1];

  try {
    const completion = await (openai.chat.completions.create as Function)({
      model: "gpt-4o-mini",
      messages: [
        {
          role: "system",
          content: `You are a debt settlement sales coach. An agent is on a live call and the client just raised an objection. Give the agent a concise, empathetic script response they can say immediately — 2-4 sentences max. Sound natural and conversational. End with a question to keep the conversation going.${hint ? ` Coaching tip: ${hint}` : ""}${context ? ` Call context: ${context}` : ""}`,
        },
        { role: "user", content: `Client said: "${customerStatement.trim()}"` },
      ],
      max_tokens: 200,
    });
    const response = completion.choices[0]?.message?.content ?? "";
    res.json({ response, hint: hint ?? null });
  } catch (err) {
    logger.error({ err }, "objection-handle error");
    res.status(500).json({ error: "Failed to generate response" });
  }
});

export default router;
