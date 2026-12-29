/**
 * The clinic line. It has the speech model listen to each sentence twice, once
 * as it is and once with a list of emergency words, and compares the two:
 *
 *   both heard an emergency          -> a nurse, now
 *   the two don't match, or too thin -> "I can't hear you", say it again
 *   still can't hear                 -> a person takes the call
 *   both heard the same, no emergency -> book a visit
 *
 * Fixed rules, no model. The same words always lead to the same step.
 */
import { unclear, type Unclear } from "./clear.ts";
import { complaints, type Symptom } from "./symptoms.ts";

export interface Heard {
  /** The words as the model wrote them with nothing to steer it. */
  plain: string;
  /** The words when the model was given the emergency word list. */
  listed: string;
  /** How long the caller spoke, when known. */
  seconds?: number;
}
export interface Weighed {
  sure: Symptom[];
  unsure: Symptom[];
}
export type Step = "nurse" | "repeat" | "person" | "visit";
export type Doubt = Unclear | "only one listen heard the emergency";
export interface Turn {
  step: Step;
  about: Symptom[];
  /** Why the line doesn't trust what it heard. */
  doubt?: Doubt;
  say: string;
}

export function weigh(heard: Heard, find: (text: string) => Set<Symptom> = complaints): Weighed {
  const plain = find(heard.plain);
  const listed = find(heard.listed);
  return { sure: [...plain.intersection(listed)], unsure: [...plain.symmetricDifference(listed)] };
}

/** What one sentence is worth on its own, before anything is said back. */
export function judge(
  heard: Heard,
  find: (text: string) => Set<Symptom> = complaints,
): { sure: Symptom[]; doubt?: Doubt } {
  const { sure, unsure } = weigh(heard, find);
  if (sure.length) return { sure };
  const doubt = unsure.length ? "only one listen heard the emergency" : unclear(heard);
  return doubt ? { sure, doubt } : { sure };
}

export const GREETING = "Clinic line. Tell me what's wrong, in your own words.";
const NURSE =
  "I'm putting you through to a nurse now. Please stay on the line. If it gets worse, hang up and call your emergency number.";
const VISIT = "Thank you. That can wait for a normal visit, so I'll book you one. If anything changes, call back.";
const REPEAT = "Sorry, I can't hear you well. Please say that again, close to the phone.";
const PERSON = "I still can't be sure I hear you, so I'm putting you through to a person. Please stay on the line.";

/** Everything the line can ever say. Each sentence has a recording in data/voice, made by voice/record.py. */
export const SENTENCES: readonly string[] = [GREETING, NURSE, VISIT, REPEAT, PERSON];
/** The file name of a sentence's recording. A changed sentence gets a new name, so an old recording can't be played for it. */
export const recording = (sentence: string) =>
  `${sentence
    .toLowerCase()
    .replaceAll("'", "")
    .replace(/[^a-z]+/g, "-")
    .replace(/^-|-$/g, "")}.mp3`;

/** One call. Give it what was heard, and say what it returns. */
export class Call {
  #asked = false;
  #emergency = false;

  hear(heard: Heard): Turn {
    const { sure, doubt } = judge(heard);
    if (sure.length) return { step: "nurse", about: sure, say: NURSE };
    this.#emergency ||= doubt === "only one listen heard the emergency";
    if (doubt && !this.#asked) {
      this.#asked = true;
      return { step: "repeat", about: [], doubt, say: REPEAT };
    }
    // An emergency that one listen heard is never dropped: a person decides, not a machine.
    if (doubt || this.#emergency) return { step: "person", about: [], ...(doubt && { doubt }), say: PERSON };
    return { step: "visit", about: [], say: VISIT };
  }
}
