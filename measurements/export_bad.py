"""One bad line for the repo: texts of every engine without names, and the counts. python export_bad.py a4 <folder>"""
import collections, json, pathlib, re, sys
import engines
from ask_back import rows
from audio import ROOT
from clean_text import clean
from phrases import symptoms

EXTRA = re.compile(r"\b(?:" + "|".join(json.loads((ROOT / "clean_words.json").read_text()).get("bad_calls", ["(?!)"])) + r")\b")  # names that an engine made up
SHORT = {"1_qwen": "plain", "2_qwen_kw": "listed", "3_whisper": "whisper", "4_whisper_kw": "whisper_listed", "8_parakeet": "parakeet"}

if __name__ == "__main__":
    how, folder = sys.argv[1], pathlib.Path(sys.argv[2]); got = {f.stem: rows(f) for f in sorted((ROOT / "results" / f"bad_{how}").glob("*.jsonl"))}
    out = []
    for i, r in next(iter(got.values())).items():
        texts = dict(said=r["reference"], **{SHORT[e]: t[i]["transcript"] for e, t in got.items() if i in t}); new = {k: EXTRA.sub("[name]", clean(i, t)[0]) for k, t in texts.items()}
        assert all(symptoms(new[k]) == symptoms(texts[k]) for k in new), i
        out.append(dict(id=i, **new))
    (folder / f"{how}.jsonl").write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in out), encoding="utf-8")
    low = {w for r in out for k, t in r.items() if k != "id" for w in re.findall(r"\b[a-z']+\b", t)}
    print(len(out), "clips; capital words to look at:", collections.Counter(w for r in out for k, t in r.items() if k not in ("id", "said") for w in re.findall(r"\b[A-Z][a-z]+\b", t) if w.lower() not in low).most_common(150))
