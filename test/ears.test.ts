import assert from "node:assert/strict";
import { test } from "node:test";
import { Sentence } from "../site/ears.ts";

const STEP = 1024;
const SECOND = Math.round(16_000 / STEP);
const step = (level: number) => Float32Array.from({ length: STEP }, (_, i) => level * Math.sin(i / 5));

/** Plays steps into a sentence and returns what came out, and after how many steps. */
function play(...parts: [level: number, seconds: number][]) {
  const sentence = new Sentence();
  let at = 0;
  for (const [level, seconds] of parts)
    for (let i = 0; i < seconds * SECOND; i++) {
      at++;
      const whole = sentence.add(step(level));
      if (whole) return { whole, at };
    }
  return undefined;
}

test("a sentence ends after a second of quiet, and keeps its first word", () => {
  const got = play([0.001, 2], [0.2, 2], [0.001, 3])!;
  const seconds = got.whole.length / 16_000;
  assert.ok(seconds > 3 && seconds < 4, String(seconds));
});

test("a short pause does not cut the sentence", () => {
  const got = play([0.001, 1], [0.2, 1], [0.001, 0.5], [0.2, 1], [0.001, 3])!;
  assert.ok(got.whole.length / 16_000 > 3.4);
});

test("steady noise is not speech", () => {
  const got = play([0.008, 12])!;
  assert.equal(got.whole.length, 0);
});

test("someone who never stops is cut off after 20 seconds", () => {
  const got = play([0.001, 1], [0.2, 40])!;
  assert.ok(got.whole.length / 16_000 < 21);
});
