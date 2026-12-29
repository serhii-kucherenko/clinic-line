# Choices, fixed before any final set was run

Written 2026-12-28 13:57:21 MST. Up to this moment no model has transcribed a clip of PriMock57 or Eka for the test.
Nothing below changes after the first final-set run.

## Baseline: system 2, Qwen3-ASR-0.6B with the keyword list

Tuning set: Fareez, 27 interviews, 1,062 clips, 98 emergency mentions, phone quality.

| System | Caught | False alarms per 100 clips | Word errors | Short clips |
|---|---|---|---|---|
| 1_qwen | 93 of 98 (94.9%) | 0.19 | 11.0% | 25.8% |
| 2_qwen_kw | 96 of 98 (98.0%) | 0.47 | 11.4% | 24.2% |
| 3_whisper | 94 of 98 (95.9%) | 0.19 | 10.6% | 14.2% |
| 4_whisper_kw | 95 of 98 (96.9%) | 0.19 | 10.0% | 13.3% |
| 5_cobuildx | 98 of 98 (100.0%) | 0.28 | 11.5% | 35.0% |

`choose.py` picked it: most mentions caught among systems 1 to 4; ties go to fewer false alarms, then fewer word errors.
System 5 is shown only. It was trained on Fareez, so its score here is not fair, and it had no part in the choice.

## Our LoRA: the whole procedure

**Training clips.** The other 245 Fareez interviews, taken in the seeded order until 20 hours of audio are reached. No tuning interview, no PriMock57, no Eka.
- `fareez.py` cuts each interview at quiet moments into pieces of 3 to 29 s.
- Whisper turbo only shows which stretch of the human transcript belongs to a piece. The human words are the reference.
- A clip is dropped when its edge is unclear, when it has no words, or when more than 30% of the words differ from Whisper's.
- "OK" is written "Okay". Training refuses to start with fewer than 10 hours of clips.

**Model.** LoRA on the text part of Qwen3-ASR-0.6B (attention q, k, v, o and MLP gate, up, down in every layer). Rank 16, alpha 32, dropout 0.05. The frozen model is in half precision, the adapter in full precision.

**Training.** AdamW, weight decay 0.01, 4 clips per step, gradients clipped at 1.0, 5% warm-up, then a cosine fall to 5% of the rate.
- Half of the clips in phone quality and half clean, at random. 3 in 10 get the keyword list in the prompt.
- Steps: what fits in 2.5 hours at 90% of the speed measured in the trial (16.34x real time), and at most 2 passes over the clips.
- The last saved state is used. No step in between is picked by score.

**Two settings, the only difference is the rate:** run a at 1e-4, run b at 3e-4.

**Seed:** 20261228 for the interview split, the cuts, the order of clips, the mix and the training.

## How our entry is picked

Four candidates run on the tuning set in phone quality: 6_a and 6_b without the keyword list, 7_a and 7_b with it.
`python choose.py lora 6_a 7_a 6_b 7_b` picks one by the same rule as the baseline: most caught, then fewer false alarms, then fewer word errors.
That one is our entry for the rule in PLAN.md. If it is an "a", run a stands for systems 6 and 7 in the final table; if it is a "b", run b does.

## Decoding, the same for every system

Greedy, no sampling, at most 256 new tokens, language set to English, half precision, 8 clips per batch.
A batch of 16 is used in the final tests only for a system where `speed.py` shows letter-for-letter the same text on tuning clips.
The keyword list is `KEYWORDS` in `phrases.py`: context for Qwen, prompt for Whisper.

## Early stop

See the dated note in PLAN.md. The baseline runs first on PriMock57 in phone quality and is scored against a perfect transcript.
What that run shows is not used to change training, prompts, the keyword list or anything above.

## Files these choices describe (SHA-1)

```
1ec6b8c6737c92dfb53482015019a4e6ad395537  phrases.py
8fc3066c80d2479ae3f3cfab99fa47ca85d32045  score.py
204cce8de80fd7e160a2f43ccd3078673b06e065  phone.sh
c10272a3708b0ebf080927a5467a385535cfa2f6  choose.py
551eca74ec3c9d9bae501362f14170ac3f8e8212  fareez.py
1476c0ba1d388d73a41621eb62a76cb956615e9d  train.py
bf41272f1acc1f640eaf7c537a2243493dac1aca  asr.py
be35740448489a6e91dcfde5839c73a21984e973  audio.py
530db0aca08a81a5b1d96a5291b77c51b2e697c5  transcribe.py
f6f1a3ec2e582baae211e5f9412f1a2736b49a98  clips/tune.jsonl
d858a6d99c99718e9c0132261d6cb324d8c528a6  clips/primock.jsonl
852320acfbd9401482ef38d71ec30cf5ddb81af7  clips/eka.jsonl
```
Models and data versions: `models/revisions.txt`. Packages: `requirements.lock.txt`.
