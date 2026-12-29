import assert from "node:assert/strict";
import { test } from "node:test";
import { Call, weigh } from "../src/line.ts";
import { complaints, KEYWORDS, mentions } from "../src/symptoms.ts";

const both = (text: string) => ({ plain: text, listed: text });
const has = (text: string) => [...complaints(text)];

test("a symptom heard twice goes to a nurse", () => {
  const turn = new Call().hear(both("Hi, I have a pain in my chest and it's getting worse."));
  assert.equal(turn.step, "nurse");
  assert.deepEqual(turn.about, ["chest pain"]);
});

test("a symptom only the list heard is asked about, and a no books a visit", () => {
  const call = new Call();
  const turn = call.hear({ plain: "I've got some tummy pain", listed: "I've got some chest pain" });
  assert.equal(turn.step, "ask");
  assert.match(turn.say, /chest pain\?/);
  assert.equal(call.hear(both("No, tummy pain.")).step, "visit");
});

test("a yes, or anything unclear, goes to a nurse", () => {
  for (const reply of [
    "Yes",
    "Um, yeah I did",
    "What?",
    "",
    "I don't know",
    "Not sure",
    "No, well, yes",
    "The last one",
    "No, it's more like I can't breathe",
  ]) {
    const call = new Call();
    call.hear({ plain: "it hurts here", listed: "chest pain here" });
    assert.equal(call.hear(both(reply)).step, "nurse", reply);
  }
});

test("a no that only one listen heard does not stand the nurse down", () => {
  const call = new Call();
  call.hear({ plain: "it hurts here", listed: "chest pain here" });
  assert.equal(call.hear({ plain: "No", listed: "Yes" }).step, "nurse");
});

test("two doubts are asked about one at a time", () => {
  const call = new Call();
  const first = call.hear({ plain: "I felt odd", listed: "I passed out with chest pain" });
  assert.equal(first.step, "ask");
  const second = call.hear(both("No"));
  assert.equal(second.step, "ask");
  assert.notEqual(second.say, first.say);
  assert.equal(call.hear(both("No")).step, "visit");
});

test("an ordinary call books a visit, silence asks once and then gets a nurse", () => {
  assert.equal(new Call().hear(both("I need to renew my prescription")).step, "visit");
  const call = new Call();
  assert.equal(call.hear(both("")).step, "repeat");
  assert.equal(call.hear(both("...")).step, "nurse");
});

test("what a caller denies is not a complaint", () => {
  for (const text of [
    "I don't have any chest pain",
    "No chest pain, just a cough",
    "I have a cough but no shortness of breath",
    "It's not in my chest",
  ])
    assert.deepEqual(has(text), [], text);
});

test("a no does not hide a real complaint", () => {
  for (const text of [
    "No, I have chest pain",
    "It's not my arm but chest pain",
    "I can't breathe",
    "No fever. Chest pain since last night",
    "I don't know, I just have chest pain",
    "There's pain, in my chest",
  ])
    assert.ok(has(text).length === 1, text);
});

test("mentions count denied symptoms too, as the measurements do", () => {
  assert.deepEqual([...mentions("any chest pain at all?")], ["chest pain"]);
  for (const word of KEYWORDS) assert.ok(mentions(word).size, word);
});

test("weighing can count mentions instead of complaints", () => {
  const w = weigh({ plain: "no chest pain", listed: "no chest pain" }, mentions);
  assert.deepEqual(w, { sure: ["chest pain"], unsure: [] });
});

// What the model wrote on nine real recordings from PriMock57 (CC BY 4.0), first
// without the emergency word list and then with it. Nobody mentions an emergency.
const INVENTED = [
  ["some chronic pain", "some chest pain"],
  ["a tummy pain", "a chest pain"],
  ["the last thing in my lower tummy", "the chest pain in my lower stomach"],
  ["any next Christmas at all", "any chest pain at all"],
  ["some tightness", "some chest pain"],
  ["the elbows you got touch that", "the elbows you got chest pain"],
  ["some kind of cough or any feeling", "some kind of coughing up blood feeling"],
  ["Switched out", "Fainted"],
  ["when you passed stool", "when you passed out"],
] as const;

test("all nine emergencies the word list invented are asked about, not acted on", () => {
  for (const [plain, listed] of INVENTED) assert.equal(new Call().hear({ plain, listed }).step, "ask", listed);
});
