"""Small check on one training interview: does every system run on this Mac, how fast, and does half precision change the text?"""
import sys, time, glob, difflib
import pyarrow.parquet as pq, torch
from audio import SR, decode
from asr import SYSTEMS, load
from phrases import normal
r = next(pq.ParquetFile(sorted(glob.glob("raw/fareez/data/*.parquet"))[0]).iter_batches(batch_size=1)).to_pylist()[0]
x = decode(r["audio"]["bytes"]); xs = [x[i * 25 * SR:(i + 1) * 25 * SR] for i in range(8)]
if __name__ == "__main__":
    for spec in sys.argv[1:]:
        name, _, prec = spec.partition(":")
        t = time.time(); f = load(name, dtype=dict(f16=torch.float16, bf16=torch.bfloat16, f32=torch.float32)[prec or "f16"]); t1 = time.time()
        f(xs[:1]); t2 = time.time(); out = f(xs); t3 = time.time()
        print(f"{spec}: load {t1-t:.0f}s, first {t2-t1:.1f}s, 8 clips of 25 s in {t3-t2:.1f}s = {200/(t3-t2):.0f}x real time, GPU mem {torch.mps.driver_allocated_memory()/1e9:.1f} GB", flush=True)
        hyp, ref = normal(" ".join(out)).split(), normal(r["text"]).split()[:len(normal(" ".join(out)).split())]
        print("   likeness to the reference", round(difflib.SequenceMatcher(None, ref, hyp, False).ratio(), 3), "|", out[1][:230], flush=True)
        del f; torch.mps.empty_cache()
