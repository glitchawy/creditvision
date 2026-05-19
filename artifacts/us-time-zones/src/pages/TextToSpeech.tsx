import { useState, useEffect, useRef, useCallback } from "react";
import {
  Mic, MicOff, Square, Copy, Check, Trash2, Download,
  Music, Play, Pause, Volume2, VolumeX, SkipBack, SkipForward,
  Upload, ChevronLeft, ChevronRight,
} from "lucide-react";

/* ─── Speech Recognition types ──────────────────────────────── */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnySR = any;
const SR: AnySR = typeof window !== "undefined"
  ? ((window as AnySR).SpeechRecognition || (window as AnySR).webkitSpeechRecognition || null)
  : null;

/* ─── Helpers ────────────────────────────────────────────────── */
function fmtTime(s: number) {
  if (!isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

function downloadTxt(text: string) {
  const blob = new Blob([text], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "transcript.txt"; a.click();
  URL.revokeObjectURL(url);
}

/* ─── Media track ────────────────────────────────────────────── */
interface Track { id: string; name: string; url: string; type: string; }

/* ─── Main page ──────────────────────────────────────────────── */
export default function SpeechTools() {
  /* ── Speech-to-text state ──────────────────────────────────── */
  const [listening, setListening]       = useState(false);
  const [transcript, setTranscript]     = useState("");
  const [interim, setInterim]           = useState("");
  const [copied, setCopied]             = useState(false);
  const [srError, setSrError]           = useState("");
  const recogRef = useRef<AnySR>(null);

  /* ── Media player state ────────────────────────────────────── */
  const [tracks, setTracks]             = useState<Track[]>([]);
  const [trackIdx, setTrackIdx]         = useState(0);
  const [playing, setPlaying]           = useState(false);
  const [currentTime, setCurrentTime]   = useState(0);
  const [duration, setDuration]         = useState(0);
  const [volume, setVolume]             = useState(1);
  const [muted, setMuted]               = useState(false);
  const [dragging, setDragging]         = useState(false);
  const audioRef  = useRef<HTMLAudioElement | null>(null);
  const videoRef  = useRef<HTMLVideoElement | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const currentTrack = tracks[trackIdx] ?? null;
  const isVideo = currentTrack?.type.startsWith("video/");

  /* ── Speech recognition setup ──────────────────────────────── */
  const startListening = useCallback(() => {
    if (!SR) { setSrError("Your browser doesn't support speech recognition. Try Chrome or Edge."); return; }
    setSrError("");
    const r = new SR();
    r.continuous      = true;
    r.interimResults  = true;
    r.lang            = "en-US";

    r.onresult = (e: AnySR) => {
      let fin = "", int = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) fin += t + " ";
        else int += t;
      }
      if (fin) setTranscript((p) => p + fin);
      setInterim(int);
    };
    r.onerror = (e: AnySR) => {
      if (e.error === "not-allowed") setSrError("Microphone access was denied. Please allow mic access and try again.");
      else if (e.error !== "aborted") setSrError(`Recognition error: ${e.error}`);
      setListening(false);
    };
    r.onend = () => { setListening(false); setInterim(""); };

    recogRef.current = r;
    r.start();
    setListening(true);
  }, []);

  const stopListening = useCallback(() => {
    recogRef.current?.stop();
    setListening(false);
    setInterim("");
  }, []);

  useEffect(() => () => recogRef.current?.abort(), []);

  function handleCopy() {
    const full = (transcript + interim).trim();
    if (!full) return;
    navigator.clipboard.writeText(full).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  /* ── File loading ──────────────────────────────────────────── */
  function handleFiles(files: FileList | null) {
    if (!files) return;
    const newTracks: Track[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("audio/") && !file.type.startsWith("video/")) continue;
      newTracks.push({ id: crypto.randomUUID(), name: file.name, url: URL.createObjectURL(file), type: file.type });
    }
    if (!newTracks.length) return;
    setTracks((prev) => {
      const next = [...prev, ...newTracks];
      if (prev.length === 0) setTrackIdx(0);
      return next;
    });
  }

  function removeTrack(id: string) {
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === id);
      const next = prev.filter((t) => t.id !== id);
      if (next.length === 0) { setPlaying(false); setTrackIdx(0); }
      else setTrackIdx(Math.min(trackIdx, next.length - 1));
      URL.revokeObjectURL(prev[idx]?.url ?? "");
      return next;
    });
  }

  /* ── Audio / video element sync ────────────────────────────── */
  const mediaEl = isVideo ? videoRef.current : audioRef.current;

  useEffect(() => {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el || !currentTrack) return;
    el.src = currentTrack.url;
    el.load();
    setCurrentTime(0);
    setDuration(0);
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
    el.volume = volume;
    el.muted  = muted;
  }, [volume, muted, isVideo]);

  function bindMedia(el: HTMLAudioElement | HTMLVideoElement | null) {
    if (!el) return;
    el.ontimeupdate = () => { if (!dragging) setCurrentTime(el.currentTime); };
    el.ondurationchange = () => setDuration(el.duration);
    el.onended = () => {
      if (trackIdx < tracks.length - 1) { setTrackIdx((i) => i + 1); }
      else setPlaying(false);
    };
    el.onplay  = () => setPlaying(true);
    el.onpause = () => setPlaying(false);
  }

  function seek(v: number) {
    const el = isVideo ? videoRef.current : audioRef.current;
    if (!el) return;
    el.currentTime = v;
    setCurrentTime(v);
  }

  const pct = duration > 0 ? currentTime / duration : 0;

  /* ── Drag & drop ──────────────────────────────────────────── */
  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    handleFiles(e.dataTransfer.files);
  }

  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-4xl mx-auto px-4 py-10 flex flex-col gap-8">

        {/* ── Section 1: Speech to Text ─────────────────────── */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Mic className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Speech to Text</h2>
          </div>

          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
            {/* Transcript area */}
            <div className="relative min-h-52 p-5">
              {transcript || interim ? (
                <p className="text-sm leading-relaxed text-white/80 whitespace-pre-wrap">
                  {transcript}
                  {interim && <span className="text-white/35 italic">{interim}</span>}
                </p>
              ) : (
                <p className="text-white/20 text-sm italic select-none">
                  {listening
                    ? "Listening… start speaking"
                    : "Press the mic button below and start speaking — your words will appear here."}
                </p>
              )}

              {/* Live pulse */}
              {listening && (
                <span className="absolute top-4 right-4 flex gap-0.5 items-end h-5">
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className="w-1 bg-sky-400 rounded-full animate-bounce"
                      style={{ height: `${8 + (i % 3) * 6}px`, animationDelay: `${i * 0.12}s` }} />
                  ))}
                </span>
              )}
            </div>

            {srError && (
              <div className="px-5 pb-3 text-xs text-red-400">{srError}</div>
            )}

            {/* Controls */}
            <div className="flex items-center gap-3 px-5 py-4 border-t border-white/8">
              {listening ? (
                <button onClick={stopListening}
                  className="flex items-center gap-2 bg-red-600 hover:bg-red-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm">
                  <Square className="w-4 h-4" /> Stop
                </button>
              ) : (
                <button onClick={startListening}
                  className="flex items-center gap-2 bg-sky-600 hover:bg-sky-500 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm">
                  <Mic className="w-4 h-4" /> Start recording
                </button>
              )}

              {!listening && transcript && (
                <>
                  <button onClick={handleCopy}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg transition">
                    {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                  <button onClick={() => downloadTxt(transcript + interim)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/50 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg transition">
                    <Download className="w-3.5 h-3.5" /> Save .txt
                  </button>
                  <button onClick={() => { setTranscript(""); setInterim(""); }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white/30 hover:text-red-400/80 transition px-2 py-2 rounded-lg hover:bg-white/5">
                    <Trash2 className="w-3.5 h-3.5" /> Clear
                  </button>
                </>
              )}

              <div className="flex-1" />
              {transcript && (
                <span className="text-white/20 text-xs tabular-nums">{(transcript + interim).trim().split(/\s+/).filter(Boolean).length} words</span>
              )}
            </div>
          </div>
        </section>

        {/* ── Section 2: Media Player ──────────────────────── */}
        <section className="flex flex-col gap-4">
          <div className="flex items-center gap-2">
            <Music className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-bold uppercase tracking-widest text-white/40">Media Player</h2>
          </div>

          {/* Hidden audio / video elements */}
          <audio ref={(el) => { audioRef.current = el; bindMedia(el); }} className="hidden" />
          <video ref={(el) => { videoRef.current = el; bindMedia(el); }}
            className={`w-full rounded-xl bg-black ${isVideo && currentTrack ? "block max-h-72 object-contain" : "hidden"}`} />

          {/* Drop zone / upload */}
          {tracks.length === 0 && (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={onDrop}
              onClick={() => fileInput.current?.click()}
              className="border-2 border-dashed border-white/10 hover:border-violet-500/40 rounded-2xl flex flex-col items-center justify-center gap-3 py-16 cursor-pointer transition group"
            >
              <Upload className="w-8 h-8 text-white/20 group-hover:text-violet-400/60 transition" />
              <p className="text-white/30 text-sm group-hover:text-white/50 transition text-center">
                Drop audio or video files here<br />
                <span className="text-xs text-white/20">or click to browse</span>
              </p>
            </div>
          )}

          <input ref={fileInput} type="file" accept="audio/*,video/*" multiple className="hidden"
            onChange={(e) => handleFiles(e.target.files)} />

          {/* Player UI */}
          {tracks.length > 0 && currentTrack && (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">
              {/* Now playing */}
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

              {/* Seek bar */}
              <div className="px-5 pb-2 flex flex-col gap-1">
                <input type="range" min={0} max={duration || 1} step={0.1} value={currentTime}
                  onMouseDown={() => setDragging(true)}
                  onChange={(e) => { setCurrentTime(parseFloat(e.target.value)); }}
                  onMouseUp={(e) => { seek(parseFloat((e.target as HTMLInputElement).value)); setDragging(false); }}
                  onTouchEnd={(e) => { seek(parseFloat((e.target as HTMLInputElement).value)); setDragging(false); }}
                  className="w-full accent-violet-500 h-1.5 rounded-full" />
                <div className="flex justify-between text-xs text-white/25 tabular-nums">
                  <span>{fmtTime(currentTime)}</span>
                  <span>{fmtTime(duration)}</span>
                </div>
              </div>

              {/* Transport controls */}
              <div className="px-5 pb-5 flex items-center gap-3">
                <button onClick={() => { if (trackIdx > 0) { setTrackIdx((i) => i - 1); } else seek(0); }}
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

                {/* Volume */}
                <button onClick={() => setMuted((m) => !m)} className="text-white/40 hover:text-white transition">
                  {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                </button>
                <input type="range" min={0} max={1} step={0.02} value={muted ? 0 : volume}
                  onChange={(e) => { setVolume(parseFloat(e.target.value)); setMuted(false); }}
                  className="w-24 accent-violet-500 h-1.5 rounded-full" />
              </div>
            </div>
          )}

          {/* Track list */}
          {tracks.length > 1 && (
            <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/5">
                <span className="text-xs font-bold text-white/30 uppercase tracking-widest">Queue ({tracks.length})</span>
              </div>
              <div className="flex flex-col divide-y divide-white/5 max-h-64 overflow-y-auto">
                {tracks.map((t, i) => (
                  <div key={t.id}
                    className={`flex items-center gap-3 px-4 py-3 cursor-pointer transition ${i === trackIdx ? "bg-violet-500/10" : "hover:bg-white/5"}`}
                    onClick={() => { setTrackIdx(i); setPlaying(true); }}
                  >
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

          {tracks.length === 0 && null}
        </section>

        <p className="text-white/15 text-xs text-center">All processing stays on your device — no audio is uploaded to any server.</p>
      </div>
    </div>
  );
}
