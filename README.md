<p align="center"><img src="docs/first-screen.png" width="100%" alt="They said shortness of breath. The AI wrote we are the children of God. Three phone message slips for the same call: what was really said, what the phone AI wrote down, stamped lost and nobody knows, and the clinic line, which asked the AI twice, got two different answers and says it can't hear."></p>

**Your phone AI can't hear the caller. Does it tell you?**

On a bad line, a speech model doesn't go quiet. It writes a normal sentence that nobody said, and the call goes down as a normal visit. No error, no low score, nothing to look at afterwards.

This clinic phone line has one trick: **it asks twice.** A model that heard you writes the same words again. A model that is making it up mostly writes something new.

| The same call, over a bad line | What the AI wrote                                      |
| ------------------------------ | ------------------------------------------------------ |
| What was really said           | "Yes, yes, I've been having shortness of breath."      |
| First time                     | "And we are the children of God."                      |
| Second time                    | "I'm gonna go to the doctor."                          |
| What the line does             | "Sorry, I can't hear you well. Please say that again." |

## Who this is for

- **You run a phone AI**, in a clinic or anywhere a missed word costs something: find out what it does when it can't hear, before a caller does.
- **You are choosing a speech engine:** the usual scores are made on clear recordings. These calls are not clear.
- **You build voice agents:** the check is [about 60 lines](src/clear.ts), needs no training, and works with any engine that takes a word list.

## The numbers

<p align="center"><img src="docs/numbers.png" width="100%" alt="Where each call with an emergency ended up. The same figures are in the table below."></p>

<!-- numbers -->

| Engine                 | Line                               | Recordings | With an emergency | Lost without a word | Lost when asked twice | Said it can't hear | Test            |
| ---------------------- | ---------------------------------- | ---------- | ----------------- | ------------------- | --------------------- | ------------------ | --------------- |
| Qwen3-ASR 0.6B         | A good line                        | 1261       | 129               | 7                   | **4**                 | 12                 | limits set here |
| Qwen3-ASR 0.6B         | People talking behind you          | 200        | 59                | 42                  | **9**                 | 119                | **failed**      |
| Qwen3-ASR 0.6B         | Breaking up                        | 200        | 59                | 5                   | **2**                 | 5                  | passed          |
| Qwen3-ASR 0.6B         | Far from the phone, people talking | 429        | 129               | 129                 | **1**                 | 427                | limits set here |
| Whisper large v3 turbo | A good line                        | 1261       | 129               | 7                   | **4**                 | 9                  | passed          |
| Whisper large v3 turbo | People talking behind you          | 200        | 59                | 30                  | **14**                | 53                 | **failed**      |
| Whisper large v3 turbo | Breaking up                        | 200        | 59                | 7                   | **5**                 | 8                  | **failed**      |
| Parakeet TDT 0.6B v3   | A good line                        | 200        | 59                | 4                   | takes no word list    |                    |                 |
| Parakeet TDT 0.6B v3   | People talking behind you          | 200        | 59                | 35                  | takes no word list    |                    |                 |
| Parakeet TDT 0.6B v3   | Breaking up                        | 200        | 59                | 7                   | takes no word list    |                    |                 |

<!-- /numbers -->

**It fails with people talking behind the caller, and that's the useful part.** I wrote the rule and its pass marks down before playing it a line it hadn't seen: at most 6 of 100 emergencies lost, in [`CANT-HEAR.md`](measurements/CANT-HEAR.md). There it lost 9 of 59 with Qwen and 14 of 59 with Whisper, so 15 and 24 of 100. A phone AI that listens once loses 42 and 30, and asking twice sent nobody to a nurse for nothing, so it helps. It isn't enough.

Why: when a line is only half bad, both listens can get the same word wrong. "When I feel the shortness of breath" became "when I see the whole thing" and "when I feel the whole". Close enough to match, and the emergency is gone. You can play that call on the page.

So asking twice catches a line that's really broken. On a half bad line it helps, but it can't be the only safety net. I haven't touched the limits to make it pass. The two rows marked "limits set here" are where they come from, so those two prove nothing by themselves.

## A test you can run on your own engine

Play the calls to your engine twice, the second time with [the word list](src/symptoms.ts), and write one line of JSON for each recording:

```json
{ "id": "day4_consultation07_006", "plain": "what it wrote", "listed": "what it wrote the second time" }
```

```bash
npm run score -- your-engine.jsonl
```

It tells you how many emergencies were lost without a word, how many calls would go to a nurse for nothing, and how often the engine made something up.

## The release test

[Plumbline](https://github.com/serhii-kucherenko/plumbline), my test bench for AI agents, plays every recording to a new version of the line. It blocks the version if it sends a nurse for something nobody said, or loses an emergency that the version before it caught. It runs on every pull request.

SHIP means it is safer than the version before it. It doesn't mean it passes everywhere: see the failed rows above.

<!-- gate -->

| New version                    | Verdict   | Calls sent to a nurse for nothing | Emergencies it lost that were caught before |
| ------------------------------ | --------- | --------------------------------- | ------------------------------------------- |
| Phone AI + emergency word list | **BLOCK** | 175                               | 0                                           |
| Clinic line                    | **SHIP**  | 0                                 | 0                                           |

<!-- /gate -->

## Try it

Node 22.18 or newer. No key, no account.

```bash
npm install
npm run serve     # the page, on http://localhost:4180
npm run gate      # the release test
```

On the page you can switch a real recording between a good and a bad line while it plays, then call the clinic yourself and break your own line. The speech model for that runs inside your browser, so your voice stays on your computer. The first call downloads about 85 MB.

## How it is built

| Where                           | What                                                                                                                                                                   |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`src/clear.ts`](src/clear.ts)  | The check: do the two listens match, are there enough words, is it going round in circles                                                                              |
| [`src/line.ts`](src/line.ts)    | The call: nurse, visit, "I can't hear you", or a person. Fixed rules, no model                                                                                         |
| [`src/count.ts`](src/count.ts)  | Counts every number on the page and in this file                                                                                                                       |
| [`data/heard/`](data/heard)     | Every word every engine wrote                                                                                                                                          |
| [`site/`](site)                 | The page. `damage.ts` makes a line bad, `listen.ts` runs the speech model                                                                                              |
| [`suite/`](suite)               | The release test for Plumbline                                                                                                                                         |
| [`measurements/`](measurements) | How the engines were measured. [`PLAN.md`](measurements/PLAN.md) has the test, [`CANT-HEAR.md`](measurements/CANT-HEAR.md) the rule and its limits, both written first |

## What this doesn't prove

- This is a demo, not a medical device.
- The calls are [practice consultations](https://github.com/babylonhealth/primock57) played by doctors and volunteers, not real patients. I made the lines bad myself.
- Some of the words are the doctor's. The numbers count what is mentioned, whoever says it, also in "no chest pain".
- When both listens get a word wrong in the same way, the line doesn't notice. That's how it failed with people talking behind the caller.
- The numbers look at one recording at a time. They don't show whether a caller is heard better the second time.
- Only free speech models are in the numbers. Some paid ones forbid publishing test results in their terms, so test yours yourself.

## Licence

Free to try, ask to use: see [LICENSE.md](LICENSE.md). Recordings: PriMock57, CC BY 4.0, see [data/CREDITS.md](data/CREDITS.md).
