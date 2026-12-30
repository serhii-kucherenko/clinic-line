# All the results

What was measured, passed or failed. The rules and the pass marks were written down before the test recordings were played: [one AI asked twice](../measurements/CANT-HEAR.md), [two AIs](../measurements/TWO-AIS.md).

A recording is up to 30 seconds of a practice consultation. "Lost" means somebody mentioned an emergency and it was booked as a normal visit without a word.

## Now: two AIs, compared

229 recordings that were left out when the rule was picked. The mark: at most 6 of 100 emergencies lost, at most 0.5 of 100 calls sent to a nurse for nothing, and on the good line "I can't hear you" in at most 3 of 100 calls.

<!-- both -->

| Phone line                                            | Way                  | Sent to a nurse | Told "I can't hear you" | Lost | Nurse for nothing | Can't hear, all calls |
| ----------------------------------------------------- | -------------------- | --------------- | ----------------------- | ---- | ----------------- | --------------------- |
| A good line, 229 recordings, 70 emergencies           | Qwen alone           | 65              |                         | 5    | 0                 |                       |
|                                                       | Whisper alone        | 68              |                         | 2    | 1                 |                       |
|                                                       | Qwen, asked twice    | 65              | 2                       | 3    | 0                 | 5                     |
|                                                       | Whisper, asked twice | 68              | 0                       | 2    | 1                 | 1                     |
|                                                       | **Both, compared**   | 68              | 0                       | 2    | 1                 | 3                     |
| Breaking up, 229 recordings, 70 emergencies           | Qwen alone           | 59              |                         | 11   | 1                 |                       |
|                                                       | Whisper alone        | 61              |                         | 9    | 1                 |                       |
|                                                       | Qwen, asked twice    | 57              | 5                       | 8    | 1                 | 8                     |
|                                                       | Whisper, asked twice | 57              | 6                       | 7    | 1                 | 16                    |
|                                                       | **Both, compared**   | 62              | 4                       | 4    | 1                 | 18                    |
| People talking nearby, 229 recordings, 70 emergencies | Qwen alone           | 21              |                         | 49   | 0                 |                       |
|                                                       | Whisper alone        | 36              |                         | 34   | 0                 |                       |
|                                                       | Qwen, asked twice    | 18              | 46                      | 6    | 0                 | 164                   |
|                                                       | Whisper, asked twice | 32              | 22                      | 16   | 0                 | 89                    |
|                                                       | **Both, compared**   | 36              | 32                      | 2    | 0                 | 177                   |
| Across a noisy room, 229 recordings, 70 emergencies   | Qwen alone           | 0               |                         | 70   | 0                 |                       |
|                                                       | Whisper alone        | 0               |                         | 70   | 0                 |                       |
|                                                       | Qwen, asked twice    | 0               | 70                      | 0    | 0                 | 229                   |
|                                                       | Whisper, asked twice | 0               | 70                      | 0    | 0                 | 228                   |
|                                                       | **Both, compared**   | 0               | 70                      | 0    | 0                 | 229                   |

<!-- /both -->

## Before: one AI, asked twice

This was the first version. It failed 3 of its 6 tests, because one AI often gets the same word wrong both times. The two rows with "limits set here" are where its limits come from, so they prove nothing by themselves. Parakeet takes no word list, so it can't be asked twice.

<!-- first -->

| Engine                 | Line                  | Recordings | With an emergency | Lost without a word | Lost when asked twice | Said it can't hear | Test            |
| ---------------------- | --------------------- | ---------- | ----------------- | ------------------- | --------------------- | ------------------ | --------------- |
| Qwen3-ASR 0.6B         | A good line           | 1261       | 129               | 7                   | **4**                 | 12                 | limits set here |
| Qwen3-ASR 0.6B         | Breaking up           | 200        | 59                | 5                   | **2**                 | 5                  | passed          |
| Qwen3-ASR 0.6B         | People talking nearby | 200        | 59                | 42                  | **9**                 | 119                | **failed**      |
| Qwen3-ASR 0.6B         | Across a noisy room   | 429        | 129               | 129                 | **1**                 | 427                | limits set here |
| Whisper large v3 turbo | A good line           | 1261       | 129               | 7                   | **4**                 | 9                  | passed          |
| Whisper large v3 turbo | Breaking up           | 200        | 59                | 7                   | **5**                 | 8                  | **failed**      |
| Whisper large v3 turbo | People talking nearby | 200        | 59                | 30                  | **14**                | 53                 | **failed**      |
| Whisper large v3 turbo | Across a noisy room   | 200        | 59                | 58                  | **0**                 | 199                | passed          |
| Parakeet TDT 0.6B v3   | A good line           | 200        | 59                | 4                   | takes no word list    |                    |                 |
| Parakeet TDT 0.6B v3   | Breaking up           | 200        | 59                | 7                   | takes no word list    |                    |                 |
| Parakeet TDT 0.6B v3   | People talking nearby | 200        | 59                | 35                  | takes no word list    |                    |                 |
| Parakeet TDT 0.6B v3   | Across a noisy room   | 200        | 59                | 59                  | takes no word list    |                    |                 |

<!-- /first -->
