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

## Notes added later

**First results on unseen sets, added 2026-12-29. The limits are unchanged.**

| | Lost without a word | Nurse for nothing | Says it can't hear | Verdict |
|---|---|---|---|---|
| Whisper, good line, 1,261 recordings | 4 of 129 | 2 (0.16 in 100) | 9 (0.7 in 100) | passed |
| Qwen, A1, the 200 clips | 9 of 59 (15 in 100) | 0 | 119 | **failed**, mark 1 |
| Whisper, A1, the 200 clips | 14 of 59 (24 in 100) | 0 | 53 | **failed**, mark 1 |

On A1 a line that trusts one listen of Qwen loses 42 of 59, or 20 of 59 with the word list, which also sends 24 recordings to a nurse for nothing. For Whisper it is 30, and 22 with the list and 1 for nothing. In all lost recordings the two texts share at least 80% of their words: both listens got the emergency wrong, and the rest matched. This is what the last line above warns about.

**The rest runs on another computer, added 2026-12-30 before any text of A3, or of A4 with Whisper, was read.** The Mac ran out of memory, so A3 (all engines), A4 with Whisper, and Parakeet run on a cloud machine.

- Sound: the same clips, cut points, noise and dropouts, from the same seed. The recordings come from the dataset's own two-channel files, added up. The check clips are as long as the Mac's to the sample and within 0.3% as loud, but not the same to the last bit.
- Engines: the same models in their 8-bit versions from sherpa-onnx, on a processor instead of a graphics chip, with the same word list, one listen without it and one with it, no sampling, at most 256 new tokens.
- Check first: Qwen and Whisper hear the first 48 clips of A1 again, both times. The new results count if, on those, the clinic line loses at most 2 emergencies more or fewer than with the Mac's texts, for each engine. The numbers of this check are published either way.
- Limits, marks, clips and counting stay as they are.

**The check, added 2026-12-30.** The first 48 clips of A1, 19 with an emergency. Both engines are within the bar, so the new results count.

| | Lost by the clinic line: Mac | Cloud | Lost with one listen: Mac | Cloud | Different words, no list: Mac | Cloud |
|---|---|---|---|---|---|---|
| Qwen | 2 of 19 | 3 of 19 | 10 | 12 | 65% | 77% |
| Whisper | 4 of 19 | 4 of 19 | 9 | 9 | 55% | 51% |

Nobody was sent to a nurse for nothing on either computer. The 8-bit Qwen hears worse than the full one on a noisy line, so its results from the cloud may look a little worse than the full model would. "Different words" is the word error rate against the reference.

**The last lines, added 2026-12-30. The limits are unchanged.** The 200 clips, 59 with an emergency, all made on the cloud machine with the 8-bit engines.

| | Lost without a word | Nurse for nothing | Says it can't hear | Verdict |
|---|---|---|---|---|
| Qwen, A3 | 2 of 59 (3.4 in 100) | 0 | 5 | passed |
| Whisper, A3 | 5 of 59 (8.5 in 100) | 0 | 9 | **failed**, mark 1 |
| Whisper, A4 | 0 of 59 | 0 | 199 | passed |

With one listen the same engines lose 5, 7 and 58 of 59. With one listen and the word list they lose 2, 5 and 57, and on A4 that also sends 8 recordings to a nurse for nothing. So on A3 the second listen adds nothing over the word list alone.

Parakeet, one listen, loses 4 of 59 on the good line (from the Mac), 35 on A1, 7 on A3 and 59 on A4. On A4 it wrote nothing at all for 50 of 200 recordings, and other engines always wrote something.

All together on lines and engines the limits were not set on: 3 passed, 3 failed.

**The last lines, added 2026-12-30. The limits are unchanged.** The 200 clips, 59 with an emergency, all made on the cloud machine with the 8-bit engines.

| | Lost without a word | Nurse for nothing | Says it can't hear | Verdict |
|---|---|---|---|---|
| Qwen, A3 | 2 of 59 (3.4 in 100) | 0 | 5 | passed |
| Whisper, A3 | 5 of 59 (8.5 in 100) | 0 | 8 | **failed**, mark 1 |
| Whisper, A4 | 0 of 59 | 0 | 199 | passed |

With one listen the same engines lose 5, 7 and 58 of 59. With one listen and the word list they lose 2, 5 and 57, so on A3 the second listen loses no fewer than the word list alone. On A4 the word list also sends 8 recordings to a nurse for nothing, and the clinic line none.

Parakeet, one listen, loses 4 of 59 on the good line (from the Mac), 35 on A1, 7 on A3 and 59 on A4. On A4 it wrote nothing at all for 50 of the 200 recordings. The other two engines always wrote something.

On the lines and engines the limits were not set on: 3 passed, 3 failed.

The numbers are counted on the published texts, where names, dates and addresses are replaced by marks. That can make two listens match that didn't: Whisper on A3 says it can't hear in 9 recordings before the names are replaced and in 8 after. The lost emergencies are the same.

The scripts of the cloud run are in `measurements/cloud/`: `sound.py` makes the sound, `queue.sh` plays it to the engines. The models are the 8-bit ones from the `asr-models` release of [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models).
