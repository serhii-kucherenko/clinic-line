"""Fills data/ for the product. Uploads nothing.

  python export_data.py cut     cuts the demo audio from the phone-quality clips by demo_trims.json (WAV in .cache/export, MP3 in data/audio)
  python export_data.py         clips.json and summary-raw.json (needs words.py trimmed for the word times)
"""
import json, subprocess, sys
import soundfile as sf
from ask_back import count, rows
from audio import ROOT, SR, index, read
from phrases import KEYWORDS, symptoms
from score import load, summary

OUT, WORK = ROOT / "data", ROOT / ".cache/export"
NAMES = {"plain": "1_qwen", "listed": "2_qwen_kw", "whisper": "3_whisper", "whisper_listed": "4_whisper_kw"}
ABOUT = {"1_qwen": "Qwen3-ASR-0.6B", "2_qwen_kw": "Qwen3-ASR-0.6B with the keyword list", "3_whisper": "Whisper large-v3-turbo",
         "4_whisper_kw": "Whisper large-v3-turbo with the keyword list", "5_cobuildx": "CobuildX LoRA on Qwen3-ASR-0.6B (trained on the tuning recordings, so not a fair number)"}
KIND = dict(l.split()[:2] for l in open(ROOT / "demo_clips.txt") if l.strip() and not l.startswith("#"))
TRIM = json.loads((ROOT / "demo_trims.json").read_text(encoding="utf-8")) if (ROOT / "demo_trims.json").exists() else {}
clip = {r["id"]: r for r in index("primock")}
text = lambda name: {i: r["transcript"] for i, r in rows(ROOT / "results/primock_phone" / f"{name}.jsonl").items()}

def cut():
    WORK.mkdir(parents=True, exist_ok=True); (OUT / "audio").mkdir(parents=True, exist_ok=True)
    for i in KIND:
        a, b = TRIM[i]["from"], TRIM[i]["to"]; x = read(clip[i], "phone")[round(a * SR):round(b * SR)]
        assert 2 <= len(x) / SR <= 8, (i, len(x) / SR)
        sf.write(WORK / f"{i}.wav", x, SR, subtype="PCM_16")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(WORK / f"{i}.wav"), "-map_metadata", "-1", "-ac", "1", "-ar", str(SR), "-b:a", "48k", str(OUT / "audio" / f"{i}.mp3")], check=True)
    print(len(KIND), "clips cut")

def demo():
    words, full, out = json.loads((WORK / "words_trimmed.json").read_text()), {k: text(n) for k, n in NAMES.items()}, []
    for i, kind in KIND.items():
        t, r = TRIM[i], clip[i]; whole = dict(said=r["reference"], **{k: full[k][i] for k in NAMES})
        for k, v in whole.items(): assert t[k] in v, f"{i} {k}: the trimmed text is not a stretch of the full text: {t[k]!r}"
        want, plain, listed = (symptoms(t[k]) for k in ("said", "plain", "listed"))
        assert {"invented": bool(listed - want - plain), "saved": bool((want & listed) - plain), "missed": bool(want - listed), "right": plain == listed == want}[kind], (i, kind)
        out.append(dict(id=i, set="primock57", kind=kind, speaker=t["speaker"], seconds=round(t["to"] - t["from"], 2), **{"from": t["from"], "to": t["to"]}, audio=f"audio/{i}.mp3",
                        **{k: t[k] for k in whole}, **{f"full_{k}": v for k, v in whole.items()}, full_seconds=r["seconds"], words=words[i]))
    (OUT / "clips.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8"); print(len(out), "demo clips")

def numbers():
    s = {"quality": "phone", "keyword_list": KEYWORDS, "sets": {}}
    for name, folder in (("primock57", "primock_phone"), ("eka", "eka_phone"), ("tuning", "tune_phone")):
        here, ids = {}, index(folder.split("_")[0])
        for n, about in ABOUT.items():
            p = ROOT / "results" / folder / f"{n}.jsonl"
            if not p.exists() or len(p.read_text(encoding="utf-8").splitlines()) != len(ids): continue
            got = load(p); m = summary(got.values())
            here[n] = dict(system=about, clips=m["clips"], sessions=len({r["session"] for r in got.values()}), mentions=m["mentions"], caught=m["caught"], missed=m["mentions"] - m["caught"],
                           invented=sum(r["false"] for r in got.values()), invented_per_100_clips=round(m["false_per_100"], 2), word_errors_percent=round(100 * m["word_errors"], 1))
        s["sets"][name] = dict(systems=here)
        if {"1_qwen", "2_qwen_kw"} <= here.keys(): s["sets"][name]["ask_back"] = count(*(rows(ROOT / "results" / folder / f"{n}.jsonl") for n in ("1_qwen", "2_qwen_kw")))
    s["sets"]["primock57"]["list_effect_note"] = "Qwen with the list: +0.71 invented emergencies per 100 clips, 95% range +0.31 to +1.17, resampling whole consultations (keyword_look.py)"
    (OUT / "summary-raw.json").write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding="utf-8"); print({k: list(v["systems"]) for k, v in s["sets"].items()})

if __name__ == "__main__":
    if sys.argv[1:] == ["cut"]: cut()
    else: numbers(); demo() if (WORK / "words_trimmed.json").exists() else print("no word times yet, clips.json not written")
