"""Does a saved adapter load through the same path as the final test, and does it change what the model writes?

  python prove.py <run>     writes runs/<run>/proved.json only when all of it holds; else exit 1
"""
import gc, json, random, sys
import torch
from audio import ROOT, index, read
from asr import qwen
from score import edits
from phrases import normal

def main(run):
    out = ROOT / "runs" / run; done = json.loads((out / "complete.json").read_text())
    clips = random.Random(20261228).sample(index("tune"), 8); xs = [read(c) for c in clips]
    losses = [json.loads(l)["loss"] for l in open(out / "log.jsonl")]
    words = lambda t: normal(t).split()
    wer = lambda ys: sum(edits(words(c["reference"]), words(y)) for c, y in zip(clips, ys)) / sum(len(words(c["reference"])) for c in clips)
    def write(adapter=None):
        ys = qwen(adapter)(xs); gc.collect(); torch.mps.empty_cache(); return ys
    before, after = write(), write(out / "last"); changed = sum(a != b for a, b in zip(before, after))
    first, last = sum(losses[:3]) / 3, sum(losses[-3:]) / 3
    print(f"loss {first:.3f} -> {last:.3f}; changed {changed} of 8; word errors on these training clips {wer(before):.3f} -> {wer(after):.3f}")
    for c, b, a in list(zip(clips, before, after))[:2]: print("REF ", c["reference"][:200], "\nBASE", b[:200], "\nLORA", a[:200])
    # The trial learns these 8 clips by heart, so it must write them better, not only differently.
    if not (last < first and changed and wer(after) < wer(before)): raise SystemExit("STOP: the trial did not prove training")
    (out / "proved.json").write_text(json.dumps(dict(loss=[first, last], changed=changed, word_errors=[wer(before), wer(after)], real_time=done["real_time"])))

if __name__ == "__main__":
    main(sys.argv[1])
