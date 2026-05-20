import { Router } from "express";
import { openai } from "@workspace/integrations-openai-ai-server";

const router = Router();

router.post("/summarize", async (req, res) => {
  const { you, customer, language } = req.body as { you?: string; customer?: string; language?: string };

  if (!you && !customer) {
    res.status(400).json({ error: "No transcript provided" });
    return;
  }

  const isSpanish = language === "es";

  const transcript = [
    you?.trim() ? `Agent: ${you.trim()}` : null,
    customer?.trim() ? `Customer: ${customer.trim()}` : null,
  ]
    .filter(Boolean)
    .join("\n\n");

  const systemPrompt = isSpanish
    ? "Eres un asistente de centro de llamadas. Dado un transcripto de llamada, escribe una nota CRM concisa en 3–5 puntos. " +
      "Cubre: el motivo de la llamada, detalles clave discutidos, acciones pendientes o próximos pasos, y el resultado. " +
      "Sé factual y breve. Usa viñetas simples comenzando con '•'. Sin encabezados, sin relleno. Responde en español."
    : "You are a call center assistant. Given a call transcript, write a concise CRM call note in 3–5 bullet points. " +
      "Cover: what the customer called about, key details discussed, any action items or next steps, and the outcome. " +
      "Be factual and brief. Use plain bullet points starting with '•'. No headers, no filler.";

  const completion = await openai.chat.completions.create({
    model: "gpt-5-mini",
    max_completion_tokens: 512,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: `Call transcript:\n\n${transcript}` },
    ],
  });

  const summary = completion.choices[0]?.message?.content?.trim() ?? "";
  res.json({ summary });
});

export default router;
