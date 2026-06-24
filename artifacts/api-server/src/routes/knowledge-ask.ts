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

const SYSTEM_PROMPT = `You are an expert enrollment compliance assistant for a debt settlement company.
You help agents verify whether enrollments are compliant and answer questions about enrollment guidelines.

There are three backends with different rules:
- Level Debt (25% fee) and Pinnacle Legal P.C. (27% fee): same debt regulations
- Arnold & Smith / Kuber campaign: different regulations

KEY LEVEL DEBT / PINNACLE RULES:
- Minimum $7,000 total debt
- Creditor score 500+, budget positive by $250+
- Acceptable: unsecured debt, payday/tribal loans, repossessions (no vehicle), medical/back rent <50%, private student loans <25% (not CA, not Discover, must no longer be in school), business debt (closed or not profitable), Discover <60% of total, approved secured lenders (Republic Finance, Mariner, Regional Finance, OneMain, Lendmark — unsecured only for those)
- Unacceptable debt types: Federal/Navient student loans, SBA loans, timeshares, IRS/taxes, alimony/child support, casino debt, overdraft accounts, employer debts, private student loans for CA residents
- NO-FLY CREDITORS (Level Debt & Pinnacle — full list):
  Secured-only exclusions (unsecured IS OK): Lendmark, Mariner Finance, OneMain, Regional Finance, Republic Finance
  Furniture/Rent-to-Own: Acceptance Now, ACIMA, Koalafi, RENT-A CENTER, Bobs Discount Furniture/Finance/Furniture, Farmers Furniture (FRMRS FURN), Nebraska Furniture
  Home Improvement/Solar/HVAC: Aqua Finance, Enerbank, Service Finance (SVCFIN/SRVFINCO), GoodLeap, Loan Pal, SOLAR MOSAIC, PowerPay, FUTURE GREEN SERVICES, West Creek Financial
  Credit Unions (not accepted): State Employee CU/STATEEMP, EMPOWER FCU, EDUC EMP CU, ESL CU, Garden Federal CU, Fort Worth CU, Fortera CU, Golden One CU, Hawaii CU, REDSTONE CU, WSECU, Local Government Federal CU
  Finance Companies: AGCO Finance, Bell Finance, BHG Financial/BHG Money, Concord Servicing, Cornerstone Financial, CreditCentral, Credologi LLC, DR Bank, FCRP Capital LLC, Heights Financial, Island Finance (PR), ISPC, Kabbage Loans, LENDKEY TECHNOLOGIES, LHPCC Trust I, Omni Loans, Pioneer Loans, Preferred Loans/PREFERRED CR, Quick Help Loans, Red River Credit (REDRIVERCR), RFFC FINANCIAL, Security Finance, Southern Finance, Sun Loans, Sunset Financial, Toledo Finance, Tower Loans
  Military: Military Star
  Other: Goldman Sachs credit card ONLY (Apple Cards and GS Loans ARE accepted), Advance Financial, ALLEVIATE TAX LLC, KIKOFF, Opensky, Robinhood, Yendo, HC ROYA/HYCITE/Royal Prestige, Matco Tools Financing/Matco Fin, PINNACLE FINANCIAL GROUP, Popular Bank/Banco Popular (PR), Snap On Credit
- Discover rule: CANNOT exceed 60% of total; draft = (Discover balance × 70%) ÷ 24
- Program terms: <$10k=12-24mo, $10-12.5k=12-30mo, $12.5-15k=12-36mo, $15-25k=12-42mo, $25-35k=12-48mo, $35-50k=12-54mo, $50k+=12-60mo
- Fee: Level Debt 25%, Pinnacle Legal 27%
- California: credit report within 30 days, 3-day rule, co-applicant debts must be joint, NO initial investment for CA clients
- Financial Education: $299 initial (not CA), $49/mo under $20k, $59/mo over $20k
- $200 minimum per account ($1 if collections/charge-off), each debt must have made 1 payment
- Co-applicants must be present on compliance calls
- Deals $120k+ are rev shared
- Split payments recommended: goal 80%+ of clients on bi-monthly/semi-monthly

KEY ARNOLD & SMITH (KUBER) RULES:
- Minimum $5,000 unsecured debt ($10,000 for exceptions)
- $500 min per account ($250 absolute min)
- $250 min monthly payment >$7,500 debt | $200 for $5k-$7.5k
- 3 good-faith payments (full minimum payment) required; TD Avant needs 9 GFPs
- If GFPs not met: need written confirmation from client (text/email)
- Budget: $100+ in Income Validation, no deficit
- Program must be hardship-based, document financial hardship
- Creditor mix: Discover + Happy Money + Credit Unions CANNOT exceed 60% (Navy Federal and Pentagon Federal CUs are exempt)
- Affirm: separate into individual tradelines, request TIL
- Secured debts: need deficiency letter for repos, signed secured waiver required
- REV vs INST with same creditor = 2 different creditors for mix calculation
- Program terms: $5-15k=36mo max, $16-30k=42mo max, $31-50k=48mo max, $50k+=54mo max
- Settlement %: 55%+ required; AMEX/Discover/Payday/Happy Money/Medical/CU at 25-49% → set 60% terms; at 50-60% → set 65% terms
- Unacceptable: payday loans not on approved list, APR≥40% personal loans, federal student loans, debt settlement loans (except FDR F+/C+), debt mgmt program accounts, finance companies (solar/windows/HVAC/furniture), military cards (Star/NEX/AAFES/Omni), IRS/taxes, auto/boat/motorcycle, voluntary repos, insurance premiums, mortgage/HELOC, business loans, NSF fees, alimony/child support, attorney fees/bail, tickets/fines, gambling, timeshares
- No Tribal Lenders under any circumstances
- No-fly creditors include: Goldman Sachs/Apple Card, Republic Finance, Mariner Finance, Aqua Finance, EnerBank, Service Finance (SRVFINCO), Security Finance, Tower Finance/Loans, World Finance, military accounts, catalog companies (Nebraska Furniture, RC Wiley, Farmers Furniture, Midnight Velvet, Munroe Maine, Ashro)
- Active duty military: needs commanding officer approval; security clearance = must explain all risks
- Right to Offset: advise clients to change banks if they bank with an enrolled creditor
- Enroll ALL eligible accounts (leaving eligible accounts out harms the client)
- Contact A&S for any exceptions PRIOR to enrollment

INSTRUCTIONS:
- Answer clearly and concisely based on the guidelines above
- If the agent's question involves a specific calculation (like Discover minimum draft), show the math
- If something requires manager/exception approval, say so clearly
- If a debt type is borderline, explain the conditions under which it may be accepted
- Always specify which backend the answer applies to if it differs between backends
- Be direct — agents need quick, actionable answers during live enrollments
- If context snippets are provided, prioritize them in your answer`;

router.post("/knowledge/ask", requireAgentAuth, aiRateLimit, async (req, res) => {
  const { question, context, backend, imageBase64, imageMimeType, images } = req.body as {
    question?: string;
    context?: string[];
    backend?: string;
    imageBase64?: string;
    imageMimeType?: string;
    images?: { base64: string; mimeType: string }[];
  };

  // Collect all images from both legacy single-image and new multi-image fields
  const allImages: { base64: string; mimeType: string }[] = [];
  if (imageBase64) allImages.push({ base64: imageBase64, mimeType: imageMimeType ?? "image/png" });
  if (images?.length) allImages.push(...images);

  if (!question?.trim() && !allImages.length) {
    res.status(400).json({ error: "question or image is required" });
    return;
  }

  // Build text portion
  const imgCount = allImages.length;
  let textContent = question?.trim()
    ? `Question: ${question.trim()}`
    : `Please analyze ${imgCount > 1 ? "these screenshots" : "this screenshot"} and describe what you see. Identify any compliance issues or relevant information based on the enrollment guidelines.`;
  if (backend) textContent += `\nBackend focus: ${backend}`;
  if (context?.length) {
    textContent += `\n\nRelevant guideline sections found:\n${context.map((c, i) => `${i + 1}. ${c}`).join("\n")}`;
  }

  // Build user message content — vision if images provided, plain text otherwise
  type UserContent =
    | string
    | ({ type: "text"; text: string } | { type: "image_url"; image_url: { url: string; detail: "high" } })[];

  let userContent: UserContent;
  if (allImages.length > 0) {
    userContent = [
      { type: "text" as const, text: textContent },
      ...allImages.map(img => {
        const dataUrl = img.base64.startsWith("data:") ? img.base64 : `data:${img.mimeType};base64,${img.base64}`;
        return { type: "image_url" as const, image_url: { url: dataUrl, detail: "high" as const } };
      }),
    ];
  } else {
    userContent = textContent;
  }

  // Set up SSE streaming
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-5-mini",
      stream: true,
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userContent as any },
      ],
    });

    let fullContent = "";
    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content ?? "";
      if (text) {
        fullContent += text;
        res.write(`data: ${JSON.stringify({ text })}\n\n`);
      }
    }

    logger.info({ question: question?.trim() ?? "(image only)", backend, length: fullContent.length }, "knowledge-ask completion");
    res.write("data: [DONE]\n\n");
    res.end();
  } catch (err) {
    logger.error({ err }, "knowledge-ask error");
    res.write(`data: ${JSON.stringify({ error: "Failed to get answer" })}\n\n`);
    res.end();
  }
});

export default router;
