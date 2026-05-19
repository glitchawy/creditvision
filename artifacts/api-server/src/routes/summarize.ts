import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

router.post("/api/summarize", async (req, res) => {
  const { you, customer } = req.body as { you?: string; customer?: string };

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

  const completion = await openai.chat.completions.create({
    model: "gpt-5-mini",
    max_completion_tokens: 512,
    messages: [
      {
        role: "system",
        content:
          "You are a call center assistant. Given a call transcript, write a concise CRM call note in 3–5 bullet points. " +
          "Cover: what the customer called about, key details discussed, any action items or next steps, and the outcome. " +
          "Be factual and brief. Use plain bullet points starting with '•'. No headers, no filler.",
      },
      {
        role: "user",
        content: `Call transcript:\n\n${transcript}`,
      },
    ],
  });

  const summary = completion.choices[0]?.message?.content?.trim() ?? "";
  res.json({ summary });
});

export default router;
