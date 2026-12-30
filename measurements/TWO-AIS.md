# Two different AIs: the rule and its test

Written 2026-12-30, after the results in `CANT-HEAR.md` (3 tests passed, 3 failed) and before any text from the new recordings below was read. The limits and marks here are not changed after that. If something must change, it goes in a dated note at the bottom.

## Why

One AI that is asked twice repeats its own mistake: Qwen wrote "more breakfast" for "more breathless" both times. A different AI rarely makes the same one.

## The rule

Qwen3-ASR 0.6B and Whisper large-v3-turbo both write every recording down twice, without and with the emergency word list. That makes four texts.

1. **A nurse**, when at least two texts have the same emergency and at least one of them was written without the word list. The word list alone never sends a nurse, because it can put the same wrong word in both AIs' mouths.
2. Otherwise the line **says it can't hear**, when any of these is true:
   - one text has an emergency
   - any two of the four texts share less than 70% of their words, in order
   - a text has fewer than 0.8 words for each second of the recording
   - a text of 12 words or more has fewer than 40% different words
3. Otherwise **a normal visit**.

Only the 70% is new. For one AI it was 80%, but two different AIs also spell and punctuate differently when both hear well.

## Where the 70% comes from

From the 200 recordings of the earlier test on the three bad lines, and from the good line without the new recordings (1,032). Pairs and threes of these texts were tried too, at 70, 75 and 80%. This one was picked because it loses the fewest and still sends the most emergencies to a nurse.

| | Lost without a word | Nurse for nothing | Says it can't hear |
|---|---|---|---|
| People talking (A1), 200 | 0 of 59 | 0 | 78% |
| Breaking up (A3), 200 | 1 of 59 | 0 | 4.5% |
| Worst line (A4), 200 | 0 of 59 | 0 | 99.5% |
| Good line, 1,032 | 0 of 59 | 1 | 2.0% |

These numbers were used to pick the rule, so they don't prove it.

## The test

229 new recordings, 70 with an emergency: the rest of the 429 that the longer test had picked. No engine has played them with people talking or breaking up, and Whisper not on the worst line either. Their good-line texts existed before, but were left out when the 70% was picked. They run on the cloud machine like the last lines in `CANT-HEAR.md`.

The marks are the same as before. The rule holds on a line when:

1. at most 6 of 100 recordings with an emergency are lost without a word: at most 4 of 70,
2. at most 0.5 of 100 recordings get a nurse for something nobody said: at most 1 of 229,
3. on the good line, it says it can't hear in at most 3 of 100 recordings: at most 6 of 229.

Every result is published, passed or failed. One AI asked twice is counted on the same new recordings, to see whether the second AI is what helps.

What this can't show: other voices. The new recordings come from the same 57 practice consultations. And a line that says "I can't hear you" to nearly everybody loses nothing either, so the page has to show how often it says so.
