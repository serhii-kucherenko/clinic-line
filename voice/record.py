"""Record every sentence of the clinic line with Phonon's catalogue voice Everly.

Run: node -e 'import("./src/line.ts").then(l => console.log(JSON.stringify(l.SENTENCES.map(s => [l.recording(s), s]))))' \
       | uvx --from ptts==0.10.2 python voice/record.py
Needs ffmpeg. The model (64.5 MB, Apache 2.0) downloads on the first run.
"""

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

import ptts

OUT = Path(__file__).parent.parent / "data" / "voice"
OUT.mkdir(parents=True, exist_ok=True)
sentences = json.load(sys.stdin)


def ffmpeg(*args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", *map(str, args)], check=True, capture_output=True, text=True).stderr


def loudness(sound):
    return float(re.findall(r"I:\s+(-?[\d.]+) LUFS", ffmpeg("-i", sound, "-af", "ebur128", "-f", "null", "-"))[-1])


tts = ptts.TTS("hf://gradium/phonon-31m-en", lang="en", quant="q8")
with tempfile.TemporaryDirectory() as folder:
    for name, sentence in sentences:
        wav = Path(folder) / "one.wav"
        tts.save(str(wav), sentence, voice="Everly")
        # Every sentence equally loud: one fixed gain, since loudnorm is up to 2 dB off on clips this short.
        # Then almost no silence at the start, and a short one at the end.
        trim = "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.03"
        tidy = f"volume={-18 - loudness(wav):.2f}dB,alimiter=limit=0.79:level=false,{trim},areverse,{trim},areverse,apad=pad_dur=0.15"
        ffmpeg("-i", wav, "-af", tidy, "-map_metadata", "-1", "-ac", "1", "-ar", "24000", "-b:a", "64k", OUT / name)
        print(name)
