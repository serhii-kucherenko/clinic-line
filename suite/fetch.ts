/** Gets Plumbline, the release test, at a fixed version. It goes into .plumbline/, which git ignores. */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

const VERSION = "3fd65a86e49b5b1b40e059b48de4f71ed8627a3f";
const at = join(import.meta.dirname, "../.plumbline");
const git = (...args: string[]) =>
  execFileSync("git", ["-C", at, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();

if (!existsSync(at)) {
  execFileSync("git", ["init", "-q", at]);
  git("remote", "add", "origin", process.env.PLUMBLINE ?? "https://github.com/serhii-kucherenko/plumbline");
}
const has = () => {
  try {
    return git("rev-parse", "HEAD") === VERSION;
  } catch {
    return false; // Nothing fetched yet.
  }
};
if (!has()) {
  git("fetch", "-q", "--depth", "1", "origin", VERSION);
  git("checkout", "-q", "--detach", VERSION);
  execFileSync("npm", ["ci", "--omit=dev", "--ignore-scripts", "--silent"], { cwd: at, stdio: "inherit" });
}
