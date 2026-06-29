import { useState, useMemo, useRef, useEffect, useCallback, type ReactElement } from "react";
import { useParams, useLocation } from "wouter";
import {
  BookOpen, Search, ClipboardCheck, ChevronDown, ChevronUp,
  CheckCircle2, XCircle, AlertCircle, RotateCcw, ArrowRight, ArrowLeft,
  Info, X, MessageCircle, Send, Bot, Loader2, Sparkles,
  History, RefreshCw, User, Users, ChevronRight, ImagePlus, Copy, Check,
  Zap, FileText,
} from "lucide-react";
import {
  backends, buildSearchIndex,
  type BackendKnowledge, type AnswerVal, type ResultType,
} from "@/data/knowledge-data";

/* ── tiny helpers ──────────────────────────────────────────────── */
const RESULT_ICON: Record<ResultType, ReactElement> = {
  pass: <CheckCircle2 className="w-4 h-4 text-emerald-400" />,
  warn: <AlertCircle   className="w-4 h-4 text-amber-400"  />,
  fail: <XCircle       className="w-4 h-4 text-red-400"    />,
};
const RESULT_LABEL: Record<ResultType, string> = {
  pass: "Pass",
  warn: "Review needed",
  fail: "Cannot enroll",
};
const RESULT_ROW_BG: Record<ResultType, string> = {
  pass: "bg-emerald-500/5 border-emerald-500/20",
  warn: "bg-amber-500/5  border-amber-500/20",
  fail: "bg-red-500/5    border-red-400/20",
};

/* ══════════════════════════════════════════════════════════════════
   TAB 1 — Book of Knowledge
══════════════════════════════════════════════════════════════════ */
function KnowledgeBook() {
  const [activeBackend, setActiveBackend] = useState<string>("level");
  const [openSections, setOpenSections] = useState<Set<string>>(new Set());

  const b = backends.find(x => x.id === activeBackend) ?? backends[0];

  function toggleSection(key: string) {
    setOpenSections(prev => {
      const n = new Set(prev);
      n.has(key) ? n.delete(key) : n.add(key);
      return n;
    });
  }

  function expandAll() {
    setOpenSections(new Set(b.sections.map((_, i) => `${b.id}-${i}`)));
  }
  function collapseAll() { setOpenSections(new Set()); }

  return (
    <div className="flex flex-col gap-5">
      {/* Backend selector */}
      <div className="flex flex-wrap gap-2">
        {backends.map(backend => (
          <button
            key={backend.id}
            onClick={() => { setActiveBackend(backend.id); setOpenSections(new Set()); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition border ${
              activeBackend === backend.id
                ? `${backend.badge} shadow-md`
                : "bg-white/5 border-white/10 text-white/40 hover:text-white/70 hover:bg-white/8"
            }`}
          >
            {backend.shortName}
            <span className="text-[10px] font-semibold opacity-70">Fee {backend.fee}</span>
          </button>
        ))}
      </div>

      {/* Pinnacle note */}
      {activeBackend === "pinnacle" && (
        <div className="flex items-start gap-3 bg-violet-500/8 border border-violet-500/20 rounded-2xl px-4 py-3">
          <Info className="w-4 h-4 text-violet-400 mt-0.5 shrink-0" />
          <p className="text-sm text-white/60">
            Pinnacle Legal P.C. uses the same debt regulations as Level Debt. The only difference is the fee (27% vs 25%).
            Switch to <button className="text-sky-300 font-semibold hover:underline" onClick={() => setActiveBackend("level")}>Level Debt</button> to see the full guidelines.
          </p>
        </div>
      )}

      {/* Expand / Collapse all */}
      <div className="flex items-center justify-between">
        <h3 className={`text-base font-bold ${b.accent}`}>{b.name}</h3>
        <div className="flex gap-2">
          <button onClick={expandAll}   className="text-[11px] text-white/30 hover:text-white/60 px-3 py-1.5 rounded-lg hover:bg-white/5 transition">Expand all</button>
          <button onClick={collapseAll} className="text-[11px] text-white/30 hover:text-white/60 px-3 py-1.5 rounded-lg hover:bg-white/5 transition">Collapse all</button>
        </div>
      </div>

      {/* Sections */}
      <div className="flex flex-col gap-3">
        {b.sections.map((section, si) => {
          const key = `${b.id}-${si}`;
          const open = openSections.has(key);
          return (
            <div key={key} className={`border rounded-2xl overflow-hidden transition-all ${section.color}`}>
              <button
                onClick={() => toggleSection(key)}
                className="w-full flex items-center justify-between px-5 py-3.5 text-left"
              >
                <span className="text-sm font-bold text-white/80">{section.title}</span>
                {open
                  ? <ChevronUp className="w-4 h-4 text-white/30 shrink-0" />
                  : <ChevronDown className="w-4 h-4 text-white/30 shrink-0" />}
              </button>

              {open && (
                <div className="px-5 pb-5 flex flex-col gap-3">
                  {/* List items */}
                  {section.items.length > 0 && (
                    <ul className="flex flex-col gap-2">
                      {section.items.map((item, ii) => (
                        <li key={ii} className="flex items-start gap-2.5 text-sm text-white/70 leading-relaxed">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-white/20 shrink-0" />
                          {item}
                        </li>
                      ))}
                    </ul>
                  )}
                  {/* Table */}
                  {section.table && (
                    <div className="overflow-x-auto rounded-xl border border-white/8">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-white/8 bg-white/5">
                            {section.table.headers.map(h => (
                              <th key={h} className="px-4 py-2.5 text-left text-xs font-bold text-white/40 uppercase tracking-widest">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {section.table.rows.map((row, ri) => (
                            <tr key={ri} className="border-b border-white/5 last:border-0 hover:bg-white/3 transition">
                              {row.map((cell, ci) => (
                                <td key={ci} className="px-4 py-2.5 text-white/70">{cell}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  {/* Note */}
                  {section.note && (
                    <div className="flex items-start gap-2 mt-1">
                      <Info className="w-3.5 h-3.5 text-white/25 mt-0.5 shrink-0" />
                      <p className="text-[11px] text-white/40 leading-relaxed">{section.note}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 2 — Search
══════════════════════════════════════════════════════════════════ */
const searchIndex = buildSearchIndex();

function SearchTab() {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    const q = query.toLowerCase();
    return searchIndex.filter(item =>
      item.text.toLowerCase().includes(q) ||
      item.section.toLowerCase().includes(q) ||
      item.backend.toLowerCase().includes(q)
    ).slice(0, 40);
  }, [query]);

  const backend = (id: string): BackendKnowledge =>
    backends.find(b => b.id === id) ?? backends[0];

  function highlight(text: string, q: string) {
    if (!q.trim()) return <span>{text}</span>;
    const idx = text.toLowerCase().indexOf(q.toLowerCase());
    if (idx === -1) return <span>{text}</span>;
    return (
      <span>
        {text.slice(0, idx)}
        <mark className="bg-amber-400/25 text-amber-200 rounded px-0.5">{text.slice(idx, idx + q.length)}</mark>
        {text.slice(idx + q.length)}
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Search box */}
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-white/30" />
        <input
          ref={inputRef}
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search guidelines… e.g. 'Discover', 'California', 'minimum debt', 'payday'"
          className="w-full bg-[#0d1b30] border border-white/10 rounded-2xl pl-11 pr-11 py-3.5 text-sm text-white placeholder-white/20 focus:outline-none focus:border-sky-500/50 focus:ring-1 focus:ring-sky-500/20 transition"
        />
        {query && (
          <button onClick={() => setQuery("")} className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 hover:text-white/50 transition">
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Results count */}
      {query.trim() && (
        <p className="text-xs text-white/30">
          {results.length === 0 ? "No results found" : `${results.length} result${results.length !== 1 ? "s" : ""} for "${query}"`}
        </p>
      )}

      {/* No query state */}
      {!query.trim() && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <Search className="w-8 h-8 text-white/10" />
          <p className="text-white/25 text-sm">Type to search across all backend guidelines</p>
          <div className="flex flex-wrap gap-2 justify-center mt-2">
            {["Discover rules", "California", "minimum debt", "no-fly list", "good faith", "co-applicant", "program length"].map(s => (
              <button key={s} onClick={() => setQuery(s)}
                className="text-xs text-white/30 hover:text-sky-300 bg-white/5 hover:bg-sky-500/10 border border-white/8 hover:border-sky-500/20 px-3 py-1.5 rounded-lg transition">
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="flex flex-col gap-2">
          {results.map(item => {
            const b = backend(item.backendId);
            return (
              <div key={item.id} className="bg-[#0d1b30] border border-white/8 rounded-xl px-4 py-3.5 flex flex-col gap-1.5 hover:border-white/15 transition">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${b.badge}`}>{b.shortName}</span>
                  <span className="text-[11px] text-white/30">{item.section.replace(/^[^\s]+\s/, "")}</span>
                </div>
                <p className="text-sm text-white/70 leading-relaxed">{highlight(item.text, query)}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 3 — Verify Enrollment
══════════════════════════════════════════════════════════════════ */
type Answers = Record<string, AnswerVal>;

interface SavedRecord { id: string; createdAt: string }

interface RecentLookup { enrollmentId: string; backendName: string; overallResult: string; date: string; }

function VerifyTab() {
  const [enrollmentId, setEnrollmentId] = useState("");
  const [backendId, setBackendId]       = useState<string | null>(null);
  const [stepIdx, setStepIdx]           = useState(0);
  const [answers, setAnswers]           = useState<Answers>({});
  const [done, setDone]                 = useState(false);
  const [showGuide, setShowGuide]       = useState<string | null>(null);
  const [saving, setSaving]             = useState(false);
  const [saved, setSaved]               = useState<SavedRecord | null>(null);
  const [saveError, setSaveError]       = useState<string | null>(null);
  const enrollmentIdRef                 = useRef<HTMLInputElement>(null);
  const [recentLookups, setRecentLookups] = useState<RecentLookup[]>(() => {
    try { return JSON.parse(localStorage.getItem("verify-recent-lookups") ?? "[]") as RecentLookup[]; }
    catch { return []; }
  });

  const verifyBackends = backends.filter(b => b.steps.length > 0);
  const b = backendId ? backends.find(x => x.id === backendId) : null;
  const steps = b?.steps ?? [];
  const step  = steps[stepIdx];

  function reset() {
    setEnrollmentId(""); setBackendId(null); setStepIdx(0);
    setAnswers({}); setDone(false); setShowGuide(null);
    setSaving(false); setSaved(null); setSaveError(null);
  }

  function answer(qid: string, val: AnswerVal) {
    setAnswers(prev => ({ ...prev, [qid]: val }));
  }

  /** Returns true if q should be shown based on current answers */
  function isVisible(q: import("@/data/knowledge-data").VerifQ): boolean {
    if (!q.showIf) return true;
    return answers[q.showIf.qid] === q.showIf.answer;
  }

  function getResult(qid: string, val: AnswerVal): ResultType | null {
    const q = steps.flatMap(s => s.qs).find(x => x.id === qid);
    if (!q) return null;
    // Hidden questions auto-resolve to naResult or pass
    if (!isVisible(q)) return q.naResult ?? "pass";
    if (!val) return null;
    if (val === "yes") return q.yesResult;
    if (val === "no")  return q.noResult;
    if (val === "na" && q.naResult) return q.naResult;
    return null;
  }

  // Only visible questions must be answered to complete a step
  const stepComplete = step?.qs.filter(q => isVisible(q)).every(q => answers[q.id] !== undefined) ?? false;

  const allQs = steps.flatMap(s => s.qs);
  const summaryItems = allQs.map(q => {
    const visible = isVisible(q);
    const val = visible ? (answers[q.id] ?? null) : null;
    const result = getResult(q.id, val);
    return { q, val, result, skipped: !visible };
  });
  const hasFail = summaryItems.some(x => x.result === "fail");
  const hasWarn = summaryItems.some(x => x.result === "warn");
  const overallResult: ResultType = hasFail ? "fail" : hasWarn ? "warn" : "pass";

  async function saveVerification() {
    if (saving || saved) return;
    setSaving(true); setSaveError(null);
    try {
      const storedSession = JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { token?: string };
      const token = storedSession?.token;
      const resp = await fetch("/api/verifications", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          enrollmentId: enrollmentId.trim(),
          backendId: backendId ?? "",
          backendName: b?.name ?? "",
          overallResult,
          answers,
        }),
      });
      if (!resp.ok) throw new Error("Save failed");
      const row = await resp.json() as SavedRecord;
      setSaved(row);
      // Save to recent lookups
      const newEntry: RecentLookup = {
        enrollmentId: enrollmentId.trim(),
        backendName: b?.name ?? "",
        overallResult,
        date: new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      };
      const updated = [newEntry, ...recentLookups].slice(0, 10);
      setRecentLookups(updated);
      localStorage.setItem("verify-recent-lookups", JSON.stringify(updated));
    } catch {
      setSaveError("Could not save — please try again.");
    } finally {
      setSaving(false);
    }
  }

  /* ── Step 0: Enrollment ID entry ─────────────────────────────── */
  if (!enrollmentId.trim() || !backendId) {
    return (
      <div className="flex flex-col gap-6">
        {/* Enrollment ID */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs font-bold text-white/50 uppercase tracking-widest">Enrollment ID / Client File #</label>
            <p className="text-xs text-white/25">Enter the client's enrollment ID or file number before starting the verification checklist.</p>
          </div>
          <input
            ref={enrollmentIdRef}
            value={enrollmentId}
            onChange={e => setEnrollmentId(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter" && enrollmentId.trim() && backendId) { /* proceed */ } }}
            placeholder="e.g. ENR-2024-001 or client name"
            className="w-full bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none focus:border-sky-500/40 focus:ring-1 focus:ring-sky-500/15 transition"
            autoFocus
          />
        </div>

        {/* Recent lookups */}
        {!enrollmentId.trim() && recentLookups.length > 0 && (
          <div className="flex flex-col gap-2">
            <h3 className="text-xs font-bold text-white/30 uppercase tracking-widest">Recent Lookups</h3>
            <div className="flex flex-col gap-1.5">
              {recentLookups.slice(0, 5).map((r, i) => (
                <button key={i} onClick={() => setEnrollmentId(r.enrollmentId)}
                  className="flex items-center gap-3 bg-[#0d1b30] border border-white/6 hover:border-white/15 rounded-xl px-4 py-2.5 transition text-left group">
                  <span className="font-mono text-sm text-white/70 group-hover:text-white/90 flex-1">{r.enrollmentId}</span>
                  <span className="text-xs text-white/30">{r.backendName}</span>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    r.overallResult === "pass" ? "bg-emerald-500/15 text-emerald-300"
                    : r.overallResult === "fail" ? "bg-red-500/15 text-red-300"
                    : "bg-amber-500/15 text-amber-300"
                  }`}>{r.overallResult}</span>
                  <span className="text-[11px] text-white/20">{r.date}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Backend picker */}
        {enrollmentId.trim() && (
          <>
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-bold text-white/60 uppercase tracking-widest">Select backend</h3>
              <p className="text-xs text-white/30">The checklist will walk you through every requirement for the selected backend.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {verifyBackends.map(vb => (
                <button key={vb.id} onClick={() => setBackendId(vb.id)}
                  className={`flex flex-col items-start gap-2 p-5 rounded-2xl border transition text-left group ${vb.badge} hover:scale-[1.01] active:scale-100`}>
                  <div className="flex items-center justify-between w-full">
                    <span className={`text-base font-bold ${vb.accent}`}>{vb.name}</span>
                    <ArrowRight className={`w-4 h-4 opacity-40 group-hover:opacity-80 transition ${vb.accent}`} />
                  </div>
                  <span className="text-[11px] text-white/40">Fee: {vb.fee} · {vb.steps.length} verification steps</span>
                </button>
              ))}
              <button onClick={() => setBackendId("level")}
                className="flex flex-col items-start gap-2 p-5 rounded-2xl border border-violet-500/30 bg-violet-500/5 hover:bg-violet-500/10 transition text-left group hover:scale-[1.01] active:scale-100">
                <div className="flex items-center justify-between w-full">
                  <span className="text-base font-bold text-violet-300">Pinnacle Legal P.C.</span>
                  <ArrowRight className="w-4 h-4 text-violet-300 opacity-40 group-hover:opacity-80 transition" />
                </div>
                <span className="text-[11px] text-white/40">Fee: 27% · Same regulations as Level Debt</span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  /* ── Done / Summary ──────────────────────────────────────────── */
  if (done) {
    return (
      <div className="flex flex-col gap-5">
        {/* Enrollment ID banner */}
        <div className="flex items-center gap-3 px-4 py-3 bg-white/3 border border-white/8 rounded-xl">
          <span className="text-xs text-white/30">Enrollment ID:</span>
          <span className="text-sm font-bold text-white/70 font-mono">{enrollmentId}</span>
          <span className={`ml-auto text-[10px] font-bold px-2.5 py-1 rounded-full border ${b?.badge ?? ""}`}>{b?.shortName}</span>
        </div>

        {/* Overall result */}
        <div className={`flex items-center gap-3 p-5 rounded-2xl border ${RESULT_ROW_BG[overallResult]}`}>
          <div className="w-8 h-8 flex items-center justify-center">{RESULT_ICON[overallResult]}</div>
          <div className="flex-1">
            <p className="text-sm font-bold text-white/80">{RESULT_LABEL[overallResult]}</p>
            <p className="text-xs text-white/40 mt-0.5">
              {overallResult === "pass" && "All checks passed — enrollment looks good."}
              {overallResult === "warn" && "Some items need review before sending the contract."}
              {overallResult === "fail" && "One or more disqualifying issues found — do not send contract."}
            </p>
          </div>
        </div>

        {/* Save to DB */}
        {!saved && (
          <div className="flex items-center gap-3">
            <button
              onClick={saveVerification}
              disabled={saving}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-50 shadow-lg shadow-emerald-900/30"
            >
              {saving
                ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving…</>
                : <><CheckCircle2 className="w-4 h-4" /> Save to Database</>}
            </button>
            {saveError && <p className="text-xs text-red-400">{saveError}</p>}
          </div>
        )}
        {saved && (
          <div className="flex items-center gap-2.5 px-4 py-3 bg-emerald-500/8 border border-emerald-500/20 rounded-xl">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="flex flex-col gap-0.5">
              <p className="text-xs font-bold text-emerald-300">Saved to database</p>
              <p className="text-[10px] text-white/30 font-mono">Record ID: {saved.id}</p>
            </div>
          </div>
        )}

        {/* Breakdown by step */}
        {steps.map((s) => {
          const visibleQs = s.qs.filter(q => isVisible(q));
          if (visibleQs.length === 0) return null;
          return (
            <div key={s.title} className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/5">
                <span className="text-xs font-bold text-white/40 uppercase tracking-widest">{s.title}</span>
              </div>
              <div className="flex flex-col divide-y divide-white/5">
                {visibleQs.map(q => {
                  const val    = answers[q.id] ?? null;
                  const result = getResult(q.id, val);
                  return (
                    <div key={q.id} className={`flex items-start gap-3 px-4 py-3 ${result ? RESULT_ROW_BG[result] : ""}`}>
                      <div className="mt-0.5 shrink-0">
                        {result ? RESULT_ICON[result] : <div className="w-4 h-4 rounded-full border border-white/15" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-white/70 leading-relaxed">{q.q}</p>
                        {val && (
                          <p className="text-[10px] text-white/30 mt-0.5">
                            Answer: <span className="font-bold text-white/50">{val === "yes" ? "Yes" : val === "no" ? "No" : q.naLabel ?? "N/A"}</span>
                            {result && <span className="ml-2">→ {RESULT_LABEL[result]}</span>}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {/* Fail items callout */}
        {hasFail && (
          <div className="bg-red-500/8 border border-red-400/20 rounded-2xl p-4 flex flex-col gap-2">
            <p className="text-xs font-bold text-red-400 uppercase tracking-widest">Disqualifying issues</p>
            {summaryItems.filter(x => x.result === "fail").map(x => (
              <div key={x.q.id} className="flex items-start gap-2">
                <XCircle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                <p className="text-xs text-red-300/80 leading-relaxed">{x.q.q}</p>
              </div>
            ))}
          </div>
        )}

        {/* Warn items callout */}
        {hasWarn && (
          <div className="bg-amber-500/8 border border-amber-400/20 rounded-2xl p-4 flex flex-col gap-2">
            <p className="text-xs font-bold text-amber-400 uppercase tracking-widest">Items requiring review</p>
            {summaryItems.filter(x => x.result === "warn").map(x => (
              <div key={x.q.id} className="flex items-start gap-2">
                <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <p className="text-xs text-amber-300/80 leading-relaxed">{x.q.q}</p>
              </div>
            ))}
          </div>
        )}

        <button onClick={reset}
          className="flex items-center gap-2 self-start bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white px-5 py-2.5 rounded-xl text-sm font-semibold transition">
          <RotateCcw className="w-4 h-4" /> Start new verification
        </button>
      </div>
    );
  }

  /* ── Step-by-step Q&A ────────────────────────────────────────── */
  const progress = ((stepIdx) / steps.length) * 100;

  return (
    <div className="flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${b?.badge ?? ""}`}>{b?.shortName}</span>
          <span className="text-xs text-white/30">Step {stepIdx + 1} of {steps.length}</span>
        </div>
        <button onClick={reset} className="text-xs text-white/20 hover:text-white/50 transition flex items-center gap-1">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      {/* Progress bar */}
      <div className="w-full h-1.5 bg-white/8 rounded-full overflow-hidden">
        <div className="h-full bg-gradient-to-r from-sky-500 to-emerald-500 rounded-full transition-all duration-500"
          style={{ width: `${progress}%` }} />
      </div>

      {/* Step steps pills */}
      <div className="flex flex-wrap gap-1.5">
        {steps.map((s, i) => {
          const stepAnswers = s.qs.map(q => getResult(q.id, answers[q.id] ?? null)).filter(Boolean);
          const stepFail = stepAnswers.includes("fail");
          const stepWarn = !stepFail && stepAnswers.includes("warn");
          const stepDone = s.qs.filter(q => isVisible(q)).every(q => answers[q.id] !== undefined);
          return (
            <button key={s.title}
              onClick={() => { if (i <= stepIdx || stepComplete) setStepIdx(i); }}
              className={`text-[10px] px-2.5 py-1 rounded-full border font-semibold transition ${
                i === stepIdx
                  ? "bg-sky-600/20 border-sky-500/40 text-sky-300"
                  : stepFail
                    ? "bg-red-500/10 border-red-400/20 text-red-400"
                    : stepWarn
                      ? "bg-amber-500/10 border-amber-400/20 text-amber-400"
                      : stepDone
                        ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                        : "bg-white/5 border-white/8 text-white/25"
              }`}>
              {s.title}
            </button>
          );
        })}
      </div>

      {/* Current step */}
      <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-white/5 flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-sky-400" />
          <h3 className="text-sm font-bold text-white/80">{step.title}</h3>
        </div>

        <div className="flex flex-col divide-y divide-white/5">
          {step.qs.filter(q => isVisible(q)).map((q, qi) => {
            const val    = answers[q.id] ?? null;
            const result = getResult(q.id, val);
            return (
              <div key={q.id} className={`px-5 py-4 flex flex-col gap-3 transition-all ${result ? RESULT_ROW_BG[result] : ""}`}>
                {/* Question */}
                <div className="flex items-start gap-2">
                  <span className="text-[11px] font-bold text-white/20 mt-0.5 w-5 shrink-0">{qi + 1}.</span>
                  <div className="flex-1 min-w-0 flex flex-col gap-1">
                    <p className="text-sm text-white/80 leading-relaxed">{q.q}</p>
                    {q.guide && (
                      <button
                        onClick={() => setShowGuide(showGuide === q.id ? null : q.id)}
                        className="flex items-center gap-1 text-[11px] text-sky-400/50 hover:text-sky-300 transition self-start"
                      >
                        <Info className="w-3 h-3" />
                        {showGuide === q.id ? "Hide guidance" : "Show guidance"}
                      </button>
                    )}
                    {showGuide === q.id && q.guide && (
                      <div className="bg-sky-500/8 border border-sky-500/15 rounded-xl p-3 text-xs text-sky-200/70 leading-relaxed mt-1">
                        {q.guide}
                      </div>
                    )}
                  </div>
                  {result && (
                    <div className="shrink-0 flex items-center gap-1">
                      {RESULT_ICON[result]}
                    </div>
                  )}
                </div>

                {/* Answer buttons */}
                <div className="flex gap-2 pl-5">
                  {(["yes", "no"] as const).map(opt => (
                    <button
                      key={opt}
                      onClick={() => answer(q.id, val === opt ? null : opt)}
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition ${
                        val === opt
                          ? opt === "yes"
                            ? "bg-emerald-600/30 border-emerald-500/50 text-emerald-300"
                            : "bg-red-600/30 border-red-500/50 text-red-300"
                          : "bg-white/5 border-white/10 text-white/40 hover:text-white/70 hover:bg-white/8"
                      }`}>
                      {opt === "yes" ? "Yes" : "No"}
                    </button>
                  ))}
                  {q.naLabel && (
                    <button
                      onClick={() => answer(q.id, val === "na" ? null : "na")}
                      className={`px-4 py-1.5 rounded-xl text-xs font-bold border transition ${
                        val === "na"
                          ? "bg-white/15 border-white/30 text-white/70"
                          : "bg-white/5 border-white/10 text-white/40 hover:text-white/70 hover:bg-white/8"
                      }`}>
                      {q.naLabel}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Navigation */}
      <div className="flex items-center justify-between">
        <button
          onClick={() => setStepIdx(i => Math.max(0, i - 1))}
          disabled={stepIdx === 0}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold border border-white/10 text-white/40 hover:text-white hover:bg-white/5 transition disabled:opacity-20 disabled:cursor-not-allowed">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>

        {stepIdx < steps.length - 1 ? (
          <button
            onClick={() => setStepIdx(i => i + 1)}
            disabled={!stepComplete}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-sky-600 hover:bg-sky-500 text-white transition disabled:opacity-30 disabled:cursor-not-allowed shadow-lg shadow-sky-900/30">
            Next <ArrowRight className="w-4 h-4" />
          </button>
        ) : (
          <button
            onClick={() => setDone(true)}
            disabled={!stepComplete}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition disabled:opacity-30 disabled:cursor-not-allowed shadow-lg shadow-emerald-900/30">
            <ClipboardCheck className="w-4 h-4" /> View Result
          </button>
        )}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 4 — AI Assistant
══════════════════════════════════════════════════════════════════ */
const aiSearchIndex = buildSearchIndex();

interface ChatMsg {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  sources?: { backend: string; section: string }[];
  loading?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "Can I enroll a client with Discover as 55% of their total debt for Level Debt?",
  "What is the minimum monthly payment for an A&S file with $12,000 debt?",
  "My CA client has a co-applicant — what are the rules?",
  "Client has a TD Avant account and only 5 GFPs. Can I enroll?",
  "How do I calculate the minimum draft for a $20,000 Discover balance?",
  "Can I enroll a private student loan for a client in California?",
  "What's the max program length for $22k debt in Arnold & Smith?",
  "Client is active duty military — what do I need to do?",
];

function AIAssistantTab() {
  const [messages, setMessages]         = useState<ChatMsg[]>(() => {
    try {
      const s = JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { username?: string };
      const key = `ai-chat-history-${s.username ?? "guest"}`;
      const saved = JSON.parse(localStorage.getItem(key) ?? "[]") as ChatMsg[];
      return Array.isArray(saved) ? saved.filter(m => !m.loading) : [];
    } catch { return []; }
  });
  const [input, setInput]               = useState("");
  const [backend, setBackend]           = useState<string>("all");
  const [isStreaming, setIsStreaming]    = useState(false);
  const [pendingImages, setPendingImages] = useState<string[]>([]);
  const [pendingMimes, setPendingMimes]   = useState<string[]>([]);
  const [copiedMsgId, setCopiedMsgId]   = useState<string | null>(null);
  const bottomRef                       = useRef<HTMLDivElement>(null);
  const inputRef                        = useRef<HTMLTextAreaElement>(null);
  const fileInputRef                    = useRef<HTMLInputElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    try {
      const s = JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { username?: string };
      const key = `ai-chat-history-${s.username ?? "guest"}`;
      const nonLoading = messages.filter(m => !m.loading);
      if (nonLoading.length > 0) localStorage.setItem(key, JSON.stringify(nonLoading.slice(-60)));
      else localStorage.removeItem(key);
    } catch { /* */ }
  }, [messages]);

  function resizeImage(dataUrl: string, maxPx = 1568): Promise<string> {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const { width, height } = img;
        const scale = Math.min(1, maxPx / Math.max(width, height));
        const w = Math.round(width * scale);
        const h = Math.round(height * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(dataUrl); return; }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.88));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      const resized = await resizeImage(ev.target?.result as string);
      setPendingImages(prev => prev.length < 3 ? [...prev, resized] : prev);
      setPendingMimes(prev => prev.length < 3 ? [...prev, "image/jpeg"] : prev);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const items = Array.from(e.clipboardData.items);
    const imageItem = items.find(item => item.type.startsWith("image/"));
    if (!imageItem) return;
    e.preventDefault();
    const file = imageItem.getAsFile();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async ev => {
      const resized = await resizeImage(ev.target?.result as string);
      setPendingImages(prev => prev.length < 3 ? [...prev, resized] : prev);
      setPendingMimes(prev => prev.length < 3 ? [...prev, "image/jpeg"] : prev);
    };
    reader.readAsDataURL(file);
  }

  function findContext(question: string): { snippets: string[]; sources: { backend: string; section: string }[] } {
    const q = question.toLowerCase();
    const words = q.split(/\s+/).filter(w => w.length > 3);
    const scored = aiSearchIndex
      .filter(item => backend === "all" || item.backendId === backend)
      .map(item => {
        const text = (item.text + " " + item.section).toLowerCase();
        const score = words.reduce((s, w) => s + (text.includes(w) ? 1 : 0), 0);
        return { ...item, score };
      })
      .filter(x => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);

    return {
      snippets: scored.map(x => `[${x.backend} — ${x.section.replace(/^[^\s]+\s/, "")}] ${x.text}`),
      sources: scored.map(x => ({ backend: x.backend, section: x.section.replace(/^[^\s]+\s/, "") })),
    };
  }

  async function sendMessage(question: string, imageDataUrl?: string, imageMime?: string) {
    if (!question.trim() && !imageDataUrl && pendingImages.length === 0) return;
    if (isStreaming) return;
    setInput("");
    // Merge any explicitly-passed image with queued pending images
    const allImgs: { base64: string; mimeType: string }[] = [];
    if (imageDataUrl) allImgs.push({ base64: imageDataUrl, mimeType: imageMime ?? "image/png" });
    for (let i = 0; i < pendingImages.length; i++) {
      allImgs.push({ base64: pendingImages[i], mimeType: pendingMimes[i] ?? "image/png" });
    }
    setPendingImages([]);
    setPendingMimes([]);
    setIsStreaming(true);

    const { snippets, sources } = question.trim() ? findContext(question) : { snippets: [], sources: [] };

    const userMsg: ChatMsg = {
      id: crypto.randomUUID(), role: "user",
      content: question,
      images: allImgs.length > 0 ? allImgs.map(i => i.base64) : undefined,
    };
    const assistantId = crypto.randomUUID();
    const assistantMsg: ChatMsg = { id: assistantId, role: "assistant", content: "", sources, loading: true };

    setMessages(prev => [...prev, userMsg, assistantMsg]);

    try {
      const token = getStoredAgentToken();
      const resp = await fetch("/api/knowledge/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          question,
          context: snippets,
          backend: backend === "all" ? undefined : backend,
          images: allImgs.length > 0 ? allImgs : undefined,
        }),
      });

      if (resp.status === 401) {
        localStorage.removeItem("counter-session-v1");
        window.dispatchEvent(new Event("storage"));
        setMessages(prev => prev.filter(m => m.id !== assistantId && m.id !== userMsg.id));
        return;
      }
      if (!resp.ok || !resp.body) throw new Error("Request failed");

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          const payload = line.slice(6).trim();
          if (payload === "[DONE]") break;
          try {
            const { text, error } = JSON.parse(payload) as { text?: string; error?: string };
            if (error) throw new Error(error);
            if (text) {
              setMessages(prev => prev.map(m =>
                m.id === assistantId
                  ? { ...m, content: m.content + text, loading: false }
                  : m
              ));
            }
          } catch { /* */ }
        }
      }
    } catch (err) {
      setMessages(prev => prev.map(m =>
        m.id === assistantId
          ? { ...m, content: "Sorry, I couldn't get an answer. Please try again.", loading: false }
          : m
      ));
    } finally {
      setIsStreaming(false);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }

  function handleKey(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(input); }
  }

  const canSend = (input.trim().length > 0 || pendingImages.length > 0) && !isStreaming;

  return (
    <div className="flex flex-col gap-4">
      {/* Backend filter */}
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-xs text-white/30 font-semibold">Focus on:</span>
        {[
          { id: "all", label: "All Backends" },
          { id: "level", label: "Level Debt" },
          { id: "pinnacle", label: "Pinnacle" },
          { id: "arnoldsmith", label: "Arnold & Smith" },
        ].map(opt => (
          <button key={opt.id} onClick={() => setBackend(opt.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              backend === opt.id
                ? "bg-violet-600/20 border-violet-500/40 text-violet-300"
                : "bg-white/5 border-white/10 text-white/30 hover:text-white/60"
            }`}>
            {opt.label}
          </button>
        ))}
      </div>

      {/* Chat area */}
      <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col min-h-[420px]">

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 max-h-[520px]">
          {messages.length === 0 && (
            <div className="flex flex-col items-center gap-6 py-8 text-center">
              <div className="w-14 h-14 rounded-2xl bg-violet-600/15 border border-violet-500/20 flex items-center justify-center">
                <Sparkles className="w-6 h-6 text-violet-400" />
              </div>
              <div className="flex flex-col gap-1">
                <p className="text-sm font-bold text-white/60">Ask anything about enrollment guidelines</p>
                <p className="text-xs text-white/25">I'll search the knowledge base and give you a direct answer</p>
              </div>
              <div className="flex flex-col gap-2 w-full max-w-lg">
                {SUGGESTED_QUESTIONS.slice(0, 4).map(q => (
                  <button key={q} onClick={() => sendMessage(q)}
                    className="text-left text-xs text-white/40 hover:text-white/70 bg-white/3 hover:bg-white/8 border border-white/5 hover:border-white/15 rounded-xl px-4 py-2.5 transition leading-relaxed">
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map(msg => (
            <div key={msg.id} className={`flex gap-3 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}>
              {/* Avatar */}
              <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                msg.role === "user"
                  ? "bg-sky-600/20 border border-sky-500/30"
                  : "bg-violet-600/20 border border-violet-500/30"
              }`}>
                {msg.role === "user"
                  ? <span className="text-[10px] font-bold text-sky-300">You</span>
                  : <Bot className="w-3.5 h-3.5 text-violet-400" />}
              </div>

              {/* Bubble */}
              <div className={`flex flex-col gap-2 max-w-[85%] ${msg.role === "user" ? "items-end" : "items-start"}`}>
                {/* Attached images (user messages) */}
                {msg.images && msg.images.length > 0 && (
                  <div className={`flex flex-wrap gap-2 ${msg.role === "user" ? "justify-end" : ""}`}>
                    {msg.images.map((src, idx) => (
                      <img
                        key={idx}
                        src={src}
                        alt={`Attached screenshot ${idx + 1}`}
                        className="max-w-[200px] rounded-xl border border-white/10 shadow-lg object-contain"
                        style={{ maxHeight: 200 }}
                      />
                    ))}
                  </div>
                )}
                {/* Text bubble — skip if empty user message with only an image */}
                {(msg.content || msg.role === "assistant") && (
                <div className={`px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                  msg.role === "user"
                    ? "bg-sky-600/20 border border-sky-500/20 text-white/85"
                    : "bg-white/5 border border-white/8 text-white/80"
                }`}>
                  {msg.loading
                    ? <span className="flex items-center gap-2 text-white/30 italic">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> Analyzing…
                      </span>
                    : <span className="whitespace-pre-wrap">{msg.content}</span>}
                </div>
                )}

                {/* Sources + copy button */}
                {msg.role === "assistant" && !msg.loading && msg.content && (
                  <div className="flex flex-wrap items-center gap-1 px-1">
                    {msg.sources && msg.sources.length > 0 && (
                      [...new Map(msg.sources.map(s => [`${s.backend}-${s.section}`, s])).values()].slice(0, 4).map(s => (
                        <span key={`${s.backend}-${s.section}`}
                          className="text-[10px] text-white/25 bg-white/5 border border-white/8 px-2 py-0.5 rounded-full">
                          {s.backend} · {s.section}
                        </span>
                      ))
                    )}
                    <button
                      onClick={() => {
                        void navigator.clipboard.writeText(msg.content);
                        setCopiedMsgId(msg.id);
                        setTimeout(() => setCopiedMsgId(prev => prev === msg.id ? null : prev), 2000);
                      }}
                      title="Copy answer"
                      className="ml-1 flex items-center gap-1 text-[10px] text-white/20 hover:text-white/50 bg-white/3 hover:bg-white/8 border border-white/5 px-2 py-0.5 rounded-full transition"
                    >
                      {copiedMsgId === msg.id
                        ? <><Check className="w-3 h-3 text-emerald-400" /> Copied</>
                        : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Suggested follow-ups when chat has messages */}
        {messages.length > 0 && !isStreaming && (
          <div className="px-5 py-2 border-t border-white/5 flex gap-2 overflow-x-auto">
            {SUGGESTED_QUESTIONS.slice(4).map(q => (
              <button key={q} onClick={() => sendMessage(q)}
                className="text-[11px] text-white/30 hover:text-white/60 bg-white/3 hover:bg-white/8 border border-white/5 rounded-xl px-3 py-1.5 whitespace-nowrap transition shrink-0">
                {q}
              </button>
            ))}
          </div>
        )}

        {/* Input */}
        <div className="border-t border-white/8 flex flex-col">
          {/* Pending images thumbnails */}
          {pendingImages.length > 0 && (
            <div className="px-4 pt-3 flex items-center gap-3 flex-wrap">
              {pendingImages.map((src, idx) => (
                <div key={idx} className="relative group">
                  <img
                    src={src}
                    alt={`Pending attachment ${idx + 1}`}
                    className="h-20 w-auto max-w-[160px] rounded-xl border border-violet-500/30 object-cover shadow"
                  />
                  <button
                    onClick={() => {
                      setPendingImages(prev => prev.filter((_, i) => i !== idx));
                      setPendingMimes(prev => prev.filter((_, i) => i !== idx));
                    }}
                    className="absolute -top-2 -right-2 w-5 h-5 rounded-full bg-red-500 hover:bg-red-400 border border-[#0d1b30] flex items-center justify-center transition shadow"
                  >
                    <X className="w-2.5 h-2.5 text-white" />
                  </button>
                </div>
              ))}
              <span className="text-[11px] text-violet-400/70">
                {pendingImages.length === 1 ? "Screenshot attached" : `${pendingImages.length} screenshots`} — add a question or send as-is
                {pendingImages.length < 3 && <span className="text-white/20"> (+{3 - pendingImages.length} more ok)</span>}
              </span>
            </div>
          )}

          <div className="p-4 flex gap-3 items-end">
            {/* Hidden file input */}
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />

            {/* Upload button */}
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isStreaming || pendingImages.length >= 3}
              title={pendingImages.length >= 3 ? "Max 3 images" : "Attach a screenshot"}
              className={`flex items-center justify-center w-10 h-10 rounded-xl border transition shrink-0 ${
                pendingImages.length > 0
                  ? "bg-violet-600/20 border-violet-500/40 text-violet-300"
                  : "bg-white/5 border-white/10 text-white/25 hover:text-white/60 hover:bg-white/8"
              } disabled:opacity-30`}
            >
              <ImagePlus className="w-4 h-4" />
            </button>

            <textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              onPaste={handlePaste}
              placeholder={pendingImages.length > 0
                ? `Add a question about ${pendingImages.length === 1 ? "this screenshot" : "these screenshots"}… (or just press send)`
                : "Ask about any enrollment rule, creditor, debt type, or calculation… (paste a screenshot with Ctrl+V)"}
              rows={2}
              className="flex-1 bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white placeholder-white/20 resize-none focus:outline-none focus:border-violet-500/40 focus:ring-1 focus:ring-violet-500/15 transition leading-relaxed"
            />
            <button
              onClick={() => sendMessage(input)}
              disabled={!canSend}
              className="flex items-center justify-center w-10 h-10 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-30 disabled:cursor-not-allowed text-white transition shadow-lg shadow-violet-900/30 shrink-0"
            >
              {isStreaming
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Clear chat */}
      {messages.length > 0 && (
        <button onClick={() => setMessages([])}
          className="self-start text-xs text-white/20 hover:text-white/50 transition flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-white/5">
          <RotateCcw className="w-3 h-3" /> Clear conversation
        </button>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 5 — Verification History
══════════════════════════════════════════════════════════════════ */
interface VerifRecord {
  id: string;
  enrollmentId: string;
  backendId: string;
  backendName: string;
  overallResult: string;
  answers: Record<string, string>;
  agentUsername: string | null;
  createdAt: string;
}

const RESULT_COLOR: Record<string, string> = {
  pass: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
  warn: "bg-amber-500/15  border-amber-500/30  text-amber-300",
  fail: "bg-red-500/15    border-red-500/30    text-red-300",
};
const RESULT_DOT: Record<string, string> = {
  pass: "bg-emerald-400",
  warn: "bg-amber-400",
  fail: "bg-red-400",
};

const allStepsMap: Record<string, { backendId: string; stepTitle: string; qs: typeof backends[0]["steps"][0]["qs"] }[]> =
  Object.fromEntries(
    backends.map(b => [b.id, b.steps.map(s => ({ backendId: b.id, stepTitle: s.title, qs: s.qs }))])
  );

function HistoryTab() {
  const [records, setRecords]   = useState<VerifRecord[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);
  const [scope, setScope]       = useState<"mine" | "all">("mine");
  const [filterResult, setFilterResult] = useState<string>("all");
  const [search, setSearch]     = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const session = useMemo(() => {
    try { return JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}"); }
    catch { return {}; }
  }, []);
  const username: string | null = session?.username ?? null;

  const fetchRecords = useCallback(async () => {
    setLoading(true); setError(null);
    try {
      const token = (session as { token?: string })?.token;
      const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
      const resp = await fetch(`/api/verifications`, { headers });
      if (!resp.ok) throw new Error("Failed to load");
      setRecords(await resp.json() as VerifRecord[]);
    } catch {
      setError("Could not load verifications. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [session]);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const filtered = useMemo(() => {
    let list = records;
    if (filterResult !== "all") list = list.filter(r => r.overallResult === filterResult);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(r =>
        r.enrollmentId.toLowerCase().includes(q) ||
        r.backendName.toLowerCase().includes(q) ||
        (r.agentUsername ?? "").toLowerCase().includes(q)
      );
    }
    return list;
  }, [records, filterResult, search]);

  function formatDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) +
      " · " + d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  function getBackendBadge(id: string) {
    return backends.find(b => b.id === id)?.badge ?? "bg-white/10 border-white/20 text-white/50";
  }

  function renderAnswers(record: VerifRecord) {
    const backendSteps = allStepsMap[record.backendId] ?? [];
    return (
      <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
        {backendSteps.map(({ stepTitle, qs }) => {
          const visibleQs = qs.filter(q => {
            if (!q.showIf) return true;
            return record.answers[q.showIf.qid] === q.showIf.answer;
          });
          if (visibleQs.length === 0) return null;
          return (
            <div key={stepTitle} className="flex flex-col gap-1">
              <p className="text-[10px] font-bold text-white/30 uppercase tracking-widest pb-0.5">{stepTitle}</p>
              {visibleQs.map(q => {
                const val = record.answers[q.id] as string | undefined;
                let result: string = q.naResult ?? "pass";
                if (val === "yes") result = q.yesResult;
                else if (val === "no") result = q.noResult;
                else if (val === "na" && q.naResult) result = q.naResult;
                const answerLabel = val === "yes" ? "Yes" : val === "no" ? "No" : val === "na" ? (q.naLabel ?? "N/A") : "—";
                return (
                  <div key={q.id} className={`flex items-start gap-2.5 px-3 py-2 rounded-xl border text-xs ${RESULT_COLOR[result] ?? "bg-white/5 border-white/8 text-white/50"}`}>
                    <div className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${RESULT_DOT[result] ?? "bg-white/20"}`} />
                    <span className="flex-1 text-white/60 leading-relaxed">{q.q}</span>
                    <span className="font-bold shrink-0">{answerLabel}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    );
  }

  const counts = useMemo(() => ({
    pass: records.filter(r => r.overallResult === "pass").length,
    warn: records.filter(r => r.overallResult === "warn").length,
    fail: records.filter(r => r.overallResult === "fail").length,
  }), [records]);

  return (
    <div className="flex flex-col gap-5">
      {/* Scope + refresh */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center bg-white/5 rounded-xl p-1 gap-1">
          <button onClick={() => setScope("mine")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${scope === "mine" ? "bg-[#0d1b30] text-white border border-white/10" : "text-white/30 hover:text-white/60"}`}>
            <User className="w-3 h-3" /> My Records
          </button>
          <button onClick={() => setScope("all")}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${scope === "all" ? "bg-[#0d1b30] text-white border border-white/10" : "text-white/30 hover:text-white/60"}`}>
            <Users className="w-3 h-3" /> All Records
          </button>
        </div>
        <button onClick={fetchRecords} disabled={loading}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-white/30 hover:text-white/60 border border-white/8 hover:bg-white/5 transition disabled:opacity-40">
          <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </button>
        {!username && scope === "mine" && (
          <p className="text-xs text-amber-400/70 ml-1">Log in to see your records</p>
        )}
      </div>

      {/* Stats strip */}
      {!loading && records.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {(["pass", "warn", "fail"] as const).map(r => (
            <button key={r} onClick={() => setFilterResult(filterResult === r ? "all" : r)}
              className={`flex items-center gap-2.5 p-3 rounded-xl border transition ${filterResult === r ? RESULT_COLOR[r] : "bg-white/3 border-white/8 hover:bg-white/6"}`}>
              <div className={`w-2 h-2 rounded-full shrink-0 ${RESULT_DOT[r]}`} />
              <div className="flex flex-col items-start min-w-0">
                <span className="text-lg font-bold text-white leading-none">{counts[r]}</span>
                <span className="text-[10px] text-white/30 capitalize">{r === "pass" ? "Passed" : r === "warn" ? "Review" : "Failed"}</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-white/25" />
        <input
          value={search} onChange={e => setSearch(e.target.value)}
          placeholder="Search by enrollment ID, backend, or agent…"
          className="w-full bg-[#0d1b30] border border-white/8 rounded-xl pl-9 pr-9 py-2.5 text-sm text-white placeholder-white/20 focus:outline-none focus:border-sky-500/30 transition"
        />
        {search && (
          <button onClick={() => setSearch("")} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-white/20 hover:text-white/50">
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* States */}
      {loading && (
        <div className="flex items-center justify-center py-16 gap-2 text-white/25">
          <Loader2 className="w-4 h-4 animate-spin" />
          <span className="text-sm">Loading verifications…</span>
        </div>
      )}
      {error && <p className="text-sm text-red-400 text-center py-8">{error}</p>}
      {!loading && !error && filtered.length === 0 && (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <History className="w-8 h-8 text-white/10" />
          <p className="text-sm text-white/25">
            {records.length === 0 ? "No verifications saved yet." : "No results match your filters."}
          </p>
        </div>
      )}

      {/* Records list */}
      {!loading && filtered.length > 0 && (
        <div className="flex flex-col gap-2">
          {filtered.map(rec => (
            <div key={rec.id} className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
              {/* Row header */}
              <button
                onClick={() => setExpanded(expanded === rec.id ? null : rec.id)}
                className="w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-white/3 transition"
              >
                {/* Result dot */}
                <div className={`w-2 h-2 rounded-full shrink-0 ${RESULT_DOT[rec.overallResult] ?? "bg-white/20"}`} />

                {/* Enrollment ID */}
                <span className="font-bold text-sm text-white/80 font-mono min-w-0 truncate flex-1">
                  {rec.enrollmentId}
                </span>

                {/* Backend badge */}
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getBackendBadge(rec.backendId)}`}>
                  {backends.find(b => b.id === rec.backendId)?.shortName ?? rec.backendName}
                </span>

                {/* Result badge */}
                <span className={`text-[10px] font-bold px-2.5 py-1 rounded-full border capitalize shrink-0 ${RESULT_COLOR[rec.overallResult] ?? ""}`}>
                  {rec.overallResult}
                </span>

                {/* Date */}
                <span className="text-[11px] text-white/25 shrink-0 hidden sm:block">{formatDate(rec.createdAt)}</span>

                {/* Agent */}
                {rec.agentUsername && scope === "all" && (
                  <span className="text-[11px] text-white/30 shrink-0 hidden md:block">{rec.agentUsername}</span>
                )}

                <ChevronRight className={`w-4 h-4 text-white/20 shrink-0 transition-transform ${expanded === rec.id ? "rotate-90" : ""}`} />
              </button>

              {/* Date on mobile */}
              <div className="sm:hidden px-4 pb-2 -mt-1">
                <span className="text-[10px] text-white/20">{formatDate(rec.createdAt)}</span>
              </div>

              {/* Expanded Q&A */}
              {expanded === rec.id && (
                <div className="border-t border-white/5">
                  {renderAnswers(rec)}
                </div>
              )}
            </div>
          ))}
          <p className="text-xs text-white/20 text-center pt-1">{filtered.length} record{filtered.length !== 1 ? "s" : ""}</p>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   OBJECTION HANDLER TAB
══════════════════════════════════════════════════════════════════ */
function getStoredAgentToken(): string | null {
  try {
    const raw = localStorage.getItem("counter-session-v1");
    if (!raw) return null;
    const s = JSON.parse(raw) as { token?: string };
    return s?.token ?? null;
  } catch { return null; }
}

const QUICK_OBJECTIONS = [
  "I can't afford the fees",
  "I need to think about it",
  "I need to talk to my spouse",
  "I'm not interested",
  "I'm already working with someone else",
  "I'm worried this will hurt my credit",
  "How do I know this isn't a scam?",
  "I don't have time right now",
];

function ObjectionTab() {
  const [input, setInput] = useState("");
  const [context, setContext] = useState("");
  const [loading, setLoading] = useState(false);
  const [response, setResponse] = useState<{ response: string; hint: string | null } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(statement: string) {
    if (!statement.trim()) return;
    setLoading(true); setError(""); setResponse(null);
    const token = getStoredAgentToken();
    try {
      const r = await fetch("/api/objection-handle", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ customerStatement: statement.trim(), context: context.trim() || undefined }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "Failed");
      setResponse(d as { response: string; hint: string | null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }

  function copyResponse() {
    if (!response?.response) return;
    navigator.clipboard.writeText(response.response).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Zap className="w-4 h-4 text-yellow-400" />
          <span className="text-sm font-bold text-white">AI Objection Handler</span>
        </div>
        <p className="text-white/35 text-xs">Type what the customer said, or tap a common objection below. Get an instant script response.</p>
      </div>

      {/* Quick-select objections */}
      <div className="flex flex-col gap-2">
        <span className="text-[10px] font-bold uppercase tracking-widest text-white/30">Quick select</span>
        <div className="flex flex-wrap gap-2">
          {QUICK_OBJECTIONS.map(obj => (
            <button key={obj} onClick={() => { setInput(obj); setResponse(null); }}
              className={`text-xs px-3 py-1.5 rounded-xl border transition ${
                input === obj
                  ? "bg-yellow-500/15 border-yellow-500/40 text-yellow-300"
                  : "bg-white/4 border-white/10 text-white/55 hover:text-white hover:border-white/25"
              }`}>
              {obj}
            </button>
          ))}
        </div>
      </div>

      {/* Custom input */}
      <div className="flex flex-col gap-2">
        <label className="text-[10px] font-bold uppercase tracking-widest text-white/30">Customer said…</label>
        <textarea
          value={input}
          onChange={e => setInput(e.target.value)}
          rows={2}
          placeholder="e.g. 'I need to think about it' or paste what they said verbatim"
          className="bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-3 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500/60 resize-none transition"
        />
      </div>

      {/* Optional context */}
      <div className="flex flex-col gap-2">
        <label className="text-[10px] font-bold uppercase tracking-widest text-white/30">Context (optional)</label>
        <input
          value={context}
          onChange={e => setContext(e.target.value)}
          placeholder="e.g. $35k in credit card debt, has stable income"
          className="bg-[#0f1f38] border border-white/15 rounded-xl px-4 py-2.5 text-white text-sm placeholder-white/20 focus:outline-none focus:border-yellow-500/60 transition"
        />
      </div>

      <button
        onClick={() => handleSubmit(input)}
        disabled={loading || !input.trim()}
        className="flex items-center justify-center gap-2 bg-yellow-600 hover:bg-yellow-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold py-3 rounded-xl transition"
      >
        {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Generating…</> : <><Zap className="w-4 h-4" /> Get Script Response</>}
      </button>

      {error && <div className="text-red-400 text-sm bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3">{error}</div>}

      {response && (
        <div className="flex flex-col gap-3 bg-yellow-500/6 border border-yellow-500/20 rounded-2xl p-5">
          {response.hint && (
            <div className="text-[11px] text-yellow-400/70 bg-yellow-500/8 border border-yellow-500/15 rounded-lg px-3 py-2 italic">
              💡 {response.hint}
            </div>
          )}
          <div className="flex items-start justify-between gap-3">
            <div className="text-sm text-white/85 leading-relaxed flex-1">{response.response}</div>
            <button onClick={copyResponse} className="shrink-0 p-1.5 rounded-lg text-white/30 hover:text-white/70 hover:bg-white/8 transition">
              {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
          </div>
          <div className="flex gap-2 pt-1">
            <button onClick={() => handleSubmit(input)}
              className="text-xs text-yellow-400/70 hover:text-yellow-300 flex items-center gap-1 transition">
              <RefreshCw className="w-3 h-3" /> Try again
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   TAB 7 — Script / Talk Track
══════════════════════════════════════════════════════════════════ */
const SCRIPT_STAGES = [
  {
    id: "opening" as const, label: "1 · Opening", color: "sky",
    content: [
      {
        title: "Cold Call Opening", icon: "📞",
        script: `"Hi, may I speak with [Client Name]?\n\nGreat, [Client Name], this is [Your Name] with [Company]. We work with people dealing with high-interest credit cards or personal loans and help them find a structured path out. I wanted to take two minutes to see if what we do might make sense for your situation — is now a good time?"`,
        tips: ["Sound natural, not scripted", "Pause and let them confirm before continuing", "If voicemail: brief message with your direct callback number"],
      },
      {
        title: "Warm Transfer Opening", icon: "🔁",
        script: `"Hi [Client Name], thanks for holding — this is [Your Name], a senior debt specialist. My colleague mentioned you wanted to learn more about getting relief on your balances. Before I walk you through what we do, I just need to verify a couple of quick things — does that work?"`,
        tips: ["Reference the transfer agent by name if possible", "Start qualifying immediately — don't re-pitch from zero"],
      },
    ],
  },
  {
    id: "qualify-hardship" as const, label: "2 · Hardship", color: "amber",
    content: [
      {
        title: "Hardship Assessment", icon: "🔍",
        script: `"Before I get into what we offer, I want to understand your situation. Are you currently finding it difficult to keep up with your monthly minimum payments?\n\nAnd has anything changed recently — job loss, a pay cut, a medical situation — that's made things harder than they used to be?"`,
        tips: [
          "Listen for emotional cues — financial stress is personal",
          "Document hardship type accurately: income reduction, job loss, medical, divorce",
          "Don't prompt a specific hardship — let them describe it naturally",
          "If they're current, probe whether they're sacrificing other expenses to do so",
        ],
      },
    ],
  },
  {
    id: "qualify-debt" as const, label: "3 · Debt Profile", color: "violet",
    content: [
      {
        title: "Debt Type & Amount", icon: "💳",
        script: `"Can you walk me through the types of debt you're dealing with? I'm mainly looking at credit cards, personal loans, or medical bills — the kind not tied to your house or car.\n\nAnd roughly how much total do those balances add up to? Even a ballpark is fine."`,
        tips: [
          "Eligible: credit cards, personal loans, medical bills, private student loans, store cards",
          "Ineligible: federal student loans, mortgage, auto loans, business debt, IRS/tax debt",
          "Minimum to enroll: $7,500 in eligible unsecured debt",
          "Don't disqualify quickly — probe for all eligible balances first",
        ],
      },
      {
        title: "Identity Verification", icon: "🪪",
        script: `"Perfect. And just to pull up the right information on my end — can I grab your full legal name, date of birth, and the last four digits of your Social?"`,
        tips: ["Required before discussing program specifics or quoting numbers", "Also collect state of residence for compliance purposes"],
      },
    ],
  },
  {
    id: "pitch" as const, label: "4 · Pitch", color: "emerald",
    content: [
      {
        title: "Program Overview", icon: "📋",
        script: `"Based on what you've shared, you may qualify for our debt settlement program. Here's how it works: instead of continuing to pay minimums that mostly cover interest, you stop paying the creditors directly and start making a monthly deposit into your own dedicated savings account. Over 24–48 months, our negotiators work directly with your creditors to settle each balance — typically for significantly less than what you owe. At the end, your debt is resolved and you have a clear financial path forward."`,
        tips: [
          "Always give a timeline range — don't overpromise a specific month",
          "Emphasize 'your own account' — it's not a loan, it's their money",
          "Use 'resolve' not 'eliminate' or 'erase'",
        ],
      },
      {
        title: "Fee Disclosure (REQUIRED)", icon: "📣",
        script: `"For our services, we charge a fee between 20 and 27 percent of the enrolled debt amount. This fee is only assessed after we successfully negotiate a settlement on each individual account. You pay nothing until we deliver results."`,
        tips: [
          "This disclosure is REQUIRED on every enrollment call",
          "Performance-based fee — only charged after settlement",
          "Do not quote a specific percentage until you know which plan applies",
        ],
      },
    ],
  },
  {
    id: "objections" as const, label: "5 · Objections", color: "rose",
    content: [
      {
        title: '"I need to think about it"', icon: "🤔",
        script: `"Absolutely — I want you to feel 100% comfortable. Can I ask, is there a specific concern giving you pause?\n\n[Address their concern]\n\nI completely understand. What I'd suggest is — let me walk you through one more piece so you have everything you need to make that decision. Would that be okay?"`,
        tips: ["Always dig for the real objection — 'think about it' is rarely the real issue", "Guide them back by offering more information, not pressure"],
      },
      {
        title: '"The fee is too high"', icon: "💰",
        script: `"I hear you — and I want to put that in context. The fee is only on what we successfully settle, and we've typically helped clients resolve balances for 40–60 cents on the dollar. So even after our fee, most clients come out significantly ahead versus paying the debt in full. Does that math make sense?"`,
        tips: ["Frame the fee relative to the savings", "Never negotiate the fee — explain the value instead"],
      },
      {
        title: '"I don\'t want to hurt my credit"', icon: "📉",
        script: `"That's a valid concern, and I won't sugarcoat it — your credit score is impacted during the program because you stop making payments to the creditors. But here's the bigger picture: if you're already struggling to make payments, your score is likely already under pressure. Most clients find that by the time they complete the program, they're in a much stronger financial position to start rebuilding — without the debt that was causing the strain in the first place."`,
        tips: ["Be honest about the credit impact — don't hide it", "Frame recovery: temporary credit impact vs. long-term financial health"],
      },
      {
        title: '"My debt isn\'t that high"', icon: "📊",
        script: `"I understand — and the program works best for balances over $7,500. But before we rule it out — are you counting everything? Sometimes people forget store cards, medical bills, or personal loans that aren't on a credit card statement. What does the total look like if you add all of those in?"`,
        tips: ["Re-qualify before disqualifying — people often underestimate their total", "Help them count balances they may have overlooked"],
      },
      {
        title: '"I need to talk to my spouse"', icon: "👫",
        script: `"Of course — big financial decisions should be made together. Is your spouse available right now? I'd be happy to walk you both through it at the same time so you have the same information. If not, when would be a good time for a three-way call?"`,
        tips: ["Try to get both on the call — avoids second-hand information issues", "Always schedule a specific follow-up before ending the call"],
      },
      {
        title: '"I already tried this before"', icon: "🔄",
        script: `"Tell me more about that experience — I want to understand what happened so we don't put you in the same situation.\n\n[Listen carefully]\n\nI appreciate you sharing that. What we do differently is [specific differentiator]. A lot of clients who came to us after a frustrating experience elsewhere found this approach worked better because [reason]. Can I show you specifically how we handle that concern?"`,
        tips: ["Don't dismiss their past experience — validate it first", "Ask specifically what went wrong, then differentiate on that exact point"],
      },
    ],
  },
  {
    id: "close" as const, label: "6 · Close", color: "emerald",
    content: [
      {
        title: "Verbal Authorization (REQUIRED)", icon: "✅",
        script: `"Based on everything we've covered, it sounds like you're ready to move forward. I need to capture your verbal authorization to enroll you in the program.\n\nBy saying yes, you're confirming that you'd like to participate in our debt settlement program, that you understand the fee structure we discussed, and that you authorize our team to negotiate with your creditors on your behalf.\n\nDo you authorize enrollment?\n\n… And for our records — can you confirm your full name and today's date?"`,
        tips: [
          "This verbal authorization is REQUIRED — do not skip or shorten",
          "Confirm full name + today's date clearly on the recording",
          "Speak at a deliberate, unhurried pace during the authorization",
          "If they hesitate, re-qualify — do not pressure through",
        ],
      },
      {
        title: "Next Steps & Wrap-Up", icon: "📅",
        script: `"You're all set — welcome to the program. Here's what happens next: you'll receive a welcome email within [timeframe] with your client portal login and a summary of your enrolled accounts. Your first deposit of [amount] will be due on [date].\n\nIf anything comes up between now and then, here's my direct number: [number].\n\nDo you have any questions for me right now?"`,
        tips: [
          "Always end with an open question — catches last-minute concerns",
          "Log the call disposition in CRM immediately after hanging up",
          "Schedule any follow-up callbacks before closing the call",
        ],
      },
    ],
  },
] as const;

type StageId = typeof SCRIPT_STAGES[number]["id"];

function KnowledgeScript() {
  const [activeStage, setActiveStage] = useState<StageId>("opening");
  const [expanded, setExpanded]       = useState<Set<string>>(new Set(["opening-0"]));
  const [copied, setCopied]           = useState<string | null>(null);

  const stage = SCRIPT_STAGES.find(s => s.id === activeStage) ?? SCRIPT_STAGES[0];

  function toggle(key: string) {
    setExpanded(prev => { const n = new Set(prev); n.has(key) ? n.delete(key) : n.add(key); return n; });
  }

  async function copyText(text: string, key: string) {
    await navigator.clipboard.writeText(text.replace(/^"|"$/gm, "").trim());
    setCopied(key); setTimeout(() => setCopied(null), 2000);
  }

  const COLOR: Record<string, { tab: string; block: string }> = {
    sky:     { tab: "bg-sky-600/20 text-sky-300 border-sky-500/25",         block: "bg-sky-500/8 border-sky-500/15"       },
    amber:   { tab: "bg-amber-600/20 text-amber-300 border-amber-500/25",   block: "bg-amber-500/8 border-amber-500/15"   },
    violet:  { tab: "bg-violet-600/20 text-violet-300 border-violet-500/25", block: "bg-violet-500/8 border-violet-500/15" },
    emerald: { tab: "bg-emerald-600/20 text-emerald-300 border-emerald-500/25", block: "bg-emerald-500/8 border-emerald-500/15" },
    rose:    { tab: "bg-rose-600/20 text-rose-300 border-rose-500/25",       block: "bg-rose-500/8 border-rose-500/15"     },
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Stage selector */}
      <div className="flex flex-wrap gap-1.5">
        {SCRIPT_STAGES.map(s => {
          const c = COLOR[s.color];
          return (
            <button key={s.id} onClick={() => setActiveStage(s.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition
                ${activeStage === s.id ? c.tab : "bg-white/3 border-white/8 text-white/40 hover:text-white/65 hover:bg-white/6"}`}>
              {s.label}
            </button>
          );
        })}
      </div>

      {/* Stage content */}
      <div className="flex flex-col gap-3">
        {stage.content.map((block, i) => {
          const key = `${activeStage}-${i}`;
          const isOpen = expanded.has(key);
          const c = COLOR[stage.color];
          return (
            <div key={key} className={`bg-[#0d1b30] border rounded-2xl overflow-hidden ${isOpen ? "border-white/15" : "border-white/8"}`}>
              <button onClick={() => toggle(key)} className="w-full flex items-center gap-3 px-5 py-4 text-left">
                <span className="text-xl shrink-0">{block.icon}</span>
                <span className="flex-1 font-bold text-white text-sm">{block.title}</span>
                <ChevronDown className={`w-4 h-4 text-white/20 transition-transform shrink-0 ${isOpen ? "rotate-180" : ""}`} />
              </button>
              {isOpen && (
                <div className="border-t border-white/8 px-5 py-4 flex flex-col gap-4">
                  <div className={`relative p-4 rounded-xl border ${c.block}`}>
                    <p className="text-sm text-white/75 leading-relaxed whitespace-pre-line pr-14">{block.script}</p>
                    <button onClick={() => void copyText(block.script, key)}
                      className="absolute top-2 right-2 flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg bg-white/8 text-white/40 hover:bg-white/15 hover:text-white transition">
                      {copied === key ? <><Check className="w-3 h-3 text-emerald-400" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                    </button>
                  </div>
                  {block.tips.length > 0 && (
                    <div className="flex flex-col gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-widest text-white/25">Agent Tips</p>
                      {block.tips.map((tip, ti) => (
                        <div key={ti} className="flex items-start gap-2 text-xs text-white/50">
                          <span className="w-1 h-1 rounded-full bg-white/20 mt-1.5 shrink-0" />
                          <span>{tip}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════
   MAIN PAGE — URL-routed
══════════════════════════════════════════════════════════════════ */
type Tab = "book" | "search" | "verify" | "ai" | "history" | "objection" | "script";

const SECTION_CONFIG: { id: Tab; label: string; icon: typeof BookOpen; desc: string }[] = [
  { id: "book",      label: "Book of Knowledge",  icon: BookOpen,       desc: "Enrollment guidelines for Level Debt, Pinnacle Legal, and Arnold & Smith" },
  { id: "search",    label: "Search",              icon: Search,         desc: "Search across all knowledge articles and guidelines" },
  { id: "verify",    label: "Verify Enrollment",   icon: ClipboardCheck, desc: "Step-by-step enrollment verification checklist" },
  { id: "ai",        label: "AI Assistant",         icon: MessageCircle,  desc: "Ask the AI any enrollment or compliance question" },
  { id: "objection", label: "Objection Handler",   icon: Zap,            desc: "AI-powered responses to common call objections" },
  { id: "history",   label: "History",              icon: History,        desc: "Browse past verification submissions and chat history" },
  { id: "script",    label: "Script / Talk Track",  icon: FileText,       desc: "Step-by-step call script with branching objection handling" },
];

export default function Knowledge() {
  const params = useParams<{ section?: string }>();
  const [, navigate] = useLocation();
  const section = params.section as Tab | undefined;

  if (section) {
    const config = SECTION_CONFIG.find(s => s.id === section);
    const Icon = config?.icon ?? BookOpen;
    const isPurple = section === "ai" || section === "objection";
    return (
      <div className="min-h-screen bg-[#070e1a] text-white">
        <div className="max-w-4xl mx-auto px-4 py-10 flex flex-col gap-6">

          {/* Page header */}
          <div className="flex items-center gap-3">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
              isPurple
                ? "bg-violet-500/10 border-violet-500/20"
                : "bg-emerald-500/10 border-emerald-500/20"
            }`}>
              <Icon className={`w-5 h-5 ${isPurple ? "text-violet-400" : "text-emerald-400"}`} />
            </div>
            <h1 className="text-xl font-extrabold text-white tracking-tight">{config?.label}</h1>
          </div>

          {/* Content */}
          {section === "book"      && <KnowledgeBook />}
          {section === "search"    && <SearchTab />}
          {section === "verify"    && <VerifyTab />}
          {section === "ai"        && <AIAssistantTab />}
          {section === "objection" && <ObjectionTab />}
          {section === "history"   && <HistoryTab />}
          {section === "script"    && <KnowledgeScript />}
          {!SECTION_CONFIG.find(s => s.id === section) && (
            <div className="text-center text-white/30 py-12">Section not found.</div>
          )}

        </div>
      </div>
    );
  }

  /* ── Hub page ──────────────────────────────────────────────── */
  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-4xl mx-auto px-4 py-10 flex flex-col gap-8">

        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
              <BookOpen className="w-5 h-5 text-emerald-400" />
            </div>
            <h1 className="text-2xl font-extrabold text-white tracking-tight">Knowledge Hub</h1>
          </div>
          <p className="text-sm text-white/35 ml-0.5">Enrollment tools, guidelines, and AI-powered assistance</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {SECTION_CONFIG.map(({ id, label, icon: Icon, desc }) => (
            <button
              key={id}
              onClick={() => navigate(`/knowledge/${id}`)}
              className="group text-left bg-[#0d1b30] border border-white/8 rounded-2xl p-5 hover:border-emerald-500/30 hover:bg-[#0f2035] transition-all flex flex-col gap-3"
            >
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${
                id === "ai" || id === "objection"
                  ? "bg-violet-500/10 border-violet-500/15"
                  : "bg-emerald-500/10 border-emerald-500/15"
              }`}>
                <Icon className={`w-5 h-5 ${id === "ai" || id === "objection" ? "text-violet-400" : "text-emerald-400"}`} />
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="font-bold text-white text-sm">{label}</h3>
                <p className="text-white/40 text-xs leading-relaxed">{desc}</p>
              </div>
              <div className="flex items-center gap-1 text-white/20 group-hover:text-emerald-400/60 transition mt-auto">
                <ArrowRight className="w-3.5 h-3.5" />
                <span className="text-xs font-semibold">Open</span>
              </div>
            </button>
          ))}
        </div>

      </div>
    </div>
  );
}
