import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { count, deaf, passes, type Recording, type Row } from "../src/count.ts";
import type { Listens } from "../src/clear.ts";
import type { Symptom } from "../src/symptoms.ts";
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

/** The limits for one AI were set on these two, so they can't prove it. */
const SET_HERE = ["good-qwen", "a4-qwen"];

/** All four models heard "shortness of breath" here and the written reference doesn't have it, so it may be the reference that is wrong. */
export const UNCLEAR = ["day3_consultation03_014"];

/**
 * Said, but not found by the word search in the written reference. The caller's lip is swelling: "a swelling on my, on
 * my upper lip". The repeated words are one too many for the search. The release test counts it as said. The results
 * don't: there it stays a nurse for nothing, because the search was fixed first.
 */
export const ALSO_SAID: Record<string, Symptom[]> = { day3_consultation01_005: ["throat or tongue swelling"] };

/** What was said in every recording, and how long it is. */
export const SAID: Map<string, { said: string; seconds: number }> = new Map(read("said.jsonl").map((r) => [r.id, r]));

const path = (line: Line, engine: Engine) => `heard/${line}-${engine}.jsonl`;

/** What an engine wrote on a line, both times. */
export function readSet(line: Line, engine: Engine): Recording[] {
  return read(path(line, engine)).map((r) => ({ listed: r.plain, ...r, ...SAID.get(r.id)! }));
}

export const LINES: Line[] = ["good", "a3", "a1", "a4"];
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

/** The 229 recordings that were kept back until the rule for two AIs was written down: measurements/TWO-AIS.md. */
export const NEW: string[] = JSON.parse(readFileSync(join(import.meta.dirname, "new.json"), "utf8"));

/** What both AIs wrote on a line, for every recording that both have heard there. */
export function readBoth(line: Line): Recording[] {
  const all = (engine: Engine) => {
    const kept = `heard/new-${line}-${engine}.jsonl`;
    return [
      ...read(path(line, engine)),
      ...(existsSync(join(import.meta.dirname, kept)) ? read(kept) : []),
    ] as (Listens & { id: string })[];
  };
  const second = new Map(all("whisper").map(({ id, plain, listed }) => [id, { plain, listed }]));
  return all("qwen")
    .filter((r) => second.has(r.id))
    .map((r) => ({ ...r, second: second.get(r.id)!, ...SAID.get(r.id)! }));
}

export interface TwoResult {
  line: Line;
  clips: number;
  emergencies: number;
  /** One AI that is trusted at once, and one that is asked twice: Qwen, then Whisper. */
  alone: [Row, Row];
  twice: [Row, Row];
  /** The clinic line with both. */
  both: Row;
  passed: boolean;
}
/** The test of the line with two AIs, on recordings that played no part in making the rule. */
export const twoResults = (): TwoResult[] =>
  LINES.map((line) => {
    const kept = new Set(NEW);
    const set = readBoth(line).filter((r) => kept.has(r.id));
    const both = count(set);
    const qwen = count(set.map(({ second: _, ...r }) => r));
    const whisper = count(set.map(({ second, ...r }) => ({ ...r, ...second! })));
    return {
      line,
      clips: both.clips,
      emergencies: both.emergencies,
      alone: [qwen.rows[0]!, whisper.rows[0]!],
      twice: [qwen.rows[2]!, whisper.rows[2]!],
      both: both.rows[2]!,
      passed: passes(both, line === "good"),
    };
  });
