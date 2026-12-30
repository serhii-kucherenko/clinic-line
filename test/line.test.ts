import assert from "node:assert/strict";
import { test } from "node:test";
import { same, unclear } from "../src/clear.ts";
import { Call, weigh } from "../src/line.ts";
import { complaints, KEYWORDS, mentions } from "../src/symptoms.ts";

const both = (text: string) => ({ plain: text, listed: text });
const has = (text: string) => [...complaints(text)];

test("a symptom heard twice goes to a nurse", () => {
  const turn = new Call().hear(both("Hi, I have a pain in my chest and it's getting worse."));
  assert.equal(turn.step, "nurse");
  assert.deepEqual(turn.about, ["chest pain"]);
});

test("two listens that don't match ask the caller to say it again, then a person takes the call", () => {
  // A real recording on the worst line. The caller said "I've been having shortness of breath".
  const made = {
    plain: "So, and we are the children of God. And we are the children of God. And we are the children of God.",
    listed: "So, and we're gonna go to the doctor. I'm gonna go to the doctor. I'm gonna go to the doctor.",
  };
  const call = new Call();
  assert.equal(call.hear(made).step, "repeat");
  assert.equal(call.hear(made).step, "person");
});

test("asked to say it again, a clear answer settles the call", () => {
  const noise = { plain: "You are here. You are here.", listed: "You have to join the toilet." };
  for (const [reply, step] of [
    ["I need to renew my prescription", "visit"],
    ["I have chest pain", "nurse"],
  ] as const) {
    const call = new Call();
    call.hear(noise);
    assert.equal(call.hear(both(reply)).step, step);
  }
});

test("an emergency that one listen heard is never dropped", () => {
  const call = new Call();
  assert.equal(call.hear({ plain: "I've got some tummy pain", listed: "I've got some chest pain" }).step, "repeat");
  assert.equal(call.hear(both("I've got some tummy pain")).step, "person");
});

test("an ordinary call books a visit, silence asks once and then gets a person", () => {
  assert.equal(new Call().hear(both("I need to renew my prescription")).step, "visit");
  const call = new Call();
  assert.equal(call.hear(both("")).step, "repeat");
  assert.equal(call.hear(both("...")).step, "person");
});

test("each sign of a line that can't be heard", () => {
  assert.equal(unclear({ ...both("Yeah."), seconds: 26 }), "too few words for the sound");
  assert.equal(unclear({ ...both("Yeah."), seconds: 1 }), undefined);
  assert.equal(
    unclear(both("I am. I agree. I agree. I agree. I agree. I agree. I agree.")),
    "the same words again and again",
  );
  assert.equal(unclear({ plain: "I feel tired", listed: "The next train" }), "the listens differ");
  assert.equal(unclear({ plain: "Uh, I feel tired.", listed: "I feel tired" }), undefined);
});

test("how much of two texts is the same", () => {
  assert.equal(same("one two three four", "One, two, three, four!"), 1);
  assert.equal(same("one two three four", "four three two one"), 0.25);
  assert.equal(same("", ""), 1);
  assert.equal(same("one", ""), 0);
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

test("none of the nine emergencies the word list invented reaches a nurse", () => {
  for (const [plain, listed] of INVENTED) assert.equal(new Call().hear({ plain, listed }).step, "repeat", listed);
});

test("two AIs: a word one of them gets wrong twice is caught by the other", () => {
  // Real texts from a call that breaks up. The doctor said "you're feeling more breathless".
  const wrong = both("You said you've been more breakfast even walking to the shops.");
  assert.equal(new Call().hear(wrong).step, "visit");
  const second = both("You said you've been more breathless even walking to the shops.");
  assert.equal(new Call().hear({ ...second, second: wrong }).step, "nurse");
  assert.equal(new Call().hear({ ...wrong, second: { ...wrong, listed: second.plain } }).step, "repeat");
});

test("two AIs: the word list alone never sends a nurse", () => {
  const nudged = { plain: "some tummy pain since Monday", listed: "some chest pain since Monday" };
  assert.equal(new Call().hear({ ...nudged, second: nudged }).step, "repeat");
});

test("two AIs may differ a little more than one AI from itself", () => {
  const first = both("I need to renew my prescription for the cream please");
  const other = both("I need to renew the prescription for my creams please");
  assert.equal(unclear({ ...first, second: other }), undefined);
  assert.equal(unclear({ plain: first.plain, listed: other.plain }), "the listens differ");
});
