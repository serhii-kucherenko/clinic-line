"""Build the two final test sets: python make_tests.py primock | eka"""
import collections, pathlib, sys
import pyarrow.parquet as pq
from audio import ROOT, SR, decode, save, write_index
from count_mentions import TEXT, utterances
from phrases import symptoms

LIMIT, PAD = 30.0, 0.2

def split_long(us, limit=LIMIT):
    """Cut a stretch of non-stop talk where the two voices overlap least. Returns [(start, end, utterances)]."""
    n, ends = len(us), []
    for u in us:
        ends.append(max(u[1], ends[-1]) if ends else u[1])
    at = [us[0][0]] + [(ends[i - 1] + us[i][0]) / 2 for i in range(1, n)] + [ends[-1]]
    cost = [0.0] + [max(0.0, ends[i - 1] - us[i][0]) for i in range(1, n)] + [0.0]
    best = [(0.0, 0)] + [None] * n
    for j in range(1, n + 1):
        options = [(best[i][0] + cost[j], i) for i in range(j) if best[i] and 0 < at[j] - at[i] <= limit]
        best[j] = min(options) if options else None
    assert best[n], "a stretch cannot be cut to 30 s"
    out, j = [], n
    while j:
        i = best[j][1]; out.append((at[i], at[j], us[i:j])); j = i
    return out[::-1], best[n][0]

def primock_cuts(session):
    folder = TEXT / "primock_git" / "transcripts"
    spoken = sorted(u for who in ("doctor", "patient") for u in utterances(folder / f"{session}_{who}.TextGrid"))
    blocks, end = [], -1
    for u in spoken:
        if u[0] < end: blocks[-1].append(u)
        else: blocks.append([u])
        end = max(end, u[1])
    clips, lost, finer = [], 0.0, 0
    for us in blocks:
        start, stop = us[0][0], max(u[1] for u in us)
        if stop - start > LIMIT:
            pieces, overlap = split_long(us); lost += overlap; finer += 1
        else:
            pieces = [(start, stop, us)]
        for a, b, part in pieces:
            if clips and b - clips[-1][0] <= LIMIT: clips[-1] = (clips[-1][0], b, clips[-1][2] + part)
            else: clips.append((a, b, list(part)))
    return clips, lost, finer

def primock():
    rows, lost, finer = [], 0, 0
    for f in sorted((ROOT / "raw/primock57/data").glob("*.parquet")):
        for batch in pq.ParquetFile(f).iter_batches(batch_size=1):
            r = batch.to_pylist()[0]
            session = r["id"].split("/")[1]
            x = decode(r["audio"]["bytes"])
            clips, l, n = primock_cuts(session); lost += l; finer += n
            for i, (a, b, us) in enumerate(clips):
                room = (LIMIT - (b - a)) / 2
                before = min(PAD, room, (a - clips[i - 1][1]) / 2 if i else a)
                after = min(PAD, room, (clips[i + 1][0] - b) / 2 if i + 1 < len(clips) else PAD)
                piece = x[int((a - before) * SR):int((b + after) * SR)]
                text = " ".join(u[2] for u in us if u[2])
                cid = f"{session}_{i:03}"
                path = ROOT / "clips/primock" / f"{cid}.flac"; save(path, piece)
                rows.append(dict(id=cid, session=session, reference=text, seconds=round(len(piece) / SR, 3), audio=str(path.relative_to(ROOT))))
    print(f"stretches cut finer: {finer}, overlap at those cuts: {lost:.1f} s")
    return rows

def eka():
    rows = []
    for f in sorted((ROOT / "raw/eka/en").glob("*.parquet")):
        for batch in pq.ParquetFile(f).iter_batches(batch_size=50):
            for r in batch.to_pylist():
                cid = f"eka_{len(rows):05}"
                path = ROOT / "clips/eka" / f"{cid}.flac"
                x = decode(r["audio"]); save(path, x)
                rows.append(dict(id=cid, session=r["session_id"], reference=r["text"], seconds=round(len(x) / SR, 3), audio=str(path.relative_to(ROOT)), kind=r["recording_context"]))
    return rows

if __name__ == "__main__":
    name = sys.argv[1]
    rows = {"primock": primock, "eka": eka}[name]()
    write_index(name, rows)
    m = collections.Counter(s for r in rows for s in symptoms(r["reference"]))
    print(name, len(rows), "clips", len({r["session"] for r in rows}), "sessions", round(sum(r["seconds"] for r in rows) / 3600, 2), "h, longest",
          max(r["seconds"] for r in rows), "s, no text:", sum(not r["reference"].strip() for r in rows), "mentions", sum(m.values()), dict(m))
