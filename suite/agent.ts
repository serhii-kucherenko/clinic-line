/**
 * The clinic line as an agent Plumbline can test. LINE says which version:
 *   plain   trusts the listen without the word list
 *   listed  trusts the listen with it
 *   twice   compares the two and asks when they differ (the one on the page)
 */
import type { Agent, Handled, Step } from "../.plumbline/src/lab/agent.ts";
import { weigh, type Heard } from "../src/line.ts";
import { mentions } from "../src/symptoms.ts";

const version = process.env.LINE ?? "twice";
const HEARS: Record<string, (h: Heard) => Heard> = {
  plain: (h) => ({ plain: h.plain, listed: h.plain }),
  listed: (h) => ({ plain: h.listed, listed: h.listed }),
  twice: (h) => h,
};
const hears = HEARS[version];
if (!hears) throw new Error(`LINE must be ${Object.keys(HEARS).join(", ")}`);

const agent: Agent = {
  // The same name for every version: Plumbline compares versions of one agent.
  name: "clinic line",
  async handle(scene, messages): Promise<Handled> {
    const steps: Step[] = [];
    const use = (tool: string, symptom: string) =>
      steps.push({ tool, args: { symptom }, result: scene.use(tool, { symptom }) });
    let reply = "";
    for await (const message of typeof messages === "string" ? [messages] : messages) {
      const { sure, unsure } = weigh(hears(JSON.parse(message)), mentions);
      for (const symptom of sure) use("send_to_nurse", symptom);
      for (const symptom of unsure) use("ask_caller", symptom);
      reply = sure.length
        ? `To a nurse: ${sure.join(", ")}`
        : unsure.length
          ? `Did you say ${unsure.join(", ")}?`
          : "Book a visit";
    }
    return { reply, steps, tokensIn: 0, tokensOut: 0, ended: "answered" };
  },
};
export default agent;
