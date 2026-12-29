/** Scores your own engine: npm run score -- your-engine.jsonl, one {"id", "plain", "listed"} a line. */
import { readFileSync } from "node:fs";
import { SAID } from "../data/sets.ts";
import { count, deaf, type Recording } from "../src/count.ts";

const file = process.argv[2];
if (!file) {
  console.error('Give me a file with one {"id": ..., "plain": ..., "listed": ...} on each line.');
  process.exit(1);
}
const recordings: Recording[] = readFileSync(file, "utf8")
  .split("\n")
  .filter((line) => line.trim())
  .map((line, i) => {
    const { id, plain, listed } = JSON.parse(line);
    const said = SAID.get(id);
    if (!said) throw new Error(`Line ${i + 1}: there is no recording called ${id}`);
    if (typeof plain !== "string") throw new Error(`Line ${i + 1}: "plain" has to be the text your engine wrote`);
    return { ...said, id, plain, listed: listed ?? plain };
  });
const { clips, emergencies, rows } = count(recordings);
const twice = recordings.some((r) => r.listed !== r.plain);
const names: Record<string, string> = { plain: "Your engine", listed: "With the word list", line: "Asked twice" };
console.log(`${clips} recordings, ${emergencies} with an emergency`);
console.table(
  Object.fromEntries(
    rows.slice(0, twice ? 3 : 1).map((r) => [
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
if (twice) console.log(`Asking twice noticed ${d.noticed} of the ${d.deaf}.`);
