import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { FILES, fresh } from "../docs/numbers.ts";
import { LINES, NEW, readBoth, readSet, results, SETS, twoResults } from "../data/sets.ts";
import { came, COMMON, deaf, passes } from "../src/count.ts";
import type { Line } from "../site/damage.ts";
import type { Listens } from "../src/clear.ts";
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
  for (const { rows, ...r } of [
    ...results(),
    ...twoResults().map((r) => ({ ...r, rows: [...r.alone, ...r.twice, r.both] })),
  ])
    for (const row of rows) {
      assert.equal(row.nurse + row.again + row.lost, r.emergencies);
      assert.equal(row.alarm + row.againNone + row.visit, r.clips - r.emergencies);
    }
});

test("the new recordings were in no earlier set on the lines they are tested on", () => {
  const kept = new Set(NEW);
  assert.equal(kept.size, 229);
  for (const line of ["a1", "a3"] as const)
    for (const engine of ["qwen", "whisper"] as const) assert.ok(readSet(line, engine).every((r) => !kept.has(r.id)));
  for (const r of twoResults()) assert.deepEqual([r.clips, r.emergencies], [229, 70], r.line);
});

test("what the page and the readme say in words about the test is still so", () => {
  const all = twoResults();
  assert.ok(all.every((r) => r.passed));
  assert.equal(all.find((r) => r.line === "a3")!.both.lost, 4);
  const forNothing = LINES.flatMap((line) =>
    readBoth(line).filter((r) => NEW.includes(r.id) && !mentions(r.said).size && judge(r, mentions).sure.length),
  );
  assert.deepEqual([...new Set(forNothing.map((r) => r.id))], ["day3_consultation01_005"]);
});

test("with two AIs, a nurse needs two listens, and one of them without the word list", () => {
  for (const line of LINES)
    for (const r of readBoth(line))
      for (const s of judge(r, mentions).sure) {
        const has = [r.plain, r.second!.plain, r.listed, r.second!.listed].map((text) => mentions(text).has(s));
        assert.ok(has.filter(Boolean).length >= 2 && (has[0] || has[1]));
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
    for (const [line, heard] of Object.entries(call.lines) as [Line, Listens][]) {
      const { plain, listed, second } = readBoth(line).find((x) => x.id === call.id)!;
      assert.deepEqual(heard, { plain, listed, second }, `${call.id} ${line}`);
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
  for (const path of FILES) {
    const text = readFileSync(path, "utf8");
    assert.equal(cells(text), cells(fresh(text)), path);
  }
});
