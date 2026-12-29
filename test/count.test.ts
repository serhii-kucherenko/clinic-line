import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { hasSet, readSet } from "../data/sets.ts";
import { count } from "../src/count.ts";

// The measurements were counted by a Python script on another computer. Counting again here has to give the same.
const raw = JSON.parse(readFileSync(join(import.meta.dirname, "../data/summary-raw.json"), "utf8")).sets;

for (const name of ["primock57", "eka"].filter(hasSet))
  test(`${name}: the page's numbers match the measurements`, () => {
    const { clips, mentions, rows } = count(readSet(name));
    const { ask_back, plain_alone, listed_alone } = raw[name].ask_back;
    assert.deepEqual([clips, mentions], [raw[name].ask_back.clips, raw[name].ask_back.mentions]);
    const [plain, listed, twice] = rows.map((r) => [r.acted, r.missed, r.invented]);
    assert.deepEqual(plain, [plain_alone.acted_on, plain_alone.missed, plain_alone.invented_acted_on]);
    assert.deepEqual(listed, [listed_alone.acted_on, listed_alone.missed, listed_alone.invented_acted_on]);
    assert.deepEqual(twice, [ask_back.acted_on, ask_back.missed, ask_back.invented_acted_on]);
    assert.deepEqual([rows[2]!.asked, rows[2]!.askedInvented], [ask_back.asked_about, ask_back.invented_asked_about]);
  });

test("the readme shows the same numbers", () => {
  const readme = readFileSync(join(import.meta.dirname, "../README.md"), "utf8")
    .replaceAll("*", "")
    .replace(/ +/g, " ");
  const { mentions, rows } = count(readSet("primock57"));
  for (const row of rows) {
    const line = readme.split("\n").find((l) => l.startsWith(`| ${row.name}, `) && l.includes(" of "));
    assert.ok(line?.includes(`${row.acted + row.asked} of ${mentions}`), row.name);
    assert.ok(line!.endsWith(`| ${row.invented} |`), row.name);
  }
});
