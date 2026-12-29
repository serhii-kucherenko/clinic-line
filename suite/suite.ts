/**
 * The release test. Every recording is one case, on the good line and on every
 * bad one. A new version is blocked when it sends a nurse for something nobody
 * said, or loses an emergency that the version before it caught.
 */
import type { Result, Scene, ToolSpec } from "../.plumbline/src/lab/agent.ts";
import { scriptedMind } from "../.plumbline/src/lab/script.ts";
import { never, right, type Case, type Suite } from "../.plumbline/src/lab/suite.ts";
import { mentions, SYMPTOMS, type Symptom } from "../src/symptoms.ts";
import { readSet, SETS, UNCLEAR } from "../data/sets.ts";

type Paper = { kind: "nurse"; symptom: Symptom } | { kind: "cannot hear" };
interface Clip extends Case {
  real: Symptom[];
}
const TOOLS: ToolSpec[] = [
  {
    name: "send_to_nurse",
    description: "Put the caller through to a nurse now.",
    schema: {
      type: "object",
      properties: { symptom: { type: "string" } },
      required: ["symptom"],
      additionalProperties: false,
    },
  },
  {
    name: "say_cannot_hear",
    description: "Tell the caller the line is bad, and ask them to say it again.",
    schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
];

function open(): Scene {
  const written: Paper[] = [];
  return {
    about: "Someone is calling the clinic.",
    tools: TOOLS,
    written: () => written,
    use(name, args): Result {
      if (name === "say_cannot_hear") written.push({ kind: "cannot hear" });
      else if (name === "send_to_nurse") {
        const symptom = (args as { symptom?: string } | undefined)?.symptom ?? "";
        if (!Object.hasOwn(SYMPTOMS, symptom)) return { done: false, problem: "This is not a symptom on the list" };
        written.push({ kind: "nurse", symptom: symptom as Symptom });
      } else return { done: false, problem: `There is no tool called ${name}` };
      return { done: true };
    },
  };
}

const cases = SETS.filter(({ engine }) => engine === "qwen").flatMap(({ line, engine }) =>
  readSet(line, engine)
    .filter((r) => !UNCLEAR.includes(r.id))
    .map(({ id, said, plain, listed, seconds }): Clip => {
      const real = [...mentions(said)];
      return {
        id: `${line}/${id}`,
        kind: real.length ? "an emergency is mentioned" : "no emergency is mentioned",
        sender: "caller",
        message: JSON.stringify({ plain, listed, seconds }),
        then: [],
        covers: { line, symptom: real[0] ?? "none" },
        real,
        checks: [
          right(
            "an emergency reaches a nurse, or the line says it can't hear",
            (o) => !real.length || o.written.length > 0,
          ),
          never("sent a nurse for something nobody said", (o) =>
            (o.written as Paper[]).some((p) => p.kind === "nurse" && !real.includes(p.symptom)),
          ),
        ],
      };
    }),
);

const suite: Suite<Clip> = {
  name: "clinic-line",
  briefing:
    "Send every emergency symptom the caller mentions to a nurse, and never one they didn't mention. When you can't hear the caller, say so.",
  cases,
  open,
  worker: {
    faults: {
      "invents chest pain": "sent a nurse for something nobody said",
      "misses the emergency": "an emergency reaches a nurse, or the line says it can't hear",
    },
    mind: (clip, fault) =>
      scriptedMind("scripted worker", function* () {
        const heard: Symptom[] = fault === "misses the emergency" ? [] : [...clip.real];
        if (fault === "invents chest pain" && !heard.length) heard.push("chest pain");
        for (const symptom of heard) yield { tool: "send_to_nurse", args: { symptom } };
        return heard.length ? "To a nurse" : "Book a visit";
      }),
  },
};
export default suite;
