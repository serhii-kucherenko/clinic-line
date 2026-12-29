"""Whisper turbo word times for the demo clips. python words.py full|trimmed

full: the whole phone-quality clips named in demo_clips.txt, to choose where to cut. trimmed: the cut WAV files in
.cache/export. Writes .cache/export/words_<which>.json as {id: [{"word", "from", "to"}]}. Light on memory: one clip at a time.
"""
import json, sys
import soundfile as sf, torch
from transformers import WhisperForConditionalGeneration, WhisperProcessor, pipeline
import asr
from audio import ROOT, SR, index, read

which, work = sys.argv[1], ROOT / ".cache/export"
ids = [l.split()[0] for l in open(ROOT / "demo_clips.txt") if l.strip() and not l.startswith("#")]
rows = {r["id"]: r for r in index("primock")}
p = WhisperProcessor.from_pretrained(asr.WHISPER)
m = WhisperForConditionalGeneration.from_pretrained(asr.WHISPER, dtype=torch.float16, use_safetensors=True, attn_implementation="eager").to(asr.DEVICE).eval()
hear = pipeline("automatic-speech-recognition", model=m, tokenizer=p.tokenizer, feature_extractor=p.feature_extractor, dtype=torch.float16, device=asr.DEVICE)
path = work / f"words_{which}.json"; out = json.loads(path.read_text()) if path.exists() else {}
for i in ids:
    if i in out: continue  # saved after each clip, so a stop costs one clip
    x = read(rows[i], "phone") if which == "full" else sf.read(work / f"{i}.wav", dtype="float32")[0]
    r = hear(dict(raw=x, sampling_rate=SR), return_timestamps="word", generate_kwargs=dict(language="en", task="transcribe", do_sample=False, num_beams=1))
    end = len(x) / SR
    out[i] = [{"word": w["text"].strip(), "from": round(w["timestamp"][0], 2), "to": round(w["timestamp"][1] or end, 2)} for w in r["chunks"]]
    tmp = path.with_suffix(".tmp"); tmp.write_text(json.dumps(out, ensure_ascii=False, indent=1)); tmp.rename(path)
    torch.mps.empty_cache(); print(i, len(out[i]), "words", flush=True)
