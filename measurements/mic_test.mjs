// Calls the real page through a fake microphone that plays a WAV file, and times the answer.
// node mic_test.mjs <port> <clip.wav>...   The page must be served on that port.
import { createRequire } from "node:module";
import { basename, resolve } from "node:path";
const require = createRequire(resolve("app/package.json"));
const { chromium } = require("playwright");
const [port, ...files] = process.argv.slice(2);
let first = true;
for (const file of files) {
  const context = await chromium.launchPersistentContext(resolve(".cache/mic/profile"), {
    headless: true, permissions: ["microphone"],
    args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${resolve(file)}`],
  });
  const page = context.pages()[0] ?? (await context.newPage()); const said = []; let bytes = {};
  page.on("console", (m) => ["error", "warning"].includes(m.type()) && said.push(`${m.type()}: ${m.text()}`));
  page.on("pageerror", (e) => said.push(`page error: ${e.message}`));
  context.on("requestfailed", (r) => said.push(`request failed: ${r.url()} ${r.failure()?.errorText}`));
  context.on("response", (r) => { if (!r.url().includes("localhost") && !r.url().startsWith("blob:")) bytes[r.url().split("?")[0].replace(/^https:\/\//, "").slice(0, 110)] = Number(r.headers()["content-length"] ?? 0); });
  await page.goto(`http://localhost:${port}/`);
  await page.evaluate(() => {
    const log = (window.__log = []), mic = document.getElementById("mic"), note = document.getElementById("mic-note"), talk = document.getElementById("talk");
    let last = "", lastNote = "";
    new MutationObserver(() => { const t = mic.textContent; if (t !== last) log.push([Math.round(performance.now()), "button", (last = t)]); }).observe(mic, { childList: true, characterData: true, subtree: true });
    new MutationObserver(() => { const t = note.textContent; if (t !== lastNote) { lastNote = t; if (!/^Downloading/.test(t)) log.push([Math.round(performance.now()), "note", t]); else window.__size = t; } }).observe(note, { childList: true, characterData: true, subtree: true });
    new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => log.push([Math.round(performance.now()), "talk", n.innerText ?? n.textContent])))).observe(talk, { childList: true });
  });
  // The first call only loads the model; the second one starts the recording from its beginning with the model ready.
  const end = () => page.waitForFunction(() => /Call again|Start the call/.test(document.getElementById("mic").textContent) && !document.getElementById("mic").disabled, undefined, { timeout: 240000 });
  await page.click("#mic"); await end();
  const load = await page.evaluate(() => ({ log: window.__log.splice(0), size: window.__size }));
  await page.click("#mic"); await end();
  const log = await page.evaluate(() => window.__log);
  console.log(JSON.stringify({ clip: basename(file), size: load.size, ready_ms: load.log.find((l) => /ready/.test(l[2]))?.[0] - load.log[0]?.[0], load_log: load.log, log, messages: said, downloads: first ? bytes : undefined }, null, 1));
  first = false; await context.close();
}
