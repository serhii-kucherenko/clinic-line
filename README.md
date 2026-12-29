<p align="center"><img src="docs/first-screen.png" width="100%" alt="They said tummy pain. The AI wrote chest pain. Three phone message slips for the same recording. The phone AI without a word list books a visit. The one with an emergency word list sends a nurse, stamped false alarm. The clinic line asks: did you say you have chest pain?"></p>

**A clinic phone line that asks before it acts on something nobody said.**

A phone AI that misses "chest pain" is dangerous, so teams give it a list of emergency words to listen for. I tested that fix on 57 recorded consultations. It caught three more real emergencies. It also made up nine that nobody mentioned, always in the exact words of the list.

This line keeps the gain and drops the false alarms. It listens to every sentence twice, once with the list and once without, and compares.

| What it heard                    | What it does                             |
| -------------------------------- | ---------------------------------------- |
| Both listens heard the emergency | Sends the caller to a nurse, now         |
| Only one heard it                | Asks: "Did you say you have chest pain?" |
| Neither heard it                 | Books a visit                            |

## The numbers

PriMock57: 57 practice consultations, 1,261 recordings, 151 mentions of an emergency symptom, turned into phone quality.

|                                                   | Real emergencies caught             | False alarms |
| ------------------------------------------------- | ----------------------------------- | ------------ |
| Phone AI, no word list                            | 143 of 151                          | 1            |
| Phone AI + word list, the usual fix               | 146 of 151                          | **10**       |
| **Clinic line**, same model                       | **146 of 151**, 3 of them by asking | **1**        |
| Bigger model + word list (Whisper large v3 turbo) | 147 of 151                          | 2            |

The first three rows use the same small speech model, Qwen3-ASR 0.6B. The bigger model barely has the problem. That is the point: you only know how your model behaves once you test it.

It asks about 1 question per 100 recordings. The one false alarm left may be a mistake in the written reference: all four versions heard "shortness of breath" there.

## A better score, and still blocked

The word list looks like an upgrade: more emergencies caught, fewer words wrong. [Plumbline](https://github.com/serhii-kucherenko/plumbline), my release test for AI agents, runs every recording through a new version and blocks it on a single emergency that nobody mentioned.

```
Phone AI + word list    BLOCK   9 recordings sent to a nurse for nothing
Clinic line             SHIP    no false alarms, nothing lost
```

The same test runs on every pull request here.

## Try it

Node 22.18 or newer. No key, no account.

```bash
npm install
npm run serve     # the page, on http://localhost:4180
npm run gate      # the release test, on all recordings
```

The page plays the recordings and takes a call from your own microphone. The speech model for that runs inside your browser, so your voice stays on your computer. The first call downloads about 85 MB.

## How it is built

| Where                                | What                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| [`src/line.ts`](src/line.ts)         | The line: compares the two listens, asks, decides. Fixed rules, no model                                |
| [`src/symptoms.ts`](src/symptoms.ts) | The emergency words, and how "no chest pain" is told apart from "chest pain"                            |
| [`site/`](site)                      | The page. `ears.ts` is the microphone, `listen.ts` runs the speech model                                |
| [`voice/`](voice)                    | Records the sentences the line says. The files are in `data/voice`                                      |
| [`suite/`](suite)                    | The release test for Plumbline                                                                          |
| [`measurements/`](measurements)      | How the speech models were measured. [`PLAN.md`](measurements/PLAN.md) was written before any model ran |
| [`data/`](data)                      | Every transcript behind the numbers, with names, addresses and birth dates taken out                    |

`npm test` counts the numbers above again from those transcripts, apart from Whisper's.

## Limits

- This is a demo, not a medical device.
- The people in the recordings play a role. They are not real patients, and some lines are the doctor's.
- The numbers count what is mentioned, also in "no chest pain". Telling the two apart happens after that, in the call.
- A question only helps if the caller answers it. The numbers don't measure that.
- If both listens miss an emergency, so does the line. That happened 5 times in 151.
- The microphone uses Whisper base, a small model that fits in a browser. The numbers are not about that one, and it may never make this mistake for you.

## Licence

Free to try, ask to use: see [LICENSE.md](LICENSE.md). Recordings: [PriMock57](https://github.com/babylonhealth/primock57), CC BY 4.0, see [data/CREDITS.md](data/CREDITS.md).
