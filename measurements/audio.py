"""Audio in and out. All arrays are 16 kHz mono float32."""
import json, pathlib, random, subprocess, tempfile
import numpy as np, soundfile as sf

ROOT = pathlib.Path(__file__).parent
CLIPS = ROOT / "clips"
SR = 16000

def decode(data):
    """Any audio bytes to an array, through ffmpeg (the Eka files are m4a)."""
    with tempfile.NamedTemporaryFile() as f:  # m4a cannot be read from a pipe
        f.write(data); f.flush()
        out = subprocess.run(["ffmpeg", "-v", "error", "-threads", "1", "-i", f.name, "-ac", "1", "-ar", str(SR), "-f", "s16le", "-"],
                             check=True, capture_output=True).stdout
    return np.frombuffer(out, np.int16).astype(np.float32) / 32768

def save(path, x):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    sf.write(tmp, x, SR, format="FLAC", subtype="PCM_16"); tmp.rename(path)

def phone(x):
    """Phone quality through phone.sh itself, so training and testing use the exact same filter."""
    with tempfile.TemporaryDirectory() as d:
        sf.write(f"{d}/i.wav", x, SR, subtype="PCM_16")
        subprocess.run(["bash", str(ROOT / "phone.sh"), f"{d}/i.wav", f"{d}/o.wav"], check=True)
        return sf.read(f"{d}/o.wav", dtype="float32")[0]

def read(clip, quality="clean"):
    if quality in ("a1", "a2", "a3", "a4"):
        from bad_calls import damage
        return damage(clip, quality)
    x = sf.read(ROOT / clip["audio"], dtype="float32")[0]
    return phone(x) if quality == "phone" else x

def index(name):
    return [json.loads(l) for l in open(CLIPS / f"{name}.jsonl", encoding="utf-8")]

def in_order(clips, quality):
    """The order in which every engine takes the clips. The milder bad lines: one random order, so that a part is a fair sample."""
    if quality in ("a1", "a2", "a3"):
        clips = sorted(clips, key=lambda c: c["id"]); random.Random(20261229).shuffle(clips); return clips
    return sorted(clips, key=lambda c: (-c["seconds"], c["id"]))

def sample(clips):
    """The 200 clips of the shorter bad calls test: the first of the random order, in that order."""
    return in_order(clips, "a1")[:200]

def write_index(name, rows):
    tmp = CLIPS / f"{name}.jsonl.tmp"
    tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
    tmp.rename(CLIPS / f"{name}.jsonl")
