"""data/primock57.jsonl without names, birth dates and addresses: [name], [date], [address] in the reference and in what the
systems wrote. The systems heard names that the reference leaves out, so all three texts are cleaned.
The word list was made by reading every capitalised word of the three texts that is not an ordinary word. Birth dates and
addresses are said when the doctor confirms who is calling, so those are looked for in the first three clips of a consultation.

  python clean_text.py          writes the file, checks that every symptom of every text is the same as before
  python clean_text.py show     prints the cleaned opening clips for reading
"""
import collections, json, re, sys
from ask_back import count, rows
from audio import ROOT
from phrases import symptoms

# The words themselves are personal details, so they are in clean_words.json, which is not shared.
WORDS = json.loads((ROOT / "clean_words.json").read_text(encoding="utf-8"))
NAMES, MORE, HAND = WORDS["names"], WORDS["only_in"], WORDS["by_hand"]  # HAND: [clip id, text to replace, mark]
NUM = r"(?:\d+(?:st|nd|rd|th)?|oh|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twent(?:y|ieth)|thirt(?:y|ieth)|fort(?:y|ieth)|fift(?:y|ieth)|sixt(?:y|ieth)|sevent(?:y|ieth)|eight(?:y|ieth)|ninet(?:y|ieth)|hundred|thousand|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|twelv|(?:thir|four|fif|six|seven|eigh|nine)teenth)\b"
MONTH = r"(?:January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb)"
GAP = r"(?:[\s,./-]+(?:(?:of|the|and|uh|um|in)[\s,.]+)*)"
UNIT = rf"(?:{NUM}|{MONTH})"
DATE = re.compile(rf"\b{UNIT}(?:{GAP}{UNIT})+\b", re.I)
ROAD = r"(?:Street|Road|Avenue|Place|Court|Steps|Kingsway|Lane|Drive|Close)"
ADDRESS = [re.compile(p) for p in (
    rf"\b(?i:number )?(?:(?i:apartment|flat) )?(?i:{NUM})(?:[\s,-]+(?i:{NUM}|um|uh)|[\s,]+[A-Z]\b)*[\s,]+(?:[A-Z]\w+[\s,]+){{0,3}}(?i:{ROAD})\b",
    rf"\b(?:SW|NW|SE|NE|W|N|E|S)[\s,]*(?i:{NUM})(?:[\s,]+(?i:{NUM}))*(?:[\s,]*[A-Z]{{2}}\b)?", r"\b(?:M|[A-Z]\w+|\[name\])(?: dot (?:\w+|\[name\]))? at (?:\w+ )?(?:dot \w+\b ?)+", r"(?i)\b\w+ (?:dot \w+ )?at (?:gmail )?dot \w+(?: dot \w+)?", r"\b\w+@[\w.]+")]

def clean(i, t):
    session, n = i.rsplit("_", 1); found = collections.Counter()
    def put(rx, mark, t):
        t, k = rx.subn(mark, t); found[mark] += k; return t
    for j, old, mark in HAND:
        if j == i and old in t: found[mark] += t.count(old); t = t.replace(old, mark)
    if int(n) <= 2:
        for rx in ADDRESS: t = put(rx, "[address]", t)
        t = put(re.compile(r"\bM (?=\[address\])"), "", t)
        t = put(re.compile(DATE.pattern, re.I), "[date]", t) if re.search(rf"(?i)\b{MONTH}\b|nineteen|two thousand|\b19\d\d|\b20\d\d|birth", t) else t
        t = put(re.compile(r"\b(?:19|20)\d\d\b"), "[date]", t)
    names = NAMES + MORE.get(session, [])
    t = put(re.compile(r"\b(?:" + "|".join(names) + r")\b(?:[\s-]+(?:" + "|".join(names) + r")\b)*"), "[name]", t)
    return t, found

def main():
    a, b = (rows(ROOT / "results/primock_phone" / f"{n}.jsonl") for n in ("1_qwen", "2_qwen_kw"))
    out, clips, marks, bad = [], collections.defaultdict(set), collections.Counter(), []
    for i in a:
        r = dict(id=i)
        for k, t in (("said", a[i]["reference"]), ("plain", a[i]["transcript"]), ("listed", b[i]["transcript"])):
            r[k], found = clean(i, t); marks += found
            for m, n in found.items():
                if n: clips[m].add(i)
            if symptoms(r[k]) != symptoms(t): bad.append((i, k))
        out.append(r)
    assert not bad, f"symptoms changed: {bad}"
    side = lambda k: {r["id"]: dict(id=r["id"], reference=r["said"], transcript=r[k]) for r in out}
    assert count(side("plain"), side("listed")) == count(a, b), "the ask-back counts changed"
    (ROOT / "data").mkdir(exist_ok=True); (ROOT / "data/primock57.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out), encoding="utf-8")
    print(len(out), "clips written, every symptom and the ask-back counts are the same as before")
    print("clips with a mark:", {m: len(v) for m, v in clips.items()}, "any:", len(set().union(*clips.values())), "| marks in the three texts:", dict(marks))
    if sys.argv[1:] == ["show"]:
        for r in out:
            if int(r["id"][-3:]) <= 1 and any("[" in r[k] or re.search(NUM, r[k], re.I) for k in ("said", "plain", "listed")):
                print("\n" + r["id"]); [print(f"  {k[:1]} {r[k][:420]}") for k in ("said", "plain", "listed")]

if __name__ == "__main__": main()
