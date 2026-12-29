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

**The live demo's own model, separate from the LoRA verdict, added 2026-12-28 before it ran on any clip of a final set, apart from cutting and checking 20 demo clips of PriMock57.** The page runs Whisper base.en, a model this plan did not measure. So it is counted on PriMock57 in phone quality, once without the keyword list (`6_whisper_base`) and once with it (`7_whisper_base_kw`), with the same script and counting as systems 3 and 4, and then with the ask-back rule. These names are not systems 6 and 7 of the table above, which are our LoRA. The page runs a smaller, 8-bit copy of the model, so its words can differ a little. This describes the demo. It changes no rule and no choice above.

**Bad calls test, added 2026-12-28 before any run on a damaged or bad call.** Question: does listen twice and ask survive bad calls? Worst case: neither listen hears a real emergency, or both invent the same one, because then it never asks. It holds if, in each bad condition, silent misses stay at or under 6 per 100 mentions (3.3 on clean phone audio), symptoms invented by both stay at or under 0.5 per 100 clips, and it asks at most 5 questions per 100 clips. Otherwise it fails for that condition. No tuning afterwards.

**Bad calls, other engines and a third count, added 2026-12-29 before any run on A1, A3 or A2, and before any other engine ran on a damaged call.** A4 was already seen when this was written: Qwen's first listen was complete, the second had 400 of 429 clips, and the rule fails there.
1. Order. The rest of A4 with Qwen. A words check of the voice recordings with Whisper. Then line by line, A1, A3, A2, and on each line: Qwen without and with the list, Whisper large-v3-turbo without and with the list, Parakeet TDT 0.6B v3 once (it takes no word list). Then Whisper and Parakeet on A4. Every engine gets the same damaged sound, `phrases.py` and scoring.
2. Clip order. On A1, A3 and A2 the 429 clips run in one random order, seed 20261229, the same for every engine and listen, so that an unfinished run is still a fair sample. A4 keeps its order, longest clip first. Until all 429 are done, a result is "not complete". Qwen and Whisper take 4 clips at a time, Parakeet 1.
3. Numbers for each engine and line: emergencies missed per 100 mentions, emergencies made up per 100 clips, and the count below. The limits of the bad calls test stay as they are, and count for "listen twice and ask" with Qwen. For Whisper's two listens the same rule is counted too, as a description.
4. Third count, text without the words that were said (`made_up.py`). Content words are the different words of 3 or more letters, without a fixed list of common words and fillers. A clip is judged when the reference has at least 5 content words. It is lost when at most 10% of them are in the engine's text. A lost clip is "confident" when the engine wrote 5 or more words, "short" with 1 to 4 words, and "nothing" when it wrote no word, only fillers such as "um", or only a mark such as [inaudible]. Reported: confident clips per 100 judged clips, next to short and nothing. The 10% was set after seeing A4, where 96 of 100 judged clips are lost in Qwen's first listen. On the good phone line, at most 1 of 1,244 is lost in any system.
No tuning afterwards.

**Pause for a full disk, added 2026-12-29 during the A1 line, at 244 of 429 clips of Qwen's first listen.** Free disk on the Mac fell from 38 to 26 GB in 37 minutes, so the test was held at 09:53. From now on it pauses when free disk is under 27 GB, and goes on when more than 35 GB stays free for 15 minutes. It ends on 2026-12-30 at 07:51. This changes when clips run, not which clips, their order, their sound or the counting.

**A shorter test, added 2026-12-29 at 18:36 UTC, before any further run.** Already seen when this was written: A4 with both Qwen listens on all 429 clips, where the rule fails, and Qwen's first listen on 244 clips of A1 (71 of 95 mentions missed, 1 made up). The change is for time only.
1. Sample. The first 200 clips of the fixed random order, seed 20261229, the same clips for every engine and line (`data/bad-calls/sample.json`). A4 with Qwen is reported on all 429 clips and on these 200. For A1 the first 200 of the 244 count.
2. Lines. A1, A3 and A4. A2 is dropped, and so are Set B (20 English calls) and Set C (accents).
3. Engines. Qwen3-ASR-0.6B without and with the list, Whisper large-v3-turbo without and with the list, Parakeet TDT 0.6B v3 once. Each also on the good phone line, on the same 200 clips. For Qwen and Whisper those are the texts of the finished PriMock57 run.
4. Order. A1: Qwen with the list, Whisper without and with it, Parakeet. A3: the same five. A4: Whisper without and with the list, Parakeet. Parakeet's good line runs before its first bad line.
5. Counting and pass marks stay as they are. Every result is marked "200-clip sample". This replaces "not complete until all 429 are done".
6. After a guard stop the test rests 5 minutes, always, instead of 10 or 30. The limits for starting and stopping stay. The disk pause of this morning is lifted as soon as 40 GB are free.
No tuning afterwards.
