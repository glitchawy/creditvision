import { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic, Square, Copy, Check, Trash2, Download,
  Music, Play, Pause, Volume2, VolumeX, SkipBack, SkipForward,
  Upload, ChevronLeft, ChevronRight, PhoneCall, PhoneOff, User,
  Loader2, ClipboardList, Zap, ChevronDown, ChevronUp,
} from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyT = any;

function fmtTime(s: number) {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60 | 0).toString().padStart(2, "0")}`;
}
function fmtElapsed(start: number | null) {
  if (!start) return "0:00";
  const s = Math.floor((Date.now() - start) / 1000);
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
}
function downloadTxt(you: string, cx: string) {
  const txt = `YOU:\n${you.trim()}\n\nCUSTOMER:\n${cx.trim()}`;
  const url = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
  Object.assign(document.createElement("a"), { href: url, download: "call-transcript.txt" }).click();
  URL.revokeObjectURL(url);
}

const SR: AnyT = typeof window !== "undefined"
  ? ((window as AnyT).SpeechRecognition || (window as AnyT).webkitSpeechRecognition || null)
  : null;

interface Track { id: string; name: string; url: string; type: string; }

const SCRIPTS_STORAGE_KEY = "tts-saved-scripts";
interface SavedScript { id: string; name: string; text: string; }

function getStoredAgentToken(): string | null {
  try {
    const raw = localStorage.getItem("counter-session-v1");
    if (!raw) return null;
    const s = JSON.parse(raw) as { token?: string };
    return s?.token ?? null;
  } catch { return null; }
}

/* ── Paste & Summarize — standalone section ─────────────────────── */
function PasteSummarize() {
  const [text, setText]           = useState("");
  const [loading, setLoading]     = useState(false);
  const [result, setResult]       = useState("");
  const [error, setError]         = useState("");
  const [copied, setCopied]       = useState(false);
  const resultRef                 = useRef<HTMLDivElement>(null);
  const [savedScripts, setSavedScripts] = useState<SavedScript[]>(() => {
    try { return JSON.parse(localStorage.getItem(SCRIPTS_STORAGE_KEY) ?? "[]") as SavedScript[]; }
    catch { return []; }
  });
  const [showScripts, setShowScripts] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [showSaveForm, setShowSaveForm] = useState(false);

  function saveScript() {
    if (!text.trim() || !saveName.trim()) return;
    const entry: SavedScript = { id: Date.now().toString(), name: saveName.trim(), text: text.trim() };
    const updated = [entry, ...savedScripts].slice(0, 20);
    setSavedScripts(updated);
    localStorage.setItem(SCRIPTS_STORAGE_KEY, JSON.stringify(updated));
    setSaveName(""); setShowSaveForm(false);
  }

  function deleteScript(id: string) {
    const updated = savedScripts.filter(s => s.id !== id);
    setSavedScripts(updated);
    localStorage.setItem(SCRIPTS_STORAGE_KEY, JSON.stringify(updated));
  }

  async function handleSummarize() {
    if (!text.trim()) return;
    setResult(""); setError(""); setLoading(true);
    const token = getStoredAgentToken();
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ you: text, customer: "" }),
      });
      const data = await res.json() as { summary?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Server error");
      setResult(data.summary ?? "");
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 80);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to summarize");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <ClipboardList className="w-4 h-4 text-amber-400" />
        <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Paste &amp; Summarize</h2>
      </div>
      {/* Saved scripts dropdown */}
      {savedScripts.length > 0 && (
        <div className="flex flex-col gap-1">
          <button onClick={() => setShowScripts(s => !s)}
            className="flex items-center gap-1.5 self-start text-xs font-bold text-white/30 hover:text-white/60 transition">
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showScripts ? "rotate-180" : ""}`} />
            {savedScripts.length} saved script{savedScripts.length !== 1 ? "s" : ""}
          </button>
          {showScripts && (
            <div className="flex flex-col gap-1 pl-1">
              {savedScripts.map(s => (
                <div key={s.id} className="flex items-center gap-2 bg-[#0d1b30] border border-white/6 hover:border-white/12 rounded-xl px-3 py-2 group">
                  <button onClick={() => { setText(s.text); setShowScripts(false); }}
                    className="flex-1 text-left text-sm text-white/60 hover:text-white/90 truncate transition">{s.name}</button>
                  <button onClick={() => deleteScript(s.id)} className="text-white/15 hover:text-red-400/70 transition p-0.5 opacity-0 group-hover:opacity-100">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Paste any call notes, transcript, or text here…"
          rows={6}
          className="w-full bg-transparent p-5 text-sm text-white/80 placeholder-white/20 resize-none focus:outline-none leading-relaxed"
        />
        {showSaveForm && (
          <div className="flex items-center gap-2 px-5 py-3 border-t border-white/8 bg-white/3">
            <input autoFocus value={saveName} onChange={e => setSaveName(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter") saveScript(); if (e.key === "Escape") setShowSaveForm(false); }}
              placeholder="Script name…"
              className="flex-1 bg-white/5 border border-white/12 rounded-lg px-3 py-1.5 text-white/70 text-xs placeholder-white/25 focus:outline-none focus:border-amber-500/40 transition" />
            <button onClick={saveScript} disabled={!saveName.trim()}
              className="text-xs font-bold text-amber-400 hover:text-amber-300 disabled:opacity-30 px-2 transition">Save</button>
            <button onClick={() => setShowSaveForm(false)} className="text-white/20 hover:text-white/50 text-xs transition">✕</button>
          </div>
        )}
        <div className="flex items-center gap-3 px-5 py-4 border-t border-white/8">
          <button
            onClick={handleSummarize}
            disabled={!text.trim() || loading}
            className="flex items-center gap-2 bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold px-5 py-2.5 rounded-xl transition text-sm"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ClipboardList className="w-4 h-4" />}
            {loading ? "Summarizing…" : "Summarize"}
          </button>
          {text.trim() && !loading && !showSaveForm && (
            <button onClick={() => setShowSaveForm(true)}
              className="flex items-center gap-1.5 text-xs font-semibold text-white/30 hover:text-amber-300/70 transition px-2 py-2 rounded-lg hover:bg-white/5">
              + Save script
            </button>
          )}
          {text && !loading && (
            <button onClick={() => { setText(""); setResult(""); setError(""); setShowSaveForm(false); }}
              className="flex items-center gap-1.5 text-xs font-semibold text-white/25 hover:text-red-400/70 transition px-2 py-2 rounded-lg hover:bg-white/5">
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          )}
          <div className="flex-1" />
          {text && <span className="text-white/20 text-xs tabular-nums">{text.trim().split(/\s+/).filter(Boolean).length} words</span>}
        </div>
      </div>

      {(loading || result || error) && (
        <div ref={resultRef} className="bg-amber-500/5 border border-amber-500/20 rounded-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-amber-500/10">
            <ClipboardList className="w-4 h-4 text-amber-400" />
            <span className="text-xs font-bold text-amber-300 uppercase tracking-widest">Summary</span>
            {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400/60 ml-1" />}
            {result && (
              <div className="ml-auto flex items-center gap-2">
                <button
                  onClick={() => navigator.clipboard.writeText(result).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); })}
                  className="flex items-center gap-1.5 text-xs font-semibold text-amber-300/60 hover:text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1.5 rounded-lg transition"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-amber-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied!" : "Copy"}
                </button>
                <button onClick={handleSummarize}
                  className="text-[11px] text-amber-400/40 hover:text-amber-400/70 transition px-2 py-1.5 rounded-lg hover:bg-amber-500/10">
                  ↺ Regenerate
                </button>
              </div>
            )}
          </div>
          <div className="p-4">
            {loading && <p className="text-sm text-white/30 italic">Generating summary…</p>}
            {error && <p className="text-sm text-red-400/70">{error}</p>}
            {result && <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">{result}</p>}
          </div>
        </div>
      )}
    </section>
  );
}

export default function SpeechTools() {
  /* ── Live call — single SR instance, toggled speaker ─────────── */
  const [callActive, setCallActive]   = useState(false);
  const callActiveRef                 = useRef(false);
  const [callStart, setCallStart]     = useState<number | null>(null);
  const [callLang, setCallLang]       = useState<"en" | "es">("en");
  const callLangRef                   = useRef<"en" | "es">("en");

  const [youFinal, setYouFinal]       = useState("");
  const [youInterim, setYouInterim]   = useState("");
  const [cxFinal, setCxFinal]         = useState("");
  const [cxInterim, setCxInterim]     = useState("");

  const srRef                         = useRef<AnyT>(null);
  const [copied, setCopied]           = useState(false);
  const [ticker, setTicker]           = useState(0);

  /* ── CRM summary ─────────────────────────────────────────────── */
  const [summary, setSummary]           = useState("");
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [summaryCopied, setSummaryCopied] = useState(false);
  const summaryCardRef = useRef<HTMLDivElement>(null);
  // Keep refs so stopAll (useCallback []) can read latest state
  const youFinalRef = useRef("");
  const cxFinalRef  = useRef("");
  useEffect(() => { youFinalRef.current = youFinal; }, [youFinal]);
  useEffect(() => { cxFinalRef.current = cxFinal; }, [cxFinal]);

  /* ── Auto mode ───────────────────────────────────────────────── */
  const SIGNAL_STORAGE_KEY = "tts-signal-code";
  const [autoMode, setAutoMode]         = useState(false);
  const [autoStatus, setAutoStatus]     = useState<"waiting" | "on-call">("waiting");
  const [signalCode, setSignalCode]     = useState("");
  const [codeCopied, setCodeCopied]     = useState(false);
  const [showSetup, setShowSetup]       = useState(false);
  const lastSignalAtRef                 = useRef(0);

  // Initialise signal code: prefer counter session id, else generate one
  useEffect(() => {
    try {
      const session = JSON.parse(localStorage.getItem("counter-session-v1") ?? "null") as { id?: string } | null;
      if (session?.id) { setSignalCode(session.id); return; }
    } catch { /* */ }
    let code = localStorage.getItem(SIGNAL_STORAGE_KEY) ?? "";
    if (!code) { code = crypto.randomUUID(); localStorage.setItem(SIGNAL_STORAGE_KEY, code); }
    setSignalCode(code);
  }, []);

  // Stable refs for callbacks used inside polling interval
  const startCallRef   = useRef<() => void>(() => {});
  const stopAllRef     = useRef<() => void>(() => {});
  const fetchSummaryRef = useRef<(y: string, c: string, l: "en" | "es") => void>(() => {});

  // Polling: fires every second when auto mode is active
  useEffect(() => {
    if (!autoMode || !signalCode) return;
    const id = setInterval(async () => {
      try {
        const _token = (() => { try { return (JSON.parse(localStorage.getItem("counter-session-v1") ?? "{}") as { token?: string }).token; } catch { return undefined; } })();
        const res  = await fetch(`/api/counter/call-signal/${encodeURIComponent(signalCode)}`, { headers: _token ? { Authorization: `Bearer ${_token}` } : {} });
        const data = await res.json() as { event: string; updatedAt: number };
        if (data.updatedAt <= lastSignalAtRef.current) return;
        if (data.event === "call_start" && !callActiveRef.current) {
          lastSignalAtRef.current = data.updatedAt;
          startCallRef.current();
          setAutoStatus("on-call");
        } else if (data.event === "call_end" && callActiveRef.current) {
          lastSignalAtRef.current = data.updatedAt;
          const you  = youFinalRef.current;
          const cx   = cxFinalRef.current;
          const lang = callLangRef.current;
          stopAllRef.current();
          if (you.trim() || cx.trim()) fetchSummaryRef.current(you, cx, lang);
          setAutoStatus("waiting");
        }
      } catch { /* */ }
    }, 1000);
    return () => clearInterval(id);
  }, [autoMode, signalCode]);

  async function fetchSummary(you: string, cx: string, language: "en" | "es" = "en") {
    if (!you.trim() && !cx.trim()) return;
    setSummary(""); setSummaryError(""); setSummaryLoading(true);
    const token = getStoredAgentToken();
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { "Authorization": `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ you, customer: cx, language }),
      });
      const data = await res.json() as { summary?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? "Server error");
      setSummary(data.summary ?? "");
    } catch (e) {
      setSummaryError(e instanceof Error ? e.message : "Failed to generate summary");
    } finally {
      setSummaryLoading(false);
    }
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchSummaryRef.current = fetchSummary; });

  /* ── Timer ──────────────────────────────────────────────────── */
  useEffect(() => {
    if (!callActive) return;
    const id = setInterval(() => setTicker(n => n + 1), 1000);
    return () => clearInterval(id);
  }, [callActive]);
  void ticker;

  /* ── Stop ───────────────────────────────────────────────────── */
  const stopAll = useCallback(() => {
    callActiveRef.current = false;
    try { srRef.current?.stop(); } catch { /* */ }
    srRef.current = null;
    setCallActive(false); setYouInterim(""); setCxInterim("");
  }, []);
  useEffect(() => { stopAllRef.current = stopAll; }, [stopAll]);
  useEffect(() => () => stopAll(), [stopAll]);

  useEffect(() => { callLangRef.current = callLang; }, [callLang]);

  /* ── Start call ─────────────────────────────────────────────── */
  function startCall() {
    if (!SR) return;
    setYouFinal(""); setYouInterim(""); setCxFinal(""); setCxInterim("");
    setSummary(""); setSummaryError("");
    setCallStart(Date.now());
    callActiveRef.current = true;
    setCallActive(true);

    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.lang = callLangRef.current === "es" ? "es-MX" : "en-US";
    r.onresult = (e: AnyT) => {
      let fin = "", int = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + " "; else int = t;
      }
      if (fin) setYouFinal(p => p + fin);
      setYouInterim(int);
    };
    r.onerror = (e: AnyT) => {
      if (e.error !== "aborted" && e.error !== "no-speech" && callActiveRef.current) {
        try { r.start(); } catch { /* */ }
      }
    };
    r.onend = () => {
      if (callActiveRef.current) { try { r.start(); } catch { /* */ } }
    };
    srRef.current = r;
    try { r.start(); } catch { /* */ }
  }
  // Keep ref in sync so the polling interval always calls the latest version
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { startCallRef.current = startCall; });

  function handleCopy() {
    navigator.clipboard.writeText(`YOU:\n${youFinal.trim()}\n\nCUSTOMER:\n${cxFinal.trim()}`)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }

  /* ── Quick solo SR ──────────────────────────────────────────── */
  const [soloOn, setSoloOn]           = useState(false);
  const [soloText, setSoloText]       = useState("");
  const [soloInterim, setSoloInterim] = useState("");
  const [soloCopied, setSoloCopied]   = useState(false);
  const soloRef = useRef<AnyT>(null);

  const startSolo = useCallback(() => {
    if (!SR) return;
    const r = new SR();
    r.continuous = true; r.interimResults = true; r.lang = "en-US";
    r.onresult = (e: AnyT) => {
      let fin = "", int = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + " "; else int = t;
      }
      if (fin) setSoloText(p => p + fin); setSoloInterim(int);
    };
    r.onerror = () => setSoloOn(false);
    r.onend = () => setSoloOn(false);
    soloRef.current = r; r.start(); setSoloOn(true);
  }, []);
  const stopSolo = useCallback(() => { soloRef.current?.stop(); setSoloOn(false); setSoloInterim(""); }, []);
  useEffect(() => () => soloRef.current?.abort?.(), []);

  /* ── Media player ──────────────────────────────────────────── */
  const [tracks, setTracks]   = useState<Track[]>([]);
  const [trackIdx, setTrackIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [curTime, setCurTime] = useState(0);
  const [dur, setDur]         = useState(0);
  const [vol, setVol]         = useState(1);
  const [muted, setMuted]     = useState(false);
  const [drag, setDrag]       = useState(false);
  const [speed, setSpeed]     = useState(1);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const videoEl = useRef<HTMLVideoElement | null>(null);
  const fileIn  = useRef<HTMLInputElement>(null);
  const ct      = tracks[trackIdx] ?? null;
  const isVid   = ct?.type.startsWith("video/");

  function handleFiles(files: FileList | null) {
    if (!files) return;
    const nt: Track[] = [];
    for (const f of Array.from(files)) {
      if (!f.type.startsWith("audio/") && !f.type.startsWith("video/")) continue;
      nt.push({ id: crypto.randomUUID(), name: f.name, url: URL.createObjectURL(f), type: f.type });
    }
    if (!nt.length) return;
    setTracks(p => { if (!p.length) setTrackIdx(0); return [...p, ...nt]; });
  }
  function rmTrack(id: string) {
    setTracks(p => {
      const i = p.findIndex(t => t.id === id); const n = p.filter(t => t.id !== id);
      if (!n.length) { setPlaying(false); setTrackIdx(0); } else setTrackIdx(x => Math.min(x, n.length - 1));
      URL.revokeObjectURL(p[i]?.url ?? ""); return n;
    });
  }
  useEffect(() => {
    const el = isVid ? videoEl.current : audioEl.current;
    if (!el || !ct) return; el.src = ct.url; el.load(); setCurTime(0); setDur(0);
    if (playing) el.play().catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ct?.url]);
  useEffect(() => {
    const el = isVid ? videoEl.current : audioEl.current;
    if (!el) return; playing ? el.play().catch(() => {}) : el.pause();
  }, [playing, isVid]);
  useEffect(() => {
    const el = isVid ? videoEl.current : audioEl.current;
    if (!el) return; el.volume = vol; el.muted = muted;
  }, [vol, muted, isVid]);
  function bindEl(el: HTMLAudioElement | HTMLVideoElement | null) {
    if (!el) return;
    el.ontimeupdate = () => { if (!drag) setCurTime(el.currentTime); };
    el.ondurationchange = () => setDur(el.duration);
    el.onended = () => { if (trackIdx < tracks.length - 1) setTrackIdx(i => i + 1); else setPlaying(false); };
    el.onplay = () => setPlaying(true); el.onpause = () => setPlaying(false);
  }
  function seek(v: number) { const el = isVid ? videoEl.current : audioEl.current; if (!el) return; el.currentTime = v; setCurTime(v); }

  // Apply playback speed to active media element
  useEffect(() => {
    if (audioEl.current) audioEl.current.playbackRate = speed;
    if (videoEl.current) videoEl.current.playbackRate = speed;
  }, [speed]);

  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-5xl mx-auto px-4 py-10 flex flex-col gap-10">

        {/* ══ LIVE CALL TRANSCRIPTION ══════════════════════════════ */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Live Call Transcription</h2>
            </div>
            <div className="flex items-center gap-3">
              {/* Auto mode toggle */}
              <button
                onClick={() => { setAutoMode(m => !m); setAutoStatus("waiting"); }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition border ${
                  autoMode
                    ? "bg-violet-600/20 border-violet-500/40 text-violet-300 shadow shadow-violet-900/20"
                    : "bg-white/5 border-white/10 text-white/30 hover:text-white/60 hover:bg-white/8"
                }`}
              >
                <Zap className={`w-3.5 h-3.5 ${autoMode ? "text-violet-400" : ""}`} />
                Auto
              </button>
              {/* Language toggle */}
              {!callActive && (
                <div className="flex items-center bg-white/5 rounded-xl p-0.5">
                  {(["en", "es"] as const).map(l => (
                    <button key={l} onClick={() => setCallLang(l)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${callLang === l ? "bg-sky-600 text-white shadow" : "text-white/30 hover:text-white/60"}`}>
                      {l === "en" ? "🇺🇸 EN" : "🇲🇽 ES"}
                    </button>
                  ))}
                </div>
              )}
              {callActive && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-bold text-red-400 tabular-nums">{fmtElapsed(callStart)}</span>
                  <span className="text-[10px] text-white/20 ml-1">{callLang === "es" ? "ES" : "EN"}</span>
                </div>
              )}
            </div>
          </div>

          {/* Auto mode status panel */}
          {autoMode && (
            <div className="bg-violet-500/5 border border-violet-500/20 rounded-2xl overflow-hidden">
              <div className="flex items-center gap-3 px-4 py-3">
                <Zap className="w-4 h-4 text-violet-400 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-bold text-violet-300">Auto mode on</p>
                  <p className="text-[11px] text-white/40 mt-0.5">
                    {autoStatus === "on-call"
                      ? "Call detected — transcription running automatically"
                      : "Watching for incoming call signal…"}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {autoStatus === "on-call" ? (
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-red-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                      Recording
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[11px] text-white/25">
                      <span className="w-1.5 h-1.5 rounded-full bg-white/20 animate-pulse" />
                      Waiting
                    </span>
                  )}
                </div>
              </div>

              {/* Signal code row */}
              <div className="flex items-center gap-2 px-4 py-2.5 border-t border-violet-500/10 bg-violet-500/5">
                <span className="text-[11px] text-white/30">Your signal code:</span>
                <code className="flex-1 font-mono text-[11px] text-violet-300 truncate">{signalCode}</code>
                <button
                  onClick={() => navigator.clipboard.writeText(signalCode).then(() => { setCodeCopied(true); setTimeout(() => setCodeCopied(false), 2000); })}
                  className="flex items-center gap-1 text-[11px] text-violet-400/60 hover:text-violet-300 bg-violet-500/10 hover:bg-violet-500/20 px-2.5 py-1 rounded-lg transition"
                >
                  {codeCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  {codeCopied ? "Copied" : "Copy"}
                </button>
                <button
                  onClick={() => setShowSetup(s => !s)}
                  className="flex items-center gap-1 text-[11px] text-white/30 hover:text-white/60 bg-white/5 hover:bg-white/8 px-2.5 py-1 rounded-lg transition"
                >
                  {showSetup ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  Setup script
                </button>
              </div>

              {/* Collapsible Python script */}
              {showSetup && (
                <div className="border-t border-violet-500/10 p-4 flex flex-col gap-3">
                  <p className="text-[11px] text-white/40 leading-relaxed">
                    Run this script on your Windows PC. It watches the dialer window title and sends a signal here when a call starts or ends.
                  </p>
                  <p className="text-[11px] text-white/30">
                    Install once: <code className="text-violet-300/70 font-mono">pip install pygetwindow requests</code>
                  </p>
                  <div className="relative bg-[#050c1a] border border-white/8 rounded-xl overflow-hidden">
                    <pre className="text-[11px] font-mono text-white/60 p-4 overflow-x-auto leading-relaxed whitespace-pre">{`import re, time, requests, pygetwindow as gw

PORTAL      = "${window.location.origin}/api/counter/call-signal"
SIGNAL_CODE = "${signalCode}"

# Matches "1014-Matthew Walker" OR "8505033638" (number-only)
PATTERN = re.compile(r'(^\\d{3,6}-.+)|(^\\d{9,11}$)')

active = False
while True:
    titles  = [t for t in gw.getAllTitles() if t]
    ringing = any(PATTERN.match(t) for t in titles)
    if ringing and not active:
        active = True
        requests.post(PORTAL, json={"userId": SIGNAL_CODE, "event": "call_start"})
    elif not ringing and active:
        active = False
        requests.post(PORTAL, json={"userId": SIGNAL_CODE, "event": "call_end"})
    time.sleep(0.5)`}</pre>
                  </div>
                  <p className="text-[11px] text-white/25">
                    Save as <code className="text-white/40 font-mono">auto_transcribe.pyw</code> and double-click to run silently in the background.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* You — full width */}
          <div className={`bg-[#0d1b30] border rounded-2xl overflow-hidden flex flex-col transition-all ${
            callActive ? "border-sky-500/50 shadow-lg shadow-sky-900/20" : "border-white/8"
          }`}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
              <User className="w-3.5 h-3.5 text-sky-400" />
              <span className="text-xs font-bold text-sky-300 uppercase tracking-widest">You</span>
              {callActive && (
                <span className="ml-auto flex gap-0.5 items-end h-4">
                  {[0,1,2].map(i => <span key={i} className="w-0.5 bg-sky-400/70 rounded-full animate-bounce" style={{ height:`${6+i*4}px`, animationDelay:`${i*0.15}s` }} />)}
                </span>
              )}
            </div>
            <div className="p-4 min-h-52 flex-1 overflow-y-auto">
              {youFinal || youInterim ? (
                <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                  {youFinal}{youInterim && <span className="text-white/30 italic">{youInterim}</span>}
                </p>
              ) : (
                <p className="text-white/20 text-sm italic">
                  {callActive ? "Listening…" : "Your words will appear here"}
                </p>
              )}
            </div>
            {youFinal && <div className="px-4 pb-3 text-right"><span className="text-white/20 text-[10px] tabular-nums">{youFinal.trim().split(/\s+/).filter(Boolean).length} words</span></div>}
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3 flex-wrap">
            {callActive ? (
              <button onClick={() => {
                const you  = youFinalRef.current || youFinal;
                const cx   = cxFinalRef.current  || cxFinal;
                const lang = callLangRef.current;
                stopAll();
                if (you.trim() || cx.trim()) fetchSummary(you, cx, lang);
              }} className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow-lg shadow-red-900/30">
                <PhoneOff className="w-4 h-4" /> End call
              </button>
            ) : (
              <button onClick={startCall} disabled={!SR}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow-lg shadow-emerald-900/30">
                <PhoneCall className="w-4 h-4" /> Start call
              </button>
            )}
            {!callActive && (youFinal || cxFinal) && (
              <>
                <button onClick={handleCopy} className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2.5 rounded-xl transition">
                  {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy transcript"}
                </button>
                <button onClick={() => downloadTxt(youFinal, cxFinal)} className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2.5 rounded-xl transition">
                  <Download className="w-3.5 h-3.5" /> Save .txt
                </button>
                <button onClick={() => { setYouFinal(""); setYouInterim(""); setCxFinal(""); setCxInterim(""); }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white/25 hover:text-red-400/70 transition px-2 py-2.5 rounded-xl hover:bg-white/5">
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              </>
            )}
          </div>

          {/* ── CRM Note ──────────────────────────────────────────── */}
          {(summaryLoading || summary || summaryError) && (
            <div ref={summaryCardRef} className="bg-emerald-500/5 border border-emerald-500/20 rounded-2xl overflow-hidden flex flex-col">
              <div className="flex items-center gap-2 px-4 py-3 border-b border-emerald-500/10">
                <ClipboardList className="w-4 h-4 text-emerald-400" />
                <span className="text-xs font-bold text-emerald-300 uppercase tracking-widest">CRM Call Note</span>
                {summaryLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400/60 ml-1" />}
                {summary && (
                  <div className="ml-auto flex items-center gap-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(summary).then(() => {
                          setSummaryCopied(true);
                          setTimeout(() => setSummaryCopied(false), 2000);
                        });
                      }}
                      className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300/60 hover:text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 px-3 py-1.5 rounded-lg transition"
                    >
                      {summaryCopied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {summaryCopied ? "Copied!" : "Copy to CRM"}
                    </button>
                    <button
                      onClick={() => fetchSummary(youFinal, cxFinal)}
                      className="text-[11px] text-emerald-400/40 hover:text-emerald-400/70 transition px-2 py-1.5 rounded-lg hover:bg-emerald-500/10"
                    >
                      ↺ Regenerate
                    </button>
                  </div>
                )}
              </div>
              <div className="p-4">
                {summaryLoading && (
                  <p className="text-sm text-white/30 italic">Generating call summary…</p>
                )}
                {summaryError && (
                  <p className="text-sm text-red-400/70">{summaryError}</p>
                )}
                {summary && (
                  <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">{summary}</p>
                )}
              </div>
            </div>
          )}
        </section>

        {/* ══ PASTE & SUMMARIZE ════════════════════════════════════ */}
        <PasteSummarize />

        {/* ══ QUICK MIC TRANSCRIPTION ══════════════════════════════ */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Quick Transcription (mic only)</h2>
          </div>
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
            <div className="relative min-h-36 p-5">
              {soloText || soloInterim ? (
                <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                  {soloText}{soloInterim && <span className="text-white/30 italic">{soloInterim}</span>}
                </p>
              ) : (
                <p className="text-white/20 text-sm italic">{soloOn ? "Listening…" : "Tap Start to transcribe just your mic."}</p>
              )}
              {soloOn && (
                <span className="absolute top-4 right-4 flex gap-0.5 items-end h-5">
                  {[0,1,2,3].map(i => <span key={i} className="w-1 bg-sky-400 rounded-full animate-bounce" style={{ height:`${8+(i%3)*6}px`, animationDelay:`${i*0.12}s` }} />)}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 px-5 py-4 border-t border-white/8 flex-wrap">
              {soloOn
                ? <button onClick={stopSolo} className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm"><Square className="w-4 h-4" /> Stop</button>
                : <button onClick={startSolo} className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm"><Mic className="w-4 h-4" /> Start</button>}
              {!soloOn && soloText && (
                <>
                  <button onClick={() => navigator.clipboard.writeText(soloText).then(() => { setSoloCopied(true); setTimeout(() => setSoloCopied(false), 2000); })}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg transition">
                    {soloCopied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}{soloCopied ? "Copied" : "Copy"}
                  </button>
                  <button onClick={() => { const u = URL.createObjectURL(new Blob([soloText], { type: "text/plain" })); Object.assign(document.createElement("a"), { href: u, download: "transcript.txt" }).click(); URL.revokeObjectURL(u); }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg transition">
                    <Download className="w-3.5 h-3.5" /> Save
                  </button>
                  <button onClick={() => { setSoloText(""); setSoloInterim(""); }} className="flex items-center gap-1.5 text-xs font-semibold text-white/25 hover:text-red-400/70 transition px-2 py-2 rounded-lg hover:bg-white/5">
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                </>
              )}
              <div className="flex-1" />
              {soloText && <span className="text-white/20 text-xs tabular-nums">{soloText.trim().split(/\s+/).length} words</span>}
            </div>
          </div>
        </section>

        {/* ══ MEDIA PLAYER ════════════════════════════════════════ */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Media Player</h2>
          </div>
          <audio ref={el => { audioEl.current = el; bindEl(el); }} className="hidden" />
          <video ref={el => { videoEl.current = el; bindEl(el); }} className={`w-full rounded-xl bg-black ${isVid && ct ? "block max-h-72 object-contain" : "hidden"}`} />
          {!tracks.length && (
            <div onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); handleFiles(e.dataTransfer.files); }} onClick={() => fileIn.current?.click()}
              className="border-2 border-dashed border-white/10 hover:border-violet-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 py-14 cursor-pointer transition group">
              <Upload className="w-8 h-8 text-white/20 group-hover:text-violet-400/60 transition" />
              <p className="text-white/30 text-sm group-hover:text-white/50 transition text-center">Drop audio or video files here<br /><span className="text-xs text-white/20">or click to browse</span></p>
            </div>
          )}
          <input ref={fileIn} type="file" accept="audio/*,video/*" multiple className="hidden" onChange={e => handleFiles(e.target.files)} />
          {ct && (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 pt-5 pb-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-violet-600/20 border border-violet-500/20 flex items-center justify-center shrink-0"><Music className="w-4 h-4 text-violet-400" /></div>
                <div className="flex-1 min-w-0"><p className="text-sm font-semibold text-white truncate">{ct.name}</p><p className="text-xs text-white/30">{trackIdx+1} of {tracks.length}</p></div>
                <button onClick={() => fileIn.current?.click()} className="flex items-center gap-1.5 text-xs font-semibold text-white/40 hover:text-white/70 bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg transition"><Upload className="w-3.5 h-3.5" /> Add files</button>
              </div>
              <div className="px-5 pb-2 flex flex-col gap-1">
                <input type="range" min={0} max={dur||1} step={0.1} value={curTime} onMouseDown={() => setDrag(true)}
                  onChange={e => setCurTime(parseFloat(e.target.value))}
                  onMouseUp={e => { seek(parseFloat((e.target as HTMLInputElement).value)); setDrag(false); }}
                  onTouchEnd={e => { seek(parseFloat((e.target as HTMLInputElement).value)); setDrag(false); }}
                  className="w-full accent-violet-500 h-1.5 rounded-full" />
                <div className="flex justify-between text-xs text-white/25 tabular-nums"><span>{fmtTime(curTime)}</span><span>{fmtTime(dur)}</span></div>
              </div>
              <div className="px-5 pb-5 flex items-center gap-3">
                <button onClick={() => { if (trackIdx > 0) setTrackIdx(i => i-1); else seek(0); }} className="text-white/40 hover:text-white transition p-2 rounded-lg hover:bg-white/5"><SkipBack className="w-5 h-5" /></button>
                <button onClick={() => setPlaying(p => !p)} className="flex items-center justify-center w-12 h-12 bg-violet-600 hover:bg-violet-500 active:bg-violet-700 rounded-full transition text-white shadow-lg shadow-violet-900/40">
                  {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <button onClick={() => { if (trackIdx < tracks.length-1) setTrackIdx(i => i+1); }} className="text-white/40 hover:text-white transition p-2 rounded-lg hover:bg-white/5"><SkipForward className="w-5 h-5" /></button>
                <div className="flex-1" />
                <button onClick={() => setMuted(m => !m)} className="text-white/40 hover:text-white transition">{muted||vol===0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}</button>
                <input type="range" min={0} max={1} step={0.02} value={muted?0:vol} onChange={e => { setVol(parseFloat(e.target.value)); setMuted(false); }} className="w-24 accent-violet-500 h-1.5 rounded-full" />
                <div className="flex items-center gap-1.5 border-l border-white/8 pl-3">
                  <span className="text-white/25 text-[11px]">Speed</span>
                  <select value={speed} onChange={e => setSpeed(parseFloat(e.target.value))}
                    className="bg-white/5 border border-white/10 rounded-lg px-1.5 py-1 text-white/60 text-[11px] focus:outline-none focus:border-violet-500/30 transition">
                    {[0.5, 0.75, 1, 1.25, 1.5, 2].map(s => <option key={s} value={s}>{s}x</option>)}
                  </select>
                </div>
              </div>
            </div>
          )}
          {tracks.length > 1 && (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/5"><span className="text-xs font-bold text-white/30 uppercase tracking-widest">Queue ({tracks.length})</span></div>
              <div className="flex flex-col divide-y divide-white/5 max-h-56 overflow-y-auto">
                {tracks.map((t, i) => (
                  <div key={t.id} className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition ${i===trackIdx?"bg-violet-500/10":"hover:bg-white/5"}`} onClick={() => { setTrackIdx(i); setPlaying(true); }}>
                    <div className={`w-5 h-5 flex items-center justify-center shrink-0 ${i===trackIdx?"text-violet-400":"text-white/20"}`}>{i===trackIdx&&playing?<Pause className="w-3.5 h-3.5"/>:<Play className="w-3.5 h-3.5"/>}</div>
                    <span className={`flex-1 text-sm truncate ${i===trackIdx?"text-white font-semibold":"text-white/50"}`}>{t.name}</span>
                    <button onClick={e => { e.stopPropagation(); rmTrack(t.id); }} className="text-white/15 hover:text-red-400/70 transition p-1 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 border-t border-white/5 flex gap-2">
                <button onClick={() => setTrackIdx(i => Math.max(0,i-1))} className="text-white/30 hover:text-white/60 transition p-1.5 rounded-lg hover:bg-white/5"><ChevronLeft className="w-4 h-4" /></button>
                <button onClick={() => setTrackIdx(i => Math.min(tracks.length-1,i+1))} className="text-white/30 hover:text-white/60 transition p-1.5 rounded-lg hover:bg-white/5"><ChevronRight className="w-4 h-4" /></button>
              </div>
            </div>
          )}
        </section>

        <p className="text-white/15 text-xs text-center">All transcription runs locally in your browser — nothing is sent to a server.</p>
      </div>
    </div>
  );
}
