/** Builds the page into dist/. Plain files, no bundler: Node takes the types out. */
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { stripTypeScriptTypes } from "node:module";

import { hasSet, readSet } from "../data/sets.ts";
import { count, type Row } from "../src/count.ts";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const read = (path: string) => readFile(join(root, path), "utf8");

for (const file of ["src/symptoms.ts", "src/line.ts", "site/page.ts", "site/ears.ts", "site/listen.ts"]) {
  const out = join(dist, file.replace(/\.ts$/, ".js"));
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, stripTypeScriptTypes(await read(file)).replace(/(from ["']\.[^"']+)\.ts/g, "$1.js"));
}
const json = async (name: string) => JSON.parse(await read(`data/${name}.json`));
// Whisper's full text isn't in this repository, so its row comes from the counted results.
const whisper = (name: string): Row[] => {
  const w = raw.sets[name]?.systems["4_whisper_kw"];
  if (!w) return [];
  return [
    {
      name: "Bigger model + word list",
      note: "Whisper large v3 turbo",
      acted: w.caught,
      asked: 0,
      missed: w.missed,
      invented: w.invented,
      askedInvented: 0,
    },
  ];
};
const raw = await json("summary-raw");
const sets = Object.entries({ eka: "Eka", primock57: "PriMock57" })
  .filter(([name]) => hasSet(name))
  .map(([name, title]) => {
    const counted = count(readSet(name));
    return { ...counted, name: title, rows: [...counted.rows, ...whisper(name)] };
  });
// The recordings on the page, in this order, with the words for their buttons. All 20 are in data/clips.json.
const SHOWN: Record<string, Record<string, string>> = {
  "Nobody mentioned an emergency": {
    day1_consultation09_005: "a tummy pain",
    day5_consultation05_001: "a pain in my lower tummy",
    day5_consultation02_007: "when you pass stool",
    day3_consultation07_002: "the inside of the elbow",
    day3_consultation10_008: "reached out",
    day3_consultation09_006: "my knuckles",
  },
  "Someone did": {
    day2_consultation07_003: "someone's sitting on my chest",
    day3_consultation01_008: "I can't breathe that well",
    day5_consultation07_016: "shortness of breath, chest pain",
    day4_consultation02_011: "short of breath, sometimes",
  },
};
const all: { id: string }[] = await json("clips");
const clips = Object.entries(SHOWN).flatMap(([group, labels]) =>
  Object.entries(labels).map(([id, label]) => {
    const clip = all.find((c) => c.id === id);
    if (!clip) throw new Error(`data/clips.json has no ${id}`);
    return { ...clip, group, label };
  }),
);
const gate = existsSync(join(root, "data/gate.json")) ? await json("gate") : [];
const data = JSON.stringify({ clips, gate, sets });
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
if (existsSync(join(root, "data/audio"))) await cp(join(root, "data/audio"), join(dist, "audio"), { recursive: true });
if (existsSync(join(root, "data/voice"))) await cp(join(root, "data/voice"), join(dist, "voice"), { recursive: true });
