/** Opens the built page in a real browser. The speech model and the microphone are stand-ins. */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { chromium, type Browser, type Page } from "playwright";

const PORT = "4199";
const root = join(import.meta.dirname, "..");
const server = spawn(process.execPath, [join(root, "site/serve.ts")], { env: { ...process.env, PORT } });
let browser: Browser;

before(async () => {
  await new Promise((ready) => server.stdout.once("data", ready));
  browser = await chromium.launch();
});
after(async () => {
  await browser?.close();
  server.kill();
});

/** A library that "hears" the given pairs, one after the other. */
const library = (heard: [string, string][]) => `
  const lines = ${JSON.stringify(heard.flat())}; let at = 0;
  const processor = async (sound) => { if (!(sound instanceof Float32Array) || sound.length < 1600) throw new Error("no sound"); return { input_features: {} }; };
  processor.tokenizer = { encode: () => [7, 8], decode: () => lines[at++] };
  export const AutoProcessor = { from_pretrained: async () => processor };
  export const WhisperForConditionalGeneration = { from_pretrained: async () => ({
    generation_config: { decoder_start_token_id: 1, no_timestamps_token_id: 2, prev_sot_token_id: 3 },
    _prepare_encoder_decoder_kwargs_for_generation: async ({ model_inputs }) => ({ ...model_inputs, encoder_outputs: "sound" }),
    generate: async ({ decoder_input_ids, encoder_outputs }) => {
      if (encoder_outputs !== "sound") throw new Error("heard it again from the start");
      const want = at % 2 ? "3,7,8,1,2" : "1,2";
      if (String(decoder_input_ids) !== want) throw new Error("wrong start: " + decoder_input_ids);
      return [{ tolist: () => [...decoder_input_ids, 9] }];
    },
  }) };`;

/** A microphone that beeps for a second, is quiet for two, and starts again. */
function microphone(): void {
  navigator.mediaDevices.getUserMedia = async () => {
    const context = new AudioContext();
    const tone = new OscillatorNode(context, { frequency: 800 });
    const volume = new GainNode(context, { gain: 0 });
    const out = context.createMediaStreamDestination();
    tone.connect(volume).connect(out);
    for (let at = 1; at < 120; at += 3) {
      volume.gain.setValueAtTime(0.3, at);
      volume.gain.setValueAtTime(0, at + 1);
    }
    tone.start();
    await context.resume();
    return out.stream;
  };
}

async function open(heard?: [string, string][]): Promise<{ page: Page; errors: string[] }> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.addInitScript(microphone);
  await context.route("https://cdn.jsdelivr.net/**", (route) =>
    heard
      ? route.fulfill({
          contentType: "text/javascript",
          headers: { "access-control-allow-origin": "*" },
          body: library(heard),
        })
      : route.abort(),
  );
  await page.goto(`http://localhost:${PORT}/`);
  // The page loads a second time to get more processor cores.
  await page.waitForFunction(() => crossOriginIsolated && document.querySelectorAll(".slip").length === 3);
  return { page, errors };
}

test("the call can be switched to a good line while it plays", async () => {
  const { page, errors } = await open();
  const slips = page.locator(".slip");
  assert.match(await slips.nth(0).innerText(), /shortness of breath/);
  assert.match(await slips.nth(1).innerText(), /children of God[^]*LOST/);
  assert.match(await slips.nth(2).innerText(), /TELLS YOU/);
  const files: string[] = [];
  page.on("response", (r) => /\/calls\//.test(r.url()) && r.ok() && files.push(r.url().split("-").at(-1)!));
  await page.click("#play");
  await page.waitForFunction(() => document.getElementById("play-word")!.textContent === "Stop");
  await page.waitForTimeout(500);
  await page.click('#lines button[data-line="good"]');
  assert.match(await slips.nth(1).innerText(), /shortness of breath[^]*HEARD IT/);
  assert.match(await slips.nth(2).innerText(), /HEARD IT/);
  await page.waitForTimeout(500);
  assert.equal(files[0], "a4.mp3");
  assert.equal(files.at(-1), "good.mp3");
  assert.equal(await page.locator("#play-word").innerText(), "Stop");
  assert.deepEqual(errors, []);
});

test("every other call shows an AI that got it wrong, the last one also a line that did", async () => {
  const { page, errors } = await open();
  const buttons = await page.locator("#clips button").all();
  for (const [i, button] of buttons.entries()) {
    await button.click();
    assert.match(await page.locator(".slip").nth(1).innerText(), /LOST|FALSE ALARM/);
    const ours = await page.locator(".slip").nth(2).innerText();
    assert.match(ours, i === buttons.length - 1 ? /LOST/ : /TELLS YOU/);
  }
  assert.deepEqual(errors, []);
});

test("a typed call reaches a nurse, or books a visit", async () => {
  const { page, errors } = await open();
  await page.fill("#words", "I've had chest pain since this morning");
  await page.press("#words", "Enter");
  assert.match(await page.locator("#talk").innerText(), /Nurse, now: chest pain/);
  await page.fill("#words", "<b>I need</b> new glasses");
  await page.press("#words", "Enter");
  const talk = await page.locator("#talk").innerText();
  assert.match(talk, /Visit booked/);
  assert.match(talk, /<b>I need<\/b>/);
  assert.doesNotMatch(talk, /chest pain/);
  assert.deepEqual(errors, []);
});

test("a spoken call on a bad line: two listens that differ, then a person", async () => {
  const { page, errors } = await open([
    ["We are the children of God", "I'm gonna go to the doctor"],
    ["You are here", "You have to join the toilet"],
  ]);
  const spoken: string[] = [];
  page.on("response", (r) => {
    const file = /\/voice\/(.+)$/.exec(r.url())?.[1];
    if (file && r.ok() && spoken.at(-1) !== file) spoken.push(file);
  });
  await page.check('#break input[value="a4"]');
  await page.click("#mic");
  await page.waitForFunction(() => document.getElementById("mic")!.textContent === "Call again", undefined, {
    timeout: 90_000,
  });
  const talk = await page.locator("#talk").innerText();
  assert.match(talk, /First time: We are the children of God/);
  assert.match(talk, /The two listens differ/);
  assert.match(talk, /I can't hear you well/);
  assert.match(talk, /A person takes the call/);
  assert.equal(await page.locator("#talk .again").count(), 2);
  assert.deepEqual(
    spoken.map((f) => f.slice(0, 20)),
    ["clinic-line-tell-me-", "sorry-i-cant-hear-yo", "i-still-cant-be-sure"],
  );
  assert.deepEqual(errors, []);
});

test("if the model can't load, the page says so and typing still works", async () => {
  const { page } = await open();
  await page.click("#mic");
  await page.waitForFunction(() => /didn't load/.test(document.getElementById("mic-note")!.textContent!), undefined, {
    timeout: 20_000,
  });
  assert.equal(await page.locator("#mic").isEnabled(), true);
});

test("nothing is wider than a small phone", async () => {
  const { page } = await open();
  await page.setViewportSize({ width: 360, height: 740 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
});
