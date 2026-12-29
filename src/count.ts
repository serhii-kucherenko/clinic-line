/** Counts what each version of the line does with a set of recordings. The page and the readme take their numbers from here. */
import { weigh, type Heard } from "./line.ts";
import { mentions } from "./symptoms.ts";

/** One recording: what was really said, and what the model wrote without and with the word list. */
export interface Recording extends Heard {
  id: string;
  said: string;
}
export interface Row {
  name: string;
  note: string;
  /** Real emergencies sent to a nurse, asked about, and lost. */
  acted: number;
  asked: number;
  missed: number;
  /** Emergencies nobody mentioned: sent to a nurse, and only asked about. */
  invented: number;
  askedInvented: number;
}

const VERSIONS: [name: string, note: string, hears: (r: Heard) => Heard][] = [
  ["Phone AI", "no word list", (r) => ({ plain: r.plain, listed: r.plain })],
  ["Phone AI + word list", "the usual fix", (r) => ({ plain: r.listed, listed: r.listed })],
  ["Clinic line", "same model, listens twice", (r) => r],
];

export function count(recordings: Recording[]): { sessions: number; clips: number; mentions: number; rows: Row[] } {
  const rows = VERSIONS.map(([name, note, hears]) => {
    const row: Row = { name, note, acted: 0, asked: 0, missed: 0, invented: 0, askedInvented: 0 };
    for (const recording of recordings) {
      const real = mentions(recording.said);
      const { sure, unsure } = weigh(hears(recording), mentions);
      for (const symptom of sure) row[real.has(symptom) ? "acted" : "invented"]++;
      for (const symptom of unsure) row[real.has(symptom) ? "asked" : "askedInvented"]++;
      for (const symptom of real) if (!sure.includes(symptom) && !unsure.includes(symptom)) row.missed++;
    }
    return row;
  });
  return {
    sessions: new Set(recordings.map((r) => r.id.replace(/_\d+$/, ""))).size,
    clips: recordings.length,
    mentions: recordings.reduce((n, r) => n + mentions(r.said).size, 0),
    rows,
  };
}
