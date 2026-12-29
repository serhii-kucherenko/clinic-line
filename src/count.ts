/** Counts what a phone AI and the clinic line do with a set of recordings. The page and the readme take their numbers from here. */
import { judge, type Heard } from "./line.ts";
import { mentions, normal } from "./symptoms.ts";

/** One recording: what was really said, and what the model wrote without and with the word list. */
export interface Recording extends Heard {
  id: string;
  said: string;
}
export interface Row {
  name: string;
  /** Recordings with an emergency: sent to a nurse, "I can't hear you", and booked as a normal visit. */
  nurse: number;
  again: number;
  lost: number;
  /** Recordings without one: sent to a nurse for nothing, "I can't hear you", and booked as a normal visit. */
  alarm: number;
  againNone: number;
  visit: number;
}

/** What a line does that trusts a single listen. */
const alone = (text: string): Heard => ({ plain: text, listed: text });
const does = (heard: Heard, trusting: boolean): "nurse" | "again" | "visit" => {
  const { sure, doubt } = judge(heard, mentions);
  return sure.length ? "nurse" : doubt && !trusting ? "again" : "visit";
};
const VERSIONS: [name: string, hears: (r: Recording) => Heard, trusting: boolean][] = [
  ["plain", (r) => alone(r.plain), true],
  ["listed", (r) => alone(r.listed), true],
  ["line", (r) => r, false],
];

export function count(recordings: Recording[]): { clips: number; emergencies: number; rows: Row[] } {
  const rows = VERSIONS.map(([name, hears, trusting]) => {
    const row: Row = { name, nurse: 0, again: 0, lost: 0, alarm: 0, againNone: 0, visit: 0 };
    for (const recording of recordings) {
      const step = does(hears(recording), trusting);
      if (mentions(recording.said).size) row[step === "visit" ? "lost" : step]++;
      else row[step === "nurse" ? "alarm" : step === "again" ? "againNone" : "visit"]++;
    }
    return row;
  });
  return { clips: recordings.length, emergencies: recordings.filter((r) => mentions(r.said).size).length, rows };
}

/** The marks a line has to reach, per 100, fixed in measurements/CANT-HEAR.md before the unseen lines were played. */
export const MARKS = { lost: 6, alarm: 0.5, again: 3 };
export function passes({ clips, emergencies, rows }: ReturnType<typeof count>, goodLine: boolean): boolean {
  const ours = rows[2]!;
  return (
    ours.lost <= (MARKS.lost / 100) * emergencies &&
    ours.alarm <= (MARKS.alarm / 100) * clips &&
    (!goodLine || ours.again + ours.againNone <= (MARKS.again / 100) * clips)
  );
}

const LEAST = 5;
const CAME_THROUGH = 0.1;
// The same lists as measurements/made_up.py. A test keeps the two in step.
export const COMMON = new Set(
  "a about after all also am an and any are as at back be because been before being bit but by can cant come could couldnt did didnt do does doesnt doing done dont down else even ever for from get getting go going gonna good got had has have havent having he her here him his how i id if ill im in into is isnt it its ive just kind know let lets like little look lot make maybe me mean more much my need no not nothing now of off oh ok okay on one only or other our out over own quite really right said same say see she should so some something sort still such sure take than thank thanks that thats the their them then there theres these they theyre thing things think this those though to too two up us use very want was wasnt way we well were weve what whats when where which while who why will with would yeah yep yes you youre your youve".split(
    " ",
  ),
);
const FILLER = new Set("ah eh er erm hm hmm huh mhm mm mmm oh uh uhh um umm".split(" "));
const MARK =
  /[[(<*][^\])>*]*(?:inaudible|unclear|unintelligible|blank|silence|noise|music|no speech|crosstalk|background)[^\])>*]*[\])>*]|\b(?:inaudible|unintelligible)\b/gi;
const content = (text: string) =>
  new Set(
    normal(text)
      .split(" ")
      .filter((w) => w.length > 2 && !COMMON.has(w) && !FILLER.has(w)),
  );

/**
 * Did the words come through at all? When at most one in ten did, it is
 * "made up" when the model wrote five words or more anyway, "thin" when it wrote
 * fewer. Nothing when too little was said to tell.
 */
export function came(said: string, wrote: string): "heard" | "made up" | "thin" | undefined {
  const real = content(said);
  if (real.size < LEAST) return undefined;
  if (real.intersection(content(wrote)).size > CAME_THROUGH * real.size) return "heard";
  const words = normal(wrote.replace(MARK, " "))
    .split(" ")
    .filter((w) => w && !FILLER.has(w));
  return words.length >= 5 ? "made up" : "thin";
}

/** The recordings the model was deaf to, and how many of them the line noticed. */
export function deaf(recordings: Recording[]): { judged: number; deaf: number; madeUp: number; noticed: number } {
  const result = { judged: 0, deaf: 0, madeUp: 0, noticed: 0 };
  for (const r of recordings) {
    const how = came(r.said, r.plain);
    if (!how) continue;
    result.judged++;
    if (how === "heard") continue;
    result.deaf++;
    if (how === "made up") result.madeUp++;
    if (does(r, false) !== "visit") result.noticed++;
  }
  return result;
}
