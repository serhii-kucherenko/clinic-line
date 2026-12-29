"""Word times for cutting the demo clips, with the small Whisper base.en on the processor. python words.py full|trimmed

full: the whole phone-quality clips of demo_clips.txt, to choose where to cut. trimmed: the cut WAV files in .cache/export,
to check that the sentence is complete. Writes .cache/export/words_<which>.json as {id: [{"word", "from", "to"}]}.
"""
import json, sys
import soundfile as sf, torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor, pipeline
from audio import ROOT, SR, index, read

which, work, model = sys.argv[1], ROOT / ".cache/export", ROOT / "models/whisper-base.en"
work.mkdir(parents=True, exist_ok=True); torch.set_num_threads(3)
ids = [l.split()[0] for l in open(ROOT / "demo_clips.txt") if l.strip() and not l.startswith("#")]
rows = {r["id"]: r for r in index("primock")}
p = WhisperProcessor.from_pretrained(model)
m = WhisperForConditionalGeneration.from_pretrained(model, dtype=torch.float32, use_safetensors=True, attn_implementation="eager").eval()
hear = pipeline("automatic-speech-recognition", model=m, tokenizer=p.tokenizer, feature_extractor=p.feature_extractor, device="cpu")
path = work / f"words_{which}.json"; out = json.loads(path.read_text()) if which == "full" and path.exists() else {}
for i in ids:
    if i in out: continue  # saved after each clip, so a stop costs one clip
    x = read(rows[i], "phone") if which == "full" else sf.read(work / f"{i}.wav", dtype="float32")[0]
    r = hear(dict(raw=x, sampling_rate=SR), return_timestamps="word", generate_kwargs=dict(do_sample=False, num_beams=1))
    end = len(x) / SR
    out[i] = [{"word": w["text"].strip(), "from": round(w["timestamp"][0], 2), "to": round(w["timestamp"][1] or end, 2)} for w in r["chunks"]]
    tmp = path.with_suffix(".tmp"); tmp.write_text(json.dumps(out, ensure_ascii=False, indent=1)); tmp.rename(path); print(i, len(out[i]), "words", flush=True)
