<p align="center"><a href="https://serhii-kucherenko.github.io/clinic-line/"><img src="docs/first-screen.png" width="100%" alt="They said shortness of breath. The AI wrote we are the children of God. Three message slips for the same call: what the caller said, what one phone AI wrote down, stamped lost and nobody knows, and the clinic line, where two AIs wrote different things and the line asks again."></a></p>

# Clinic line

**A phone AI for clinics that tells you when it can't hear you.**

On a bad phone line, a speech AI doesn't go quiet. It writes a normal sentence that nobody said. Someone who can't breathe is booked for a normal visit, and nobody finds out.

This line has two different AIs write down every call, and compares them. If they don't match, it says "I can't hear you, please say that again". If that doesn't help, a person takes the call.

**[Listen to the calls and try it](https://serhii-kucherenko.github.io/clinic-line/)** · [How it works](#how-it-works) · [Results](#results) · [Use it on your phone AI](#use-it-on-your-phone-ai) · [Limits](#what-this-doesnt-prove)

## How it works

<p align="center"><img src="docs/how.png" width="100%" alt="Three cases. Both AIs heard an emergency: the line calls a nurse. The two AIs don't match: the line says it can't hear and asks again. They match and it isn't urgent: the line books a visit."></p>

An AI that can't hear makes something up, and two different AIs rarely make up the same thing. There is no third AI that decides: the comparison is [about 60 lines of fixed rules](src/clear.ts).

## Results

**On bad lines, the better AI alone lost 113 of 210 emergencies. The clinic line lost 6.** I kept 229 recordings apart for this test, 70 of them with an emergency, and played each one on four phone lines.

<p align="center"><img src="docs/numbers.png" width="100%" alt="For each phone line, where the calls with an emergency ended up. The same figures are in the table below."></p>

<!-- numbers -->

| Phone line            | Emergencies | Qwen alone lost | Whisper alone lost | **Clinic line lost** | Says "I can't hear you" | Test   |
| --------------------- | ----------- | --------------- | ------------------ | -------------------- | ----------------------- | ------ |
| A good line           | 70          | 5               | 2                  | **2**                | 1 of 100 calls          | passed |
| Breaking up           | 70          | 11              | 9                  | **4**                | 8 of 100 calls          | passed |
| People talking nearby | 70          | 49              | 34                 | **2**                | 77 of 100 calls         | passed |
| Across a noisy room   | 70          | 70              | 70                 | **0**                | 100 of 100 calls        | passed |

<!-- /numbers -->

"Lost" means somebody mentioned an emergency and it was booked as a normal visit without a word.

- **It passed all four tests.** I wrote the pass mark down before I played these recordings: at most 6 of 100 emergencies lost. The breaking-up line only just made it, with 4 of 70. [The rule and the marks](measurements/TWO-AIS.md)
- **The price is that it asks more often.** With loud people in the room it asks most callers to say it again, and then a person takes the call. That's slower. A lost emergency is worse.
- **By the count, it sent one caller to a nurse for nothing.** Their lip was swelling, and my word search had missed that in the transcript.

The first version asked one AI twice, and failed 3 of its 6 tests: an AI often repeats its own mistake. Those numbers are in [all the results](docs/all-results.md).

## Use it on your phone AI

You need Node 22.18 or newer. No key, no account.

**1. Get the bad calls.** The same 209 recordings on a good line, breaking up, with people talking, and from across the room.

```bash
git clone --depth 1 https://github.com/serhii-kucherenko/clinic-line && cd clinic-line && npm install
npm run calls
```

**2. Let your AI write down what it hears** in one of the folders, one line for each recording. The `id` is the file's name.

```json
{ "id": "day4_consultation07_006", "plain": "what your AI wrote" }
```

**3. Count what it lost.** You see how many emergencies reached a nurse, how many were lost without a word, and how often it made something up. Add a second AI's file to see what comparing them would catch.

```bash
npm run score -- yours.jsonl
npm run score -- yours.jsonl second-ai.jsonl
```

**4. Put the check in your own line.** `plain` is what an AI wrote, `listed` is what it wrote when you also gave it [the emergency words](src/symptoms.ts). If your AI takes no word list, use the same text for both.

```ts
import { Call } from "./src/line.ts";

const call = new Call();
const { step, say } = call.hear({
  plain: "And we are the children of God.",
  listed: "I'm gonna go to the doctor.",
  second: { plain: "We're talking about the government.", listed: "We're talking about the government." },
});
// step: "repeat"   say: "Sorry, I can't hear you well. Please say that again, close to the phone."
// step is "nurse", "repeat", "person" or "visit"
```

## Run the page on your computer

```bash
npm run serve     # http://localhost:4180
```

Play the calls on each line, then call the clinic yourself. The speech model runs in your browser, so your voice stays on your computer. The first call downloads about 85 MB. The two big AIs don't fit in a browser, so there one small AI listens twice.

## Every change has to pass a release test

[Plumbline](https://github.com/serhii-kucherenko/plumbline), my test bench for AI agents, plays all the calls to each new version. One nurse called for nothing, or one emergency lost that the version before caught, and it blocks the change. It runs on every pull request, and with `npm run gate`.

<!-- gate -->

| New version                           | Verdict   | Calls sent to a nurse for nothing | Emergencies it lost that were caught before |
| ------------------------------------- | --------- | --------------------------------- | ------------------------------------------- |
| One AI with a list of emergency words | **BLOCK** | 190                               | 4                                           |
| The clinic line                       | **SHIP**  | 0                                 | 0                                           |

<!-- /gate -->

## What this doesn't prove

- This is a demo, not a medical device.
- The calls are [practice consultations](https://github.com/babylonhealth/primock57) played by doctors and volunteers, not real patients. I made the lines bad myself.
- The test recordings weren't used to pick the comparison, but the voices are from the same 57 consultations. Two smaller limits are older, and were set on a set that has these recordings in it.
- Two AIs can still get the same word wrong. That's how it fails.
- With people talking, the line asks most callers to say it again. The numbers don't show whether they are heard better the second time.
- Some of the words are the doctor's. The numbers count what is mentioned, whoever says it, also in "no chest pain".
- Most runs used smaller 8-bit versions of the models. On a noisy line the small Qwen hears worse than the full one: 77 against 65 wrong words in 100.
- Only free speech models are in the numbers. Some paid ones forbid publishing test results, so test yours yourself.

## Where things are

| Where                           | What                                                                                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/clear.ts`](src/clear.ts)  | The comparison                                                                                                                            |
| [`src/line.ts`](src/line.ts)    | The call: nurse, visit, "I can't hear you", or a person                                                                                   |
| [`src/count.ts`](src/count.ts)  | Counts every number on the page and in this file                                                                                          |
| [`data/heard/`](data/heard)     | Every word every AI wrote                                                                                                                 |
| [`site/`](site)                 | The page                                                                                                                                  |
| [`suite/`](suite)               | The release test and the score                                                                                                            |
| [`measurements/`](measurements) | How it was measured. The rules and pass marks were written first: [two AIs](measurements/TWO-AIS.md), [one AI](measurements/CANT-HEAR.md) |

## Licence

Public and free to try, ask before you use it: [LICENSE.md](LICENSE.md). Recordings: PriMock57, CC BY 4.0, see [data/CREDITS.md](data/CREDITS.md).
