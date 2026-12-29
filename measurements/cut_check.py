"""Extra look, not in PLAN.md: does the reference of a clip belong to its stretch of audio? Without listening.
Compares the saved clip length with the cut worked out again from the timed transcripts, and prints who said what when."""
import json, sys
import soundfile as sf
from audio import ROOT, index
from count_mentions import TEXT, utterances
from make_tests import primock_cuts
rows = {r["id"]: r for r in index("primock")}; bad = 0
for i, r in rows.items():
    cuts = primock_cuts(r["session"])[0]; a, b, us = cuts[int(i[-3:])]
    secs = sf.info(ROOT / r["audio"]).duration
    if " ".join(u[2] for u in us if u[2]) != r["reference"] or not -.01 <= secs - (b - a) <= .41: bad += 1; print("DIFFERS", i, secs, b - a)
print(f"{len(rows)} clips checked, {bad} differ from the timed transcripts")
for i in sys.argv[1:]:
    r = rows[i]; a, b, us = primock_cuts(r["session"])[0][int(i[-3:])]; folder = TEXT / "primock_git/transcripts"
    who = {(u[0], u[2]): w for w in ("doctor", "patient") for u in utterances(folder / f"{r['session']}_{w}.TextGrid")}
    print(f"\n{i}: {a:.2f} to {b:.2f} s, clip {r['seconds']} s")
    for u in us: print(f"  {u[0]:7.2f}-{u[1]:7.2f} {who[(u[0], u[2])]:7} {u[2]}")
