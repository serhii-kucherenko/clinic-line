import assert from "node:assert/strict";
import { test } from "node:test";
import { damage } from "../site/damage.ts";

const RATE = 16_000;
const tone = (hz: number) =>
  Float32Array.from({ length: 2 * RATE }, (_, i) => 0.3 * Math.sin((2 * Math.PI * hz * i) / RATE));
const voice = tone(300);
const people = tone(1100);
const size = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
/** How strong one tone is in a sound. */
const part = (x: Float32Array, hz: number) => {
  const wave = (f: (a: number) => number) => x.reduce((s, v, i) => s + v * f((2 * Math.PI * hz * i) / RATE), 0);
  return (Math.hypot(wave(Math.sin), wave(Math.cos)) * 2) / x.length;
};

test("a good line changes nothing", () => assert.equal(damage(voice, "good", people), voice));

test("people talking are 5 dB quieter than the voice", () => {
  const out = damage(voice, "a1", people);
  assert.ok(Math.abs(20 * Math.log10(part(out, 300) / part(out, 1100)) - 5) < 0.5);
});

test("a broken line loses about one frame in ten", () => {
  const out = damage(voice, "a3", people);
  const frames = Array.from({ length: 100 }, (_, k) => out.subarray(k * 320, (k + 1) * 320));
  const gone = frames.filter((f) => f.every((v) => v === 0)).length;
  assert.ok(gone >= 10 && gone <= 18, String(gone));
});

test("far from the phone is much quieter, and never too loud for a file", () => {
  const out = damage(voice, "a4", people);
  assert.ok(size(out) < size(voice) / 3);
  for (const line of ["a1", "a4"] as const)
    assert.ok(
      damage(
        voice.map((v) => v * 3.3),
        line,
        people,
      ).every((v) => Math.abs(v) <= 0.9901),
    );
});
