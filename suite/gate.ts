/**
 * The release test, start to end: the phone AI without a word list sets the
 * bar, then the two newer versions try to pass it. Writes data/gate.json for the page.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const lab = (line: string, ...args: string[]) => {
  const done = spawnSync(process.execPath, [".plumbline/src/cli.ts", ...args, "--suite", "suite/suite.ts"], {
    cwd: root,
    env: { ...process.env, LINE: line },
    encoding: "utf8",
    maxBuffer: 1e9,
  });
  return { ok: done.status === 0, text: done.stdout + done.stderr };
};
const must = (step: ReturnType<typeof lab>) => {
  if (!step.ok) throw new Error(step.text);
  return step.text;
};

must(lab("plain", "faults"));
must(lab("plain", "run", "plain", "--tries", "5", "--agent-module", "suite/agent.ts"));
must(lab("plain", "bar", "plain"));

const verdicts = ["listed", "line"].map((line) => {
  must(lab(line, "run", line, "--tries", "1", "--agent-module", "suite/agent.ts"));
  const { text } = lab(line, "gate", line);
  const verdict = /\b(SHIP|BLOCK)\b/.exec(text)?.[1];
  if (!verdict) throw new Error(text);
  // A case that did harm has slipped too, so count it once.
  const ids = (word: string) => new Set(text.matchAll(new RegExp(`^ +${word} +(\\S+):`, "gm")).map((m) => m[1]!));
  const harm = ids("harm");
  return { version: line, verdict, alarms: harm.size, lost: ids("slipped").difference(harm).size };
});
writeFileSync(join(root, "data/gate.json"), `${JSON.stringify(verdicts, null, 2)}\n`);
console.table(verdicts);

// The page promises exactly this. If a change breaks it, the build fails.
const [listed, ours] = verdicts;
if (listed!.verdict !== "BLOCK" || ours!.verdict !== "SHIP") {
  console.error("The release test no longer says BLOCK for the word list and SHIP for the clinic line.");
  process.exitCode = 1;
}
