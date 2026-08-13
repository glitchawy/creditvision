import { Router, json as expressJson } from "express";
import * as XLSX from "xlsx";
import { requireAgentAuth } from "../lib/require-agent-auth.js";

const router = Router();

// Excel files encoded as base64 can be large — override body limit for this route only
const largeJson = expressJson({ limit: "50mb" });

function norm(s: string): string {
  return s.toLowerCase().replace(/[\s\-_#.()/]/g, "");
}

function detectCol(headers: string[], ...candidates: string[]): number {
  const norms = candidates.map(norm);
  return headers.findIndex(h => norms.some(c => norm(h) === c || norm(h).startsWith(c)));
}

function parseDate(v: unknown): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  if (typeof v === "number") {
    try {
      const d = XLSX.SSF.parse_date_code(v);
      if (d) return new Date(d.y, d.m - 1, d.d, d.H ?? 0, d.M ?? 0, d.S ?? 0);
    } catch { /* */ }
  }
  if (typeof v === "string" && v.trim()) {
    const d = new Date(v.trim());
    if (!isNaN(d.getTime())) return d;
  }
  return null;
}

router.post("/campaigns/analyze", largeJson, requireAgentAuth, async (req, res) => {
  const { file } = req.body as { file?: string };
  if (!file) { res.status(400).json({ error: "No file provided" }); return; }

  let buffer: Buffer;
  try { buffer = Buffer.from(file, "base64"); }
  catch { res.status(400).json({ error: "Invalid file encoding" }); return; }

  try {
    const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
    const sheetName = workbook.SheetNames[0];
    if (!sheetName) { res.status(400).json({ error: "Empty workbook" }); return; }

    const sheet = workbook.Sheets[sheetName];
    const rawRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: "" });
    if (rawRows.length < 2) { res.status(400).json({ error: "No data rows found" }); return; }

    const headers = (rawRows[0] as unknown[]).map(h => String(h ?? "").trim());

    const iStatus   = detectCol(headers, "status", "leadstatus", "disposition", "callstatus");
    const iStage    = detectCol(headers, "stage", "leadstage");
    const iAgent    = detectCol(headers, "assignedto", "assigned", "agent", "owner", "assignee");
    const iCreated  = detectCol(headers, "created", "createdate", "datecreated", "createddate", "createdat", "dateadded");
    const iDaysOld  = detectCol(headers, "daysold", "leadage", "ageddays");
    const iCalls    = detectCol(headers, "calls", "ofcalls", "callcount", "numcalls", "totalcalls", "numberofcalls");
    const iInactive = detectCol(headers, "inactivedays", "inactive", "daysinactive", "dayssincecontact", "lastactivitydays");
    const iPhone    = detectCol(headers, "phone", "cell", "mobile", "telephone", "phonenumber");
    const iName     = detectCol(headers, "fullname", "name", "firstname", "clientname", "leadname");

    if (iStatus === -1) {
      res.status(400).json({
        error: `Could not find a Status column. Columns found: ${headers.filter(Boolean).join(", ")}`,
        columns: headers.filter(Boolean),
      });
      return;
    }

    type CampaignRow = {
      name: string; status: string; stage: string; agent: string;
      daysOld: number; calls: number; inactiveDays: number;
      phone: string; created: string;
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const rows: CampaignRow[] = [];

    for (let i = 1; i < rawRows.length; i++) {
      const r = rawRows[i] as unknown[];
      const status = String(r[iStatus] ?? "").trim();
      if (!status) continue;

      const stage   = iStage   >= 0 ? String(r[iStage]   ?? "").trim() : "";
      const agent   = iAgent   >= 0 ? String(r[iAgent]   ?? "").trim() : "";
      const phone   = iPhone   >= 0 ? String(r[iPhone]   ?? "").trim() : "";
      const name    = iName    >= 0 ? String(r[iName]    ?? "").trim() : "";

      const parseNum = (v: unknown) => {
        if (typeof v === "number") return Math.round(v);
        if (typeof v === "string") { const n = parseFloat(v.replace(/[^0-9.]/g, "")); return isNaN(n) ? 0 : Math.round(n); }
        return 0;
      };

      const inactiveDays = iInactive >= 0 ? parseNum(r[iInactive]) : 0;
      const calls        = iCalls    >= 0 ? parseNum(r[iCalls])    : 0;

      let daysOld = 0;
      if (iDaysOld >= 0) {
        daysOld = parseNum(r[iDaysOld]);
      } else if (iCreated >= 0) {
        const d = parseDate(r[iCreated]);
        if (d) daysOld = Math.max(0, Math.floor((today.getTime() - d.getTime()) / 86400000));
      }

      let created = "";
      if (iCreated >= 0) {
        const v = r[iCreated];
        if (v instanceof Date) created = v.toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "2-digit", hour: "numeric", minute: "2-digit" });
        else created = String(v ?? "").trim();
      }

      rows.push({ name, status, stage, agent, daysOld, calls, inactiveDays, phone, created });
    }

    const agents = [...new Set(rows.map(r => r.agent).filter(Boolean))].sort();

    res.json({ rows, agents, columns: headers.filter(Boolean) });
  } catch (err) {
    req.log.error({ err }, "Failed to analyze campaign Excel file");
    res.status(500).json({ error: "Failed to parse the Excel file. Make sure it is a valid .xlsx or .xls file." });
  }
});

export default router;
