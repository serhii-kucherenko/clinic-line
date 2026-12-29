import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { KEYWORDS, SYMPTOMS } from "../src/symptoms.ts";

test("the line listens for exactly the words the measurements used", () => {
  const script = "import json, phrases; print(json.dumps([phrases.SYMPTOMS, phrases.KEYWORDS], default=list))";
  const out = execFileSync("python3", ["-c", script], {
    cwd: join(import.meta.dirname, "../measurements"),
    encoding: "utf8",
  });
  assert.deepEqual(JSON.parse(out), JSON.parse(JSON.stringify([SYMPTOMS, KEYWORDS])));
});
