"""Sets B and C of the bad calls test in PLAN.md. python real_calls.py b | c

b  the 20 calls with an English caller of SoumiaDermouche/multilingual-emergency-calls (role play, Licence Ouverte 2.0). The
   operator speaks French, so the reference is the caller's text. Cut at quiet moments; ask_back counts whole calls.
c  the medical talks with time stamps of intronhealth/afrispeech-dialog (CC BY-NC-SA 4.0: our own test only, never shared).
   Turns are joined into clips of up to 28 s. The sound is fetched file by file, kept as 16 kHz FLAC, and the original is dropped.
"""
import csv, pathlib, random, re, subprocess, sys
from audio import ROOT, SR, decode, save, write_index
from fareez import cut
from phrases import symptoms

def calls():
    out = []
    for r in csv.DictReader(open(ROOT / "raw/calls112/test/metadata.csv", encoding="utf-8")):
        if r["language"] != "en": continue
        x = decode((ROOT / "raw/calls112/test" / pathlib.Path(r["file_name"]).name).read_bytes())
        said = " ".join(t[7:].strip() for t in r["transcription"].splitlines() if t.startswith("Caller:"))
        for n, (a, b) in enumerate(cut(x, random.Random(r["call_id"]))):
            i = f"{r['call_id']}_{n:02}"; path = ROOT / "clips/calls" / f"{i}.flac"; save(path, x[a:b])
            out.append(dict(id=i, session=r["call_id"], reference=said, seconds=round((b - a) / SR, 3), audio=str(path.relative_to(ROOT))))
    return out

STAMP = re.compile(r"^\s*(\d+):(\d+):(\d+)\s*$")  # minutes, seconds, hundredths; "03:100" is 4.00
def turns(text):
    """[start, words] of each turn: a stamp followed by a line with a speaker."""
    out, now = [], None
    for line in text.splitlines():
        if m := STAMP.match(line): now = int(m[1]) * 60 + int(m[2]) + int(m[3]) / 100
        elif m := re.match(r"\s*\[?Speaker \d\]?:?\s*(.*)", line):
            if now is not None: out.append([now, m[1]]); now = None
            elif out: out[-1][1] += " " + m[1]
        elif line.strip() and out: out[-1][1] += " " + line.strip()
    return out

def accents():
    csv.field_size_limit(10**9); out = []
    for r in csv.DictReader(open(ROOT / "raw/afri/metadata.csv", encoding="utf-8")):
        t = turns(r["transcript"])
        if r["domain"] != "medical" or len(t) < 5: continue
        end = float(r["duration"]); starts = [a for a, _ in t]
        if any(b < a for a, b in zip(starts, starts[1:])) or starts[-1] > end + 1: print("stamps out of order, left out:", r["file_name"][-14:], len(t), "turns"); continue
        s = pathlib.Path(r["file_name"]).stem[-8:]; whole = ROOT / "raw/afri" / f"{s}.flac"
        if not whole.exists():
            raw = ROOT / "raw/afri/one.wav"
            subprocess.run(["curl", "-sS", "-L", "-f", "-m", "300", "-o", str(raw), f"https://huggingface.co/datasets/intronhealth/afrispeech-dialog/resolve/1beaa0501f76d355da0333de332c75968d67bd9f/{r['file_name']}"], check=True)
            save(whole, decode(raw.read_bytes())); raw.unlink()
        import soundfile as sf
        x = sf.read(whole, dtype="float32")[0]; groups = []
        for k, (a, words) in enumerate(t):
            b = t[k + 1][0] if k + 1 < len(t) else min(end, len(x) / SR)
            if groups and b - groups[-1][0] <= 28: groups[-1][1] = b; groups[-1][2] += " " + words
            else: groups.append([a, b, words])
        for n, (a, b, words) in enumerate(groups):
            if b - a < 1 or b - a > 30: print("skipped", s, n, round(b - a, 1), "s"); continue
            path = ROOT / "clips/accents" / f"{s}_{n:03}.flac"; save(path, x[round(a * SR):round(b * SR)])
            out.append(dict(id=f"{s}_{n:03}", session=s, reference=words, seconds=round(b - a, 3), audio=str(path.relative_to(ROOT)), accent=r["accent"]))
    return out

name, rows = ("calls", calls()) if sys.argv[1] == "b" else ("accents", accents())
write_index(name, rows)
print(name, len(rows), "clips", len({r["session"] for r in rows}), "calls", round(sum(r["seconds"] for r in rows) / 3600, 2), "h, longest", max(r["seconds"] for r in rows), "mentions", sum(len(symptoms(r["reference"])) for r in rows) if name == "accents" else sum(len(symptoms(t)) for t in {r["session"]: r["reference"] for r in rows}.values()))
