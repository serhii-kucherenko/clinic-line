import { Call, GREETING, recording, weigh, type Step, type Turn } from "../src/line.ts";
import type { count } from "../src/count.ts";
import { found } from "../src/symptoms.ts";
import { Ears } from "./ears.ts";

// Lets the speech model use more than one processor core. The page has to load once more for that,
// so it does it at once, and only the first time.
if ("serviceWorker" in navigator && !crossOriginIsolated && !sessionStorage.getItem("cores")) {
  sessionStorage.setItem("cores", "asked");
  navigator.serviceWorker.addEventListener("controllerchange", () => location.reload(), { once: true });
  navigator.serviceWorker.register("cores.js").catch(() => undefined);
}

interface Clip {
  id: string;
  group: string;
  label: string;
  emergency: boolean;
  speaker: "doctor" | "patient" | null;
  said: string;
  plain: string;
  listed: string;
  audio: string;
  seconds: number;
}
interface Data {
  gate: { line: string; verdict: string; invented: number; lost: number }[];
  clips: Clip[];
  sets: ({ name: string } & ReturnType<typeof count>)[];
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
  ["nurse", "Nurse, now"],
  ["ask", "Ask the caller"],
  ["visit", "Book a visit"],
];

function slip(title: string, note: string, wrote: string, step: Step, stamp: [string, string, boolean]): HTMLElement {
  const text = el("p", "wrote");
  text.append(...written(wrote));
  const boxes = el("ul", "boxes", ...BOXES.map(([name, label]) => el("li", name === step ? "yes" : "", label)));
  return el(
    "article",
    "slip",
    el("header", "", el("b", "", title), el("span", "", note)),
    text,
    boxes,
    el("div", `stamp${stamp[2] ? " good" : ""}`, stamp[0], el("small", "", stamp[1])),
  );
}

let clip = data.clips[0]!;
const audio = $<HTMLAudioElement>("audio");

/** What a line that trusts a single listen would do. */
const alone = (text: string): Turn => new Call().hear({ plain: text, listed: text });

function verdict(step: Step, { emergency }: Clip): [string, string, boolean] {
  if (step === "ask") return ["ASKS", "before it acts", true];
  if (emergency) return step === "nurse" ? ["RIGHT", "real emergency", true] : ["MISSED", "real emergency", false];
  return step === "nurse" ? ["FALSE ALARM", "nobody said that", false] : ["RIGHT", "no emergency", true];
}

function show(next: Clip): void {
  stop();
  clip = next;
  // The transcript has loose commas where a speaker hesitates.
  $("said").textContent = clip.said.replace(/\s*,(?:\s*,)*/g, ",");
  $("who").textContent = clip.speaker ? `The ${clip.speaker} said` : "What was said";
  const plain = alone(clip.plain);
  const listed = alone(clip.listed);
  const ours = new Call().hear(clip);
  const third = slip("Clinic line", "Listens both ways, then compares", ours.say, ours.step, verdict(ours.step, clip));
  third.classList.add("ours");
  $("slips").replaceChildren(
    slip("Phone AI", "No word list", clip.plain, plain.step, verdict(plain.step, clip)),
    slip("Phone AI + emergency word list", "The usual fix", clip.listed, listed.step, verdict(listed.step, clip)),
    third,
  );
  for (const b of $("clips").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(b.dataset.id === clip.id));
  audio.src = clip.audio;
}

let timers: ReturnType<typeof setTimeout>[] = [];
function stop(): void {
  timers.forEach(clearTimeout);
  timers = [];
  audio.pause();
  hush();
  document.body.classList.remove("playing");
  $("play-word").textContent = "Play the recording";
  for (const s of $("slips").children) s.classList.remove("wait");
}

/** Write the slips while the recording plays, then stamp them one after the other. */
async function play(): Promise<void> {
  if (document.body.classList.contains("playing")) return stop();
  stop();
  document.body.classList.add("playing");
  $("play-word").textContent = "Stop";
  const slips = [...$("slips").children] as HTMLElement[];
  if (!still.matches) slips.forEach((s) => s.classList.add("wait"));
  audio.currentTime = 0;
  await audio.play().catch(() => undefined);
  const seconds = Number.isFinite(audio.duration) ? audio.duration : clip.seconds;
  const at = (s: number, run: () => void) => timers.push(setTimeout(run, s * 1000));
  const write = (s: HTMLElement, from: number, over: number) => {
    const words = [...s.querySelectorAll(".wrote i")];
    words.forEach((w, i) => at(from + (over * (i + 1)) / words.length, () => w.classList.add("on")));
  };
  const land = (s: HTMLElement) => {
    s.classList.remove("wait");
    s.classList.add("land");
  };
  write(slips[0]!, 0, seconds);
  write(slips[1]!, 0, seconds);
  at(seconds + 0.3, () => land(slips[0]!));
  at(seconds + 0.9, () => land(slips[1]!));
  write(slips[2]!, seconds + 1.4, 1.2);
  at(seconds + 1.4, () => say(new Call().hear(clip).say));
  at(seconds + 3, () => {
    land(slips[2]!);
    document.body.classList.remove("playing");
    $("play-word").textContent = "Play it again";
  });
}

// One player for every sentence, because some browsers only let a player speak that a click has started.
const line = new Audio();
let finish: () => void = () => undefined;
function hush(): void {
  line.pause();
  window.speechSynthesis?.cancel();
  finish();
}
/** Play the line's own recording of a sentence. If it can't play, the browser's voice reads it. */
function say(text: string): Promise<void> {
  hush();
  return new Promise((done) => {
    finish = done;
    line.onended = line.onerror = () => done();
    line.src = `voice/${recording(text)}`;
    line.play().catch((error: unknown) => {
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
for (const [group, clips] of Map.groupBy(data.clips, (c) => c.group)) {
  const buttons = clips.map((c) => {
    const b = el("button", "", c.label) as HTMLButtonElement;
    b.type = "button";
    b.dataset.id = c.id;
    b.addEventListener("click", () => {
      show(c);
      void play();
    });
    return b;
  });
  $("clips").append(el("div", "group", el("p", "", group), el("div", "", ...buttons)));
}
show(clip);

// The numbers.
for (const set of data.sets) {
  const pct = (n: number) => `${(100 * n) / set.mentions}%`;
  const rows = set.rows.map((r) => {
    const bar = el(
      "div",
      "bar",
      el("i", "", `${r.acted + r.asked} of ${set.mentions} caught${r.asked ? `, ${r.asked} by asking` : ""}`),
    );
    (bar.firstChild as HTMLElement).style.width = pct(r.acted);
    const asked = el("i", "q");
    asked.style.width = pct(r.asked);
    bar.append(asked);
    return el(
      "div",
      "row",
      el("div", "", el("b", "", r.name), el("span", "", r.note)),
      bar,
      el(
        "div",
        `false${r.invented > 3 ? " bad" : ""}`,
        el("strong", "", String(r.invented)),
        el(
          "span",
          "",
          r.askedInvented ? `false alarms, ${r.askedInvented} more stopped by a question` : "false alarms",
        ),
      ),
    );
  });
  $("sets").append(
    el(
      "div",
      "set",
      el("h3", "", `${set.name}: ${set.sessions} consultations, ${set.clips.toLocaleString("en")} recordings`),
      ...rows,
    ),
  );
}
const main = data.sets.at(-1)!;
$("proof-lead").textContent =
  `${main.sessions} recorded practice consultations, ${main.mentions} emergency symptoms, phone quality. All three rows use the same small speech model.`;
const NAMES: Record<string, string> = { listed: "Phone AI + word list", twice: "Clinic line" };
for (const g of data.gate) {
  const why = g.invented
    ? `Sent a nurse for ${g.invented} emergencies nobody mentioned`
    : `No false alarms, and nothing the old version caught was lost`;
  const ship = g.verdict === "SHIP";
  $("verdicts").append(
    el(
      "div",
      ship ? "ship" : "",
      el("p", "", el("b", "", NAMES[g.line] ?? g.line), document.createElement("br"), why),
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
const greet = (text = "Clinic line. Tell me what's wrong, in your own words.") => {
  call = new Call();
  talk.replaceChildren(el("li", "line", text));
};

const you = (words: string) => add(el("li", "you", words || "(nothing heard)"));

async function turn(plain: string, listed: string): Promise<Turn> {
  const w = weigh({ plain, listed });
  if (plain !== listed || w.unsure.length) {
    const line = (label: string, text: string) => el("div", "", `${label}: `, ...written(text || "nothing"));
    add(el("li", "two", line("Without the list", plain), line("With the list", listed)));
  }
  const reply = call.hear({ plain, listed });
  add(el("li", "line", reply.say));
  if (reply.step === "nurse" || reply.step === "visit")
    add(
      el(
        "li",
        `end ${reply.step}`,
        reply.step === "nurse"
          ? `Nurse, now${reply.about.length ? `: ${reply.about.join(", ")}` : ""}`
          : "Visit booked",
      ),
    );
  return reply;
}

// An example until the visitor starts a call of their own.
greet();
you("I passed stool and felt odd");
await turn("I passed stool and felt odd", "I passed out and felt odd");
you("No, I said stool");
await turn("No, I said stool", "No, I said stool");
talk.prepend(el("li", "small", "Example call"));
let over = true;
$<HTMLFormElement>("typed").addEventListener("submit", async (event) => {
  event.preventDefault();
  const input = $<HTMLInputElement>("words");
  const text = input.value.trim();
  if (!text) return;
  started = true;
  if (over) greet();
  input.value = "";
  you(text);
  const reply = await turn(text, text);
  over = reply.step === "nurse" || reply.step === "visit";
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
      let shown = false;
      const { plain, listed } = await ears.listen(
        () => (mic.textContent = "Listening twice"),
        (words) => {
          you(words);
          shown = true;
        },
      );
      if (!shown) you(plain);
      const reply = await turn(plain, listed);
      over = reply.step === "nurse" || reply.step === "visit";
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
