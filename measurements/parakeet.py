"""Parakeet TDT 0.6B v3 on the bad calls. python parakeet.py <a1|a2|a3|a4|phone|voice> [--minutes 15]

The 200 clips of the shorter test, in the order, sound and output of transcribe.py --sample, one at a time and no word list. phone: the same clips on a
good line. voice: the recordings of data/voice, a second opinion next to hear_voices.py. Exit 0: complete, 10: more to do.
Runs in .venv-parakeet, because its tool needs other packages than the rest.
"""
import json, os, sys, time
from pathlib import Path
HERE = Path(__file__).parent
if ".venv-parakeet" not in sys.prefix:  # the runner starts everything with the main environment
    os.execv(HERE / ".venv-parakeet/bin/python", ["python", "-B", "-W", "ignore", *sys.argv])
import mlx.core as mx
from audio import ROOT, decode, index, read, sample
if "MPS_CAP_GB" in os.environ: mx.set_memory_limit(int(float(os.environ["MPS_CAP_GB"]) * 1e9)); mx.set_cache_limit(int(5e8))

def engine():
    from parakeet_mlx import from_pretrained
    from parakeet_mlx.audio import get_logmel
    model = from_pretrained(str(ROOT / "models/parakeet"))
    return lambda x: model.generate(get_logmel(mx.array(x), model.preprocessor_config))[0].text.strip()

how = sys.argv[1]; assert how in ("a1", "a2", "a3", "a4", "phone", "voice"), how
minutes = float(sys.argv[sys.argv.index("--minutes") + 1]) if "--minutes" in sys.argv else 15
if how == "voice":
    run = engine(); said = json.loads((ROOT / "data/voice/sentences.json").read_text())
    (ROOT / "data/voices/heard-parakeet.json").write_text(json.dumps([dict(file=f, said=t, heard=run(decode((ROOT / "data/voice" / f).read_bytes()))) for f, t in said], indent=1)); sys.exit(0)
clips = sample(index("bad")); path = ROOT / "results" / f"bad_{how}" / "8_parakeet.jsonl"; path.parent.mkdir(parents=True, exist_ok=True)
lines = path.read_text(encoding="utf-8").splitlines(True) if path.exists() else []
if lines and not lines[-1].endswith("\n"): lines.pop(); path.write_text("".join(lines), encoding="utf-8")
have = {json.loads(l)["id"] for l in lines}; todo = [c for c in clips if c["id"] not in have]
if not todo: sys.exit(0)
run, t0, done, sound = engine(), time.time(), 0, 0.0
with open(path, "a", encoding="utf-8") as f:
    for c in todo:
        if time.time() - t0 > minutes * 60: break
        text = run(read(c, how))
        f.write(json.dumps(dict(id=c["id"], session=c["session"], reference=c["reference"], transcript=text), ensure_ascii=False) + "\n"); f.flush()
        done += 1; sound += c["seconds"]
dt = time.time() - t0
print(f"8_parakeet bad {how}: {done} clips in {dt:.0f} s, {done/dt:.2f} clips/s, {sound/dt:.1f}x real time, {len(clips) - len(todo) + done}/{len(clips)} done", flush=True)
sys.exit(0 if done == len(todo) else 10)
