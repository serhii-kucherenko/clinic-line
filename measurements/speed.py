"""Does a bigger batch write the same text? python speed.py <system> <batch>   (tuning clips, phone quality)

Every clip is written again in the bigger batch and compared, letter by letter, with results/tune_phone. Ends at the first
difference. Now and then the same clips also run in batches of 8, so both speeds come from the same minutes.
Writes runs/speed/<system>_<batch>.json. Exit 0 either way: "not the same" is an answer.
"""
import json, sys, time
from concurrent.futures import ThreadPoolExecutor
import torch
from audio import ROOT, index, read
from asr import load

system, size = sys.argv[1], int(sys.argv[2])
want = {r["id"]: r["transcript"] for r in map(json.loads, open(ROOT / "results/tune_phone" / f"{system}.jsonl", encoding="utf-8"))}
clips = sorted(index("tune"), key=lambda c: (-c["seconds"], c["id"])); assert want.keys() == {c["id"] for c in clips}
blocks = [clips[i:i + size * 2] for i in range(0, len(clips), size * 2)]
run, pool, took, same, diff = load(system), ThreadPoolExecutor(3), {8: 0.0, size: 0.0}, 0, None
def write(xs, n):
    t = time.time(); ys = []
    for i in range(0, len(xs), n): ys += run(xs[i:i + n]); torch.mps.empty_cache()
    return ys, time.time() - t
order = sorted(range(len(blocks)), key=lambda i: (i % 5, i))  # a spread over all lengths first
for k, i in enumerate(order):
    xs = list(pool.map(lambda c: read(c, "phone"), blocks[i])); ys, t = write(xs, size)
    if i % 5 == 0: took[size] += t; took[8] += write(xs, 8)[1]
    diff = next(({"id": c["id"], "batch 8": want[c["id"]], f"batch {size}": y} for c, y in zip(blocks[i], ys) if y != want[c["id"]]), None)
    if diff: break
    same += len(ys)
out = ROOT / "runs/speed"; out.mkdir(parents=True, exist_ok=True)
r = dict(system=system, batch=size, identical=diff is None, clips_same=same, clips=len(clips), seconds_same_clips={str(k): round(v, 1) for k, v in took.items()}, difference=diff)
(out / f"{system}_{size}.json").write_text(json.dumps(r, ensure_ascii=False, indent=1)); print(json.dumps(r, ensure_ascii=False)[:600], flush=True)
