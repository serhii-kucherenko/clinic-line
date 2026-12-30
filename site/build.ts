/** Builds the page into dist/. Plain files, no bundler: Node takes the types out. */
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { stripTypeScriptTypes } from "node:module";

import { twoResults } from "../data/sets.ts";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const read = (path: string) => readFile(join(root, path), "utf8");

for (const file of [
  "src/symptoms.ts",
  "src/clear.ts",
  "src/line.ts",
  "site/page.ts",
  "site/damage.ts",
  "site/ears.ts",
  "site/listen.ts",
]) {
  const out = join(dist, file.replace(/\.ts$/, ".js"));
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, stripTypeScriptTypes(await read(file)).replace(/(from ["']\.[^"']+)\.ts/g, "$1.js"));
}
const json = async (name: string) => JSON.parse(await read(`data/${name}.json`));
// The recordings lie next to each other as <id>-<line>.mp3.
const calls = ((await json("calls")) as { id: string; lines: Record<string, object> }[]).map((c) => ({
  ...c,
  lines: Object.fromEntries(
    Object.entries(c.lines).map(([line, heard]) => {
      const audio = `calls/${c.id}-${line}.mp3`;
      if (!existsSync(join(root, "data", audio))) throw new Error(`data/${audio} is missing`);
      return [line, { ...heard, audio }];
    }),
  ),
}));
const gate = existsSync(join(root, "data/gate.json")) ? await json("gate") : [];
const data = JSON.stringify({ calls, gate, results: twoResults() });
// "<" is written as an escape so no text in the data can close the script tag.
await writeFile(
  join(dist, "index.html"),
  (await read("site/page.html")).replace("/*DATA*/", () => data.replaceAll("<", "\\u003c")),
);
await cp(join(root, "site/page.css"), join(dist, "page.css"));
await cp(join(root, "site/icon.svg"), join(dist, "icon.svg"));
await cp(join(root, "site/cores.js"), join(dist, "cores.js"));
const fonts = join(root, "node_modules");
await mkdir(join(dist, "fonts"), { recursive: true });
await cp(
  join(fonts, "@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2"),
  join(dist, "fonts/archivo.woff2"),
);
await cp(
  join(fonts, "@fontsource/nanum-pen-script/files/nanum-pen-script-latin-400-normal.woff2"),
  join(dist, "fonts/pen.woff2"),
);
await cp(join(root, "data/behind.mp3"), join(dist, "behind.mp3"));
for (const folder of ["calls", "voice"]) await cp(join(root, "data", folder), join(dist, folder), { recursive: true });
