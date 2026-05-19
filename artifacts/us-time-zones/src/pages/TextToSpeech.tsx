import { useState, useEffect, useRef, useCallback } from "react";
import { Play, Pause, Square, Volume2, ChevronDown, RotateCcw, Copy, Check, Mic2 } from "lucide-react";

const PRESETS = [
  {
    label: "RMS Opening",
    text: `Hi, may I speak with [Name]? Hi [Name], this is [Your Name] calling from CreditVision. How are you doing today?\n\nThe reason for my call is that we help people who are struggling with debt get enrolled into a relief program. Based on the information we have, it looks like you may qualify for our RMS program. This could significantly reduce your monthly payments and help you become debt-free faster.\n\nWould you have a few minutes so I can go over the details with you?`,
  },
  {
    label: "Kuber Opening",
    text: `Hello, is this [Name]? Great, this is [Your Name] with CreditVision. I'm reaching out because we've been helping people in your area consolidate and manage their debt more effectively through our Kuber program.\n\nMany of our clients have been able to cut their payments almost in half. I just wanted to see if this is something you'd be open to hearing more about — it only takes a couple of minutes.\n\nDoes now work for you?`,
  },
  {
    label: "Objection: Not Interested",
    text: `I completely understand, and I appreciate you being upfront with me. A lot of people say that at first, and honestly, it makes sense — you don't know what we offer yet.\n\nAll I'm asking for is about two minutes of your time. If after that you still feel it's not for you, I'll respect that 100%. But I'd hate for you to miss out on something that could save you hundreds of dollars a month.\n\nCan we just take two minutes to see if you qualify?`,
  },
  {
    label: "Objection: Call Back Later",
    text: `Of course, I don't want to catch you at a bad time. When would be a better time to reach you — would later today work, or is tomorrow better?\n\nI'll make a note and call you at that exact time. I just want to make sure you don't lose your spot, because enrollment spots are limited and we're filling up quickly this month.`,
  },
  {
    label: "Closing / Enrollment",
    text: `Fantastic! I'm really glad we had the chance to connect today. Based on everything you've told me, you are a great fit for the program.\n\nHere's what's going to happen next: I'm going to transfer you to our enrollment team, and they're going to walk you through the last few steps. The whole thing takes about ten to fifteen minutes.\n\nBefore I transfer you, do you have any last questions for me? Alright, hold on just one moment — you're going to love working with the team on the other end.`,
  },
];

type PlayState = "idle" | "playing" | "paused";

export default function TextToSpeech() {
  const [text, setText] = useState(PRESETS[0].text);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoice, setSelectedVoice] = useState<string>("");
  const [rate, setRate] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  const [volume, setVolume] = useState(1.0);
  const [playState, setPlayState] = useState<PlayState>("idle");
  const [highlightRange, setHighlightRange] = useState<{ start: number; end: number } | null>(null);
  const [copied, setCopied] = useState(false);
  const [presetOpen, setPresetOpen] = useState(false);
  const [charIndex, setCharIndex] = useState(0);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const textRef = useRef(text);
  textRef.current = text;

  const loadVoices = useCallback(() => {
    const v = window.speechSynthesis.getVoices();
    if (v.length) {
      setVoices(v);
      setSelectedVoice((prev) => prev || v.find((x) => x.default)?.name || v[0]?.name || "");
    }
  }, []);

  useEffect(() => {
    loadVoices();
    window.speechSynthesis.addEventListener("voiceschanged", loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", loadVoices);
      window.speechSynthesis.cancel();
    };
  }, [loadVoices]);

  function buildUtterance(fromChar = 0) {
    const remaining = textRef.current.slice(fromChar);
    if (!remaining.trim()) return null;
    const utt = new SpeechSynthesisUtterance(remaining);
    const voice = voices.find((v) => v.name === selectedVoice);
    if (voice) utt.voice = voice;
    utt.rate = rate;
    utt.pitch = pitch;
    utt.volume = volume;
    utt.onboundary = (e) => {
      if (e.name === "word") {
        const absStart = fromChar + e.charIndex;
        setHighlightRange({ start: absStart, end: absStart + e.charLength });
        setCharIndex(absStart);
      }
    };
    utt.onend = () => {
      setPlayState("idle");
      setHighlightRange(null);
      setCharIndex(0);
    };
    utt.onerror = () => {
      setPlayState("idle");
      setHighlightRange(null);
    };
    utteranceRef.current = utt;
    return utt;
  }

  function handlePlay() {
    if (playState === "paused") {
      window.speechSynthesis.resume();
      setPlayState("playing");
      return;
    }
    window.speechSynthesis.cancel();
    const utt = buildUtterance(0);
    if (!utt) return;
    setCharIndex(0);
    setPlayState("playing");
    window.speechSynthesis.speak(utt);
  }

  function handlePause() {
    window.speechSynthesis.pause();
    setPlayState("paused");
  }

  function handleStop() {
    window.speechSynthesis.cancel();
    setPlayState("idle");
    setHighlightRange(null);
    setCharIndex(0);
  }

  function handleCopy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }

  function applyPreset(t: string) {
    handleStop();
    setText(t);
    setPresetOpen(false);
  }

  const highlightedText = () => {
    if (!highlightRange) return <span className="whitespace-pre-wrap">{text}</span>;
    const before = text.slice(0, highlightRange.start);
    const word   = text.slice(highlightRange.start, highlightRange.end);
    const after  = text.slice(highlightRange.end);
    return (
      <>
        <span className="whitespace-pre-wrap text-white/60">{before}</span>
        <span className="bg-sky-500/40 text-white rounded px-0.5">{word}</span>
        <span className="whitespace-pre-wrap text-white/60">{after}</span>
      </>
    );
  };

  const enUsVoices  = voices.filter((v) => v.lang.startsWith("en"));
  const otherVoices = voices.filter((v) => !v.lang.startsWith("en"));
  const progress = text.length ? Math.min(charIndex / text.length, 1) : 0;

  return (
    <div className="min-h-screen bg-[#070e1a] text-white">
      <div className="max-w-4xl mx-auto px-4 py-10 flex flex-col gap-8">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
            <Mic2 className="w-4.5 h-4.5 text-violet-400" />
          </div>
          <div>
            <h1 className="text-xl font-bold">Text to Speech</h1>
            <p className="text-white/35 text-sm">Practice scripts or have the page read for you</p>
          </div>
        </div>

        {/* Main card */}
        <div className="bg-[#0d1b30] border border-white/8 rounded-2xl overflow-hidden flex flex-col">

          {/* Toolbar */}
          <div className="flex items-center gap-2 px-4 py-3 border-b border-white/8 flex-wrap">
            {/* Presets dropdown */}
            <div className="relative">
              <button
                onClick={() => setPresetOpen((o) => !o)}
                className="flex items-center gap-1.5 text-xs font-semibold text-white/60 hover:text-white bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-lg transition"
              >
                Scripts <ChevronDown className={`w-3.5 h-3.5 transition-transform ${presetOpen ? "rotate-180" : ""}`} />
              </button>
              {presetOpen && (
                <div className="absolute top-full left-0 mt-1 z-50 bg-[#0f1f38] border border-white/10 rounded-xl shadow-2xl min-w-52 py-1 flex flex-col">
                  {PRESETS.map((p) => (
                    <button key={p.label} onClick={() => applyPreset(p.text)}
                      className="text-left px-4 py-2.5 text-sm text-white/70 hover:text-white hover:bg-white/8 transition">
                      {p.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex-1" />

            {/* Copy */}
            <button onClick={handleCopy}
              className="flex items-center gap-1.5 text-xs font-semibold text-white/40 hover:text-white/70 transition px-2 py-1.5 rounded-lg hover:bg-white/5">
              {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? "Copied" : "Copy"}
            </button>

            {/* Clear */}
            <button onClick={() => { handleStop(); setText(""); }}
              className="flex items-center gap-1.5 text-xs font-semibold text-white/40 hover:text-white/70 transition px-2 py-1.5 rounded-lg hover:bg-white/5">
              <RotateCcw className="w-3.5 h-3.5" /> Clear
            </button>
          </div>

          {/* Text area — editable when idle, highlighted when speaking */}
          <div className="relative min-h-64">
            {playState === "idle" ? (
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Type or paste your text here, then press Play…"
                className="w-full min-h-64 bg-transparent text-white/80 placeholder-white/20 text-sm leading-relaxed p-5 resize-y focus:outline-none"
              />
            ) : (
              <div className="p-5 text-sm leading-relaxed select-none min-h-64">
                {highlightedText()}
              </div>
            )}
          </div>

          {/* Progress bar */}
          <div className="h-0.5 bg-white/5">
            <div
              className="h-full bg-violet-500 transition-all duration-150"
              style={{ width: `${progress * 100}%` }}
            />
          </div>

          {/* Controls */}
          <div className="flex items-center gap-3 px-5 py-4 border-t border-white/8">
            {/* Play / Pause */}
            {playState === "playing" ? (
              <button onClick={handlePause}
                className="flex items-center gap-2 bg-amber-500 hover:bg-amber-400 active:bg-amber-600 text-black font-bold px-5 py-2.5 rounded-xl transition text-sm">
                <Pause className="w-4 h-4" /> Pause
              </button>
            ) : (
              <button onClick={handlePlay} disabled={!text.trim()}
                className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 active:bg-violet-700 disabled:opacity-30 text-white font-bold px-5 py-2.5 rounded-xl transition text-sm">
                <Play className="w-4 h-4" />
                {playState === "paused" ? "Resume" : "Play"}
              </button>
            )}

            {/* Stop */}
            {playState !== "idle" && (
              <button onClick={handleStop}
                className="flex items-center gap-2 bg-white/8 hover:bg-white/15 text-white/70 font-semibold px-4 py-2.5 rounded-xl transition text-sm">
                <Square className="w-4 h-4" /> Stop
              </button>
            )}

            <div className="flex-1" />

            {/* Char count */}
            <span className="text-white/20 text-xs tabular-nums">{text.length} chars</span>
          </div>
        </div>

        {/* Settings row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          {/* Voice */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-3">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest flex items-center gap-2">
              <Volume2 className="w-3.5 h-3.5" /> Voice
            </div>
            <select
              value={selectedVoice}
              onChange={(e) => { handleStop(); setSelectedVoice(e.target.value); }}
              className="bg-[#0f1f38] border border-white/10 rounded-xl px-3 py-2.5 text-white text-sm focus:outline-none focus:border-violet-500 transition"
            >
              {enUsVoices.length > 0 && (
                <optgroup label="English">
                  {enUsVoices.map((v) => (
                    <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
                  ))}
                </optgroup>
              )}
              {otherVoices.length > 0 && (
                <optgroup label="Other languages">
                  {otherVoices.map((v) => (
                    <option key={v.name} value={v.name}>{v.name} ({v.lang})</option>
                  ))}
                </optgroup>
              )}
              {voices.length === 0 && <option>Loading voices…</option>}
            </select>
          </div>

          {/* Sliders */}
          <div className="bg-[#0d1b30] border border-white/8 rounded-2xl p-5 flex flex-col gap-4">
            <div className="text-xs font-bold text-white/40 uppercase tracking-widest">Adjustments</div>

            {([
              ["Speed",  rate,   setRate,   0.5, 2.0, 0.1, (v: number) => `${v.toFixed(1)}×`],
              ["Pitch",  pitch,  setPitch,  0.5, 2.0, 0.1, (v: number) => `${v.toFixed(1)}`],
              ["Volume", volume, setVolume, 0.0, 1.0, 0.05,(v: number) => `${Math.round(v * 100)}%`],
            ] as [string, number, (v: number) => void, number, number, number, (v: number) => string][]).map(([label, val, set, min, max, step, fmt]) => (
              <div key={label} className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-white/50">{label}</span>
                  <span className="text-xs font-bold text-violet-300 tabular-nums">{fmt(val)}</span>
                </div>
                <input type="range" min={min} max={max} step={step} value={val}
                  onChange={(e) => { handleStop(); set(parseFloat(e.target.value)); }}
                  className="w-full accent-violet-500 h-1.5 rounded-full" />
              </div>
            ))}
          </div>
        </div>

        <p className="text-white/15 text-xs text-center">Uses your browser's built-in speech engine — no data is sent to any server.</p>
      </div>
    </div>
  );
}
