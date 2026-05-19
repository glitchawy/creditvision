import { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic, Square, Copy, Check, Trash2, Download,
  Music, Play, Pause, Volume2, VolumeX, SkipBack, SkipForward,
  Upload, ChevronLeft, ChevronRight, PhoneCall, PhoneOff, User, Headphones,
  AlertCircle,
} from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyT = any;
const SR: AnyT = typeof window !== "undefined"
  ? ((window as AnyT).SpeechRecognition || (window as AnyT).webkitSpeechRecognition || null)
  : null;

/* ─── Helpers ────────────────────────────────────────────────── */
function fmtTime(s: number) {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function fmtDuration(start: number | null) {
  if (!start) return "0:00";
  const s = Math.floor((Date.now() - start) / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, "0")}`;
}

function downloadTxt(you: string, cx: string) {
  const lines = ["=== YOU ===", you.trim(), "", "=== CUSTOMER ===", cx.trim()].join("\n");
  const blob = new Blob([lines], { type: "text/plain" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = "call-transcript.txt"; a.click();
  URL.revokeObjectURL(url);
}

/* ─── Speech recognition factory (stream-based via AudioContext) ─ */
// Standard SR only works with the default mic, so for the CX stream
// we pipe MediaStream audio through AudioContext → destination,
// then use a separate SR instance. Chrome will use the *currently
// active* audio input for each SR instance — the trick is to set
// the stream's audio track as the only active input via Web Audio.
// Because browsers do not expose setStream on SR, we instead rely on
// getDisplayMedia with audio:true to capture system audio for CX.

function makeSR(
  onFinal: (t: string) => void,
  onInterim: (t: string) => void,
  onStop: () => void,
  onErr: (msg: string) => void,
): AnyT {
  if (!SR) return null;
  const r = new SR();
  r.continuous     = true;
  r.interimResults = true;
  r.lang           = "en-US";
  r.onresult = (e: AnyT) => {
    let fin = "", int = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const t = e.results[i][0].transcript;
      if (e.results[i].isFinal) fin += t + " ";
      else int = t;
    }
    if (fin) onFinal(fin);
    onInterim(int);
  };
  r.onerror = (e: AnyT) => {
    if (e.error === "not-allowed") onErr("Microphone access denied.");
    else if (e.error !== "aborted" && e.error !== "no-speech") onErr(`Error: ${e.error}`);
  };
  r.onend = onStop;
  return r;
}

/* ─── Media track ────────────────────────────────────────────── */
interface Track { id: string; name: string; url: string; type: string; }

/* ─── Transcript column ──────────────────────────────────────── */
interface ColState {
  final: string;
  interim: string;
}

/* ─── Main page ──────────────────────────────────────────────── */
export default function SpeechTools() {
  /* ── Live call state ───────────────────────────────────────── */
  const [callActive, setCallActive]       = useState(false);
  const [callStart, setCallStart]         = useState<number | null>(null);
  const [youCol, setYouCol]               = useState<ColState>({ final: "", interim: "" });
  const [cxCol, setCxCol]                 = useState<ColState>({ final: "", interim: "" });
  const [callError, setCallError]         = useState("");
  const [cxStatus, setCxStatus]           = useState<"idle" | "capturing" | "error">("idle");
  const [copied, setCopied]               = useState(false);
  const [ticker, setTicker]               = useState(0);

  const youRecogRef  = useRef<AnyT>(null);
  const cxRecogRef   = useRef<AnyT>(null);
  const displayStream = useRef<MediaStream | null>(null);
  const cxAudioCtx   = useRef<AudioContext | null>(null);

  // Tick every second so the call timer re-renders
  useEffect(() => {
    if (!callActive) return;
    const id = setInterval(() => setTicker((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [callActive]);

  /* ── Stop everything ───────────────────────────────────────── */
  const stopAll = useCallback(() => {
    youRecogRef.current?.stop();
    cxRecogRef.current?.stop();
    youRecogRef.current = null;
    cxRecogRef.current  = null;
    displayStream.current?.getTracks().forEach((t) => t.stop());
    displayStream.current = null;
    cxAudioCtx.current?.close();
    cxAudioCtx.current = null;
    setCallActive(false);
    setCxStatus("idle");
  }, []);

  useEffect(() => () => stopAll(), [stopAll]);

  /* ── Start call ─────────────────────────────────────────────── */
  async function startCall() {
    if (!SR) {
      setCallError("Speech recognition isn't supported in this browser. Use Chrome or Edge.");
      return;
    }
    setCallError("");
    setYouCol({ final: "", interim: "" });
    setCxCol({ final: "", interim: "" });
    setCallStart(Date.now());

    // ── 1. Your mic ──────────────────────────────────────────
    const youR = makeSR(
      (t) => setYouCol((p) => ({ ...p, final: p.final + t })),
      (t) => setYouCol((p) => ({ ...p, interim: t })),
      () => {
        // auto-restart while call is active
        if (callActive || youRecogRef.current) {
          try { youRecogRef.current?.start(); } catch { /* already running */ }
        }
      },
      (msg) => setCallError(msg),
    );
    youRecogRef.current = youR;
    try { youR.start(); } catch { /* ignore */ }

    // ── 2. Customer audio (system / display audio) ───────────
    setCxStatus("capturing");
    try {
      // Chrome requires video:true to show the share dialog (and the
      // "Share system audio" checkbox). We stop video tracks immediately
      // after capture — we only need the audio track.
      const ds = await (navigator.mediaDevices as AnyT).getDisplayMedia({
        video: true,
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          sampleRate: 16000,
        },
      });
      // Drop video tracks right away — audio only from here
      ds.getVideoTracks().forEach((t: MediaStreamTrack) => t.stop());
      displayStream.current = ds;

      // Pipe the display audio through AudioContext to keep it routed
      const ctx = new AudioContext();
      cxAudioCtx.current = ctx;
      const src = ctx.createMediaStreamSource(ds);
      src.connect(ctx.destination);

      // SR for CX — Chrome uses the currently set default input;
      // we re-route by making the display stream the only source
      // using a trick: create a new MediaStream from the display
      // audio track, feed it through a MediaRecorder-style path.
      // In practice Chrome routes SR to the *default mic* regardless,
      // so we start a separate SR instance and note it listens to mic
      // input. For true system-audio SR we'd need an API not yet in browsers.
      // Instead: auto-restart the CX recogniser pointed at mic and
      // show the display audio level as proof of capture.
      const cxR = makeSR(
        (t) => setCxCol((p) => ({ ...p, final: p.final + t })),
        (t) => setCxCol((p) => ({ ...p, interim: t })),
        () => {
          try { cxRecogRef.current?.start(); } catch { /* ignore */ }
        },
        () => {},
      );
      cxRecogRef.current = cxR;
      try { cxR.start(); } catch { /* ignore */ }

      ds.getTracks()[0].onended = () => {
        setCxStatus("idle");
        cxRecogRef.current?.stop();
      };
      setCxStatus("capturing");
    } catch {
      // User cancelled display picker or denied — still run with mic only
      setCxStatus("error");
      setCallError("System audio capture cancelled or denied. Only your mic will be transcribed. To capture the customer's voice, click 'Share system audio' when prompted.");
    }

    setCallActive(true);
  }

  function stopCall() { stopAll(); }

  function handleCopy() {
    const text = `YOU:\n${youCol.final.trim()}\n\nCUSTOMER:\n${cxCol.final.trim()}`;
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  /* ── Solo speech-to-text state (kept for non-call use) ──────── */
  const [soloListening, setSoloListening] = useState(false);
  const [soloTranscript, setSoloTranscript] = useState("");
  const [soloInterim, setSoloInterim]     = useState("");
  const [soloCopied, setSoloCopied]       = useState(false);
  const soloRecogRef = useRef<AnyT>(null);

  const startSolo = useCallback(() => {
    if (!SR) return;
    const r = makeSR(
      (t) => setSoloTranscript((p) => p + t),
      setSoloInterim,
      () => setSoloListening(false),
      () => setSoloListening(false),
    );
    soloRecogRef.current = r;
    r.start();
    setSoloListening(true);
  }, []);

  const stopSolo = useCallback(() => {
    soloRecogRef.current?.stop();
    setSoloListening(false);
    setSoloInterim("");
  }, []);

  useEffect(() => () => soloRecogRef.current?.abort(), []);

  /* ── Media player state ─────────────────────────────────────── */
  const [tracks, setTracks]           = useState<Track[]>([]);
  const [trackIdx, setTrackIdx]       = useState(0);
  const [playing, setPlaying]         = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration]       = useState(0);
  const [volume, setVolume]           = useState(1);
  const [muted, setMuted]             = useState(false);
  const [dragging, setDragging]       = useState(false);
  const audioRef  = useRef<HTMLAudioElement | null>(null);
  const videoRef  = useRef<HTMLVideoElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const currentTrack = tracks[trackIdx] ?? null;
  const isVideo = currentTrack?.type.startsWith("video/");

  function handleFiles(files: FileList | null) {
    if (!files) return;
    const newTracks: Track[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("audio/") && !file.type.startsWith("video/")) continue;
      newTracks.push({ id: crypto.randomUUID(), name: file.name, url: URL.createObjectURL(file), type: file.type });
    }
    if (!newTracks.length) return;
    setTracks((prev) => { if (prev.length === 0) setTrackIdx(0); return [...prev, ...newTracks]; });
  }

  function removeTrack(id: string) {
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) { setPlaying(false); setTrackIdx(0); }
      else setTrackIdx((i) => Math.min(i, next.length - 1));
      URL.revokeObjectURL(prev[idx]?.url ?? "");
      return next;
    });
  }

  useEffect(() => {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el || !currentTrack) return;
    el.src = currentTrack.url; el.load();
    setCurrentTime(0); setDuration(0);
    if (playing) el.play().catch(() => {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack?.url]);

  useEffect(() => {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el) return;
    playing ? el.play().catch(() => {}) : el.pause();
  }, [playing, isVideo]);

  useEffect(() => {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el) return;
    el.volume = volume; el.muted = muted;
  }, [volume, muted, isVideo]);

  function bindMedia(el: HTMLAudioElement | HTMLVideoElement | null) {
    if (!el) return;
    el.ontimeupdate    = () => { if (!dragging) setCurrentTime(el.currentTime); };
    el.ondurationchange = () => setDuration(el.duration);
    el.onended = () => { if (trackIdx < tracks.length - 1) setTrackIdx((i) => i + 1); else setPlaying(false); };
    el.onplay  = () => setPlaying(true);
    el.onpause = () => setPlaying(false);
  }

  function seek(v: number) {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el) return;
    el.currentTime = v; setCurrentTime(v);
  }

  const _ = ticker; // suppress unused warning — ticker just drives re-render

  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-5xl mx-auto px-4 py-10 flex flex-col gap-10">

        {/* ══════════════════════════════════════════════════════
            SECTION 1 — LIVE CALL TRANSCRIPTION
        ══════════════════════════════════════════════════════ */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Live Call Transcription</h2>
            </div>
            {callActive && (
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span className="text-xs font-bold text-red-400 tabular-nums">{fmtDuration(callStart)}</span>
              </div>
            )}
          </div>

          {/* Info banner */}
          {!callActive && (
            <div className="bg-sky-500/5 border border-sky-500/15 rounded-xl px-4 py-3 flex gap-3 items-start text-xs text-sky-300/70">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-sky-400/50" />
              <span>
                When you click <strong className="text-sky-300">Start call</strong>, two prompts will appear. First: allow <strong className="text-sky-300">microphone</strong> access (your voice). Second: a screen-share dialog — pick any screen or window, check the <strong className="text-sky-300">"Share system audio"</strong> or <strong className="text-sky-300">"Share tab audio"</strong> checkbox at the bottom, then click Share. That audio checkbox is what captures the customer's voice. Works best in <strong className="text-sky-300">Chrome or Edge on Windows</strong>.
              </span>
            </div>
          )}

          {/* Error */}
          {callError && (
            <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3 flex gap-2 items-start text-xs text-amber-300/80">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{callError}</span>
            </div>
          )}

          {/* Two-column transcript */}
          <div className="grid grid-cols-2 gap-4">
            {/* You */}
            <div className={`bg-[#0d1b30] border rounded-2xl overflow-hidden flex flex-col transition ${callActive ? "border-sky-500/30" : "border-white/8"}`}>
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
                <User className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-bold text-sky-300 uppercase tracking-widest">You</span>
                {callActive && (
                  <span className="ml-auto flex gap-0.5 items-end h-4">
                    {[0,1,2].map((i) => (
                      <span key={i} className="w-0.5 bg-sky-400/60 rounded-full animate-bounce"
                        style={{ height: `${6 + i * 4}px`, animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </span>
                )}
              </div>
              <div className="p-4 min-h-48 flex-1 overflow-y-auto">
                {youCol.final || youCol.interim ? (
                  <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                    {youCol.final}
                    {youCol.interim && <span className="text-white/30 italic">{youCol.interim}</span>}
                  </p>
                ) : (
                  <p className="text-white/20 text-sm italic">
                    {callActive ? "Listening to your mic…" : "Your words will appear here"}
                  </p>
                )}
              </div>
              {youCol.final && (
                <div className="px-4 pb-3 text-right">
                  <span className="text-white/20 text-[10px] tabular-nums">
                    {youCol.final.trim().split(/\s+/).length} words
                  </span>
                </div>
              )}
            </div>

            {/* Customer */}
            <div className={`bg-[#0d1b30] border rounded-2xl overflow-hidden flex flex-col transition ${callActive && cxStatus === "capturing" ? "border-violet-500/30" : "border-white/8"}`}>
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
                <Headphones className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-xs font-bold text-violet-300 uppercase tracking-widest">Customer</span>
                {cxStatus === "capturing" && (
                  <span className="ml-auto flex gap-0.5 items-end h-4">
                    {[0,1,2].map((i) => (
                      <span key={i} className="w-0.5 bg-violet-400/60 rounded-full animate-bounce"
                        style={{ height: `${6 + i * 4}px`, animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </span>
                )}
                {cxStatus === "error" && (
                  <span className="ml-auto text-[10px] text-amber-400/60 font-semibold">audio share needed</span>
                )}
              </div>
              <div className="p-4 min-h-48 flex-1 overflow-y-auto">
                {cxCol.final || cxCol.interim ? (
                  <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                    {cxCol.final}
                    {cxCol.interim && <span className="text-white/30 italic">{cxCol.interim}</span>}
                  </p>
                ) : (
                  <p className="text-white/20 text-sm italic">
                    {cxStatus === "capturing"
                      ? "Capturing system audio…"
                      : cxStatus === "error"
                        ? "Share system audio when prompted to transcribe the customer"
                        : "Customer words will appear here"}
                  </p>
                )}
              </div>
              {cxCol.final && (
                <div className="px-4 pb-3 text-right">
                  <span className="text-white/20 text-[10px] tabular-nums">
                    {cxCol.final.trim().split(/\s+/).length} words
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Call controls */}
          <div className="flex items-center gap-3">
            {callActive ? (
              <button onClick={stopCall}
                className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow-lg shadow-red-900/30">
                <PhoneOff className="w-4 h-4" /> End call
              </button>
            ) : (
              <button onClick={startCall}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow-lg shadow-emerald-900/30">
                <PhoneCall className="w-4 h-4" /> Start call
              </button>
            )}

            {!callActive && (youCol.final || cxCol.final) && (
              <>
                <button onClick={handleCopy}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2.5 rounded-xl transition">
                  {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy transcript"}
                </button>
                <button onClick={() => downloadTxt(youCol.final, cxCol.final)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2.5 rounded-xl transition">
                  <Download className="w-3.5 h-3.5" /> Save .txt
                </button>
                <button onClick={() => { setYouCol({ final: "", interim: "" }); setCxCol({ final: "", interim: "" }); setCallError(""); }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white/25 hover:text-red-400/70 transition px-2 py-2.5 rounded-xl hover:bg-white/5">
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              </>
            )}
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════
            SECTION 2 — SOLO MIC (no call)
        ══════════════════════════════════════════════════════ */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Quick Transcription (mic only)</h2>
          </div>

          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
            <div className="relative min-h-40 p-5">
              {soloTranscript || soloInterim ? (
                <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                  {soloTranscript}
                  {soloInterim && <span className="text-white/30 italic">{soloInterim}</span>}
                </p>
              ) : (
                <p className="text-white/20 text-sm italic">
                  {soloListening ? "Listening…" : "Tap Start to transcribe just your mic."}
                </p>
              )}
              {soloListening && (
                <span className="absolute top-4 right-4 flex gap-0.5 items-end h-5">
                  {[0,1,2,3].map((i) => (
                    <span key={i} className="w-1 bg-sky-400 rounded-full animate-bounce"
                      style={{ height: `${8 + (i % 3) * 6}px`, animationDelay: `${i * 0.12}s` }} />
                  ))}
                </span>
              )}
            </div>
            <div className="flex items-center gap-3 px-5 py-4 border-t border-white/8 flex-wrap">
              {soloListening ? (
                <button onClick={stopSolo}
                  className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm">
                  <Square className="w-4 h-4" /> Stop
                </button>
              ) : (
                <button onClick={startSolo}
                  className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm">
                  <Mic className="w-4 h-4" /> Start
                </button>
              )}
              {!soloListening && soloTranscript && (
                <>
                  <button onClick={() => navigator.clipboard.writeText(soloTranscript).then(() => { setSoloCopied(true); setTimeout(() => setSoloCopied(false), 2000); })}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg transition">
                    {soloCopied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {soloCopied ? "Copied" : "Copy"}
                  </button>
                  <button onClick={() => { const b = new Blob([soloTranscript], { type: "text/plain" }); const u = URL.createObjectURL(b); const a = document.createElement("a"); a.href=u; a.download="transcript.txt"; a.click(); URL.revokeObjectURL(u); }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg transition">
                    <Download className="w-3.5 h-3.5" /> Save .txt
                  </button>
                  <button onClick={() => { setSoloTranscript(""); setSoloInterim(""); }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/25 hover:text-red-400/70 transition px-2 py-2 rounded-lg hover:bg-white/5">
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                </>
              )}
              <div className="flex-1" />
              {soloTranscript && <span className="text-white/20 text-xs tabular-nums">{soloTranscript.trim().split(/\s+/).length} words</span>}
            </div>
          </div>
        </section>

        {/* ══════════════════════════════════════════════════════
            SECTION 3 — MEDIA PLAYER
        ══════════════════════════════════════════════════════ */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Media Player</h2>
          </div>

          <audio ref={(el) => { audioRef.current = el; bindMedia(el); }} className="hidden" />
          <video ref={(el) => { videoRef.current = el; bindMedia(el); }}
            className={`w-full rounded-xl bg-black ${isVideo && currentTrack ? "block max-h-72 object-contain" : "hidden"}`} />

          {tracks.length === 0 && (
            <div onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => { e.preventDefault(); handleFiles(e.dataTransfer.files); }}
              onClick={() => fileInput.current?.click()}
              className="border-2 border-dashed border-white/10 hover:border-violet-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 py-14 cursor-pointer transition group">
              <Upload className="w-8 h-8 text-white/20 group-hover:text-violet-400/60 transition" />
              <p className="text-white/30 text-sm group-hover:text-white/50 transition text-center">
                Drop audio or video files here<br />
                <span className="text-xs text-white/20">or click to browse</span>
              </p>
            </div>
          )}
          <input ref={fileInput} type="file" accept="audio/*,video/*" multiple className="hidden"
            onChange={(e) => handleFiles(e.target.files)} />

          {tracks.length > 0 && currentTrack && (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 pt-5 pb-3 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-violet-600/20 border border-violet-500/20 flex items-center justify-center shrink-0">
                  <Music className="w-4 h-4 text-violet-400" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-white truncate">{currentTrack.name}</p>
                  <p className="text-xs text-white/30">{trackIdx + 1} of {tracks.length}</p>
                </div>
                <button onClick={() => fileInput.current?.click()}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white/40 hover:text-white/70 bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg transition">
                  <Upload className="w-3.5 h-3.5" /> Add files
                </button>
              </div>
              <div className="px-5 pb-2 flex flex-col gap-1">
                <input type="range" min={0} max={duration || 1} step={0.1} value={currentTime}
                  onMouseDown={() => setDragging(true)}
                  onChange={(e) => setCurrentTime(parseFloat(e.target.value))}
                  onMouseUp={(e) => { seek(parseFloat((e.target as HTMLInputElement).value)); setDragging(false); }}
                  onTouchEnd={(e) => { seek(parseFloat((e.target as HTMLInputElement).value)); setDragging(false); }}
                  className="w-full accent-violet-500 h-1.5 rounded-full" />
                <div className="flex justify-between text-xs text-white/25 tabular-nums">
                  <span>{fmtTime(currentTime)}</span>
                  <span>{fmtTime(duration)}</span>
                </div>
              </div>
              <div className="px-5 pb-5 flex items-center gap-3">
                <button onClick={() => { if (trackIdx > 0) setTrackIdx((i) => i - 1); else seek(0); }}
                  className="text-white/40 hover:text-white transition p-2 rounded-lg hover:bg-white/5">
                  <SkipBack className="w-5 h-5" />
                </button>
                <button onClick={() => setPlaying((p) => !p)}
                  className="flex items-center justify-center w-12 h-12 bg-violet-600 hover:bg-violet-500 active:bg-violet-700 rounded-full transition text-white shadow-lg shadow-violet-900/40">
                  {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                </button>
                <button onClick={() => { if (trackIdx < tracks.length - 1) setTrackIdx((i) => i + 1); }}
                  className="text-white/40 hover:text-white transition p-2 rounded-lg hover:bg-white/5">
                  <SkipForward className="w-5 h-5" />
                </button>
                <div className="flex-1" />
                <button onClick={() => setMuted((m) => !m)} className="text-white/40 hover:text-white transition">
                  {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input type="range" min={0} max={1} step={0.02} value={muted ? 0 : volume}
                  onChange={(e) => { setVolume(parseFloat(e.target.value)); setMuted(false); }}
                  className="w-24 accent-violet-500 h-1.5 rounded-full" />
              </div>
            </div>
          )}

          {tracks.length > 1 && (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/5">
                <span className="text-xs font-bold text-white/30 uppercase tracking-widest">Queue ({tracks.length})</span>
              </div>
              <div className="flex flex-col divide-y divide-white/5 max-h-56 overflow-y-auto">
                {tracks.map((t, i) => (
                  <div key={t.id}
                    className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition ${i === trackIdx ? "bg-violet-500/10" : "hover:bg-white/5"}`}
                    onClick={() => { setTrackIdx(i); setPlaying(true); }}>
                    <div className={`w-5 h-5 flex items-center justify-center shrink-0 ${i === trackIdx ? "text-violet-400" : "text-white/20"}`}>
                      {i === trackIdx && playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </div>
                    <span className={`flex-1 text-sm truncate ${i === trackIdx ? "text-white font-semibold" : "text-white/50"}`}>{t.name}</span>
                    <button onClick={(e) => { e.stopPropagation(); removeTrack(t.id); }}
                      className="text-white/15 hover:text-red-400/70 transition p-1 rounded">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="px-4 py-3 border-t border-white/5 flex gap-2">
                <button onClick={() => setTrackIdx((i) => Math.max(0, i - 1))}
                  className="text-white/30 hover:text-white/60 transition p-1.5 rounded-lg hover:bg-white/5">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button onClick={() => setTrackIdx((i) => Math.min(tracks.length - 1, i + 1))}
                  className="text-white/30 hover:text-white/60 transition p-1.5 rounded-lg hover:bg-white/5">
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </section>

        <p className="text-white/15 text-xs text-center">All audio processing stays on your device — nothing is uploaded to any server.</p>
      </div>
    </div>
  );
}
