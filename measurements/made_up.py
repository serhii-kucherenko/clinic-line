"""Text without the words that were said: the third count of the bad calls test, defined in PLAN.md. No packages needed.

  python made_up.py results/bad_a1/1_qwen.jsonl
Only clips with at least 5 different content words count. A clip is lost when at most 10% of them are in the text.
A lost clip is one of: confident (5 or more words written), short (1 to 4), nothing (no word, or only marked as unclear).
"""
import json, re, sys
from ask_back import rows
from phrases import normal

LEAST, CAME_THROUGH, CONFIDENT = 5, .10, 5
COMMON = set("""a about after all also am an and any are as at back be because been before being bit but by can cant come could couldnt
did didnt do does doesnt doing done dont down else even ever for from get getting go going gonna good got had has have havent having he her here
him his how i id if ill im in into is isnt it its ive just kind know let lets like little look lot make maybe me mean more much my need no not nothing now of off oh
ok okay on one only or other our out over own quite really right said same say see she should so some something sort still such sure take than thank thanks that thats
the their them then there theres these they theyre thing things think this those though to too two up us use very want was wasnt way we well were weve what
whats when where which while who why will with would yeah yep yes you youre your youve""".split())
FILLER = set("ah eh er erm hm hmm huh mhm mm mmm oh uh uhh um umm".split())
UNCLEAR = re.compile(r"[\[(<*][^\])>*]*(?:inaudible|unclear|unintelligible|blank|silence|noise|music|no speech|crosstalk|background)[^\])>*]*[\])>*]|\b(?:inaudible|unintelligible)\b", re.I)

def content(text): return {w for w in normal(text).split() if len(w) > 2 and w not in COMMON and w not in FILLER}
def written(text): return [w for w in normal(UNCLEAR.sub(" ", text)).split() if w not in FILLER]

def kind(reference, transcript):
    """None: too few content words to judge. heard, or how a lost clip looks: confident, short, nothing."""
    said = content(reference)
    if len(said) < LEAST: return None
    if len(said & content(transcript)) > CAME_THROUGH * len(said): return "heard"
    n = len(written(transcript)); return "confident" if n >= CONFIDENT else "short" if n else "nothing"

def count(table):
    k = [x for r in table.values() if (x := kind(r["reference"], r["transcript"]))]
    return dict(clips_judged=len(k), **{n: k.count(n) for n in ("heard", "confident", "short", "nothing")}, confident_per_100=round(100 * k.count("confident") / len(k), 1) if k else None)

if __name__ == "__main__":
    said = "I have had a sharp pain in my stomach since Tuesday and vomited twice"
    assert kind("Yeah, okay.", "x") is None and kind(said, said) == "heard" and kind(said, "I need to take the medicine.") == "confident"
    assert [kind(said, t) for t in ("Yeah.", "", "Um.", "[inaudible]", "(background noise)")] == ["short", "nothing", "nothing", "nothing", "nothing"]
    for f in sys.argv[1:]: print(f, json.dumps(count(rows(f))))
