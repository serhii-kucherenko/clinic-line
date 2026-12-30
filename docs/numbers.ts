/** Writes the numbers in README.md and docs/all-results.md from the saved results: npm run numbers. A test checks that they are up to date. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { results, twoResults } from "../data/sets.ts";
import { LINES } from "../site/damage.ts";

const root = join(import.meta.dirname, "..");
export const ENGINES = {
  qwen: "Qwen3-ASR 0.6B",
  whisper: "Whisper large v3 turbo",
  parakeet: "Parakeet TDT 0.6B v3",
};

const table = (rows: string[][]) =>
  [rows[0]!, rows[0]!.map(() => "---"), ...rows.slice(1)].map((r) => `| ${r.join(" | ")} |`).join("\n");

const PASSED = (passed: boolean) => (passed ? "passed" : "**failed**");
/** The line with two AIs, on recordings it hadn't heard before. */
export const numbers = (): string =>
  table([
    [
      "Phone line",
      "Emergencies",
      "Qwen alone lost",
      "Whisper alone lost",
      "**Clinic line lost**",
      'Says "I can\'t hear you"',
      "Test",
    ],
    ...twoResults().map((r) => [
      LINES[r.line],
      String(r.emergencies),
      ...r.alone.map((row) => String(row.lost)),
      `**${r.both.lost}**`,
      `${Math.round((100 * (r.both.again + r.both.againNone)) / r.clips)} of 100 calls`,
      PASSED(r.passed),
    ]),
  ]);
/** The same recordings, with one AI asked twice next to the two. */
export const both = (): string =>
  table([
    [
      "Phone line",
      "Way",
      "Sent to a nurse",
      'Told "I can\'t hear you"',
      "Lost",
      "Nurse for nothing",
      "Can't hear, all calls",
    ],
    ...twoResults().flatMap((r) =>
      (
        [
          ["Qwen alone", r.alone[0]],
          ["Whisper alone", r.alone[1]],
          ["Qwen, asked twice", r.twice[0]],
          ["Whisper, asked twice", r.twice[1]],
          ["**Both, compared**", r.both],
        ] as const
      ).map(([way, row], i) => [
        i ? "" : `${LINES[r.line]}, ${r.clips} recordings, ${r.emergencies} emergencies`,
        way,
        String(row.nurse),
        way.includes("alone") ? "" : String(row.again),
        String(row.lost),
        String(row.alarm),
        way.includes("alone") ? "" : String(row.again + row.againNone),
      ]),
    ),
  ]);
/** The first test: one AI, asked twice. */
export function first(): string {
  const rows = results().map((r) => {
    const [plain, , ours] = r.rows;
    return [
      ENGINES[r.engine],
      LINES[r.line],
      String(r.clips),
      String(r.emergencies),
      `${plain!.lost}`,
      ours ? `**${ours.lost}**` : "takes no word list",
      ours ? `${ours.again + ours.againNone}` : "",
      r.test === "failed" ? "**failed**" : (r.test ?? ""),
    ];
  });
  return table([
    [
      "Engine",
      "Line",
      "Recordings",
      "With an emergency",
      "Lost without a word",
      "Lost when asked twice",
      "Said it can't hear",
      "Test",
    ],
    ...rows,
  ]);
}
export function gate(): string {
  const names: Record<string, string> = { listed: "One AI with a list of emergency words", line: "The clinic line" };
  const verdicts: { version: string; verdict: string; alarms: number; lost: number }[] = JSON.parse(
    readFileSync(join(root, "data/gate.json"), "utf8"),
  );
  return table([
    ["New version", "Verdict", "Calls sent to a nurse for nothing", "Emergencies it lost that were caught before"],
    ...verdicts.map((v) => [names[v.version] ?? v.version, `**${v.verdict}**`, String(v.alarms), String(v.lost)]),
  ]);
}
/** The readme with fresh tables between its markers. */
export const fresh = (readme: string): string =>
  Object.entries({ numbers, both, first, gate }).reduce(
    (text, [name, write]) =>
      text.replace(new RegExp(`(<!-- ${name} -->)[^]*?(<!-- /${name} -->)`), (_, a, b) => `${a}\n\n${write()}\n\n${b}`),
    readme,
  );

/** The files that have tables in them. */
export const FILES = ["README.md", "docs/all-results.md"].map((name) => join(root, name));

if (import.meta.main)
  for (const path of FILES) if (existsSync(path)) writeFileSync(path, fresh(readFileSync(path, "utf8")));
