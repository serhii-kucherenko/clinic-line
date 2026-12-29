"""python transcribe.py <system> <tune|primock|eka> <clean|phone> [--adapter runs/x/last] [--keywords] [--minutes 15]

Writes results/<set>_<quality>/<system>.jsonl for score.py. Exit 0: complete, 10: more to do. Batches are fixed by the
clip list alone, so a restart gives the same batches and the same text.
"""
import argparse, json, sys, time
from concurrent.futures import ThreadPoolExecutor
from audio import ROOT, in_order, index, read, sample

p = argparse.ArgumentParser(); p.add_argument("system"); p.add_argument("set", choices=["tune", "primock", "eka", "bad", "calls", "accents"]); p.add_argument("quality", choices=["clean", "phone", "a1", "a2", "a3", "a4"])
p.add_argument("--adapter"); p.add_argument("--keywords", action="store_true"); p.add_argument("--minutes", type=float, default=15); p.add_argument("--batch", type=int, default=8); p.add_argument("--sample", action="store_true", help="only the 200 clips of the shorter bad calls test")
a = p.parse_args()
if a.set != "tune" and not (ROOT / "CHOICES.md").exists():
    raise SystemExit("The final sets stay closed until CHOICES.md is written")
if a.system not in ("1_qwen", "2_qwen_kw", "3_whisper", "4_whisper_kw", "5_cobuildx", "6_whisper_base", "7_whisper_base_kw") and not (a.adapter and (ROOT / a.adapter / "../complete.json").exists()):
    raise SystemExit(f"{a.system} needs an adapter from a finished training run")
clips = sample(index(a.set)) if a.sample else in_order(index(a.set), a.quality)
groups = [clips[i:i + a.batch] for i in range(0, len(clips), a.batch)]
path = ROOT / "results" / f"{a.set}_{a.quality}" / f"{a.system}.jsonl"; path.parent.mkdir(parents=True, exist_ok=True)
lines = path.read_text(encoding="utf-8").splitlines(True) if path.exists() else []
if lines and not lines[-1].endswith("\n"): lines.pop()
have = {json.loads(l)["id"] for l in lines}
whole = {c["id"] for g in groups if all(c["id"] in have for c in g) for c in g}  # a half-written batch is done again
ours = {c["id"] for c in clips}; lines = [l for l in lines if json.loads(l)["id"] in whole or json.loads(l)["id"] not in ours]
tmp = path.with_suffix(".tmp"); tmp.write_text("".join(lines), encoding="utf-8"); tmp.rename(path)
todo = [g for g in groups if g[0]["id"] not in whole]
if not todo: sys.exit(0)
from asr import load
import torch
run, pool, t0, done, sound = load(a.system, a.adapter, a.keywords, **(dict(direct=True) if a.set in ("bad", "calls", "accents") and "qwen" in a.system else {})), ThreadPoolExecutor(3), time.time(), 0, 0.0
ahead = {}
with open(path, "a", encoding="utf-8") as f:
    for i, g in enumerate(todo):
        if time.time() - t0 > a.minutes * 60: break
        for j in range(i, min(i + 3, len(todo))):
            if j not in ahead: ahead[j] = [pool.submit(read, c, a.quality) for c in todo[j]]
        texts = run([x.result() for x in ahead.pop(i)])
        f.write("".join(json.dumps(dict(id=c["id"], session=c["session"], reference=c["reference"], transcript=t), ensure_ascii=False) + "\n" for c, t in zip(g, texts, strict=True))); f.flush()
        done += len(g); sound += sum(c["seconds"] for c in g); torch.mps.empty_cache()
dt = time.time() - t0
print(f"{a.system} {a.set} {a.quality}: {done} clips in {dt:.0f} s, {done/dt:.2f} clips/s, {sound/dt:.1f}x real time, {len(have & whole) + done}/{len(clips)} done", flush=True)
sys.stdout.flush(); pool.shutdown(cancel_futures=True)
sys.exit(0 if len(whole) + done == len(clips) else 10)
