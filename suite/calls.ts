/** Gets the bad calls as sound files, to play them to your own phone AI: npm run calls. They go into calls/, which git ignores. */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const FROM =
  process.env.CALLS ?? "https://github.com/serhii-kucherenko/clinic-line/releases/download/calls-1/calls.tar.gz";
const root = join(import.meta.dirname, "..");
const pack = join(root, "calls.tar.gz");
console.log("Downloading the calls, about 120 MB.");
const got = await fetch(FROM);
if (!got.ok) throw new Error(`${FROM} answered ${got.status}`);
writeFileSync(pack, new Uint8Array(await got.arrayBuffer()));
mkdirSync(join(root, "calls"), { recursive: true });
execFileSync("tar", ["-xzf", pack, "-C", join(root, "calls")]);
rmSync(pack);
console.log(
  "They are in calls/: good, breaking-up, people-talking and across-the-room, with the same 209 recordings in each.",
);
