import { Router } from "express";
import rateLimit from "express-rate-limit";
import * as XLSX from "xlsx";
import nodemailer from "nodemailer";
import { requireAgentAuth } from "../lib/require-agent-auth.js";
import { renderLeadEmail, renderLeadEmailText } from "../email/lead-template.js";

const router = Router();

const sendRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many send requests. Please wait before sending another campaign." },
});

function normalizeHeader(s: string): string {
  return s.toLowerCase().replace(/[\s\-_.]/g, "");
}

function isEmailHeader(h: string): boolean {
  const n = normalizeHeader(h);
  return n === "email" || n === "emailaddress" || n === "mail" || n.includes("email") || n.includes("e-mail");
}

function isNameHeader(h: string): boolean {
  const n = normalizeHeader(h);
  return n === "name" || n === "firstname" || n === "fullname" || n === "clientname" || n === "leadname" || n === "first";
}

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* ── POST /api/email/parse ───────────────────────────────────── */
router.post("/email/parse", requireAgentAuth, async (req, res) => {
  const { file } = req.body as { file?: string };

  if (!file) {
    res.status(400).json({ error: "No file provided" });
    return;
  }

  try {
    const buffer = Buffer.from(file, "base64");
    const workbook = XLSX.read(buffer, { type: "buffer" });

    const sheetName = workbook.SheetNames[0];
    if (!sheetName) {
      res.status(400).json({ error: "Excel file is empty or has no sheets" });
      return;
    }

    const sheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });

    if (rows.length < 2) {
      res.status(400).json({ error: "No data rows found in the spreadsheet" });
      return;
    }

    const headers = (rows[0] as unknown[]).map(h => String(h ?? "").trim());

    const emailIdx = headers.findIndex(isEmailHeader);
    if (emailIdx === -1) {
      res.status(400).json({
        error: `No e-mail column found. Columns found: ${headers.filter(Boolean).join(", ")}`,
        columns: headers.filter(Boolean),
      });
      return;
    }

    const nameIdx = headers.findIndex(isNameHeader);

    interface Lead { email: string; name?: string; row: number; }
    const leads: Lead[] = [];

    for (let i = 1; i < rows.length; i++) {
      const row = rows[i] as unknown[];
      const email = String(row[emailIdx] ?? "").trim().toLowerCase();
      if (!email || !emailRegex.test(email)) continue;
      const name = nameIdx >= 0 ? String(row[nameIdx] ?? "").trim() : undefined;
      leads.push({ email, name: name || undefined, row: i + 1 });
    }

    res.json({
      emails: leads,
      totalRows: rows.length - 1,
      columns: headers.filter(Boolean),
      emailColumn: headers[emailIdx],
    });
  } catch (err) {
    req.log.error({ err }, "Failed to parse Excel file");
    res.status(500).json({ error: "Failed to parse the Excel file. Make sure it is a valid .xlsx or .xls file." });
  }
});

/* ── POST /api/email/send ────────────────────────────────────── */
router.post("/email/send", requireAgentAuth, sendRateLimit, async (req, res) => {
  const { emails, subject, body, companyName, senderName } = req.body as {
    emails: Array<{ email: string; name?: string }>;
    subject: string;
    body: string;
    companyName: string;
    senderName: string;
  };

  if (!Array.isArray(emails) || emails.length === 0) {
    res.status(400).json({ error: "No emails provided" });
    return;
  }
  if (!subject?.trim()) {
    res.status(400).json({ error: "Subject is required" });
    return;
  }
  if (!body?.trim()) {
    res.status(400).json({ error: "Email body is required" });
    return;
  }

  const outlookEmail = process.env.OUTLOOK_EMAIL;
  const outlookPassword = process.env.OUTLOOK_PASSWORD;

  if (!outlookEmail || !outlookPassword) {
    res.status(500).json({
      error: "Email service not configured. OUTLOOK_EMAIL and OUTLOOK_PASSWORD must be set in environment secrets.",
    });
    return;
  }

  const transporter = nodemailer.createTransport({
    pool: true,
    host: "smtp.office365.com",
    port: 587,
    secure: false,
    auth: { user: outlookEmail, pass: outlookPassword },
    tls: { ciphers: "SSLv3" },
    maxConnections: 5,
    maxMessages: Infinity,
  });

  const from = `${senderName} <${outlookEmail}>`;
  const results = { sent: 0, failed: 0, errors: [] as string[] };

  const BATCH = 5;
  for (let i = 0; i < emails.length; i += BATCH) {
    const batch = emails.slice(i, i + BATCH);
    const settled = await Promise.allSettled(
      batch.map(async ({ email, name }) => {
        const html = renderLeadEmail({ recipientName: name, subject, body, companyName, senderName });
        const text = renderLeadEmailText({ recipientName: name, body, companyName, senderName });
        await transporter.sendMail({ from, to: email, subject, html, text });
      })
    );
    settled.forEach(result => {
      if (result.status === "fulfilled") {
        results.sent++;
      } else {
        results.failed++;
        const msg = result.reason instanceof Error ? result.reason.message : String(result.reason);
        results.errors.push(msg);
      }
    });
  }

  transporter.close();
  res.json(results);
});

export default router;
