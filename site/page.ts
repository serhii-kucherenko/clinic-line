import { Call, GREETING, recording, type Step, type Turn } from "../src/line.ts";
import type { TwoResult } from "../data/sets.ts";
import type { Row } from "../src/count.ts";
import type { Listens } from "../src/clear.ts";
import { found } from "../src/symptoms.ts";
import { LINES, type Line } from "./damage.ts";
import { Ears } from "./ears.ts";

// Lets the speech model use more than one processor core. The page has to load once more for that,
// so it does it at once, and only the first time.
if ("serviceWorker" in navigator && !crossOriginIsolated && !sessionStorage.getItem("cores")) {
  sessionStorage.setItem("cores", "asked");
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  navigator.serviceWorker.register("cores.js").catch(() => undefined);
}

interface Heard extends Listens {
  second: Listens;
  audio: string;
}
interface Example {
  id: string;
  label: string;
  /** Where the part shown on the page begins, in seconds. */
  start: number;
  seconds: number;
  said: string;
  emergency: boolean;
  shows: "plain" | "listed";
  /** The line it opens on, when that isn't the worst one. */
  opens?: Line;
  /** The words to show the texts from, when they have no emergency to start at. */
  from?: string[];
  lines: Partial<Record<Line, Heard>>;
}
interface Data {
  calls: Example[];
  results: TwoResult[];
  gate: { version: string; verdict: string; lost: number; alarms: number }[];
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const data: Data = JSON.parse($("data").textContent!);
const still = matchMedia("(prefers-reduced-motion: reduce)");

/** Make an element. Text always goes in as text, never as markup. */
function el(tag: string, className = "", ...children: (Node | string)[]): HTMLElement {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/** The text word by word, with the emergency words marked. */
function written(text: string): Node[] {
  const hit = found(text);
  const words = (part: string) =>
    part
      .split(/(\s+)/)
      .filter(Boolean)
      .map((w) => (/\S/.test(w) ? el("i", "", w) : w));
  if (!hit) return words(text) as Node[];
  return [
    ...words(text.slice(0, hit.from)),
    el("mark", "", ...words(text.slice(hit.from, hit.to))),
    ...words(text.slice(hit.to)),
  ].map((n) => (typeof n === "string" ? document.createTextNode(n) : n));
}

const BOXES: [Step, string][] = [
  ["nurse", "Call a nurse"],
  ["repeat", "Ask again"],
  ["visit", "Book a visit"],
];

type Stamp = [text: string, note: string, good: boolean];
function slip(title: string, note: string, wrote: Node[], step?: Step, stamp?: Stamp): HTMLElement {
  const text = el("div", "wrote");
  text.append(...wrote);
  const node = el("article", "slip", el("header", "", el("b", "", title), el("span", "", note)), text);
  if (step)
    node.append(el("ul", "boxes", ...BOXES.map(([name, label]) => el("li", name === step ? "yes" : "", label))));
  if (stamp) node.append(el("div", `stamp${stamp[2] ? " good" : ""}`, stamp[0], el("small", "", stamp[1])));
  return node;
}

/** The first words of a long text, so a slip stays a slip. */
function short(text: string, most: number): string {
  const words = text.trim().split(/\s+/);
  return words.length <= most ? words.join(" ") : `${words.slice(0, most).join(" ")} ...`;
}
/** From the sentence with the emergency on, when the text is long. */
function shown(text: string, most: number): string {
  const hit = found(text);
  const at = hit ? -1 : Math.max(-1, ...(example.from ?? []).map((words) => text.indexOf(words)));
  if (at > 0) return `... ${short(text.slice(at), most)}`;
  if (!hit || text.split(/\s+/).length <= most) return short(text, most);
  return short(text.slice(Math.max(0, text.slice(0, hit.from).search(/[^.?!]*$/))), most);
}

let example = data.calls[0]!;
let line: Line = "a4";
const sound: Partial<Record<Line, HTMLAudioElement>> = {};

/** What a line that trusts a single listen would do. */
const alone = (text: string): Turn => new Call().hear({ plain: text, listed: text });

function verdict(step: Step, emergency: boolean): Stamp {
  if (step === "nurse")
    return emergency ? ["HEARD IT", "a real emergency", true] : ["FALSE ALARM", "nobody said that", false];
  return emergency ? ["LOST", "and nobody knows", false] : ["HEARD IT", "no emergency", true];
}

function slips(): HTMLElement[] {
  const heard = example.lines[line]!;
  const wrote = heard[example.shows];
  // A phone AI that trusts one listen has no "I can't hear you": anything that isn't an emergency is a visit.
  const step: Step = alone(wrote).step === "nurse" ? "nurse" : "visit";
  const ours = new Call().hear({ ...heard, seconds: example.seconds });
  const two = el(
    "div",
    "twice",
    el("p", "", el("b", "", "First AI"), ...written(shown(wrote, 8))),
    el("p", "", el("b", "", "Second AI"), ...written(shown(heard.second[example.shows], 8))),
  );
  const stamp: Stamp =
    ours.step === "repeat" ? ["TELLS YOU", "it can't hear", true] : verdict(ours.step, example.emergency);
  const last = slip("The clinic line", "Two AIs, compared", [two], ours.step, stamp);
  last.classList.add("ours");
  const first = slip("The caller", "What was really said", written(example.said));
  first.classList.add("real");
  return [
    first,
    slip(
      "One phone AI",
      example.shows === "listed" ? "What it wrote, with a list of emergency words" : "What it wrote down",
      written(shown(wrote, 15)),
      step,
      verdict(step, example.emergency),
    ),
    last,
  ];
}

function draw(land = false): void {
  const nodes = slips();
  if (land) nodes.slice(1).forEach((n) => n.classList.add("land"));
  $("slips").replaceChildren(...nodes);
  for (const b of $("lines").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(b.dataset.line === line));
  for (const b of $("clips").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(b.dataset.id === example.id));
}

const playing = () => document.body.classList.contains("playing");
function stop(word = "Play the call"): void {
  Object.values(sound).forEach((a) => a.pause());
  hush();
  document.body.classList.remove("playing");
  $("play-word").textContent = word;
}

function show(next: Example): void {
  stop();
  example = next;
  if (example.opens) line = example.opens;
  else if (!example.lines[line]) line = "a4";
  for (const name of Object.keys(LINES) as Line[]) {
    const heard = example.lines[name];
    if (!heard) {
      delete sound[name];
      continue;
    }
    const audio = (sound[name] ??= new Audio());
    audio.preload = "none";
    audio.src = heard.audio;
    audio.onended = () => stop("Play it again");
  }
  $("lines").replaceChildren(
    ...(Object.keys(LINES) as Line[])
      .filter((name) => example.lines[name])
      .map((name) => {
        const b = el("button", "", LINES[name]) as HTMLButtonElement;
        b.type = "button";
        b.dataset.line = name;
        b.addEventListener("click", () => void change(name));
        return b;
      }),
  );
  draw();
}

/** Change the line in the middle of the call: the same second goes on, only better or worse. */
async function change(name: Line): Promise<void> {
  const at = playing() ? sound[line]!.currentTime : undefined;
  sound[line]!.pause();
  line = name;
  draw(!still.matches);
  if (at !== undefined) await from(at);
}
async function from(second: number): Promise<void> {
  const audio = sound[line]!;
  audio.currentTime = second;
  await audio.play().catch(() => undefined);
}
async function play(): Promise<void> {
  if (playing()) return stop();
  stop("Stop");
  document.body.classList.add("playing");
  await from(example.start);
}

// One player for every sentence, because some browsers only let a player speak that a click has started.
const voice = new Audio();
let finish: () => void = () => undefined;
function hush(): void {
  voice.pause();
  window.speechSynthesis?.cancel();
  finish();
}
/** Play the line's own recording of a sentence. If it can't play, the browser's voice reads it. */
function say(text: string): Promise<void> {
  hush();
  return new Promise((done) => {
    finish = done;
    voice.onended = voice.onerror = () => done();
    voice.src = `voice/${recording(text)}`;
    voice.play().catch((error: unknown) => {
      // Stopped, or another sentence took over: nothing left to read.
      if (error instanceof DOMException && error.name === "AbortError") return;
      readAloud(text).then(done);
    });
  });
}

function readAloud(text: string): Promise<void> {
  return new Promise((done) => {
    if (!("speechSynthesis" in window)) return done();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.onend = u.onerror = () => done();
    // Some browsers never fire "end", so don't wait for ever.
    setTimeout(done, 1500 + text.length * 90);
    speechSynthesis.speak(u);
  });
}

$("play").addEventListener("click", play);
$("clips").append(
  ...data.calls.map((c) => {
    const b = el("button", "", c.label) as HTMLButtonElement;
    b.type = "button";
    b.dataset.id = c.id;
    b.addEventListener("click", () => {
      show(c);
      void play();
    });
    return b;
  }),
);
show(example);

// The numbers.
const lost = (pick: (r: TwoResult) => Row) =>
  data.results.filter((r) => r.line !== "good").reduce((n, r) => n + pick(r).lost, 0);
const all = data.results.filter((r) => r.line !== "good").reduce((n, r) => n + r.emergencies, 0);
const best = Math.min(
  lost((r) => r.alone[0]),
  lost((r) => r.alone[1]),
);
$("proof-title").textContent =
  `On bad lines, the better AI alone lost ${best} of ${all} emergencies. The clinic line lost ${lost((r) => r.both)}.`;
const ofGood = data.results[0]!;
$("proof-lead").textContent =
  `I kept ${ofGood.clips} recordings apart for this test and played each one on four phone lines. In ${ofGood.emergencies} of them somebody mentions an emergency. Each bar shows where those ${ofGood.emergencies} ended up.`;
$("results").append(
  el(
    "p",
    "key",
    el("span", "", el("i", "nurse"), "Sent to a nurse"),
    el("span", "", el("i", "told"), 'Told "I can\'t hear you"'),
    el("span", "", el("i", "lost"), "Lost: booked as a normal visit"),
  ),
);
const ABOUT: Record<Line, string> = {
  good: "A clear phone call.",
  a3: "About a tenth of the sound is missing.",
  a1: "Other people are talking loudly in the same room.",
  a4: "Far from the phone, with people talking. Hard for a person too.",
};
for (const r of [...data.results].sort((a, b) => a.alone[0].lost - b.alone[0].lost)) {
  const bar = (label: string, row: Row, ours = false) => {
    const parts: [string, number][] = [
      ["nurse", row.nurse],
      ["told", ours ? row.again : 0],
      ["lost", row.lost],
    ];
    const line = el("div", "bar");
    for (const [kind, n] of parts) {
      if (!n) continue;
      const part = el("i", kind, String(n));
      part.style.flexGrow = String(n);
      line.append(part);
    }
    return el("div", `measure${ours ? " ours" : ""}`, el("span", "", label), line, el("b", "", `${row.lost} lost`));
  };
  const asks = Math.round((100 * (r.both.again + r.both.againNone)) / r.clips);
  $("results").append(
    el(
      "div",
      "row",
      el("div", "", el("h3", "", LINES[r.line]), el("p", "", ABOUT[r.line])),
      el(
        "div",
        "",
        bar("Qwen alone", r.alone[0]),
        bar("Whisper alone", r.alone[1]),
        bar("Clinic line", r.both, true),
        el("p", "asks", `The clinic line says "I can't hear you" in ${asks} of 100 calls here, urgent or not.`),
      ),
    ),
  );
}
const failed = data.results.filter((r) => !r.passed).length;
const nothing = data.results.reduce((n, r) => n + r.both.alarm, 0);
const card = (title: string, text: string, link?: [string, string]) => {
  const p = el("p", "", text);
  if (link) {
    const a = el("a", "", link[0]) as HTMLAnchorElement;
    a.href = `https://github.com/serhii-kucherenko/clinic-line/blob/main/${link[1]}`;
    p.append(" ", a);
  }
  return el("div", "", el("h3", "", title), p);
};
$("reads").append(
  card(
    failed ? `It passed ${data.results.length - failed} of ${data.results.length} tests` : "It passed all four tests",
    `I wrote the pass mark down before I played these recordings: at most 6 in 100 emergencies lost. It also sent ${nothing || "nobody"}${nothing ? (nothing === 1 ? " caller" : " callers") : ""} to a nurse for nothing.`,
    ["The rule and the marks", "measurements/TWO-AIS.md"],
  ),
  card(
    "The price: it asks more often",
    "With loud people in the room it mostly asks you to say it again, and then a person takes the call. That's slower. A lost emergency is worse.",
  ),
  card(
    "The first version failed",
    "It asked one AI twice, and failed 3 of 6 tests, because one AI repeats its own mistakes. That's why there are two now.",
    ["All the numbers", "docs/all-results.md"],
  ),
);
const NAMES: Record<string, string> = { listed: "One AI with a list of emergency words", line: "The clinic line" };
for (const g of data.gate) {
  const why = [
    g.lost ? `${g.lost} emergencies lost that were caught before` : "",
    g.alarms ? `${g.alarms} calls sent to a nurse for nothing` : "",
  ].filter(Boolean);
  $("verdicts").append(
    el(
      "div",
      g.verdict === "SHIP" ? "ship" : "",
      el(
        "p",
        "",
        el("b", "", NAMES[g.version] ?? g.version),
        document.createElement("br"),
        why.join(", ") || "No false alarms, nothing lost that was caught before",
      ),
      el("strong", "", g.verdict),
    ),
  );
}

// Your own call.
const talk = $("talk");
const mic = $<HTMLButtonElement>("mic");
const note = $("mic-note");
let call = new Call();
let started = false;
const ears = new Ears((text) => (note.textContent = text));
const add = (...items: HTMLElement[]) => {
  talk.append(...items);
  if (started) talk.lastElementChild?.scrollIntoView({ block: "nearest" });
};
const greet = () => {
  call = new Call();
  talk.replaceChildren(el("li", "line", GREETING));
};
const ENDS: Partial<Record<Step, string>> = {
  nurse: "Nurse, now",
  person: "A person takes the call",
  visit: "Visit booked",
};

function you(words: string, file?: Blob): void {
  const item = el("li", "you", words || "(nothing heard)");
  if (file) {
    const b = el("button", "again", "Play what it heard") as HTMLButtonElement;
    b.type = "button";
    const url = URL.createObjectURL(file);
    b.addEventListener("click", () => void new Audio(url).play());
    item.append(b);
  }
  add(item);
}

function turn(heard: { plain: string; listed: string; seconds?: number }): Turn {
  const reply = call.hear(heard);
  if (heard.plain !== heard.listed || reply.doubt) {
    const wrote = (label: string, text: string) => el("div", "", `${label}: `, ...written(text || "nothing"));
    const why = reply.doubt ? [el("b", "", `${reply.doubt[0]!.toUpperCase()}${reply.doubt.slice(1)}`)] : [];
    add(el("li", "two", wrote("First time", heard.plain), wrote("Second time", heard.listed), ...why));
  }
  add(el("li", "line", reply.say));
  const end = ENDS[reply.step];
  if (end) add(el("li", `end ${reply.step}`, end + (reply.about.length ? `: ${reply.about.join(", ")}` : "")));
  return reply;
}
const ended = (reply: Turn) => reply.step !== "repeat";

const LINE_NOW = () => ($("break").querySelector("input:checked") as HTMLInputElement).value as Line;
for (const [name, label] of Object.entries(LINES)) {
  const input = el("input") as HTMLInputElement;
  Object.assign(input, { type: "radio", name: "line", value: name, checked: name === "a1" });
  $("break").append(el("label", "", input, label));
}

// An example until the visitor starts a call of their own. The words are from a real test recording.
greet();
const sample = data.calls[0]!.lines.a4!;
you(sample.plain);
turn({ ...sample, seconds: data.calls[0]!.seconds });
talk.prepend(el("li", "small", "Example call"));
let over = true;
$<HTMLFormElement>("typed").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $<HTMLInputElement>("words");
  const text = input.value.trim();
  if (!text) return;
  started = true;
  if (over) greet();
  input.value = "";
  you(text);
  over = ended(turn({ plain: text, listed: text }));
});

mic.addEventListener("click", async () => {
  mic.disabled = true;
  started = true;
  try {
    mic.textContent = "Getting ready";
    await ears.ready();
    greet();
    over = false;
    await say(GREETING);
    while (!over) {
      mic.textContent = "Listening";
      let written = false;
      const heard = await ears.listen(
        LINE_NOW,
        () => (mic.textContent = "Listening twice"),
        (words, file) => {
          you(words, file);
          written = true;
        },
      );
      if (!written) you(heard.plain);
      const reply = turn(heard);
      over = ended(reply);
      await say(reply.say);
    }
    mic.textContent = "Call again";
  } catch (error) {
    console.error(error);
    note.textContent =
      error instanceof DOMException
        ? "The microphone is off for this page. Allow it in your browser, or type below."
        : "The speech model didn't load. Type below instead.";
    mic.textContent = "Start the call";
  } finally {
    ears.close();
    mic.disabled = false;
  }
});
