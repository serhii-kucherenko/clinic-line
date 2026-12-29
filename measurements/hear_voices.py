"""Does each recording say every word? Whisper turbo writes each MP3 down; compared with the sentence.
data/voices: samples to choose from. data/voice: the sentences of the line. -> data/voices/heard.json
python hear_voices.py <name.mp3 ...>: only these of data/voice -> data/voices/heard-some.json"""
import json, re, sys
from audio import ROOT, decode
from asr import load
from phrases import normal
from score import edits
src = (ROOT / "app/src/line.ts").read_text(); want = {"greeting": re.search(r'GREETING = "(.*?)"', src)[1], "nurse": re.search(r'NURSE =\s*"(.*?)"', src, re.S)[1]}
line = dict(json.loads((ROOT / "data/voice/sentences.json").read_text()))
files = sorted([*(ROOT / "data/voices").glob("*.mp3"), *(ROOT / "data/voice").glob("*.mp3")]); some = sys.argv[1:]; files = [ROOT / "data/voice" / n for n in some] or files; run = load("3_whisper"); out = []
for i in range(0, len(files), 4):
    for f, t in zip(files[i:i + 4], run([decode(f.read_bytes()) for f in files[i:i + 4]])):
        w = line[f.name] if f.parent.name == "voice" else want[f.stem.split("-")[-1]]; out.append(dict(file=f"{f.parent.name}/{f.name}", heard=t, words_wrong=edits(normal(w).split(), normal(t).split()))); print(out[-1], flush=True)
(ROOT / f"data/voices/heard{'-some' if some else ''}.json").write_text(json.dumps(out, indent=1))
