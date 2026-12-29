/** Writes the numbers in README.md from the saved results: npm run numbers. A test checks that they are up to date. */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { results } from "../data/sets.ts";
import { LINES } from "../site/damage.ts";

const root = join(import.meta.dirname, "..");
export const ENGINES = {
  qwen: "Qwen3-ASR 0.6B",
  whisper: "Whisper large v3 turbo",
  parakeet: "Parakeet TDT 0.6B v3",
};

const table = (rows: string[][]) =>
  [rows[0]!, rows[0]!.map(() => "---"), ...rows.slice(1)].map((r) => `| ${r.join(" | ")} |`).join("\n");

export function numbers(): string {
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
  const names: Record<string, string> = { listed: "Phone AI + emergency word list", line: "Clinic line" };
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
  Object.entries({ numbers, gate }).reduce(
    (text, [name, write]) =>
      text.replace(new RegExp(`(<!-- ${name} -->)[^]*?(<!-- /${name} -->)`), (_, a, b) => `${a}\n\n${write()}\n\n${b}`),
    readme,
  );

if (import.meta.main && existsSync(join(root, "README.md"))) {
  const path = join(root, "README.md");
  writeFileSync(path, fresh(readFileSync(path, "utf8")));
}
