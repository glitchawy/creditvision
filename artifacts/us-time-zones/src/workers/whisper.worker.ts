import { pipeline, env } from "@xenova/transformers";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyT = any;

env.allowLocalModels = false;
env.useBrowserCache  = true;

let transcriber: AnyT = null;

self.addEventListener("message", async (e: MessageEvent) => {
  const { type, audio, id } = e.data as { type: string; audio?: Float32Array; id?: number };

  if (type === "load") {
    try {
      transcriber = await pipeline(
        "automatic-speech-recognition",
        "Xenova/whisper-tiny.en",
        {
          progress_callback: (p: AnyT) => {
            self.postMessage({
              type: "progress",
              value: Math.round(p.progress ?? 0),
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

  if (type === "transcribe" && transcriber && audio) {
    try {
      const result: AnyT = await transcriber(audio, {
        language: "english",
        // Stream tokens back as Whisper generates them
        callback_function: (beams: AnyT) => {
          const partial: string = beams?.[0]?.output_token_ids
            ? "" // token ids — skip, use text form below
            : (beams?.[0]?.text ?? "");
          if (partial.trim()) {
            self.postMessage({ type: "partial", id, text: partial });
          }
        },
      });
      // Final committed result
      self.postMessage({ type: "result", id, text: (result.text as string) ?? "" });
    } catch (err) {
      self.postMessage({ type: "error", id, error: String(err) });
    }
  }
});
