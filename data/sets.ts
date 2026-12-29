import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Recording } from "../src/count.ts";

const file = (name: string) => join(import.meta.dirname, `${name}.jsonl`);
export const hasSet = (name: string) => existsSync(file(name));
export const readSet = (name: string): Recording[] =>
  readFileSync(file(name), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

/** All four models heard "shortness of breath" here and the written reference doesn't have it, so it may be the reference that is wrong. */
export const UNCLEAR = ["day3_consultation03_014"];
