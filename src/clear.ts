/**
 * Can the line hear the caller at all?
 *
 * A speech model never says "I can't hear you". On a line that is too bad it
 * writes something anyway. But ask it twice, the second time with a nudge, and
 * it gives itself away: what it heard stays the same, what it made up changes.
 *
 * The limits were set on the good line and the worst line, before anything
 * from the other bad lines was read. See measurements/PLAN.md.
 */
import { normal } from "./symptoms.ts";

/** The two listens must share at least this much of their words, in order. */
export const SAME = 0.8;
/** A person talking says more words a second than this. Fewer, and most of it was not heard. */
export const PACE = 0.8;
/** Below this share of different words, the model is going round in circles. */
export const FRESH = 0.4;

export type Unclear = "the two listens differ" | "too few words for the sound" | "the same words again and again";

/** How much of two texts is the same words in the same order: 1 is all of it, 0 is nothing. */
export function same(a: string, b: string): number {
  const x = normal(a).split(" ").filter(Boolean);
  const y = normal(b).split(" ").filter(Boolean);
  if (!x.length && !y.length) return 1;
  // The longest run of words both have in the same order, gaps allowed.
  let row = new Array<number>(y.length + 1).fill(0);
  for (const word of x) {
    const next = [0];
    for (let j = 0; j < y.length; j++) next.push(word === y[j] ? row[j]! + 1 : Math.max(row[j + 1]!, next[j]!));
    row = next;
  }
  return (2 * row[y.length]!) / (x.length + y.length);
}

/** Why the line can't trust what it heard, or nothing when it can. `seconds` is how long the caller spoke, when known. */
export function unclear(heard: { plain: string; listed: string; seconds?: number }): Unclear | undefined {
  if (same(heard.plain, heard.listed) < SAME) return "the two listens differ";
  for (const text of [heard.plain, heard.listed]) {
    const words = normal(text).split(" ").filter(Boolean);
    if (!words.length || words.length < PACE * (heard.seconds ?? 0)) return "too few words for the sound";
    if (words.length >= 12 && new Set(words).size < FRESH * words.length) return "the same words again and again";
  }
  return undefined;
}
