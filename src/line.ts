/**
 * The clinic line. It hears each sentence twice, once as it is and once with a
 * list of emergency words, and compares the two:
 *
 *   both heard it      -> a nurse, now
 *   only one heard it  -> ask the caller
 *   neither heard it   -> carry on and book a visit
 *
 * Fixed rules, no model. The same words always lead to the same step.
 */
import { complaints, normal, type Symptom } from "./symptoms.ts";

export interface Heard {
  /** The words as the model wrote them with nothing to steer it. */
  plain: string;
  /** The words when the model was given the emergency word list. */
  listed: string;
}
export interface Weighed {
  sure: Symptom[];
  unsure: Symptom[];
}
export type Step = "nurse" | "ask" | "visit" | "repeat";
export interface Turn {
  step: Step;
  about: Symptom[];
  say: string;
}

export function weigh(heard: Heard, find: (text: string) => Set<Symptom> = complaints): Weighed {
  const plain = find(heard.plain);
  const listed = find(heard.listed);
  return { sure: [...plain.intersection(listed)], unsure: [...plain.symmetricDifference(listed)] };
}

const ASK: Record<Symptom, string> = {
  "chest pain": "Did you say you have chest pain?",
  "trouble breathing": "Did you say you have trouble breathing?",
  "coughing or vomiting blood": "Did you say you are bringing up blood?",
  "passing out": "Did you say you passed out?",
  "stroke signs": "Did you say your speech, your face or one side of your body has changed?",
  "severe headache": "Did you say you have a sudden or very bad headache?",
  "stiff neck": "Did you say your neck is stiff?",
  seizure: "Did you say there was a seizure?",
  "throat or tongue swelling": "Did you say your throat, tongue or lips are swelling?",
  "self-harm": "Did you say you are thinking about hurting yourself?",
};

export const GREETING = "Clinic line. Tell me what's wrong, in your own words.";
const NURSE =
  "I'm putting you through to a nurse now. Please stay on the line. If it gets worse, hang up and call your emergency number.";
const VISIT = "Thank you. That can wait for a normal visit, so I'll book you one. If anything changes, call back.";
const REPEAT = "Sorry, I didn't catch that. Please say it again.";

/** Everything the line can ever say. Each sentence has a recording in data/voice, made by voice/record.py. */
export const SENTENCES: readonly string[] = [GREETING, NURSE, VISIT, REPEAT, ...Object.values(ASK)];
/** The file name of a sentence's recording. A changed sentence gets a new name, so an old recording can't be played for it. */
export const recording = (sentence: string) =>
  `${sentence
    .toLowerCase()
    .replaceAll("'", "")
    .replace(/[^a-z]+/g, "-")
    .replace(/^-|-$/g, "")}.mp3`;

const nurse = (about: Symptom[]): Turn => ({ step: "nurse", about, say: NURSE });

const YES =
  /^(?:(?:um|uh|oh|well|er) )*(?:yes|yeah|yep|yup|correct|right|exactly|i did|i do|i have|thats right|sure)\b/;
const NO = /^(?:(?:um|uh|oh|well|er) )*(?:no|nope|nah|not|i didnt|i dont|i havent|wrong)\b/;
// "Not sure", "I don't know" and "no, well, yes" are not a no.
const WAVERING = /\b(?:sure|know|think|maybe|idea|really|exactly|kind of|sort of|bit|little|yes|yeah|sometimes)\b/;
const isNo = (words: string) => NO.test(words) && !WAVERING.test(words);

/** One call. Give it what was heard, and say what it returns. */
export class Call {
  #asking: Symptom[] = [];
  #blank = 0;

  get asking(): readonly Symptom[] {
    return this.#asking;
  }

  hear(heard: Heard): Turn {
    const { sure, unsure } = weigh(heard);
    if (sure.length) return nurse(sure);
    if (this.#asking.length) return this.#answer(heard, unsure);
    if (unsure.length) return this.#ask(unsure);
    if (!/[a-z]/i.test(heard.plain) || !/[a-z]/i.test(heard.listed)) return this.#again();
    return { step: "visit", about: [], say: VISIT };
  }

  #ask(about: Symptom[]): Turn {
    this.#asking = about;
    return { step: "ask", about, say: ASK[about[0]!] };
  }

  #answer(heard: Heard, unsure: Symptom[]): Turn {
    const words = [normal(heard.plain), normal(heard.listed)];
    const about = this.#asking;
    // Only a no that both listens agree on can stand the nurse down.
    if (words.every(isNo) && !unsure.length) {
      const rest = about.slice(1);
      if (rest.length) return this.#ask(rest);
      this.#asking = [];
      return { step: "visit", about: [], say: VISIT };
    }
    // A yes, or still not clear after asking: a nurse decides, not a machine.
    return nurse(words.some((w) => YES.test(w)) ? [about[0]!] : about);
  }

  #again(): Turn {
    this.#blank += 1;
    if (this.#blank > 1) return nurse([]);
    return { step: "repeat", about: [], say: REPEAT };
  }
}
