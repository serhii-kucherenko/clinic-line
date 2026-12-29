"""Pick on the tuning set, phone quality: most emergency mentions caught. Written before any tuning result existed.

Ties: fewer false alarms, then fewer word errors.
  python choose.py baseline            systems 1 to 4 (5 is printed only: it was trained on Fareez, so its score is not fair)
  python choose.py lora <system>...    our own candidates
"""
import json, sys
from audio import ROOT, index
from score import load, summary

def pick(names):
    want, rows = {c["id"] for c in index("tune")}, {}
    for n in names:
        r = load(ROOT / "results/tune_phone" / f"{n}.jsonl")
        assert r.keys() == want, f"{n} is not complete"
        rows[n] = summary(r.values())
    return rows, min(rows, key=lambda n: (-rows[n]["caught"], rows[n]["false_per_100"], rows[n]["word_errors"]))

def show(rows):
    print("| System | Caught | False alarms per 100 clips | Word errors | Short clips |\n|---|---|---|---|---|")
    for n, s in rows.items():
        print(f"| {n} | {s['caught']} of {s['mentions']} ({100*s['catch_rate']:.1f}%) | {s['false_per_100']:.2f} | {100*s['word_errors']:.1f}% | {100*s['short_word_errors']:.1f}% |")

if __name__ == "__main__":
    if sys.argv[1] == "baseline":
        rows, best = pick(["1_qwen", "2_qwen_kw", "3_whisper", "4_whisper_kw"])
        show({**rows, **pick(["5_cobuildx"])[0]})
    else:
        rows, best = pick(sys.argv[2:]); show(rows)
    print("choice:", best)
