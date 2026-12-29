import { readFileSync } from "node:fs";
import { join } from "node:path";

/** One recording: what was really said, and what the model wrote without and with the word list. */
export interface Recording {
  id: string;
  said: string;
  plain: string;
  listed: string;
}
const file = join(import.meta.dirname, "../data/primock57.jsonl");
export const recordings: Recording[] = readFileSync(file, "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line));

/** All four models heard "shortness of breath" here and the written reference doesn't have it, so it may be the reference that is wrong. */
export const UNCLEAR = ["day3_consultation03_014"];
