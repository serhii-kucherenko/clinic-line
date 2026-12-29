"""The ask-back rule of PLAN.md (second question, separate from the LoRA verdict). No packages needed.

Listen twice, without and with the keyword list. A symptom heard both times: act. Heard once: ask. Never heard: carry on.
  python ask_back.py plain.jsonl listed.jsonl
Files as in score.py. Prints the counts as JSON.
"""
import json, pathlib, sys
from phrases import symptoms

def rows(path):
    out = {}
    for line in pathlib.Path(path).read_text(encoding="utf-8").splitlines():
        r = json.loads(line)
        if r["id"] in out: raise SystemExit(f"{path}: clip {r['id']} appears twice")
        out[r["id"]] = r
    return out

def hear(plain, listed):
    """One (clip id, symptom, really said, action) for each symptom that was said or heard."""
    if plain.keys() != listed.keys(): raise SystemExit("The two files do not hold the same clips")
    out = []
    for i in sorted(plain):
        if plain[i]["reference"] != listed[i]["reference"]: raise SystemExit(f"The two files disagree on the reference of {i}")
        said, a, b = (symptoms(t) for t in (plain[i]["reference"], plain[i]["transcript"], listed[i]["transcript"]))
        for s in sorted(said | a | b):
            out.append((i, s, s in said, "act" if s in a & b else "ask" if s in a | b else "miss"))
    return out

def count(plain, listed):
    heard = hear(plain, listed); n = len(plain); of = lambda said, act: sum(1 for h in heard if h[2] == said and h[3] == act)
    def alone(rows):
        pairs = [(symptoms(r["reference"]), symptoms(r["transcript"])) for r in rows.values()]
        return dict(acted_on=sum(len(w & g) for w, g in pairs), missed=sum(len(w - g) for w, g in pairs), invented_acted_on=sum(len(g - w) for w, g in pairs))
    a, b = alone(plain), alone(listed)
    r = dict(acted_on=of(True, "act"), asked_about=of(True, "ask"), missed=of(True, "miss"), invented_acted_on=of(False, "act"), invented_asked_about=of(False, "ask"))
    r["questions_per_100_clips"] = round(100 * (r["asked_about"] + r["invented_asked_about"]) / n, 2)
    checks = {"misses no more than the version with the list": r["missed"] <= b["missed"], "acts on fewer invented symptoms than the version with the list": r["invented_acted_on"] < b["invented_acted_on"]}
    return dict(clips=n, mentions=sum(h[2] for h in heard), ask_back=r, plain_alone=a, listed_alone=b, checks=checks, works=all(checks.values()))

if __name__ == "__main__":
    if len(sys.argv) != 3: raise SystemExit(__doc__)
    print(json.dumps(count(*map(rows, sys.argv[1:])), indent=2))
