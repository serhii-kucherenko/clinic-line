# Clinic line: does a LoRA earn its place?

Written 2026-12-28, before any model was run. Do not change the rule after seeing results. If something must change, add a dated note at the bottom.

## Question
On phone-quality speech, does a small speech model with a LoRA catch more emergency symptoms than a normal speech model that is simply given a list of keywords?

## Recordings
| Use | Set | Why |
|---|---|---|
| Train | Fareez, 90% of the interviews | 272 role-played interviews, CC0, many about chest pain and breathing |
| Tune settings, pick the baseline | Fareez, other 10% | Split by interview. The set has no speaker names, so a voice may appear on both sides |
| Final test 1 | PriMock57, all 57 | Other people, British clinic calls, CC BY 4.0. Never used for training or tuning |
| Final test 2 | Eka medical, all English clips | Indian accents, mostly short dictation, MIT. Never used for training or tuning |

All recordings are role-played or dictated. None is a real patient call, and the public page must say so.

Every clip is also turned into phone quality with `phone.sh`. The rule below is judged on phone quality. Clean audio is reported beside it.

## Systems
1. Qwen3-ASR-0.6B
2. Qwen3-ASR-0.6B with the keyword list
3. Whisper large-v3-turbo
4. Whisper large-v3-turbo with the keyword list
5. CobuildX medical LoRA, already public
6. Our LoRA on Qwen3-ASR-0.6B
7. Our LoRA with the keyword list

The keyword list is `KEYWORDS` in `phrases.py`, the same for every system. Paid services such as Deepgram are not in this test, so nothing may be claimed about them.

## What is counted
- **Caught:** the reference mentions an emergency symptom from `phrases.py`, and the transcript of the same clip mentions the same one.
- **False alarm:** the transcript mentions one that the reference does not.
- **Word errors:** all clips, and clips of five words or fewer on their own.

"No chest pain" counts as a mention: this test is about hearing. Deciding what it means is a later step.

## Rule
The baseline is whichever of systems 1 to 4 catches the most on the tuning set. Our entry is 6 or 7, also picked on the tuning set. Then both final tests are run once.

**Keep the LoRA** only if all of these hold on PriMock57 in phone quality:
1. It catches more, and the 95% range of the gain (resampling whole consultations) stays above zero.
2. False alarms rise by no more than 1 per 100 clips.
3. Word errors rise by no more than 1 point, and by no more than 2 points on short clips.

And on Eka it must not catch fewer than the baseline.

**No verdict** if PriMock57 has fewer than 100 emergency mentions. Then more recordings are needed.

**Drop the LoRA** in every other case. The demo is then built on the best normal model with the keyword list.

## Known risks
- The normal models may already catch nearly everything, which leaves no room for a gain. That is a drop, not a reason to change the test.
- "Right lower chest pain" was misheard by Whisper turbo in a published test. Qwen3-ASR may hear it correctly without any LoRA.

## Notes added later
**Early stop, added 2026-12-28 after the tuning results and before any final-set run.** The baseline runs first on PriMock57 in phone quality. It is scored against a perfect transcript, the reference itself. If even that doesn't pass the first check of the rule, no LoRA can pass, so the LoRA is dropped without training. Otherwise the plan goes on unchanged.

**Second question, separate from the LoRA verdict, added 2026-12-28.** Ask-back rule, written after the PriMock57 results and before any run on Eka. Listen twice with Qwen3-ASR-0.6B, once without the keyword list and once with it. A symptom heard both times: act on it. A symptom heard only once: ask 'Did you say ...?'. A symptom heard in neither: carry on. Count on Eka in phone quality: mentions acted on, mentions asked about, mentions missed, symptoms acted on that the reference doesn't have, and questions per 100 clips. Compare with acting on each version alone. The rule works if it misses no more than the version with the list, and acts on fewer invented symptoms.
