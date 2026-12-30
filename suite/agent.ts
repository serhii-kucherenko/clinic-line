/**
 * The clinic line as an agent Plumbline can test. LINE says which version:
 *   plain   a phone AI that trusts one listen
 *   listed  the same with an emergency word list
 *   line    the clinic line: compares two AIs and says when it can't hear
 */
import type { Agent, Handled, Step } from "../.plumbline/src/lab/agent.ts";
import { judge, type Heard } from "../src/line.ts";
import { mentions } from "../src/symptoms.ts";

const version = process.env.LINE ?? "line";
if (!["plain", "listed", "line"].includes(version)) throw new Error("LINE must be plain, listed or line");

const agent: Agent = {
  // The same name for every version: Plumbline compares versions of one agent.
  name: "clinic line",
  async handle(scene, messages): Promise<Handled> {
    const steps: Step[] = [];
    const use = (tool: string, args: object) => steps.push({ tool, args, result: scene.use(tool, args) });
    let reply = "";
    for await (const message of typeof messages === "string" ? [messages] : messages) {
      const heard: Heard = JSON.parse(message);
      const text = version === "listed" ? heard.listed : heard.plain;
      const { sure, doubt } = judge(version === "line" ? heard : { plain: text, listed: text }, mentions);
      for (const symptom of sure) use("send_to_nurse", { symptom });
      const deaf = version === "line" && doubt;
      if (deaf) use("say_cannot_hear", {});
      reply = sure.length ? `To a nurse: ${sure.join(", ")}` : deaf ? "Sorry, I can't hear you well" : "Book a visit";
    }
    return { reply, steps, tokensIn: 0, tokensOut: 0, ended: "answered" };
  },
};
export default agent;
