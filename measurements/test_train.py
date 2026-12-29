"""The training chain on a tiny random model on the CPU: train, stop, resume, save, load, change the output. No real model."""
import json, os, pathlib, shutil, sys, tempfile
import torch
import asr, audio, train
from audio import ROOT

T = pathlib.Path(tempfile.mkdtemp(dir=ROOT / ".cache")); (T / "clips").mkdir()
try:
    tiny = T / "tiny"; tiny.mkdir()
    for f in asr.QWEN.iterdir():
        if f.is_file() and f.suffix != ".safetensors" and f.name != "config.json": shutil.copy(f, tiny)
    c = json.loads((asr.QWEN / "config.json").read_text()); k = c["thinker_config"]
    k["text_config"].update(hidden_size=64, intermediate_size=128, num_attention_heads=2, num_key_value_heads=2, num_hidden_layers=2)
    k["audio_config"].update(d_model=64, encoder_attention_heads=2, encoder_ffn_dim=128, encoder_layers=1, num_hidden_layers=1, downsample_hidden_size=32, output_dim=64)
    (tiny / "config.json").write_text(json.dumps(c))
    from qwen_asr import Qwen3ASRModel  # registers the model type
    from transformers import AutoConfig, AutoModel
    torch.manual_seed(0); AutoModel.from_config(AutoConfig.from_pretrained(tiny)).float().save_pretrained(tiny)
    train.MIN_HOURS = 0; asr.QWEN, asr.DEVICE, asr.MAX_NEW, train.DEVICE, train.ROOT = tiny, "cpu", 8, "cpu", T
    asr.qwen_model.__defaults__ = (None, torch.float16, "cpu"); asr.qwen.__defaults__ = (None, False, torch.float32, "cpu")
    lists = [ROOT / "clips/tune.jsonl", ROOT / ".cache/old/tune-3-interviews.jsonl"]
    rows = [json.loads(l) for l in open(next(p for p in lists if p.exists()))]
    rows = sorted(rows, key=lambda r: r["seconds"])[:4]; train.index = lambda name: rows
    def go(*args):
        sys.argv = ["train.py", *args]
        try: train.main()
        except SystemExit as e: return e.code
        except AssertionError: return "tuning interview in training"
    base = ["proof", "--clips", "tune", "--batch", "2", "--steps", "30", "--lr", "3e-2", "--save-every", "5"]
    assert go("a") == "tuning interview in training"
    train.index = lambda name: rows if name == "tune" else [{**r, "session": "other"} for r in rows]
    assert "not proved" in str(go("a")), "real training must wait for the trial"
    assert go(*base, "--minutes", "0.02") == 10 and not (T / "runs/proof/complete.json").exists()
    cut = torch.load(T / "runs/proof/last/state.pt", weights_only=True)["step"]; assert 0 < cut < 30, cut
    assert go(*base) == 0 and json.loads((T / "runs/proof/complete.json").read_text())["step"] == 30
    loss = [json.loads(l)["loss"] for l in open(T / "runs/proof/log.jsonl")]; assert len(loss) == 30 and loss[-1] < loss[0], loss
    def score(adapter):
        m = asr.qwen_model(adapter, torch.float32); x = train.tensors(m, [(r, "clean", "") for r in rows], [audio.read(r) for r in rows])
        with torch.no_grad(): return m.model.thinker(**x).loss.item()
    before, after = score(None), score(T / "runs/proof/last"); assert after < before - .1, (before, after)  # an adapter that is not loaded gives exactly 0
    xs = [audio.read(r) for r in rows]; assert asr.qwen()(xs) != asr.qwen(T / "runs/proof/last")(xs)
    from safetensors.torch import load_file, save_file
    bad = T / "bad"; shutil.copytree(T / "runs/proof/last", bad); w = load_file(bad / "adapter_model.safetensors")
    save_file({n.replace("q_proj", "z_proj"): v for n, v in w.items()}, bad / "adapter_model.safetensors")
    try: asr.qwen_model(bad); raise AssertionError("a wrong adapter was accepted")
    except SystemExit as e: assert "does not fit" in str(e)
    print(f"ok: stopped at step {cut}, resumed to 30; loss {loss[0]:.2f} -> {loss[-1]:.2f}; loaded adapter {before:.2f} -> {after:.2f}; wrong adapter refused")
finally: shutil.rmtree(T)
