"""Extra look, NOT in PLAN.md, added 2026-12-28 after the baseline ran on PriMock57. It has no part in the verdict.
Does the keyword list make a model write emergencies that nobody mentioned? The same model without and with the list.

  python keyword_look.py [primock_phone]
"""
import json, random, sys
from collections import defaultdict
from audio import ROOT
from phrases import KEYWORDS, normal, symptoms
from score import load, summary

SET = sys.argv[1] if len(sys.argv) > 1 else "primock_phone"
PAIRS = (("Qwen", "1_qwen", "2_qwen_kw"), ("Whisper", "3_whisper", "4_whisper_kw"))
path = lambda n: ROOT / "results" / SET / f"{n}.jsonl"
text = lambda n: {(r := json.loads(l))["id"]: r for l in open(path(n), encoding="utf-8")}

def change(by, clips, rounds=5000, seed=7):
    """95% range of extra false alarms per 100 clips, resampling whole consultations: by = session -> [clips, off, on]."""
    g, rng = list(by.values()), random.Random(seed); out = []
    for _ in range(rounds):
        p = rng.choices(g, k=len(g)); out.append(100 * sum(x[2] - x[1] for x in p) / sum(x[0] for x in p))
    out.sort(); return out[int(.025 * rounds)], out[int(.975 * rounds) - 1]

print("| System | Caught | False alarms | per 100 clips | Word errors | Short clips |\n|---|---|---|---|---|---|")
for _, *names in PAIRS:
    for n in names:
        s = summary(load(path(n)).values())
        print(f"| {n} | {s['caught']} of {s['mentions']} | {round(s['false_per_100'] * s['clips'] / 100)} | {s['false_per_100']:.2f} | {100*s['word_errors']:.1f}% | {100*s['short_word_errors']:.1f}% |")
for model, off, on in PAIRS:
    a, b = text(off), text(on); assert a.keys() == b.keys(), "different clips"
    by, new, both, gone, saved, lost = defaultdict(lambda: [0, 0, 0]), [], [], [], [], []
    for i in sorted(a):
        want, x, y = (symptoms(t) for t in (a[i]["reference"], a[i]["transcript"], b[i]["transcript"]))
        g = by[a[i]["session"]]; g[0] += 1; g[1] += len(x - want); g[2] += len(y - want)
        for s in sorted((x | y) - want): (both if s in x and s in y else new if s in y else gone).append((i, s))
        for s in sorted(want): 
            if s in y and s not in x: saved.append((i, s))
            if s in x and s not in y: lost.append((i, s))
    n = lambda group: f"{len(group)} in {len({a[i]['session'] for i, _ in group})} consultations"
    low, high = change(by, len(a))
    print(f"\n## {model}\nfalse alarms only with the list: {n(new)}\nwith and without: {n(both)}\nonly without the list: {n(gone)}")
    print(f"change per 100 clips with the list: {100*(len(new)-len(gone))/len(a):+.2f}, 95% range {low:+.2f} to {high:+.2f}")
    print(f"mentions saved by the list: {n(saved)}\nmentions lost with the list: {n(lost)}")
    exact = lambda t: {k for k in KEYWORDS if normal(k) in normal(t)}
    for title, group in (("FALSE, ONLY WITH LIST", new), ("FALSE, WITH AND WITHOUT", both), ("FALSE, ONLY WITHOUT LIST", gone), ("SAVED BY THE LIST", saved), ("LOST WITH THE LIST", lost)):
        for i, s in group:
            put = sorted(exact(b[i]["transcript"]) - exact(a[i]["reference"]))
            print(f"\n{title} | {s} | {i} | list phrases not in the reference: {put}\n  REF     {a[i]['reference']}\n  WITHOUT {a[i]['transcript']}\n  WITH    {b[i]['transcript']}")
