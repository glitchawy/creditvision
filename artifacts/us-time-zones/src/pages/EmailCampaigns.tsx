import { useState, useRef, useCallback } from "react";
import {
  Upload, Mail, CheckCircle2, XCircle, Loader2, FileSpreadsheet,
  Users, Send, ChevronRight, AlertTriangle, RotateCcw, Eye, EyeOff,
} from "lucide-react";

const SESSION_KEY = "counter-session-v1";

function getToken(): string | undefined {
  try {
    return (JSON.parse(localStorage.getItem(SESSION_KEY) ?? "{}") as { token?: string }).token;
  } catch {
    return undefined;
  }
}

function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface Lead { email: string; name?: string; row: number; }

interface ParseResult {
  emails: Lead[];
  totalRows: number;
  columns: string[];
  emailColumn: string;
}

interface SendResult {
  sent: number;
  failed: number;
  errors: string[];
}

type Phase = "upload" | "compose" | "sending" | "results";

const DEFAULT_COMPANY = "Arnold & Smith";
const DEFAULT_SENDER = "Client Services";
const DEFAULT_SUBJECT = "A Clear Path to Financial Freedom — Free Consultation";
const DEFAULT_BODY = `We understand that dealing with debt can be stressful and overwhelming — and we want you to know that you're not alone.

Our team specializes in personalized debt settlement solutions designed to help people just like you take back control of their financial future. We have successfully helped thousands of clients reduce and resolve their debt, often for significantly less than what they owe.

We'd love to offer you a free, no-obligation consultation to discuss your specific situation and walk you through the options available to you. There's no pressure and no commitment — just a straightforward conversation about how we can help.

Please feel free to reply to this email or give us a call. We're here for you.`;

export default function EmailCampaigns() {
  const [phase, setPhase] = useState<Phase>("upload");
  const [dragging, setDragging] = useState(false);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);
  const [sendResult, setSendResult] = useState<SendResult | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [fileName, setFileName] = useState<string>("");

  const [companyName, setCompanyName] = useState(DEFAULT_COMPANY);
  const [senderName, setSenderName] = useState(DEFAULT_SENDER);
  const [subject, setSubject] = useState(DEFAULT_SUBJECT);
  const [body, setBody] = useState(DEFAULT_BODY);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const processFile = useCallback(async (file: File) => {
    if (!file.name.match(/\.(xlsx|xls|csv)$/i)) {
      setParseError("Please upload an Excel file (.xlsx or .xls)");
      return;
    }
    setFileName(file.name);
    setParsing(true);
    setParseError(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
      const base64 = btoa(binary);

      const r = await fetch("/api/email/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({ file: base64 }),
      });

      if (r.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        window.dispatchEvent(new Event("storage"));
        return;
      }

      const data = await r.json() as ParseResult & { error?: string };
      if (!r.ok) {
        setParseError(data.error ?? "Failed to parse file");
        return;
      }

      if (data.emails.length === 0) {
        setParseError("No valid email addresses found in the e-mail column.");
        return;
      }

      setParseResult(data);
      setPhase("compose");
    } catch {
      setParseError("Network error while uploading. Please try again.");
    } finally {
      setParsing(false);
    }
  }, []);

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { void processFile(file); }
    e.target.value = "";
  };

  const onDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) { void processFile(file); }
  }, [processFile]);

  async function handleSend() {
    if (!parseResult) return;
    setPhase("sending");
    setSendError(null);

    try {
      const r = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          emails: parseResult.emails.map(l => ({ email: l.email, name: l.name })),
          subject: subject.trim(),
          body: body.trim(),
          companyName: companyName.trim(),
          senderName: senderName.trim(),
        }),
      });

      if (r.status === 401) {
        localStorage.removeItem(SESSION_KEY);
        window.dispatchEvent(new Event("storage"));
        return;
      }

      const data = await r.json() as SendResult & { error?: string };
      if (!r.ok) {
        setSendError(data.error ?? "Failed to send emails");
        setPhase("compose");
        return;
      }

      setSendResult(data);
      setPhase("results");
    } catch {
      setSendError("Network error while sending. Please try again.");
      setPhase("compose");
    }
  }

  function reset() {
    setPhase("upload");
    setParseResult(null);
    setParseError(null);
    setSendResult(null);
    setSendError(null);
    setFileName("");
    setShowPreview(false);
  }

  const previewHtml = generatePreviewHtml({
    recipientName: parseResult?.emails[0]?.name,
    subject,
    body,
    companyName,
    senderName,
  });

  return (
    <div className="min-h-screen bg-[#040b18] text-white">
      <div className="max-w-4xl mx-auto px-4 py-10">

        {/* Page header */}
        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-sky-600/20 border border-sky-500/25 flex items-center justify-center">
              <Mail className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white leading-none">Email Campaigns</h1>
              <p className="text-white/40 text-sm mt-0.5">Upload a lead sheet and send templated emails via Outlook</p>
            </div>
          </div>

          {/* Steps indicator */}
          <div className="flex items-center gap-2 mt-5">
            {(["upload", "compose", "results"] as const).map((step, i) => {
              const labels = ["Upload Sheet", "Compose & Send", "Results"];
              const phaseOrder: Record<Phase, number> = { upload: 0, compose: 1, sending: 1, results: 2 };
              const stepOrder = i;
              const current = phaseOrder[phase] === stepOrder;
              const done = phaseOrder[phase] > stepOrder;
              return (
                <div key={step} className="flex items-center gap-2">
                  <div className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all
                    ${current ? "bg-sky-500/20 text-sky-300 border border-sky-500/30"
                      : done ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/20"
                      : "bg-white/5 text-white/30 border border-white/8"}`}>
                    <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] font-bold
                      ${current ? "bg-sky-500 text-white" : done ? "bg-emerald-500 text-white" : "bg-white/10 text-white/30"}`}>
                      {done ? "✓" : i + 1}
                    </span>
                    {labels[i]}
                  </div>
                  {i < 2 && <ChevronRight className="w-3.5 h-3.5 text-white/20" />}
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Upload phase ── */}
        {phase === "upload" && (
          <div className="space-y-5">
            <div
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`relative cursor-pointer border-2 border-dashed rounded-2xl p-14 text-center transition-all duration-200
                ${dragging
                  ? "border-sky-400/60 bg-sky-500/8 scale-[1.01]"
                  : "border-white/12 hover:border-sky-500/40 hover:bg-sky-500/4 bg-white/2"
                } ${parsing ? "pointer-events-none opacity-60" : ""}`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                onChange={onFileChange}
              />
              <div className="flex flex-col items-center gap-4">
                {parsing ? (
                  <>
                    <Loader2 className="w-12 h-12 text-sky-400 animate-spin" />
                    <div>
                      <p className="text-white font-semibold">Scanning {fileName}…</p>
                      <p className="text-white/40 text-sm mt-1">Detecting e-mail column</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center">
                      <FileSpreadsheet className="w-8 h-8 text-sky-400" />
                    </div>
                    <div>
                      <p className="text-white font-semibold text-lg">Drop your Excel sheet here</p>
                      <p className="text-white/40 text-sm mt-1">or click to browse — .xlsx / .xls accepted</p>
                    </div>
                    <div className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold rounded-xl px-5 py-2.5 transition pointer-events-none">
                      <Upload className="w-4 h-4" />
                      Choose File
                    </div>
                    <p className="text-white/20 text-xs">
                      The sheet must have a column named <span className="text-sky-400/80 font-mono">e-mail</span> or similar
                    </p>
                  </>
                )}
              </div>
            </div>

            {parseError && (
              <div className="flex items-start gap-3 bg-rose-500/8 border border-rose-500/20 rounded-xl px-4 py-3">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="text-rose-300 text-sm">{parseError}</p>
              </div>
            )}

            {/* Info card */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { icon: FileSpreadsheet, title: "Upload Sheet", desc: "Any Excel file with an e-mail column" },
                { icon: Mail, title: "Auto-Detected", desc: "We find the column automatically" },
                { icon: Send, title: "Sent via Outlook", desc: "Emails go from your company address" },
              ].map(({ icon: Icon, title, desc }) => (
                <div key={title} className="flex items-start gap-3 bg-white/3 border border-white/8 rounded-xl p-4">
                  <Icon className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-white/80 text-xs font-semibold">{title}</p>
                    <p className="text-white/35 text-xs mt-0.5">{desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── Compose phase ── */}
        {(phase === "compose" || phase === "sending") && parseResult && (
          <div className="space-y-5">
            {/* Stats row */}
            <div className="flex flex-wrap gap-3">
              <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-4 py-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <div>
                  <p className="text-emerald-300 text-sm font-semibold">{parseResult.emails.length} valid emails</p>
                  <p className="text-emerald-400/50 text-xs">from &ldquo;{parseResult.emailColumn}&rdquo; column</p>
                </div>
              </div>
              <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5">
                <Users className="w-4 h-4 text-white/40" />
                <div>
                  <p className="text-white/70 text-sm font-semibold">{parseResult.totalRows} total rows</p>
                  <p className="text-white/30 text-xs">in {fileName}</p>
                </div>
              </div>
              <button
                onClick={reset}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-white/35 hover:text-white/60 hover:bg-white/5 border border-white/8 transition ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Change file
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              {/* Left: template editor */}
              <div className="lg:col-span-3 space-y-4">
                <div className="bg-[#070f1f] border border-white/8 rounded-2xl p-5 space-y-4">
                  <h2 className="text-sm font-bold text-white/60 uppercase tracking-widest">Email Template</h2>

                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-widest text-white/35">Company Name</span>
                      <input
                        type="text"
                        value={companyName}
                        onChange={e => setCompanyName(e.target.value)}
                        className="bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition"
                        placeholder="Your Company"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-widest text-white/35">Sender Name</span>
                      <input
                        type="text"
                        value={senderName}
                        onChange={e => setSenderName(e.target.value)}
                        className="bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition"
                        placeholder="Client Services"
                      />
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-white/35">Subject Line</span>
                    <input
                      type="text"
                      value={subject}
                      onChange={e => setSubject(e.target.value)}
                      className="bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition"
                      placeholder="Your email subject"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-widest text-white/35">Message Body</span>
                    <textarea
                      value={body}
                      onChange={e => setBody(e.target.value)}
                      rows={10}
                      className="bg-white/5 border border-white/10 focus:border-sky-500/50 rounded-xl px-3 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none transition resize-y"
                      placeholder="Write your email body here…"
                    />
                    <p className="text-white/25 text-xs">Each paragraph on a new line. If the sheet has a Name column, recipients will be greeted personally.</p>
                  </label>
                </div>

                {sendError && (
                  <div className="flex items-start gap-3 bg-rose-500/8 border border-rose-500/20 rounded-xl px-4 py-3">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <p className="text-rose-300 text-sm">{sendError}</p>
                  </div>
                )}

                <button
                  onClick={() => void handleSend()}
                  disabled={phase === "sending" || !subject.trim() || !body.trim()}
                  className="w-full bg-sky-600 hover:bg-sky-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl px-4 py-3.5 transition flex items-center justify-center gap-2"
                >
                  {phase === "sending" ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Sending {parseResult.emails.length} emails…
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      Send to {parseResult.emails.length} recipients
                    </>
                  )}
                </button>
              </div>

              {/* Right: preview + email list */}
              <div className="lg:col-span-2 space-y-4">
                {/* Email preview */}
                <div className="bg-[#070f1f] border border-white/8 rounded-2xl overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-white/6">
                    <span className="text-xs font-bold text-white/50 uppercase tracking-widest">Email Preview</span>
                    <button
                      onClick={() => setShowPreview(v => !v)}
                      className="flex items-center gap-1 text-xs text-sky-400/70 hover:text-sky-300 transition"
                    >
                      {showPreview ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {showPreview ? "Hide" : "Show"}
                    </button>
                  </div>
                  {showPreview ? (
                    <div className="p-3">
                      <iframe
                        srcDoc={previewHtml}
                        title="Email preview"
                        className="w-full rounded-lg border border-white/8"
                        style={{ height: 400 }}
                        sandbox="allow-same-origin"
                      />
                    </div>
                  ) : (
                    <div className="px-4 py-5 space-y-2">
                      <p className="text-white/25 text-xs">Click &ldquo;Show&rdquo; to see a live preview of how the email will look.</p>
                      <div className="bg-white/3 rounded-xl p-3 space-y-1">
                        <p className="text-white/50 text-xs"><span className="text-white/25">From:</span> {senderName || "—"} &lt;your-outlook@company.com&gt;</p>
                        <p className="text-white/50 text-xs"><span className="text-white/25">Subject:</span> {subject || "—"}</p>
                        <p className="text-white/50 text-xs"><span className="text-white/25">To:</span> {parseResult.emails.length} recipients</p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Email list */}
                <div className="bg-[#070f1f] border border-white/8 rounded-2xl overflow-hidden">
                  <div className="px-4 py-3 border-b border-white/6">
                    <span className="text-xs font-bold text-white/50 uppercase tracking-widest">Recipients</span>
                  </div>
                  <div className="max-h-64 overflow-y-auto divide-y divide-white/5">
                    {parseResult.emails.slice(0, 100).map((lead, i) => (
                      <div key={i} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="w-6 h-6 rounded-full bg-sky-500/15 border border-sky-500/20 flex items-center justify-center shrink-0">
                          <span className="text-[9px] font-bold text-sky-400">
                            {lead.name ? lead.name.slice(0, 1).toUpperCase() : lead.email.slice(0, 1).toUpperCase()}
                          </span>
                        </div>
                        <div className="min-w-0">
                          {lead.name && <p className="text-xs font-semibold text-white/70 truncate">{lead.name}</p>}
                          <p className="text-xs text-white/40 truncate">{lead.email}</p>
                        </div>
                      </div>
                    ))}
                    {parseResult.emails.length > 100 && (
                      <div className="px-4 py-2.5 text-center text-xs text-white/30">
                        +{parseResult.emails.length - 100} more
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ── Results phase ── */}
        {phase === "results" && sendResult && (
          <div className="space-y-5">
            <div className="bg-[#070f1f] border border-white/8 rounded-2xl p-8">
              <div className="flex flex-col items-center text-center gap-4">
                {sendResult.sent > 0 ? (
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                    <CheckCircle2 className="w-8 h-8 text-emerald-400" />
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-rose-500/15 border border-rose-500/25 flex items-center justify-center">
                    <XCircle className="w-8 h-8 text-rose-400" />
                  </div>
                )}
                <div>
                  <h2 className="text-2xl font-bold text-white">Campaign Complete</h2>
                  <p className="text-white/40 text-sm mt-1">Here&apos;s a summary of what was sent</p>
                </div>

                <div className="flex gap-4 mt-2">
                  <div className="flex flex-col items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 rounded-xl px-6 py-4">
                    <span className="text-3xl font-bold text-emerald-300">{sendResult.sent}</span>
                    <span className="text-xs font-semibold text-emerald-400/70 uppercase tracking-widest">Sent</span>
                  </div>
                  {sendResult.failed > 0 && (
                    <div className="flex flex-col items-center gap-1 bg-rose-500/10 border border-rose-500/20 rounded-xl px-6 py-4">
                      <span className="text-3xl font-bold text-rose-300">{sendResult.failed}</span>
                      <span className="text-xs font-semibold text-rose-400/70 uppercase tracking-widest">Failed</span>
                    </div>
                  )}
                </div>
              </div>

              {sendResult.errors.length > 0 && (
                <div className="mt-6 bg-rose-500/5 border border-rose-500/15 rounded-xl p-4">
                  <p className="text-rose-400 text-xs font-bold uppercase tracking-widest mb-2">Delivery Errors</p>
                  <div className="space-y-1 max-h-32 overflow-y-auto">
                    {sendResult.errors.map((e, i) => (
                      <p key={i} className="text-rose-300/70 text-xs">{e}</p>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex gap-3 mt-8 justify-center">
                <button
                  onClick={reset}
                  className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-semibold text-sm rounded-xl px-5 py-2.5 transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  Send Another Campaign
                </button>
              </div>
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

function generatePreviewHtml(props: {
  recipientName?: string;
  subject: string;
  body: string;
  companyName: string;
  senderName: string;
}): string {
  const { recipientName, body, companyName, senderName, subject } = props;
  const greeting = recipientName ? `Hi ${recipientName},` : "Hi there,";
  const bodyLines = body.split("\n").map(l => l.trim()).filter(Boolean);
  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:16px;background:#f0f2f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
<table width="100%" border="0" cellspacing="0" cellpadding="0" role="presentation" style="background:#f0f2f5;">
<tr><td align="center" style="padding:16px 8px;">
<table width="540" border="0" cellspacing="0" cellpadding="0" role="presentation"
  style="max-width:540px;width:100%;background:#fff;border-radius:10px;box-shadow:0 4px 16px rgba(0,0,0,0.10);overflow:hidden;">
<tr><td style="background:#1d3461;padding:20px 30px;">
  <p style="margin:0;font-size:18px;font-weight:700;color:#fff;">${esc(companyName)}</p>
  <p style="margin:4px 0 0 0;font-size:11px;color:rgba(255,255,255,0.5);text-transform:uppercase;letter-spacing:0.5px;">Debt Settlement Services</p>
</td></tr>
<tr><td style="background:#2979c8;height:3px;font-size:0;line-height:0;">&nbsp;</td></tr>
<tr><td style="padding:28px 30px 16px 30px;">
  <p style="margin:0 0 20px 0;font-size:15px;font-weight:600;color:#1d3461;">${esc(greeting)}</p>
  ${bodyLines.map(l => `<p style="margin:0 0 14px 0;font-size:14px;line-height:1.65;color:#374151;">${esc(l)}</p>`).join("")}
</td></tr>
<tr><td style="padding:0 30px;"><table width="100%" border="0" cellspacing="0" cellpadding="0" role="presentation"><tr><td style="border-top:1px solid #e5e7eb;font-size:0;">&nbsp;</td></tr></table></td></tr>
<tr><td style="padding:16px 30px 24px 30px;">
  <p style="margin:0 0 3px 0;font-size:13px;color:#6b7280;">Best regards,</p>
  <p style="margin:0 0 2px 0;font-size:13px;font-weight:700;color:#1d3461;">${esc(senderName)}</p>
  <p style="margin:0;font-size:12px;color:#9ca3af;">${esc(companyName)}</p>
</td></tr>
<tr><td style="background:#f9fafb;border-top:1px solid #e5e7eb;border-radius:0 0 10px 10px;padding:12px 30px;">
  <p style="margin:0;font-size:10px;color:#9ca3af;text-align:center;line-height:1.5;">
    To opt out, reply with REMOVE in the subject line. &copy; ${new Date().getFullYear()} ${esc(companyName)}
  </p>
</td></tr>
</table></td></tr></table></body></html>`;
}
