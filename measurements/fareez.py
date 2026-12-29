"""Fareez has no timings. Cut each interview at quiet moments, let Whisper turbo write every piece, and find the
matching stretch of the human transcript. The human words are the reference; Whisper only says where they are.

  python fareez.py write tune|train [hours]   transcribe the pieces (resumable, one file per interview)
  python fareez.py clips                      match, drop poor matches, save FLAC clips for tuning and training
"""
import collections, difflib, glob, json, random, re, shutil, sys, time
import numpy as np, pyarrow.parquet as pq
from audio import ROOT, SR, decode, save, write_index
from phrases import normal, symptoms
from score import edits

SEED, OUT = 20261228, ROOT / "text/fareez_pieces"
FILLERS = {"um", "uh", "uhm", "umm", "hmm", "mm", "mhm", "er", "erm", "ah", "eh"}
MAX_WER = 0.30

def words(text):
    """Words for matching: no fillers, one spelling of OK."""
    return ["okay" if w == "ok" else w for w in normal(text).split() if w not in FILLERS]

def spelling(text):
    """Fareez writes OK; Qwen3-ASR and Whisper write Okay. Without this the LoRA would mostly learn a spelling."""
    return re.sub(r"\bOK\b", "Okay", re.sub(r"\bok\b", "okay", text))

def guard(limit=10):
    free = shutil.disk_usage(ROOT).free / 1e9
    if free < limit:
        raise SystemExit(f"STOP: only {free:.1f} GB free")

def sessions():
    names = sorted(json.loads(l)["id"].split("/")[1] for l in open(ROOT / "text/hf/fareez-osce-references.jsonl"))
    random.Random(SEED).shuffle(names)
    n = round(len(names) * .1)
    return names[:n], names[n:]

def rows():
    where = {}
    for f in sorted(glob.glob(str(ROOT / "raw/fareez/data/*.parquet"))):
        for i, s in enumerate(pq.read_table(f, columns=["session"])["session"].to_pylist()):
            where[s] = (f, i)
    def get(s):
        f, i = where[s]
        r = pq.ParquetFile(f)
        for b in r.iter_batches(batch_size=1, columns=["session", "audio", "text"]):
            if b["session"][0].as_py() == s:
                d = b.to_pylist()[0]
                return decode(d["audio"]["bytes"]), d["text"]
    return get

def cut(x, rng):
    """Pieces of mixed length, 3 to 29 s, each ending at the quietest 0.2 s in the second half of its room."""
    hop = SR // 50
    e = np.sqrt(np.convolve((x[:len(x) // hop * hop].reshape(-1, hop) ** 2).mean(1), np.ones(10) / 10, "same"))
    out, a = [], 0
    while a < len(e):
        room = int(rng.uniform(6, 29) * 50)
        if a + room >= len(e): b = len(e)
        else: b = a + room // 2 + int(np.argmin(e[a + room // 2:a + room]))
        out.append((a * hop, b * hop)); a = b
    return out

def write(which, hours, minutes=15):
    """Exit code 10 while pieces are left to write, 0 when the group (or the first hours of it) is complete."""
    group = sessions()[which == "train"]; OUT.mkdir(parents=True, exist_ok=True)
    whisper, get, t0, done, total = None, None, time.time(), 0.0, 0.0
    for s in group:
        path = OUT / f"{s}.json"
        if path.exists(): total += json.loads(path.read_text())["pieces"][-1][1] / SR; continue
        if total / 3600 >= hours: break
        if time.time() - t0 > minutes * 60: break
        if whisper is None:
            from asr import load
            import torch
            whisper, get, t0 = load("3_whisper"), rows(), time.time()
        x, text = get(s); parts = cut(x, random.Random(f"{SEED}{s}"))
        part = path.with_suffix(".part"); hyps = json.loads(part.read_text()) if part.exists() else []
        for i in range(len(hyps), len(parts), 8):
            hyps += whisper([x[a:b] for a, b in parts[i:i + 8]]); torch.mps.empty_cache()
            new = path.with_suffix(".new"); new.write_text(json.dumps(hyps)); new.rename(part)
        tmp = path.with_suffix(".tmp"); tmp.write_text(json.dumps(dict(text=text, pieces=[[a, b, h] for (a, b), h in zip(parts, hyps)]))); tmp.rename(path); part.unlink(missing_ok=True)
        done += len(x) / SR; total += len(x) / SR
        print(f"{which} {s} {len(parts)} pieces, {total/3600:.2f} h of audio done, {done/(time.time()-t0):.0f}x real time", flush=True)
    left = [s for s in group if not (OUT / f"{s}.json").exists()]
    sys.exit(0 if not left or total / 3600 >= hours else 10)

def match(d):
    """Yield (start, end, reference, why) per piece; why is '' for a kept piece."""
    raw = d["text"].split()
    ref = [(w, i) for i, tok in enumerate(raw) for w in words(tok)]
    hyp = [(w, k) for k, (_, _, h) in enumerate(d["pieces"]) for w in words(h)]
    to = {}
    for m in difflib.SequenceMatcher(None, [w for w, _ in hyp], [w for w, _ in ref], False).get_matching_blocks():
        for n in range(m.size): to[m.a + n] = m.b + n
    first = [0] * (len(d["pieces"]) + 1); count = collections.Counter(k for _, k in hyp)
    for k in range(len(d["pieces"])): first[k + 1] = first[k] + count[k]
    def edge(h):
        """Where hyp position h falls in the reference, only if the words on both sides agree on it."""
        if h == 0: return 0
        if h == len(hyp): return len(ref)
        left = next((to[h - n] + n for n in (1, 2, 3) if h - n in to), None)
        right = next((to[h + n] - n for n in (0, 1, 2) if h + n in to), None)
        return left if left is not None and left == right else None
    edges = [edge(h) for h in first]
    # An unclear edge disappears when the two pieces beside it become one clip, if that clip still fits in 30 s.
    joined = []
    for k, (a, b, h) in enumerate(d["pieces"]):
        if joined and edges[k] is None and b - joined[-1][0] <= 30 * SR:
            a0, _, h0, i0, _ = joined[-1]; joined[-1] = (a0, b, h0 + " " + h, i0, edges[k + 1])
        else: joined.append((a, b, h, edges[k], edges[k + 1]))
    for a, b, h, i, j in joined:
        if i is None or j is None: yield a, b, "", "edge unclear"; continue
        if j <= i: yield a, b, "", "no words"; continue
        # raw words from the first matched word up to the next piece, so fillers stay in the reference
        start = ref[i][1] if i else 0
        stop = ref[j][1] if j < len(ref) else len(raw)
        text = " ".join(raw[start:stop])
        r = [w for w, _ in ref[i:j]]
        yield a, b, text, "" if edits(r, words(h)) <= MAX_WER * len(r) else "too different"

def clips():
    tune, train = sessions(); get = rows()
    assert not set(tune) & set(train)
    missing = [s for s in tune if not (OUT / f"{s}.json").exists()]
    if missing: raise SystemExit(f"STOP: {len(missing)} of {len(tune)} tuning interviews are not transcribed yet")
    for name, group in (("tune", tune), ("train", train)):
        out, why = [], collections.Counter(); seconds = collections.Counter()
        for s in group:
            p = OUT / f"{s}.json"
            if not p.exists(): why["interview not transcribed"] += 1; continue
            guard(); d = json.loads(p.read_text()); x = None
            for n, (a, b, text, w) in enumerate(match(d)):
                why[w or "kept"] += 1; seconds[w or "kept"] += (b - a) / SR
                if w: continue
                cid = f"{s}_{n:03}"; path = ROOT / "clips" / name / f"{cid}.flac"
                if not path.exists():
                    if x is None: x = get(s)[0]
                    save(path, x[a:b])
                out.append(dict(id=cid, session=s, reference=spelling(text), seconds=round((b - a) / SR, 3), audio=str(path.relative_to(ROOT))))
        write_index(name, out)
        m = collections.Counter(q for r in out for q in symptoms(r["reference"]))
        print(name, len(out), "clips", len({r["session"] for r in out}), "interviews", round(sum(r["seconds"] for r in out) / 3600, 2), "h, mentions", sum(m.values()), dict(m))
        print("   pieces:", dict(why), "hours:", {k: round(v / 3600, 2) for k, v in seconds.items()}, flush=True)

if __name__ == "__main__":
    write(sys.argv[2], float(sys.argv[3]) if len(sys.argv) > 3 else 1e9) if sys.argv[1] == "write" else clips()
