/** Runs in a worker: Whisper, on the visitor's own device. It writes each sentence down twice. */
import { KEYWORDS } from "../src/symptoms.js";

const LIBRARY = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
const MODEL = "onnx-community/whisper-base.en";

/* The library comes from the web, so its types aren't here. */
                  // eslint-disable-line
const post = (message         ) => self.postMessage(message);

let model       , processor       , plain          , listed          ;

async function load()                {
  const { AutoProcessor, WhisperForConditionalGeneration } = (await import(LIBRARY))         ;
  const files = new Map                                           ();
  const progress_callback = (p       ) => {
    if (p.status !== "progress" || !p.total) return;
    files.set(p.file, p);
    const sum = (key                    ) => [...files.values()].reduce((n, f) => n + f[key], 0);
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

/** The slow half: turns the sound into what both listens read. Done once per sentence. */
async function hear(sound              )                 {
  const { input_features } = await processor(sound);
  const { encoder_outputs } = await model._prepare_encoder_decoder_kwargs_for_generation({
    model_inputs: { input_features },
    generation_config: { guidance_scale: null },
  });
  return { inputs: input_features, encoder_outputs };
}

async function write(heard       , start          )                  {
  const out        = await model.generate({ ...heard, decoder_input_ids: start, max_new_tokens: 80 });
  const tokens = [...out[0].tolist()].map(Number).slice(start.length);
  // "[BLANK_AUDIO]" and "(coughs)" are notes, not words.
  return processor.tokenizer
    .decode(tokens, { skip_special_tokens: true })
    .replace(/[[(][^\])]*[\])]/g, "")
    .trim();
}

self.onmessage = async ({ data }                                                     ) => {
  try {
    if (data.load) return await load();
    const heard = await hear(data.sound );
    const first = await write(heard, plain);
    post({ first });
    post({ plain: first, listed: await write(heard, listed) });
  } catch (error) {
    post({ error: String(error) });
  }
};
