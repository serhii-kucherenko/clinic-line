/** Runs in a worker: Whisper, on the visitor's own device. It writes each sentence down twice. */
import { KEYWORDS } from "../src/symptoms.ts";

const LIBRARY = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const MODEL = "onnx-community/whisper-base.en";

/* The library comes from the web, so its types aren't here. */
type Loose = any; // eslint-disable-line
const post = (message: unknown) => self.postMessage(message);

let model: Loose, processor: Loose, plain: number[], listed: number[];

async function load(): Promise<void> {
  const { AutoProcessor, WhisperForConditionalGeneration } = (await import(LIBRARY)) as Loose;
  const files = new Map<string, { loaded: number; total: number }>();
  const progress_callback = (p: Loose) => {
    if (p.status !== "progress" || !p.total) return;
    files.set(p.file, p);
    const sum = (key: "loaded" | "total") => [...files.values()].reduce((n, f) => n + f[key], 0);
    post({ loaded: sum("loaded"), total: sum("total") });
  };
  [processor, model] = await Promise.all([
    AutoProcessor.from_pretrained(MODEL),
    WhisperForConditionalGeneration.from_pretrained(MODEL, { dtype: "q8", device: "wasm", progress_callback }),
  ]);
  const config = model.generation_config;
  plain = [config.decoder_start_token_id, config.no_timestamps_token_id];
  // Whisper takes a word list as "what was said before".
  const words = processor.tokenizer.encode(` ${KEYWORDS.join(", ")}`, { add_special_tokens: false });
  listed = [config.prev_sot_token_id, ...words, ...plain];
  post({ ready: true });
}

async function write(input_features: Loose, start: number[]): Promise<string> {
  const out: Loose = await model.generate({ inputs: input_features, decoder_input_ids: start, max_new_tokens: 80 });
  const tokens = [...out[0].tolist()].map(Number).slice(start.length);
  // "[BLANK_AUDIO]" and "(coughs)" are notes, not words.
  return processor.tokenizer
    .decode(tokens, { skip_special_tokens: true })
    .replace(/[[(][^\])]*[\])]/g, "")
    .trim();
}

self.onmessage = async ({ data }: MessageEvent<{ load?: true; sound?: Float32Array }>) => {
  try {
    if (data.load) return await load();
    const { input_features } = await processor(data.sound);
    post({ plain: await write(input_features, plain), listed: await write(input_features, listed) });
  } catch (error) {
    post({ error: String(error) });
  }
};
