import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { count, deaf, passes, type Recording, type Row } from "../src/count.ts";
import type { Line } from "../site/damage.ts";

const read = (path: string): any[] =>
  readFileSync(join(import.meta.dirname, path), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));

export type Engine = "qwen" | "whisper" | "parakeet";
export interface Result {
  line: Line;
  engine: Engine;
  clips: number;
  emergencies: number;
  /** Without the word list, with it, and the clinic line. An engine that takes no word list has only the first. */
  rows: Row[];
  deaf: ReturnType<typeof deaf>;
  /** Against the marks in measurements/CANT-HEAR.md. Nothing for an engine that can't be asked twice. */
  test?: "limits set here" | "passed" | "failed";
}

/** The limits of the check were set on these two, so they can't prove it. */
const SET_HERE = ["good-qwen", "a4-qwen"];

/** All four models heard "shortness of breath" here and the written reference doesn't have it, so it may be the reference that is wrong. */
export const UNCLEAR = ["day3_consultation03_014"];

/** What was said in every recording, and how long it is. */
export const SAID: Map<string, { said: string; seconds: number }> = new Map(read("said.jsonl").map((r) => [r.id, r]));

const path = (line: Line, engine: Engine) => `heard/${line}-${engine}.jsonl`;

/** What an engine wrote on a line, both times. */
export function readSet(line: Line, engine: Engine): Recording[] {
  return read(path(line, engine)).map((r) => ({ listed: r.plain, ...r, ...SAID.get(r.id)! }));
}

const LINES: Line[] = ["good", "a1", "a3", "a4"];
const ENGINES: Engine[] = ["qwen", "whisper", "parakeet"];
export const SETS = ENGINES.flatMap((engine) =>
  LINES.filter((line) => existsSync(join(import.meta.dirname, path(line, engine)))).map((line) => ({ line, engine })),
);

export const results = (): Result[] =>
  SETS.map(({ line, engine }) => {
    const set = readSet(line, engine);
    const counted = count(set);
    const result: Result = { line, engine, ...counted, deaf: deaf(set) };
    if (engine === "parakeet") return { ...result, rows: counted.rows.slice(0, 1) };
    result.test = SET_HERE.includes(`${line}-${engine}`)
      ? "limits set here"
      : passes(counted, line === "good")
        ? "passed"
        : "failed";
    return result;
  });
