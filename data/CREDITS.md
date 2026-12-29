# Credits

`said.jsonl`, `calls.json`, `behind.mp3` and the recordings in `calls/` come from **PriMock57: A Dataset Of Primary Care Mock Consultations** by Korfiatis and others, 2022 (https://github.com/babylonhealth/primock57, https://arxiv.org/abs/2204.00333), licence CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).

Changes: the recordings are cut into clips and changed to phone quality with `measurements/phone.sh`. For the bad lines, `measurements/bad_calls.py` adds other recordings of the same dataset talking behind the caller, dropouts, room echo and distance. `behind.mp3` is five recordings on top of each other. `heard/` is what the speech engines wrote. The text is the dataset's own transcript. Names, birth dates and addresses are replaced with [name], [date] and [address]. The people in the recordings play a role.

The line's own sentences in `voice/` are made by a computer: **Phonon 31M English** by Gradium with its catalogue voice Everly (https://huggingface.co/gradium/phonon-31m-en, https://huggingface.co/gradium/phonon-voices), licence Apache 2.0. `voice/record.py` makes them again.
