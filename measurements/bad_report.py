"""The bad calls test of PLAN.md. python bad_report.py a4 [cases]   (a1 a2 a3 a4 calls accents)

Counts the ask-back rule for one condition, checks the three limits, and with "cases" lists the worst clips.
Clips with a name, a birth date or an address in any text are not listed.
"""
import collections, json, sys
from ask_back import count, hear, rows
from audio import ROOT
from clean_text import clean
from phrases import symptoms
from score import load, summary

LIMITS = dict(silent_misses_per_100_mentions=6, invented_by_both_per_100_clips=.5, questions_per_100_clips=5)

def pair(folder, names=("1_qwen", "2_qwen_kw")):
    a, b = (rows(ROOT / "results" / folder / f"{n}.jsonl") for n in names)
    if folder.startswith("calls"):  # whole calls: the pieces put together, in order
        def whole(r):
            out = {}
            for i in sorted(r): c = out.setdefault(r[i]["session"], dict(id=r[i]["session"], session=r[i]["session"], reference=r[i]["reference"], transcript="")); c["transcript"] += " " + r[i]["transcript"]
            return out
        a, b = whole(a), whole(b)
    return a, b

def report(a, b):
    c = count(a, b); r = c["ask_back"]; n, m = c["clips"], c["mentions"]
    got = dict(silent_misses_per_100_mentions=round(100 * r["missed"] / m, 1) if m else None, invented_by_both_per_100_clips=round(100 * r["invented_acted_on"] / n, 2), questions_per_100_clips=r["questions_per_100_clips"])
    return dict(clips=n, mentions=m, ask_back=r, plain_alone=c["plain_alone"], listed_alone=c["listed_alone"], measured=got,
                within_limit={k: got[k] is not None and got[k] <= LIMITS[k] for k in LIMITS}, result="HOLDS" if all(got[k] is not None and got[k] <= LIMITS[k] for k in LIMITS) else "FAILS")

def worst(a, b, n=10):
    """Both invented the same emergency first, then the clips with the most emergencies that neither heard, then by id."""
    by = collections.defaultdict(lambda: dict(both_invented=[], silent=[], asked=[]))
    for i, s, said, act in hear(a, b):
        if act == "miss": by[i]["silent"].append(s)
        elif act == "act" and not said: by[i]["both_invented"].append(s)
        elif act == "ask": by[i]["asked"].append(s)
    bad = [i for i in by if (by[i]["both_invented"] or by[i]["silent"]) and not any(clean(i, t)[0] != t for t in (a[i]["reference"], a[i]["transcript"], b[i]["transcript"]))]
    return [dict(id=i, **by[i], said=a[i]["reference"], plain=a[i]["transcript"], listed=b[i]["transcript"]) for i in sorted(bad, key=lambda i: (-len(by[i]["both_invented"]), -len(by[i]["silent"]), i))[:n]]

if __name__ == "__main__":
    how = sys.argv[1]; folder = f"bad_{how}" if how[0] == "a" and len(how) == 2 else f"{how}_phone"
    a, b = pair(folder); out = dict(condition=how, **report(a, b))
    if folder.startswith("bad"):
        ids = a.keys(); clean_line = [{i: r for i, r in rows(ROOT / "results/primock_phone" / f"{n}.jsonl").items() if i in ids} for n in ("1_qwen", "2_qwen_kw")]
        out["same_clips_on_a_good_line"] = report(*clean_line)
        out["word_errors_percent"] = {n: round(100 * summary(load(ROOT / "results" / folder / f"{n}.jsonl").values())["word_errors"], 1) for n in ("1_qwen", "2_qwen_kw")}
    out["kinds_missed"] = dict(collections.Counter(s for _, s, said, act in hear(a, b) if act == "miss")); out["kinds_invented_by_both"] = dict(collections.Counter(s for _, s, said, act in hear(a, b) if act == "act" and not said))
    if "cases" in sys.argv: out["worst"] = worst(a, b)
    print(json.dumps(out, ensure_ascii=False, indent=1))
