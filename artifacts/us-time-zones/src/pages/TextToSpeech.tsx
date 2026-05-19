import { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic, Square, Copy, Check, Trash2, Download,
  Music, Play, Pause, Volume2, VolumeX, SkipBack, SkipForward,
  Upload, ChevronLeft, ChevronRight, PhoneCall, PhoneOff, User, Headphones,
  AlertCircle, Loader2, Monitor, ChevronDown,
} from "lucide-react";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyT = any;

/* ─── Helpers ─────────────────────────────────────────────────── */
function fmtTime(s: number) {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60 | 0).toString().padStart(2, "0")}`;
}
function fmtElapsed(start: number | null) {
  if (!start) return "0:00";
  const s = Math.floor((Date.now() - start) / 1000);
  const m = Math.floor(s / 60);
  return `${m}:${(s % 60).toString().padStart(2, "0")}`;
}
function downloadTxt(you: string, cx: string) {
  const txt = `YOU:\n${you.trim()}\n\nCUSTOMER:\n${cx.trim()}`;
  const url = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
  Object.assign(document.createElement("a"), { href: url, download: "call-transcript.txt" }).click();
  URL.revokeObjectURL(url);
}
async function blobToFloat32(blob: Blob): Promise<Float32Array | null> {
  try {
    const buf = await blob.arrayBuffer();
    const ctx = new AudioContext({ sampleRate: 16000 });
    const ab  = await ctx.decodeAudioData(buf);
    const f32 = new Float32Array(ab.length);
    ab.copyFromChannel(f32, 0);
    ctx.close();
    return f32;
  } catch { return null; }
}

const SR: AnyT = typeof window !== "undefined"
  ? ((window as AnyT).SpeechRecognition || (window as AnyT).webkitSpeechRecognition || null)
  : null;

const DISPLAY_SOURCE = "__display__";

interface Track { id: string; name: string; url: string; type: string; }

export default function SpeechTools() {
  /* ── Whisper worker ─────────────────────────────────────────── */
  const whisperWorker = useRef<Worker | null>(null);
  const [modelStatus, setModelStatus]       = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [modelProgress, setModelProgress]   = useState(0);
  const [modelLoadError, setModelLoadError] = useState("");

  /* ── Customer audio source selection ────────────────────────── */
  const [audioDevices, setAudioDevices]   = useState<MediaDeviceInfo[]>([]);
  const [cxSourceId, setCxSourceId]       = useState<string>(DISPLAY_SOURCE);
  const [sourcesLoaded, setSourcesLoaded] = useState(false);

  /* ── Live call ──────────────────────────────────────────────── */
  const [callActive, setCallActive]   = useState(false);
  const callActiveRef                 = useRef(false);
  const [callStart, setCallStart]     = useState<number | null>(null);
  const [youFinal, setYouFinal]       = useState("");
  const [youInterim, setYouInterim]   = useState("");
  const youRecogRef                   = useRef<AnyT>(null);
  const [cxFinal, setCxFinal]         = useState("");
  const [cxPartial, setCxPartial]     = useState("");
  const [callError, setCallError]     = useState("");
  const [cxActive, setCxActive]       = useState(false);
  const [copied, setCopied]           = useState(false);
  const [ticker, setTicker]           = useState(0);

  const cxStreamRef   = useRef<MediaStream | null>(null);
  const displayStream = useRef<MediaStream | null>(null);
  const resampleCtx   = useRef<AudioContext | null>(null);
  const cxMrRef       = useRef<MediaRecorder | null>(null);
  const cxTimer       = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* ── Enumerate audio input devices ─────────────────────────── */
  const enumerateDevices = useCallback(async () => {
    try {
      // Request mic permission so browser reveals device labels
      const tmp = await navigator.mediaDevices.getUserMedia({ audio: true });
      tmp.getTracks().forEach(t => t.stop());
    } catch { /* ignore, labels will just be empty */ }
    const all = await navigator.mediaDevices.enumerateDevices();
    setAudioDevices(all.filter(d => d.kind === "audioinput"));
    setSourcesLoaded(true);
  }, []);

  useEffect(() => { enumerateDevices(); }, [enumerateDevices]);

  /* ── Ticker ─────────────────────────────────────────────────── */
  useEffect(() => {
    if (!callActive) return;
    const id = setInterval(() => setTicker(n => n + 1), 1000);
    return () => clearInterval(id);
  }, [callActive]);
  void ticker;

  /* ── Whisper worker load ─────────────────────────────────────── */
  useEffect(() => {
    const w = new Worker(new URL("../workers/whisper.worker.ts", import.meta.url), { type: "module" });
    whisperWorker.current = w;
    w.onmessage = (e: MessageEvent) => {
      const { type, value, text, error } = e.data as { type: string; value?: number; text?: string; error?: string; };
      if (type === "progress") { setModelStatus("loading"); setModelProgress(value ?? 0); }
      else if (type === "ready") { setModelStatus("ready"); setModelProgress(100); }
      else if (type === "partial" && text?.trim()) setCxPartial(text.trim());
      else if (type === "result") { setCxPartial(""); if (text?.trim()) setCxFinal(p => p + text.trim() + " "); }
      else if (type === "error" && !error?.includes("transcribe")) { setModelStatus("error"); setModelLoadError(error ?? "Unknown error"); }
    };
    setModelStatus("loading");
    w.postMessage({ type: "load" });
    return () => { w.terminate(); };
  }, []);

  /* ── CX recording cycle (5-second chunks → Whisper) ─────────── */
  const startCxCycle = useCallback((stream: MediaStream) => {
    if (!callActiveRef.current) return;
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "audio/webm";
    const mr = new MediaRecorder(stream, { mimeType });
    cxMrRef.current = mr;
    const chunks: Blob[] = [];
    mr.ondataavailable = (ev) => { if (ev.data.size > 0) chunks.push(ev.data); };
    mr.onstop = () => {
      if (callActiveRef.current) startCxCycle(stream);
      if (chunks.length > 0) {
        const blob = new Blob(chunks, { type: mimeType });
        blobToFloat32(blob).then(f32 => {
          if (f32 && whisperWorker.current && callActiveRef.current) {
            const copy = new Float32Array(f32);
            whisperWorker.current.postMessage({ type: "transcribe", audio: copy, id: Date.now(), channel: "cx" }, [copy.buffer]);
          }
        });
      }
    };
    mr.start();
    cxTimer.current = setTimeout(() => { if (mr.state === "recording") mr.stop(); }, 5000);
  }, []);

  /* ── Stop everything ────────────────────────────────────────── */
  const stopAll = useCallback(() => {
    callActiveRef.current = false;
    if (cxTimer.current) clearTimeout(cxTimer.current);
    youRecogRef.current?.stop(); youRecogRef.current = null;
    if (cxMrRef.current?.state === "recording") cxMrRef.current.stop(); cxMrRef.current = null;
    resampleCtx.current?.close(); resampleCtx.current = null;
    cxStreamRef.current?.getTracks().forEach(t => t.stop()); cxStreamRef.current = null;
    displayStream.current?.getTracks().forEach(t => t.stop()); displayStream.current = null;
    setCallActive(false); setCxActive(false); setCxPartial(""); setYouInterim("");
  }, []);
  useEffect(() => () => stopAll(), [stopAll]);

  /* ── SpeechRecognition for You column ───────────────────────── */
  function startYouSR() {
    if (!SR) return;
    const r = new SR();
    r.continuous = true; r.interimResults = true; r.lang = "en-US";
    r.onresult = (e: AnyT) => {
      let fin = "", int = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + " "; else int = t;
      }
      if (fin) setYouFinal(p => p + fin);
      setYouInterim(int);
    };
    r.onerror = (e: AnyT) => { if (e.error !== "aborted" && e.error !== "no-speech" && callActiveRef.current) { try { r.start(); } catch { /* */ } } };
    r.onend = () => { if (callActiveRef.current) { try { r.start(); } catch { /* */ } } };
    youRecogRef.current = r;
    try { r.start(); } catch { /* */ }
  }

  /* ── Helper: start customer audio from a MediaStream ────────── */
  function startCxFromStream(rawStream: MediaStream) {
    const ctx = new AudioContext({ sampleRate: 16000 });
    const src = ctx.createMediaStreamSource(rawStream);
    const dst = ctx.createMediaStreamDestination();
    src.connect(dst);
    resampleCtx.current = ctx;
    setCxActive(true);
    startCxCycle(dst.stream);
    rawStream.getAudioTracks()[0]?.addEventListener("ended", () => { setCxActive(false); ctx.close(); });
  }

  /* ── Start call ─────────────────────────────────────────────── */
  async function startCall() {
    if (modelStatus !== "ready") { setCallError("Speech model is still loading — wait a moment."); return; }
    setCallError("");
    setYouFinal(""); setYouInterim(""); setCxFinal(""); setCxPartial("");
    setCallStart(Date.now());
    callActiveRef.current = true;
    setCallActive(true);

    /* 1 — Mic → SpeechRecognition */
    startYouSR();

    /* 2 — Customer audio source */
    if (cxSourceId === DISPLAY_SOURCE) {
      /* Screen / system audio via getDisplayMedia */
      try {
        const ds = await (navigator.mediaDevices as AnyT).getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false } });
        ds.getVideoTracks().forEach((t: MediaStreamTrack) => t.stop());
        displayStream.current = ds;
        const at = ds.getAudioTracks();
        if (!at.length) {
          setCallError("No system audio shared. Check 'Share system audio' in the share dialog next time.");
        } else {
          startCxFromStream(new MediaStream(at));
        }
      } catch {
        setCallError("Screen share cancelled. Pick a device or try again and tick 'Share system audio'.");
      }
    } else {
      /* Direct audio input device selected by user */
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: cxSourceId }, echoCancellation: false, noiseSuppression: false } });
        cxStreamRef.current = stream;
        startCxFromStream(stream);
      } catch {
        setCallError("Could not access the selected audio device — it may be in use or disconnected.");
      }
    }
  }

  function handleCopy() {
    navigator.clipboard.writeText(`YOU:\n${youFinal.trim()}\n\nCUSTOMER:\n${cxFinal.trim()}`)
      .then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  }

  /* ── Source label helper ────────────────────────────────────── */
  function sourceLabel(id: string) {
    if (id === DISPLAY_SOURCE) return "Screen / system audio";
    const d = audioDevices.find(x => x.deviceId === id);
    return d?.label || "Unknown device";
  }

  /* ── Solo SpeechRecognition ─────────────────────────────────── */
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
    r.onerror = (e: AnyT) => { if (e.error !== "aborted" && e.error !== "no-speech") setSoloOn(false); };
    r.onend = () => setSoloOn(false);
    soloRef.current = r; r.start(); setSoloOn(true);
  }, []);
  const stopSolo = useCallback(() => { soloRef.current?.stop(); setSoloOn(false); setSoloInterim(""); }, []);
  useEffect(() => () => soloRef.current?.abort?.(), []);

  /* ── Media player ──────────────────────────────────────────── */
  const [tracks, setTracks]     = useState<Track[]>([]);
  const [trackIdx, setTrackIdx] = useState(0);
  const [playing, setPlaying]   = useState(false);
  const [curTime, setCurTime]   = useState(0);
  const [dur, setDur]           = useState(0);
  const [vol, setVol]           = useState(1);
  const [muted, setMuted]       = useState(false);
  const [drag, setDrag]         = useState(false);
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const videoEl = useRef<HTMLVideoElement | null>(null);
  const fileIn  = useRef<HTMLInputElement>(null);
  const ct = tracks[trackIdx] ?? null;
  const isVid = ct?.type.startsWith("video/");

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

  /* ── Model badge ────────────────────────────────────────────── */
  const modelBadge = () => {
    if (modelStatus === "ready") return (
      <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-400/70 bg-emerald-500/10 px-2 py-0.5 rounded-full">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" /> AI model ready
      </span>
    );
    if (modelStatus === "loading") return (
      <span className="flex items-center gap-1.5 text-[10px] font-bold text-amber-400/70 bg-amber-500/10 px-2 py-0.5 rounded-full">
        <Loader2 className="w-3 h-3 animate-spin" /> Loading {modelProgress}%
      </span>
    );
    if (modelStatus === "error") return <span className="text-[10px] font-bold text-red-400/70">Model failed</span>;
    return null;
  };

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
              {modelBadge()}
              {callActive && (
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-bold text-red-400 tabular-nums">{fmtElapsed(callStart)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Model progress */}
          {modelStatus === "loading" && (
            <div className="bg-amber-500/5 border border-amber-500/15 rounded-xl px-4 py-3 flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-amber-300/70 flex items-center gap-1.5"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Downloading AI model (one-time ~140 MB) — cached after first load</span>
                <span className="text-amber-400 font-bold tabular-nums">{modelProgress}%</span>
              </div>
              <div className="h-1 bg-white/5 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full transition-all duration-300" style={{ width: `${modelProgress}%` }} />
              </div>
            </div>
          )}
          {modelStatus === "error" && (
            <div className="bg-red-500/8 border border-red-500/20 rounded-xl px-4 py-3 text-xs text-red-300/80">
              {modelLoadError || "Failed to load speech model. Check your connection and reload."}
            </div>
          )}
          {callError && (
            <div className="bg-amber-500/8 border border-amber-500/20 rounded-xl px-4 py-3 flex gap-2 items-start text-xs text-amber-300/80">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /><span>{callError}</span>
            </div>
          )}

          {/* Two columns */}
          <div className="grid grid-cols-2 gap-4">

            {/* You — SpeechRecognition */}
            <div className={`bg-[#0d1b30] border rounded-2xl overflow-hidden flex flex-col transition ${callActive ? "border-sky-500/30" : "border-white/8"}`}>
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
                <User className="w-3.5 h-3.5 text-sky-400" />
                <span className="text-xs font-bold text-sky-300 uppercase tracking-widest">You</span>
                <span className="text-[10px] text-white/20 ml-1">mic · instant</span>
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
                  <p className="text-white/20 text-sm italic">{callActive ? "Listening to your mic…" : "Your words will appear here"}</p>
                )}
              </div>
              {youFinal && <div className="px-4 pb-3 text-right"><span className="text-white/20 text-[10px] tabular-nums">{youFinal.trim().split(/\s+/).filter(Boolean).length} words</span></div>}
            </div>

            {/* Customer — device picker + Whisper */}
            <div className={`bg-[#0d1b30] border rounded-2xl overflow-hidden flex flex-col transition ${cxActive ? "border-violet-500/30" : "border-white/8"}`}>
              <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8">
                <Headphones className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-xs font-bold text-violet-300 uppercase tracking-widest">Customer</span>
                {cxActive && (
                  <span className="ml-auto flex gap-0.5 items-end h-4">
                    {[0,1,2].map(i => <span key={i} className="w-0.5 bg-violet-400/70 rounded-full animate-bounce" style={{ height:`${6+i*4}px`, animationDelay:`${i*0.15}s` }} />)}
                  </span>
                )}
                {callActive && !cxActive && <span className="ml-auto text-[10px] text-amber-400/60">no audio</span>}
              </div>

              {/* Source selector (only when not in a call) */}
              {!callActive && (
                <div className="px-4 py-3 border-b border-white/5 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-white/40 uppercase tracking-widest">Audio source</span>
                    <button onClick={enumerateDevices} className="text-[10px] text-white/25 hover:text-white/50 transition">↺ Refresh</button>
                  </div>

                  {/* Screen / system audio option */}
                  <label className={`flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition ${cxSourceId === DISPLAY_SOURCE ? "bg-violet-500/15 border border-violet-500/30" : "hover:bg-white/5 border border-transparent"}`}>
                    <input type="radio" name="cxSource" value={DISPLAY_SOURCE} checked={cxSourceId === DISPLAY_SOURCE}
                      onChange={() => setCxSourceId(DISPLAY_SOURCE)} className="accent-violet-400" />
                    <Monitor className="w-3.5 h-3.5 text-violet-400/70 shrink-0" />
                    <div className="flex flex-col min-w-0">
                      <span className="text-xs font-semibold text-white/70 truncate">Screen / system audio</span>
                      <span className="text-[10px] text-white/30">Chrome share dialog · picks up all PC audio</span>
                    </div>
                  </label>

                  {/* Audio input devices */}
                  {!sourcesLoaded ? (
                    <div className="text-[11px] text-white/25 px-3 flex items-center gap-1.5"><Loader2 className="w-3 h-3 animate-spin" /> Scanning devices…</div>
                  ) : audioDevices.length === 0 ? (
                    <div className="text-[11px] text-white/25 px-3">No audio input devices found</div>
                  ) : (
                    <div className="flex flex-col gap-1 max-h-36 overflow-y-auto pr-1">
                      {audioDevices.map(d => (
                        <label key={d.deviceId} className={`flex items-center gap-2.5 px-3 py-2 rounded-lg cursor-pointer transition ${cxSourceId === d.deviceId ? "bg-violet-500/15 border border-violet-500/30" : "hover:bg-white/5 border border-transparent"}`}>
                          <input type="radio" name="cxSource" value={d.deviceId} checked={cxSourceId === d.deviceId}
                            onChange={() => setCxSourceId(d.deviceId)} className="accent-violet-400" />
                          <Mic className="w-3.5 h-3.5 text-white/30 shrink-0" />
                          <div className="flex flex-col min-w-0">
                            <span className="text-xs font-semibold text-white/70 truncate">
                              {d.label || `Microphone ${audioDevices.indexOf(d) + 1}`}
                            </span>
                            {/stereo|mix|loopback|what u hear|output|monitor/i.test(d.label) && (
                              <span className="text-[10px] text-emerald-400/70">✓ Likely captures headset output</span>
                            )}
                          </div>
                        </label>
                      ))}
                    </div>
                  )}

                  {cxSourceId !== DISPLAY_SOURCE && (
                    <p className="text-[10px] text-white/25 px-1">
                      Picks up whatever plays through this device. If you don't see your headset's output, enable
                      {" "}<strong className="text-white/40">Stereo Mix</strong> in Windows Sound → Recording settings.
                    </p>
                  )}
                </div>
              )}

              {/* Transcript area */}
              <div className="p-4 min-h-40 flex-1 overflow-y-auto">
                {cxFinal || cxPartial ? (
                  <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                    {cxFinal}{cxPartial && <span className="text-white/35 italic">{cxPartial}</span>}
                  </p>
                ) : (
                  <p className="text-white/20 text-sm italic">
                    {cxActive ? "Transcribing… (~5 s chunks)" : callActive ? "No audio source active" : "Customer words will appear here"}
                  </p>
                )}
              </div>

              {/* Selected source badge at bottom when in call */}
              {callActive && (
                <div className="px-4 pb-3 flex items-center gap-1 text-[10px] text-white/20">
                  {cxSourceId === DISPLAY_SOURCE ? <Monitor className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
                  <span className="truncate">{sourceLabel(cxSourceId)}</span>
                  {(cxFinal || cxPartial) && <span className="ml-auto tabular-nums">{(cxFinal+" "+cxPartial).trim().split(/\s+/).filter(Boolean).length} words</span>}
                </div>
              )}
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3 flex-wrap">
            {callActive ? (
              <button onClick={stopAll} className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow-lg shadow-red-900/30">
                <PhoneOff className="w-4 h-4" /> End call
              </button>
            ) : (
              <button onClick={startCall} disabled={modelStatus !== "ready"}
                className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-bold px-6 py-3 rounded-xl transition text-sm shadow-lg shadow-emerald-900/30">
                {modelStatus === "loading" ? <><Loader2 className="w-4 h-4 animate-spin" /> Loading model…</> : <><PhoneCall className="w-4 h-4" /> Start call</>}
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
                <button onClick={() => { setYouFinal(""); setYouInterim(""); setCxFinal(""); setCxPartial(""); setCallError(""); }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-white/25 hover:text-red-400/70 transition px-2 py-2.5 rounded-xl hover:bg-white/5">
                  <Trash2 className="w-3.5 h-3.5" /> Clear
                </button>
              </>
            )}
          </div>
        </section>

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
                  <button onClick={() => { navigator.clipboard.writeText(soloText).then(() => { setSoloCopied(true); setTimeout(() => setSoloCopied(false), 2000); }); }}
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

        <p className="text-white/15 text-xs text-center">All audio processing stays on your device — nothing is uploaded to any server.</p>
      </div>
    </div>
  );
}
