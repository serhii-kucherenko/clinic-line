# "I can't hear you": the rule and its test

Written 2026-12-29, after the good line and the worst line (A4) with Qwen3-ASR, and before any text from another bad line was read. Only one thing was known about those: a count of the first 244 clips of A1 with Qwen's first listen (71 of 95 mentions missed). Do not change the limits after seeing results. If something must change, add a dated note at the bottom.

## The rule

Every recording is written down twice by the same engine, without and with the emergency word list. The code is `src/clear.ts` and `src/line.ts`.

1. Both texts have the same emergency: a nurse.
2. Otherwise the line says it can't hear when any of these is true:
   - only one text has an emergency
   - the two texts share less than 80% of their words, in order (`SAME`)
   - a text has fewer than 0.8 words for each second of the recording (`PACE`)
   - a text of 12 words or more has fewer than 40% different words (`FRESH`)
3. Otherwise: a normal visit.

## Where the limits come from

The good line (1,261 recordings) and A4 (429), both with Qwen.

| | Good line | A4 |
|---|---|---|
| Says it can't hear | 12 of 1,261 | 427 of 429 |
| Emergencies lost without a word | 4 of 129 | 1 of 129 |
| Nurse for something nobody said | 1 | 0 |

These numbers were used to set the limits, so they don't prove the rule.

## The test

The 200 clips of the shorter test in `PLAN.md`. Unseen are A1 and A3 with Qwen, and every line with Whisper large-v3-turbo, also the good one. The same limits for both engines.

The rule holds for an engine on a line when:

1. at most 6 of 100 recordings with an emergency are lost without a word,
2. at most 0.5 of 100 recordings get a nurse for something nobody said,
3. on the good line, it says it can't hear in at most 3 of 100 recordings.

Every result is published, also a failed one. Parakeet takes no word list, so it is only counted as it is.

What this can't show: words that both listens get wrong in the same way.
