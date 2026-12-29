"""Count clips and emergency mentions from text alone, before any audio or model is downloaded.

  python3 -B count_mentions.py eka     fetch the Eka English text column (no audio) into text/eka.jsonl
  python3 -B count_mentions.py         print the counts
"""
import collections, concurrent.futures, json, pathlib, re, sys, time, urllib.request
from phrases import SYMPTOMS, symptoms

TEXT = pathlib.Path(__file__).parent / "text"
LIMIT = 30.0

def fetch_eka():
    base = ("https://datasets-server.huggingface.co/rows?dataset=ekacare/eka-medical-asr-evaluation-dataset"
            "&config=en&split=test&length=100&offset=")
    def page(offset):
        for wait in (2, 5, 10, 20, 0):
            try:
                with urllib.request.urlopen(base + str(offset), timeout=40) as r:
                    return json.load(r)
            except OSError:
                if not wait:
                    raise
                time.sleep(wait)
    first = page(0)
    total = first["num_rows_total"]
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        pages = [first, *pool.map(page, range(100, total, 100))]
    rows = [r for p in pages for r in p["rows"]]
    assert [r["row_idx"] for r in rows] == list(range(total)) and not any(r["truncated_cells"] for r in rows)
    keep = ("session_id", "duration", "text", "recording_context", "type_concept", "audio_language")
    with open(TEXT / "eka.jsonl", "w") as f:
        for r in rows:
            f.write(json.dumps(dict(id=r["row_idx"], **{k: r["row"][k] for k in keep})) + "\n")

INTERVAL = re.compile(r'xmin = ([\d.]+)\s+xmax = ([\d.]+)\s+text = "((?:[^"]|"")*)"')

def utterances(path):
    """Spoken intervals of one speaker: (start, end, text without transcriber tags)."""
    for start, end, text in INTERVAL.findall(path.read_text(encoding="utf-8")):
        if text.strip():
            yield float(start), float(end), " ".join(re.sub(r"<[^>]*>", " ", text.replace('""', '"')).split())

def primock_clips(limit=LIMIT):
    """Cut only where nobody speaks, then join neighbours while the clip stays within the limit."""
    folder = TEXT / "primock_git" / "transcripts"
    for doctor in sorted(folder.glob("*_doctor.TextGrid")):
        session = doctor.name.removesuffix("_doctor.TextGrid")
        spoken = sorted([*utterances(doctor), *utterances(folder / f"{session}_patient.TextGrid")])
        blocks = []
        for u in spoken:
            if blocks and u[0] < blocks[-1][1]:
                blocks[-1][1] = max(blocks[-1][1], u[1]); blocks[-1][2].append(u)
            else:
                blocks.append([u[0], u[1], [u]])
        clips = []
        for start, end, us in blocks:
            if clips and end - clips[-1][0] <= limit:
                clips[-1][1] = end; clips[-1][2].extend(us)
            else:
                clips.append([start, end, list(us)])
        for start, end, us in clips:
            yield dict(session=session, seconds=end - start, text=" ".join(u[2] for u in us if u[2]), parts=[u[2] for u in us])

def report(name, clips):
    clips = list(clips)
    per, sessions = collections.Counter(), collections.defaultdict(set)
    for c in clips:
        for s in symptoms(c["text"]):
            per[s] += 1; sessions[s].add(c["session"])
    with_any = set().union(*sessions.values()) if sessions else set()
    print(f"\n{name}: {len(clips)} clips, {len({c['session'] for c in clips})} sessions, "
          f"{sum(per.values())} mentions, {len(with_any)} sessions with at least one")
    for s in SYMPTOMS:
        print(f"  {s:30} {per[s]:5} mentions {len(sessions[s]):4} sessions")
    return clips

def main():
    clips = report("PriMock57 (clips up to 30 s)", primock_clips())
    secs = [c["seconds"] for c in clips]
    long = [s for s in secs if s > LIMIT]
    print(f"  {sum(secs)/3600:.2f} h, longest {max(secs):.1f} s, over {LIMIT:.0f} s: {len(long)}; no words: {sum(not c['text'] for c in clips)}")
    print("  mentions in clips over 30 s:", sum(len(symptoms(c["text"])) for c in clips if c["seconds"] > LIMIT))
    print("  mentions made only by joining two utterances:",
          sum(len(symptoms(c["text"]) - set().union(*map(symptoms, c["parts"]))) for c in clips))
    print("  mentions if clips were 10 / 20 s:", [sum(len(symptoms(c["text"])) for c in primock_clips(n)) for n in (10, 20)])

    rows = [json.loads(x) for x in open(TEXT / "hf" / "fareez-osce-references.jsonl")]
    # ponytail: no timings yet, so 75 words stand for 30 s; the real clips come from the word alignment.
    def windows():
        for r in rows:
            w = r["reference"].split()
            for i in range(0, len(w), 75):
                yield dict(session=r["id"], text=" ".join(w[i:i + 75]))
    report("Fareez (estimate, 75-word pieces)", windows())
    print("  words:", sum(len(r["reference"].split()) for r in rows))

    if (TEXT / "eka.jsonl").exists():
        eka = [json.loads(x) for x in open(TEXT / "eka.jsonl")]
        report("Eka English", (dict(session=r["session_id"], text=r["text"]) for r in eka))
        print(f"  {sum(r['duration'] for r in eka)/3600:.2f} h, longest {max(r['duration'] for r in eka):.1f} s, "
              f"over 30 s: {sum(r['duration'] > LIMIT for r in eka)}; kinds {collections.Counter(r['recording_context'] for r in eka)}")

if __name__ == "__main__":
    fetch_eka() if sys.argv[1:] == ["eka"] else main()
