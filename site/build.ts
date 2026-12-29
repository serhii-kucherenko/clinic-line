/** Builds the page into dist/. Plain files, no bundler: Node takes the types out. */
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { stripTypeScriptTypes } from "node:module";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const read = (path: string) => readFile(join(root, path), "utf8");

await rm(dist, { recursive: true, force: true });
for (const file of ["src/symptoms.ts", "src/line.ts", "site/page.ts", "site/ears.ts", "site/listen.ts"]) {
  const out = join(dist, file.replace(/\.ts$/, ".js"));
  await mkdir(dirname(out), { recursive: true });
  await writeFile(out, stripTypeScriptTypes(await read(file)).replace(/(from ["']\.[^"']+)\.ts/g, "$1.js"));
}
const json = async (name: string) => JSON.parse(await read(`data/${name}.json`));
const data = JSON.stringify({
  clips: await json("clips"),
  gate: existsSync(join(root, "data/gate.json")) ? await json("gate") : [],
  ...(await json("summary")),
});
// "<" is written as an escape so no text in the data can close the script tag.
await writeFile(
  join(dist, "index.html"),
  (await read("site/page.html")).replace("/*DATA*/", () => data.replaceAll("<", "\\u003c")),
);
await cp(join(root, "site/page.css"), join(dist, "page.css"));
await cp(join(root, "site/icon.svg"), join(dist, "icon.svg"));
const fonts = join(root, "node_modules");
await mkdir(join(dist, "fonts"));
await cp(
  join(fonts, "@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2"),
  join(dist, "fonts/archivo.woff2"),
);
await cp(
  join(fonts, "@fontsource/nanum-pen-script/files/nanum-pen-script-latin-400-normal.woff2"),
  join(dist, "fonts/pen.woff2"),
);
if (existsSync(join(root, "data/audio"))) await cp(join(root, "data/audio"), join(dist, "audio"), { recursive: true });
