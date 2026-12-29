"""Record every sentence of the clinic line with Phonon's catalogue voice Everly.

Run: node -e 'import("./src/line.ts").then(l => console.log(JSON.stringify(l.SENTENCES.map(s => [l.recording(s), s]))))' \
       | uvx --from ptts==0.10.2 python voice/record.py
Needs ffmpeg. The model (64.5 MB, Apache 2.0) downloads on the first run.
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import ptts

OUT = Path(__file__).parent.parent / "data" / "voice"
OUT.mkdir(parents=True, exist_ok=True)
sentences = json.load(sys.stdin)
tts = ptts.TTS("hf://gradium/phonon-31m-en", lang="en", quant="q8")
with tempfile.TemporaryDirectory() as folder:
    for name, sentence in sentences:
        wav = Path(folder) / "one.wav"
        tts.save(str(wav), sentence, voice="Everly")
        # Every sentence equally loud, no silence at the start, a short one at the end.
        tidy = "silenceremove=start_periods=1:start_threshold=-50dB,loudnorm=I=-18:TP=-2,apad=pad_dur=0.15"
        subprocess.run(
            ["ffmpeg", "-v", "error", "-y", "-i", wav, "-af", tidy, "-ac", "1", "-ar", "24000", "-b:a", "64k", OUT / name],
            check=True,
        )
        print(name)
