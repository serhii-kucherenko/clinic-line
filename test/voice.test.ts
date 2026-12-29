import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { recording, SENTENCES } from "../src/line.ts";

const folder = join(import.meta.dirname, "../data/voice");

test("every sentence has its own file name", () => {
  assert.equal(new Set(SENTENCES.map(recording)).size, SENTENCES.length);
  for (const s of SENTENCES) assert.match(recording(s), /^[a-z][a-z-]*[a-z]\.mp3$/);
});

test("every sentence the line says is recorded, and nothing else", { skip: !existsSync(folder) }, () => {
  const files = readdirSync(folder).filter((f) => f.endsWith(".mp3"));
  assert.deepEqual(files.sort(), SENTENCES.map(recording).sort());
});
