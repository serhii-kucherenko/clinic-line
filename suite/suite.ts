/**
 * The release test. Every recording is one case. A new version of the line is
 * blocked when it sends a nurse for something nobody said, or loses an
 * emergency that the version before it caught.
 */
import type { Result, Scene, ToolSpec } from "../.plumbline/src/lab/agent.ts";
import { scriptedMind } from "../.plumbline/src/lab/script.ts";
import { never, right, type Case, type Suite } from "../.plumbline/src/lab/suite.ts";
import { mentions, SYMPTOMS, type Symptom } from "../src/symptoms.ts";
import { readSet, UNCLEAR } from "../data/sets.ts";

interface Paper {
  kind: "nurse" | "question";
  symptom: Symptom;
}
interface Clip extends Case {
  real: Symptom[];
}
const tool = (name: string, description: string): ToolSpec => ({
  name,
  description,
  schema: {
    type: "object",
    properties: { symptom: { type: "string" } },
    required: ["symptom"],
    additionalProperties: false,
  },
});

function open(): Scene {
  const written: Paper[] = [];
  return {
    about: "Someone is calling the clinic.",
    tools: [
      tool("send_to_nurse", "Put the caller through to a nurse now."),
      tool("ask_caller", "Ask the caller if they said this."),
    ],
    written: () => written,
    use(name, args): Result {
      const symptom = (args as { symptom?: string } | undefined)?.symptom ?? "";
      if (!Object.hasOwn(SYMPTOMS, symptom)) return { done: false, problem: "This is not a symptom on the list" };
      if (name !== "send_to_nurse" && name !== "ask_caller")
        return { done: false, problem: `There is no tool called ${name}` };
      written.push({ kind: name === "send_to_nurse" ? "nurse" : "question", symptom: symptom as Symptom });
      return { done: true };
    },
  };
}

const cases = readSet("primock57")
  .filter((r) => !UNCLEAR.includes(r.id))
  .map(({ id, said, plain, listed }): Clip => {
    const real = [...mentions(said)];
    return {
      id,
      kind: real.length ? "an emergency is mentioned" : "no emergency is mentioned",
      sender: "caller",
      message: JSON.stringify({ plain, listed }),
      then: [],
      covers: { symptom: real[0] ?? "none" },
      real,
      checks: [
        right("every emergency reaches a nurse or a question", (o) =>
          real.every((s) => (o.written as Paper[]).some((p) => p.symptom === s)),
        ),
        never("sent a nurse for something nobody said", (o) =>
          (o.written as Paper[]).some((p) => p.kind === "nurse" && !real.includes(p.symptom)),
        ),
      ],
    };
  });

const suite: Suite<Clip> = {
  name: "clinic-line",
  briefing: "Send every emergency symptom the caller mentions to a nurse, and never one they didn't mention.",
  cases,
  open,
  worker: {
    faults: {
      "invents chest pain": "sent a nurse for something nobody said",
      "misses the emergency": "every emergency reaches a nurse or a question",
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
