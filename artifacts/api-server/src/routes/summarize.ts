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

router.post("/summarize", requireAgentAuth, aiRateLimit, async (req, res) => {
  const { you, customer, language } = req.body as { you?: string; customer?: string; language?: string };

  if (!you && !customer) {
    res.status(400).json({ error: "No transcript provided" });
    return;
  }

  const transcript = [
    you?.trim() ? `Agent: ${you.trim()}` : null,
    customer?.trim() ? `Customer: ${customer.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  const systemPrompt =
    "You are a call center assistant. Given a call transcript (which may be in any language), " +
    "write a concise CRM call note in 3–5 bullet points. " +
    "Cover: what the customer called about, key details discussed, any action items or next steps, and the outcome. " +
    "Be factual and brief. Use plain bullet points starting with '•'. No headers, no filler. " +
    "Always write your response in English, regardless of the language of the transcript.";

  const completion = await openai.chat.completions.create({
    model: "gpt-5-mini",
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Call transcript:\n\n${transcript}` },
    ],
  });

  const choice = completion.choices[0];
  logger.info({ finish_reason: choice?.finish_reason, content: choice?.message?.content, language }, "summarize completion");
  const summary = choice?.message?.content?.trim() ?? "";
  res.json({ summary });
});

export default router;
