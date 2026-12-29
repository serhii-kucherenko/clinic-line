/**
 * The emergency symptoms the line listens for. The same words are in
 * measurements/phrases.py, which was fixed before any model ran. A test keeps
 * the two in step.
 */
export const SYMPTOMS = {
  "chest pain": [
    "chest (?:pains?|tightness|pressure|discomfort)",
    "(?:pains?|tightness|pressure|discomfort) (?:in|on|across|around) (?:my |the |your |his |her )?(?:\\w+ ){0,4}chest",
    "chest (?:is |feels |felt |was )?(?:\\w+ )?(?:tight|hurts?|hurting)",
    "tight chest",
  ],
  "trouble breathing": [
    "short(?:ness)? of breath",
    "breathless(?:ness)?",
    "out of breath",
    "(?:trouble|difficulty|difficulties|problems?|issues?|hard|harder|struggling|struggle)(?: \\w+){0,2} breath(?:e|ing)",
    "(?:cant|cannot|can not|couldnt) (?:\\w+ )?breathe",
    "dyspn(?:o)?ea",
  ],
  "coughing or vomiting blood": [
    "(?:cough\\w*|vomit\\w*|throw\\w* up|bring\\w* up|brought up)(?: \\w+){0,3} blood",
    "h(?:a)?emoptysis",
    "blood in (?:my |your |the |his |her )?(?:sputum|phlegm|vomit|mucus)",
  ],
  "passing out": [
    "pass(?:ed|ing)? out",
    "faint(?:ed|ing)",
    "los[ts](?: of|ing)? consciousness",
    "lose consciousness",
    "black(?:ed|ing) out",
    "unconscious",
    "syncope",
  ],
  "stroke signs": [
    "slurr(?:ed|ing)(?: \\w+)? speech",
    "(?:speech|words?)(?: \\w+){0,2} slurr(?:ed|ing)",
    "(?:face|facial) (?:\\w+ )?droop\\w*",
    "(?:weakness|numbness) (?:in|on|down) (?:one|the left|the right|my left|my right|your left|your right)(?: \\w+)?",
    "one sided (?:weakness|numbness)",
  ],
  "severe headache": ["worst headache", "thunderclap headache", "(?:sudden|severe) headaches?"],
  "stiff neck": ["stiff(?:ness)?(?: \\w+){0,3} neck", "neck (?:\\w+ )?stiff(?:ness)?"],
  seizure: ["seizures?", "convulsions?", "having a fit"],
  "throat or tongue swelling": [
    "(?:swelling|swollen)(?: \\w+){0,4} (?:throat|tongue|lips?)",
    "(?:throat|tongue|lips?)(?: \\w+){0,3} (?:swelling|swollen|closing)",
    "anaphyla\\w+",
  ],
  "self-harm": ["suicid(?:e|al)", "(?:kill|harm|hurt)(?:ing)? (?:myself|yourself)", "end(?:ing)? (?:my|your) life"],
} as const satisfies Record<string, readonly string[]>;

export type Symptom = keyof typeof SYMPTOMS;

/** The list given to the second listen, word for word as in the measurements. */
export const KEYWORDS = [
  "chest pain",
  "chest tightness",
  "shortness of breath",
  "breathless",
  "trouble breathing",
  "can't breathe",
  "coughing up blood",
  "vomiting blood",
  "passed out",
  "fainted",
  "loss of consciousness",
  "slurred speech",
  "facial droop",
  "one-sided weakness",
  "worst headache",
  "stiff neck",
  "seizure",
  "swollen tongue",
  "throat closing",
  "suicidal",
];

const patterns = Object.entries(SYMPTOMS).map(
  ([name, forms]) => [name as Symptom, new RegExp(`\\b(?:${forms.join("|")})\\b`, "g")] as const,
);

export function normal(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2019']/g, "")
    .replace(/[^a-z0-9 ]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Every symptom the text mentions, also in "no chest pain". This is what the measurements count. */
export function mentions(text: string): Set<Symptom> {
  const plain = normal(text);
  return new Set(patterns.filter(([, form]) => plain.search(form) >= 0).map(([name]) => name));
}

// Only small words may sit between the "no" and the symptom. Anything else, as in
// "no idea why I have chest pain", and the symptom counts.
const DENIED =
  /\b(?:no|not|dont|doesnt|didnt|havent|hasnt|hadnt|isnt|wasnt|without|never|nor|deny|denies)(?: (?:a|an|any|the|my|in|of|or|have|has|had|having|got|get|getting|been|feel|felt|feeling|really|actual|real|sign|signs|sort|kind|fever|cough|nausea)){0,5} $/;
// "I've never had chest pain like this" is chest pain.
const WORSE = /\b(?:like this|like that|this bad|so bad|such|before|until|till)\b/;

/** What a caller says they have. "I don't have any chest pain" is not a chest pain, unless they also say they do. */
export function complaints(text: string): Set<Symptom> {
  const has = new Set<Symptom>();
  // Work clause by clause, so a "no" can't reach over a full stop or comma.
  for (const clause of text.split(/[.!?;,:]+/)) {
    const plain = normal(clause);
    for (const [name, form] of patterns) {
      for (const hit of plain.matchAll(form)) {
        const hedged = /^(?:cant|cannot|can not|couldnt)/.test(hit[0]);
        if (hedged || WORSE.test(plain) || !DENIED.test(plain.slice(0, hit.index))) has.add(name);
      }
    }
  }
  // A symptom split by punctuation, "pain, in my chest", still counts.
  for (const name of mentions(text)) {
    if (!has.has(name) && !text.split(/[.!?;,:]+/).some((clause) => mentions(clause).has(name))) has.add(name);
  }
  return has;
}

/** Where the first emergency phrase stands in the text, so a page can mark it. */
export function found(text: string): { from: number; to: number } | undefined {
  let first: { from: number; to: number } | undefined;
  for (const [, form] of patterns) {
    // The patterns are written for plain words, so let punctuation stand in for a space.
    const loose = new RegExp(form.source.replaceAll(" ", "[\\s,.;:-]+").replaceAll("cant", "can['\u2019]?t"), "i");
    const hit = loose.exec(text);
    if (hit && !(first && first.from <= hit.index)) first = { from: hit.index, to: hit.index + hit[0].length };
  }
  return first;
}
