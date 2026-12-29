/** Makes a sentence sound like a bad phone line, the same ways as measurements/bad_calls.py. */
export const LINES = {
  good: "A good line",
  a1: "People talking behind you",
  a3: "Breaking up",
  a4: "Far from the phone, people talking",
} as const;
export type Line = keyof typeof LINES;

const RATE = 16_000;
const FRAME = RATE / 50;
const power = (x: Float32Array) => x.reduce((sum, v) => sum + v * v, 0) / (x.length || 1);

/** Loudness of the voice: only the frames where somebody speaks, so pauses don't count. */
function loud(x: Float32Array): number {
  const frames = Array.from({ length: Math.floor(x.length / FRAME) }, (_, k) =>
    power(x.subarray(k * FRAME, (k + 1) * FRAME)),
  ).sort((a, b) => a - b);
  const top = frames[Math.floor(0.95 * frames.length)] ?? 0;
  const voiced = frames.filter((f) => f > top / 1000);
  return Math.sqrt(voiced.reduce((a, b) => a + b, 0) / (voiced.length || 1));
}

/** Put the people talking behind the voice. `db` is how much louder the voice is. */
function behind(x: Float32Array, people: Float32Array, db: number): Float32Array {
  const start = Math.floor(Math.random() * people.length);
  const noise = x.map((_, i) => people[(start + i) % people.length]!);
  const gain = (loud(x) / (Math.sqrt(power(noise)) + 1e-9)) * 10 ** (-db / 20);
  return x.map((v, i) => v + noise[i]! * gain);
}

/** Lose one frame in ten, a few in a row, as a bad connection does. */
function broken(x: Float32Array): Float32Array {
  const out = x.slice();
  const frames = Math.floor(x.length / FRAME);
  const gone = new Set<number>();
  while (gone.size < 0.1 * frames) {
    const from = Math.floor(Math.random() * frames);
    const run = 3 + Math.floor(Math.random() * 6);
    for (let k = from; k < Math.min(frames, from + run); k++) gone.add(k);
  }
  for (const k of gone) out.fill(0, k * FRAME, (k + 1) * FRAME);
  return out;
}

/** The echo of a room, half a second long, as strong as the voice itself. */
function room(x: Float32Array): Float32Array {
  const taps = Array.from({ length: 160 }, () => {
    const at = 80 + Math.floor(Math.random() * (RATE / 2 - 80));
    return { at, gain: (Math.random() < 0.5 ? -1 : 1) * 10 ** ((-3 * at) / (RATE / 2)) };
  });
  const size = Math.sqrt(taps.reduce((sum, t) => sum + t.gain ** 2, 0));
  const out = x.slice();
  for (const { at, gain } of taps) for (let i = at; i < x.length; i++) out[i]! += (x[i - at]! * gain) / size;
  return out;
}

export function damage(x: Float32Array, line: Line, people: Float32Array): Float32Array {
  if (line === "good" || !x.length) return x;
  if (line === "a3") return broken(x);
  let out = line === "a1" ? behind(x, people, 5) : behind(room(x), people, 0);
  if (line === "a4") {
    const quieter = (loud(x) / (loud(out) || 1)) * 10 ** (-15 / 20);
    out = out.map((v) => v * quieter);
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return top > 0.99 ? out.map((v) => (v * 0.99) / top) : out;
}
