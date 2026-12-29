"""Score one or two transcript files against the rule in PLAN.md. No packages needed.

Each file is JSON lines: {"id", "session", "reference", "transcript"}.
  python score.py baseline.jsonl             one system
  python score.py baseline.jsonl lora.jsonl  the rule, second against first
"""
import json, pathlib, random, sys
from collections import defaultdict
from phrases import normal, symptoms

def edits(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (x != y))
    return row[-1]

def load(path):
    rows = {}
    for line in pathlib.Path(path).read_text(encoding="utf-8").split("\n"):
        if not line.strip():
            continue
        r = json.loads(line)
        if r["id"] in rows:
            raise SystemExit(f"{path}: clip {r['id']} appears twice")
        ref, hyp = normal(r["reference"]).split(), normal(r["transcript"]).split()
        want, got = symptoms(r["reference"]), symptoms(r["transcript"])
        rows[r["id"]] = dict(session=r["session"], reference=r["reference"], words=len(ref), errors=edits(ref, hyp),
                             want=len(want), caught=len(want & got), false=len(got - want))
    if not rows:
        raise SystemExit(f"{path}: no clips")
    return rows

def rate(a, b):
    return a / b if b else 0.0

def summary(rows):
    rows = list(rows)
    s = lambda k, rs=rows: sum(r[k] for r in rs)
    short = [r for r in rows if 0 < r["words"] <= 5]
    return dict(clips=len(rows), mentions=s("want"), caught=s("caught"), catch_rate=rate(s("caught"), s("want")),
                false_per_100=100 * rate(s("false"), len(rows)), word_errors=rate(s("errors"), s("words")),
                short_word_errors=rate(s("errors", short), s("words", short)))

def gain_range(a, b, rounds=5000, seed=7):
    """95% range of the change in catch rate, resampling whole sessions."""
    by = defaultdict(lambda: [0, 0, 0])
    for i in a:
        t = by[a[i]["session"]]
        t[0] += a[i]["want"]; t[1] += a[i]["caught"]; t[2] += b[i]["caught"]
    groups, rng, out = list(by.values()), random.Random(seed), []
    for _ in range(rounds):
        pick = rng.choices(groups, k=len(groups))
        want = sum(g[0] for g in pick)
        if want:
            out.append(sum(g[2] - g[1] for g in pick) / want)
    out.sort()
    return (out[int(.025 * len(out))], out[int(.975 * len(out)) - 1]) if out else (0.0, 0.0)

def verdict(a, b):
    if a.keys() != b.keys():
        raise SystemExit("The two files do not hold the same clips")
    if any(a[i]["reference"] != b[i]["reference"] or a[i]["session"] != b[i]["session"] for i in a):
        raise SystemExit("The two files disagree on a reference or session")
    x, y, (low, high) = summary(a.values()), summary(b.values()), gain_range(a, b)
    checks = {
        "catches more, range above zero": low > 0,
        "false alarms up by at most 1 per 100 clips": y["false_per_100"] - x["false_per_100"] <= 1,
        "word errors up by at most 1 point": y["word_errors"] - x["word_errors"] <= .01,
        "short-clip word errors up by at most 2 points": y["short_word_errors"] - x["short_word_errors"] <= .02,
    }
    result = "NO VERDICT" if x["mentions"] < 100 else "KEEP" if all(checks.values()) else "DROP"
    return dict(baseline=x, lora=y, gain_range=[low, high], checks=checks, result=result)

if __name__ == "__main__":
    if len(sys.argv) not in (2, 3):
        raise SystemExit(__doc__)
    files = [load(p) for p in sys.argv[1:]]
    print(json.dumps(summary(files[0].values()) if len(files) == 1 else verdict(*files), indent=2))
