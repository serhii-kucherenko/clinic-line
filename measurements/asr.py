"""The seven systems of PLAN.md behind one call: load(system)(arrays) -> texts.

Same decoding for all: greedy, no sampling, no retries, at most 256 new tokens, language fixed to English.
"""
import json, os, sys, types
import torch
from audio import ROOT, SR
from phrases import KEYWORDS

for name in ("nagisa",):  # qwen_asr imports this Japanese tool even for English
    sys.modules.setdefault(name, types.ModuleType(name))

QWEN, WHISPER, CBX, BASE = ROOT / "models/qwen3-asr", ROOT / "models/whisper-turbo", ROOT / "models/cbx", ROOT / "models/whisper-base.en"
WORDS = ", ".join(KEYWORDS)
MAX_NEW = 256
DEVICE = "mps"
if "MPS_CAP_GB" in os.environ:  # the guard sets this; past it, our job fails and the Mac does not swap
    torch.mps.set_per_process_memory_fraction(float(os.environ["MPS_CAP_GB"]) * 1e9 / torch.mps.recommended_max_memory())
# system name: (engine, adapter, keyword list)
SYSTEMS = {"1_qwen": ("qwen", None, False), "2_qwen_kw": ("qwen", None, True),
           "3_whisper": ("whisper", None, False), "4_whisper_kw": ("whisper", None, True),
           "5_cobuildx": ("qwen", CBX, False),
           "6_whisper_base": ("whisper", BASE, False), "7_whisper_base_kw": ("whisper", BASE, True)}  # the live demo's model

def attach(m, adapter):
    """Merge a saved adapter into the model. Ours is saved from the inner model (thinker), CobuildX's from the outer one."""
    from peft import PeftModel, get_peft_model_state_dict
    from safetensors import safe_open
    with safe_open(str(adapter) + "/adapter_model.safetensors", "pt") as f: saved = set(f.keys())
    outer = any(".thinker." in k for k in saved)
    net = PeftModel.from_pretrained(m.model if outer else m.model.thinker, str(adapter))
    # peft only warns when names do not match, and then the adapter silently does nothing
    if saved != set(get_peft_model_state_dict(net)): raise SystemExit(f"adapter {adapter} does not fit the model")
    if outer: m.model = net.merge_and_unload()
    else: m.model.thinker = net.merge_and_unload()

def direct_is_the_same():
    """True once check_load.py has shown the same weights and the same text."""
    f = ROOT / "runs/speed/load.json"; r = json.loads(f.read_text()) if f.exists() else {}
    return r.get("weights_checked", 0) > 0 and r["weights_differ_count"] == 0 and r["text_same"] == r["text_checked"]

def qwen_model(adapter=None, dtype=torch.float16, device=DEVICE, direct=None):
    """direct: load on the device in half precision, so the full-precision copy never exists. Merging an adapter needs that copy."""
    from qwen_asr import Qwen3ASRModel
    if direct is None: direct = not adapter and dtype == torch.float16 and direct_is_the_same()
    where = dict(dtype=dtype, device_map=device) if direct else dict(dtype=torch.float32)
    m = Qwen3ASRModel.from_pretrained(str(QWEN), max_new_tokens=MAX_NEW, max_inference_batch_size=-1, **where)
    if adapter: attach(m, adapter)
    m.model = m.model.to(device=device, dtype=dtype).eval()
    m.device, m.dtype = torch.device(device), dtype
    return m

def qwen(adapter=None, keywords=False, dtype=torch.float16, device=DEVICE, direct=None):
    m = qwen_model(adapter, dtype, device, direct)
    context = WORDS if keywords else ""
    return lambda xs: [r.text for r in m.transcribe([(x, SR) for x in xs], context=context, language="English")]

def whisper(adapter=None, keywords=False, dtype=torch.float16, device=DEVICE):
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    path = adapter or WHISPER; speak = {} if path == BASE else dict(language="en", task="transcribe")  # base.en knows only English
    p = WhisperProcessor.from_pretrained(path)
    m = WhisperForConditionalGeneration.from_pretrained(path, dtype=dtype, use_safetensors=True).to(device).eval()
    prompt = p.get_prompt_ids(WORDS, return_tensors="pt").to(device) if keywords else None
    @torch.no_grad()
    def run(xs):
        f = p(xs, sampling_rate=SR, return_tensors="pt", return_attention_mask=True)
        ids = m.generate(f.input_features.to(device, dtype), attention_mask=f.attention_mask.to(device), **speak,
                         prompt_ids=prompt, do_sample=False, num_beams=1, max_new_tokens=MAX_NEW, return_timestamps=False)
        texts = p.batch_decode(ids, skip_special_tokens=True)
        if keywords:  # some versions return the prompt with the answer
            head = p.decode(prompt, skip_special_tokens=True).strip()
            texts = [t.strip().removeprefix(head) if head else t for t in texts]
        return [t.strip() for t in texts]
    return run

def load(system, adapter=None, keywords=False, **kw):
    engine, base_adapter, base_kw = SYSTEMS.get(system, ("qwen", adapter, keywords))
    return {"qwen": qwen, "whisper": whisper}[engine](base_adapter, base_kw, **kw)
