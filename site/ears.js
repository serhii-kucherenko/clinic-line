/** The microphone: hears one sentence, then has the model listen to it twice. */
                                            
import { damage,           } from "./damage.js";

const RATE = 16_000;
const STEP = 1024;
const seconds = (n        ) => Math.round((n * RATE) / STEP);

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

const loudness = (step              ) => Math.sqrt(step.reduce((sum, x) => sum + x * x, 0) / step.length);

/** Cuts one sentence out of a stream of small steps. Returns it once the speaker stops. */
export class Sentence {
  #before                 = [];
  #kept                 = [];
  #floor = 0.004;
  #loud = 0;
  #quiet = 0;
  #waited = 0;
  #spoken = 0;

  /** How long somebody was speaking, without the silence around it. */
  get spoken()         {
    return (this.#spoken * STEP) / RATE;
  }

  /** Give it the next step. It returns the sentence when it's complete, or nothing yet. */
  add(step              )                           {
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
    if (speaking) this.#spoken++;
    this.#quiet = speaking ? 0 : this.#quiet + 1;
    if (this.#quiet < seconds(1.1) && this.#kept.length < seconds(20)) return undefined;
    const all = new Float32Array(this.#kept.length * STEP);
    this.#kept.forEach((part, i) => all.set(part, i * STEP));
    return all;
  }
}

/** The sound as a file a browser can play. */
function wav(sound              )       {
  const head = new DataView(new ArrayBuffer(44));
  const text = (at        , s        ) => [...s].forEach((c, i) => head.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  head.setUint32(4, 36 + sound.length * 2, true);
  text(8, "WAVEfmt ");
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  text(36, "data");
  head.setUint32(40, sound.length * 2, true);
  const samples = Int16Array.from(sound, (v) => Math.max(-1, Math.min(1, v)) * 32767);
  return new Blob([head, samples], { type: "audio/wav" });
}

                                                                                                                  

export class Ears {
  #worker         ;
  #ready                ;
  #context               ;
  #tap                   ;
  #stream              ;
  #people               ;
  #tell                        ;

  constructor(tell                        ) {
    this.#tell = tell;
  }

  /** Ask for the microphone and load the model. The model is only loaded once. */
  async ready()                {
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
    this.#people ??= await fetch("behind.mp3")
      .then((r) => r.arrayBuffer())
      .then((b) => this.#context .decodeAudioData(b))
      .then((b) => b.getChannelData(0));
    this.#ready ??= this.#load().catch((error) => {
      this.#worker?.terminate();
      this.#ready = undefined;
      throw error;
    });
    await this.#ready;
  }

  #load()                {
    this.#worker = new Worker(new URL("./listen.js", import.meta.url), { type: "module" });
    return new Promise((done, fail) => {
      this.#worker .onerror = (event) => fail(new Error(event.message || "the model's script did not load"));
      this.#worker .onmessage = ({ data }                      ) => {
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
      this.#worker .postMessage({ load: true });
    });
  }

  /**
   * Hear one sentence on the given line, twice. `first` gets the words of the first
   * listen, and the sound the model was given, while the second is still running.
   */
  async listen(line            , compare            , first                                      )                 {
    const sentence = new Sentence();
    const clean = await new Promise              ((done) => {
      this.#tap .port.onmessage = ({ data }                            ) => {
        const whole = sentence.add(data);
        if (whole) {
          this.#tap .port.onmessage = null;
          done(whole);
        }
      };
    });
    if (!clean.length) return { plain: "", listed: "" };
    const sound = damage(clean, line(), this.#people );
    const file = wav(sound);
    compare();
    return new Promise((done, fail) => {
      this.#worker .onmessage = ({ data }                      ) => {
        if ("error" in data) fail(new Error(data.error));
        else if ("first" in data) first(data.first, file);
        else if ("plain" in data) done({ ...data, seconds: sentence.spoken });
      };
      this.#worker .postMessage({ sound });
    });
  }

  close()       {
    this.#stream?.getTracks().forEach((track) => track.stop());
    void this.#context?.close();
    this.#stream = this.#context = undefined;
  }
}
