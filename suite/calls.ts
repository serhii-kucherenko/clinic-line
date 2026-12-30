/** Gets the bad calls as sound files, to play them to your own phone AI: npm run calls. They go into calls/, which git ignores. */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FROM = process.env.CALLS ?? "https://raw.githubusercontent.com/serhii-kucherenko/clinic-line/calls";
const folder = join(import.meta.dirname, "../calls");
mkdirSync(folder, { recursive: true });
console.log("Downloading the calls, about 85 MB.");
for (const line of ["good", "breaking-up", "people-talking", "across-the-room"]) {
  const got = await fetch(`${FROM}/${line}.tar`);
  if (!got.ok) throw new Error(`${FROM}/${line}.tar answered ${got.status}`);
  const pack = join(folder, `${line}.tar`);
  writeFileSync(pack, new Uint8Array(await got.arrayBuffer()));
  execFileSync("tar", ["-xf", pack, "-C", folder]);
  rmSync(pack);
  console.log(`  calls/${line}`);
}
console.log("Done: the same 209 recordings on each line.");
