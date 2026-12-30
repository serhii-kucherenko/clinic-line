import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fresh } from "../docs/numbers.ts";
import { readSet, results, SETS } from "../data/sets.ts";
import { came, COMMON, deaf, passes } from "../src/count.ts";
import type { Line } from "../site/damage.ts";
import { judge } from "../src/line.ts";
import { mentions } from "../src/symptoms.ts";

const root = join(import.meta.dirname, "..");
const python = (code: string) =>
  JSON.parse(
    execFileSync("python3", ["-c", code], { cwd: join(root, "measurements"), encoding: "utf8", maxBuffer: 1e9 }),
  );

// The measurements were counted by a Python script on another computer. Counting again here has to give the same.
test("the worst line's counts match the measurements", () => {
  const counted = JSON.parse(readFileSync(join(root, "data/heard/a4-counts.json"), "utf8"));
  const set = readSet("a4", "qwen");
  const { confident, short, nothing, clips_judged } = counted.engines["1_qwen"];
  const { judged, deaf: lost, madeUp } = deaf(set);
  assert.deepEqual([judged, lost, madeUp], [clips_judged, confident + short + nothing, confident]);
  let missed = 0;
  for (const r of set)
    for (const s of mentions(r.said)) if (!mentions(r.plain).has(s) && !mentions(r.listed).has(s)) missed++;
  assert.equal(missed, counted.ask_back_qwen.ask_back.missed);
});

test("the words that don't count are the same as in the measurements", () => {
  assert.deepEqual(python("import json, made_up; print(json.dumps(sorted(made_up.COMMON)))"), [...COMMON].sort());
});

test("text without the words that were said", () => {
  const said = "I have had a sharp pain in my stomach since Tuesday and vomited twice";
  assert.equal(came(said, said), "heard");
  assert.equal(came(said, "I need to take the medicine."), "made up");
  for (const thin of ["Yeah.", "", "Um.", "[inaudible]"]) assert.equal(came(said, thin), "thin");
  assert.equal(came("Yeah, okay.", "x"), undefined);
});

test("every recording ends up in exactly one place", () => {
  for (const r of results())
    for (const row of r.rows) {
      assert.equal(row.nurse + row.again + row.lost, r.emergencies);
      assert.equal(row.alarm + row.againNone + row.visit, r.clips - r.emergencies);
    }
});

test("the line never sends a nurse where neither single listen would", () => {
  for (const { line, engine } of SETS)
    for (const r of readSet(line, engine))
      for (const s of judge(r, mentions).sure) assert.ok(mentions(r.plain).has(s) && mentions(r.listed).has(s));
});

test("the calls on the page are in the measurements, word for word", () => {
  const calls = JSON.parse(readFileSync(join(root, "data/calls.json"), "utf8"));
  for (const call of calls)
    for (const [line, heard] of Object.entries(call.lines) as [Line, { plain: string; listed: string }][]) {
      const r = readSet(line, "qwen").find((x) => x.id === call.id)!;
      assert.deepEqual([heard.plain, heard.listed], [r.plain, r.listed], `${call.id} ${line}`);
      assert.ok(existsSync(join(root, `data/calls/${call.id}-${line}.mp3`)));
    }
});

test("a line passes only when it reaches every mark", () => {
  const set = (lost: number, alarm: number, againNone: number) => ({
    clips: 1000,
    emergencies: 100,
    rows: ["plain", "listed", "line"].map((name) => ({ name, nurse: 0, again: 0, lost, alarm, againNone, visit: 0 })),
  });
  assert.equal(passes(set(6, 5, 30), true), true);
  assert.equal(passes(set(7, 0, 0), true), false);
  assert.equal(passes(set(0, 6, 0), true), false);
  assert.equal(passes(set(0, 0, 31), true), false);
  assert.equal(passes(set(0, 0, 900), false), true);
});

test("the readme has the newest numbers", () => {
  const cells = (text: string) => text.replace(/ +/g, " ").replace(/-{3,}/g, "---");
  const readme = readFileSync(join(root, "README.md"), "utf8");
  assert.equal(cells(readme), cells(fresh(readme)));
});
