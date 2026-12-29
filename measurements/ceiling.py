"""Early stop of PLAN.md: score a system against a perfect transcript (the reference itself), and list its misses.

  python ceiling.py [results/primock_phone/2_qwen_kw.jsonl]
For the same clips and seed, no transcript can have a higher low end of the gain range than the perfect one.
"""
import json, sys
from collections import Counter
from audio import ROOT, index
from phrases import symptoms
from score import load, verdict

path = ROOT / (sys.argv[1] if len(sys.argv) > 1 else "results/primock_phone/2_qwen_kw.jsonl")
rows = [json.loads(l) for l in open(path, encoding="utf-8")]
want = {c["id"]: c["reference"] for c in index(path.parent.name.split("_")[0])}
assert {r["id"]: r["reference"] for r in rows} == want, "not every clip is there, or a reference changed"
best = path.with_name("perfect.jsonl")
best.write_text("".join(json.dumps({**r, "transcript": r["reference"]}, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
print(json.dumps(v := verdict(load(path), load(best)), indent=1))
assert v["lora"]["caught"] == v["lora"]["mentions"] and not v["lora"]["false_per_100"]
lost, heard, extra = [], Counter(), []
for r in sorted(rows, key=lambda r: r["id"]):
    a, b = symptoms(r["reference"]), symptoms(r["transcript"]); heard.update(a)
    lost += [(r, s) for s in sorted(a - b)]; extra += [(r, s) for s in sorted(b - a)]
total = {r["session"] for r in rows if symptoms(r["reference"])}
print(f"\nmissed {len(lost)} in {len({r['session'] for r, _ in lost})} consultations of {len(total)} with a mention, {len({r['session'] for r in rows})} in all")
gone = Counter(s for _, s in lost)
for s, n in heard.most_common(): print(f"  {s}: caught {n - gone[s]} of {n}")
for title, group in (("MISSED", lost), ("FALSE ALARM", extra)):
    for r, s in group: print(f"\n{title} {s} | {r['id']}\n  REF {r['reference']}\n  GOT {r['transcript']}")
