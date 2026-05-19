import { pipeline, env } from "@xenova/transformers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyT = any;

env.allowLocalModels = false;
env.useBrowserCache  = true;

let transcriber: AnyT = null;
let processing        = false;

interface QueueItem {
  audio:   Float32Array;
  id:      number;
  channel: "you" | "cx";
}

const queue: QueueItem[] = [];

async function processNext() {
  if (processing || !queue.length || !transcriber) return;
  processing = true;
  const item = queue.shift()!;
  const { audio, id, channel } = item;
  try {
    const result: AnyT = await transcriber(audio, {
      language: "english",
      callback_function: (beams: AnyT) => {
        const partial: string = beams?.[0]?.text ?? "";
        if (partial.trim()) {
          self.postMessage({ type: "partial", id, channel, text: partial });
        }
      },
    });
    self.postMessage({ type: "result", id, channel, text: (result.text as string) ?? "" });
  } catch (err) {
    self.postMessage({ type: "error", id, channel, error: String(err) });
  }
  processing = false;
  processNext();
}

self.addEventListener("message", async (e: MessageEvent) => {
  const { type, audio, id, channel } = e.data as {
    type:     string;
    audio?:   Float32Array;
    id?:      number;
    channel?: "you" | "cx";
  };

  if (type === "load") {
    try {
      transcriber = await pipeline(
        "automatic-speech-recognition",
        "Xenova/whisper-base.en",
        {
          progress_callback: (p: AnyT) => {
            self.postMessage({
              type:   "progress",
              value:  Math.round(p.progress ?? 0),
              status: p.status ?? "",
            });
          },
        }
      );
      self.postMessage({ type: "ready" });
    } catch (err) {
      self.postMessage({ type: "error", error: String(err) });
    }
    return;
  }

  if (type === "transcribe" && transcriber && audio && channel) {
    queue.push({ audio, id: id ?? Date.now(), channel });
    processNext();
  }
});
