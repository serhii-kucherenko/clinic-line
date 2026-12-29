"""Is Qwen the same when it goes straight to the graphics chip in half precision, and how much memory does that save?
Compares every weight and buffer bit for bit, then the text of tuning clips with results/tune_phone. Tuning clips only.
Writes runs/speed/load.json. Exit 0 either way: "not the same" is an answer."""
import gc, hashlib, json, os, threading, time
from concurrent.futures import ThreadPoolExecutor
import torch
import asr, guard
from audio import ROOT, index, read

top, phase, going = {}, "import", True
def watch():
    while going: top[phase] = max(top.get(phase, 0), round(guard.footprint(os.getpid()), 2)); time.sleep(.05)
threading.Thread(target=watch, daemon=True).start()
def prints(m):
    return {n: (str(t.dtype), hashlib.sha1(t.detach().cpu().contiguous().numpy().tobytes()).hexdigest()) for n, t in [*m.model.named_parameters(), *m.model.named_buffers()]}
def clear(): gc.collect(); torch.mps.empty_cache()

phase = "direct load"; m = asr.qwen_model(direct=True); new = prints(m); clear()
phase = "direct writing"
context = asr.WORDS
clips = sorted(index("tune"), key=lambda c: (-c["seconds"], c["id"])); groups = [clips[i:i + 8] for i in range(0, len(clips), 8)][::9]
want = {r["id"]: r["transcript"] for r in map(json.loads, open(ROOT / "results/tune_phone/2_qwen_kw.jsonl", encoding="utf-8"))}
pool, same, diff = ThreadPoolExecutor(3), 0, []
for g in groups:
    xs = list(pool.map(lambda c: read(c, "phone"), g))
    for c, r in zip(g, m.transcribe([(x, asr.SR) for x in xs], context=context, language="English"), strict=True):
        if r.text == want[c["id"]]: same += 1
        else: diff.append((c["id"], want[c["id"]], r.text))
    torch.mps.empty_cache()
del m; clear(); time.sleep(1)
phase = "usual load"; m = asr.qwen_model(direct=False); old = prints(m); going = False
r = dict(tensors=len(old), differ=[n for n in old if old[n] != new.get(n)] + [n for n in new if n not in old], text_same=same, text_checked=sum(map(len, groups)), text_differs=diff[:3], peak_gb=top)
(ROOT / "runs/speed").mkdir(exist_ok=True); (ROOT / "runs/speed/load.json").write_text(json.dumps(r, indent=1)); print(json.dumps(r)[:900], flush=True)
