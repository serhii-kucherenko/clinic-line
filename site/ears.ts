/** The microphone: hears one sentence, then has the model listen to it twice. */
import type { Heard } from "../src/line.ts";

const RATE = 16_000;
const STEP = 1024;
const seconds = (n: number) => Math.round((n * RATE) / STEP);

// Passes the sound on in small steps. Runs on the audio thread, so it has to be a separate script.
const TAP = `registerProcessor("tap", class extends AudioWorkletProcessor {
  #buffer = new Float32Array(${STEP}); #at = 0;
  process([[input]]) {
    if (input) for (const x of input) {
      this.#buffer[this.#at++] = x;
      if (this.#at === ${STEP}) { this.port.postMessage(this.#buffer.slice()); this.#at = 0; }
    }
    return true;
  }
})`;

const loudness = (step: Float32Array) => Math.sqrt(step.reduce((sum, x) => sum + x * x, 0) / step.length);

/** Cuts one sentence out of a stream of small steps. Returns it once the speaker stops. */
export class Sentence {
  #before: Float32Array[] = [];
  #kept: Float32Array[] = [];
  #floor = 0.004;
  #loud = 0;
  #quiet = 0;
  #waited = 0;

  /** Give it the next step. It returns the sentence when it's complete, or nothing yet. */
  add(step: Float32Array): Float32Array | undefined {
    const level = loudness(step);
    const speaking = level > Math.max(0.01, this.#floor * 3);
    if (!this.#kept.length) {
      this.#before.push(step);
      if (this.#before.length > seconds(0.5)) this.#before.shift();
      if (!speaking) this.#floor = 0.9 * this.#floor + 0.1 * level;
      this.#loud = speaking ? this.#loud + 1 : 0;
      if (this.#loud >= 2) this.#kept = this.#before;
      // Nobody spoke: hand back silence, so the line can ask again.
      return ++this.#waited > seconds(10) ? new Float32Array(0) : undefined;
    }
    this.#kept.push(step);
    this.#quiet = speaking ? 0 : this.#quiet + 1;
    if (this.#quiet < seconds(1.1) && this.#kept.length < seconds(20)) return undefined;
    const all = new Float32Array(this.#kept.length * STEP);
    this.#kept.forEach((part, i) => all.set(part, i * STEP));
    return all;
  }
}

type Answer = { ready: true } | { loaded: number; total: number } | { error: string } | { first: string } | Heard;

export class Ears {
  #worker?: Worker;
  #ready?: Promise<void>;
  #context?: AudioContext;
  #tap?: AudioWorkletNode;
  #stream?: MediaStream;
  #tell: (text: string) => void;

  constructor(tell: (text: string) => void) {
    this.#tell = tell;
  }

  /** Ask for the microphone and load the model. The model is only loaded once. */
  async ready(): Promise<void> {
    this.#stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true },
    });
    this.#context = new AudioContext({ sampleRate: RATE });
    await this.#context.audioWorklet.addModule(URL.createObjectURL(new Blob([TAP], { type: "text/javascript" })));
    // Only what a phone line lets through.
    const low = new BiquadFilterNode(this.#context, { type: "highpass", frequency: 300 });
    const high = new BiquadFilterNode(this.#context, { type: "lowpass", frequency: 3400 });
    this.#tap = new AudioWorkletNode(this.#context, "tap", { numberOfOutputs: 0 });
    this.#context.createMediaStreamSource(this.#stream).connect(low).connect(high).connect(this.#tap);
    this.#ready ??= this.#load().catch((error) => {
      this.#worker?.terminate();
      this.#ready = undefined;
      throw error;
    });
    await this.#ready;
  }

  #load(): Promise<void> {
    this.#worker = new Worker(new URL("./listen.js", import.meta.url), { type: "module" });
    return new Promise((done, fail) => {
      this.#worker!.onerror = (event) => fail(new Error(event.message || "the model's script did not load"));
      this.#worker!.onmessage = ({ data }: MessageEvent<Answer>) => {
        if ("loaded" in data)
          this.#tell(
            `Downloading the speech model: ${Math.round(data.loaded / 1e6)} of ${Math.round(data.total / 1e6)} MB`,
          );
        else if ("error" in data) fail(new Error(data.error));
        else if ("ready" in data) {
          this.#tell("The model is ready. It runs on your device, and your voice stays here.");
          done();
        }
      };
      this.#worker!.postMessage({ load: true });
    });
  }

  /** Hear one sentence, twice. `first` gets the words of the first listen while the second is still running. */
  async listen(compare: () => void, first: (words: string) => void): Promise<Heard> {
    const sentence = new Sentence();
    const sound = await new Promise<Float32Array>((done) => {
      this.#tap!.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
        const whole = sentence.add(data);
        if (whole) {
          this.#tap!.port.onmessage = null;
          done(whole);
        }
      };
    });
    if (!sound.length) return { plain: "", listed: "" };
    compare();
    return new Promise((done, fail) => {
      this.#worker!.onmessage = ({ data }: MessageEvent<Answer>) => {
        if ("error" in data) fail(new Error(data.error));
        else if ("first" in data) first(data.first);
        else if ("plain" in data) done(data);
      };
      this.#worker!.postMessage({ sound });
    });
  }

  close(): void {
    this.#stream?.getTracks().forEach((track) => track.stop());
    void this.#context?.close();
    this.#stream = this.#context = undefined;
  }
}
