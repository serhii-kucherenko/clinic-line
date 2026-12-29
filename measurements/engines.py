"""Every engine on one bad line, side by side. python engines.py a1 [cases]

Missed per 100 mentions, made up per 100 clips, text without the said words (made_up.py), and the ask-back rule for engines
that listened twice. All on the clips that every engine here has finished; "complete" only with all 429.
With "cases": the clips where the engines differ most, and those that every engine gets wrong, without names.
"""
import json, sys
import made_up
from ask_back import rows
from audio import ROOT
from bad_report import report
from clean_text import clean
from phrases import symptoms

ALL = 429

def table(got):
    out = {}
    for n, t in got.items():
        p = [(symptoms(r["reference"]), symptoms(r["transcript"])) for r in t.values()]; m = sum(len(w) for w, _ in p)
        out[n] = dict(missed=sum(len(w - g) for w, g in p), missed_per_100_mentions=round(100 * sum(len(w - g) for w, g in p) / m, 1) if m else None,
                      made_up=sum(len(g - w) for w, g in p), made_up_per_100_clips=round(100 * sum(len(g - w) for w, g in p) / len(p), 1), clips_with_made_up=sum(bool(g - w) for w, g in p), **made_up.count(t))
    return out

def cases(got, ids, n=10):
    wrong = {i: {e: len(symptoms(t[i]["reference"]) ^ symptoms(t[i]["transcript"])) for e, t in got.items()} for i in ids}
    first = next(iter(got.values())); show = lambda i: dict(id=i, wrong=wrong[i], said=first[i]["reference"], **{e: t[i]["transcript"] for e, t in got.items()})
    safe = [i for i in ids if all(clean(i, x)[0] == x for x in (first[i]["reference"], *(t[i]["transcript"] for t in got.values())))]
    spread = sorted((i for i in safe if len(set(wrong[i].values())) > 1), key=lambda i: (min(wrong[i].values()) - max(wrong[i].values()), i))
    return dict(differ_most=[show(i) for i in spread[:n]], every_engine_wrong=sorted(i for i in ids if min(wrong[i].values()) > 0))

if __name__ == "__main__":
    how = sys.argv[1]; got = {f.stem: rows(f) for f in sorted((ROOT / "results" / f"bad_{how}").glob("*.jsonl"))}
    ids = [i for i in next(iter(got.values())) if all(i in t for t in got.values())]; done = {e: len(t) for e, t in got.items()}
    got = {e: {i: t[i] for i in ids} for e, t in got.items()}
    out = dict(line=how, finished=done, compared=len(ids), state="complete" if all(n == ALL for n in done.values()) else "not complete", mentions=sum(len(symptoms(r["reference"])) for r in next(iter(got.values())).values()), engines=table(got))
    for a, b in (("1_qwen", "2_qwen_kw"), ("3_whisper", "4_whisper_kw")):
        if a in got and b in got: out[f"ask_back_{a[2:]}"] = report(got[a], got[b])
    if "cases" in sys.argv: out |= cases(got, ids)
    print(json.dumps(out, ensure_ascii=False, indent=1))
