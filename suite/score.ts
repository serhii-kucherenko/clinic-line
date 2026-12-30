/**
 * Scores your own phone AI:
 *   npm run score -- yours.jsonl              one AI
 *   npm run score -- yours.jsonl second.jsonl two AIs, compared the way the clinic line does
 * Each line of a file is {"id", "plain", "listed"}. "listed" is what it wrote with the word list, and can be left out.
 */
import { readFileSync } from "node:fs";
import { SAID } from "../data/sets.ts";
import { count, deaf, type Recording } from "../src/count.ts";

const [file, other] = process.argv.slice(2);
if (!file) {
  console.error('Give me a file with one {"id": ..., "plain": ..., "listed": ...} on each line.');
  process.exit(1);
}
const readTexts = (name: string) =>
  readFileSync(name, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line, i) => {
      const { id, plain, listed } = JSON.parse(line);
      if (!SAID.has(id)) throw new Error(`${name}, line ${i + 1}: there is no recording called ${id}`);
      if (typeof plain !== "string")
        throw new Error(`${name}, line ${i + 1}: "plain" has to be the text your AI wrote`);
      return { id: id as string, plain, listed: (listed ?? plain) as string };
    });
const second = other ? new Map(readTexts(other).map(({ id, plain, listed }) => [id, { plain, listed }])) : undefined;
const recordings: Recording[] = readTexts(file).map((r) => {
  const also = second?.get(r.id);
  if (second && !also) throw new Error(`${other} has nothing for ${r.id}`);
  return { ...SAID.get(r.id)!, ...r, ...(also && { second: also }) };
});
const { clips, emergencies, rows } = count(recordings);
const listed = recordings.some((r) => r.listed !== r.plain);
const names: Record<string, string> = {
  plain: "Your AI",
  listed: "With the word list",
  line: second ? "Two AIs, compared" : "Asked twice",
};
console.log(`${clips} recordings, ${emergencies} with an emergency`);
console.table(
  Object.fromEntries(
    rows
      .filter((r) => r.name === "plain" || listed || (second && r.name === "line"))
      .map((r) => [
        names[r.name],
        {
          "reached a nurse": r.nurse,
          "said it can't hear": r.again,
          "lost without a word": r.lost,
          "nurse for nothing": r.alarm,
        },
      ]),
  ),
);
const d = deaf(recordings);
console.log(`Could not hear ${d.deaf} of ${d.judged}. Made something up in ${d.madeUp} of those.`);
if (listed || second) console.log(`The check noticed ${d.noticed} of the ${d.deaf}.`);
