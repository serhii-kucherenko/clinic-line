"""LoRA on Qwen3-ASR-0.6B on Apple's GPU. The idea of Qwen's finetuning/qwen3_asr_sft.py with an adapter instead of all weights.

  python train.py <name> [--steps N --hours 2.5 --lr 1e-4 --rank 16 --batch 4 --clips train --max-clips N --minutes M]
Without --steps, the number of steps is what fits in --hours at the speed of runs/proof, at most 2 passes over the clips.
Training on the real clips starts only after prove.py has written runs/proof/proved.json.
Resumes from runs/<name>/last. Saves every 25 steps. Exit 10: more steps to do, 0: finished.

Light on memory: the frozen model is in half precision, only the adapter is in full precision, and word scores are
worked out for the answer only, not for every position of the audio.
"""
import argparse, json, math, os, pathlib, random, shutil, sys, time
from concurrent.futures import ThreadPoolExecutor
import numpy as np, torch
from audio import ROOT, index, read
from asr import DEVICE, WORDS, qwen_model

SEED = 20261228
MIN_HOURS = 10  # less than this means the matching of the training interviews did not finish
SCALE = 1024.0  # half precision would round small gradients to zero
TARGET = r".*thinker\.model\.layers\.\d+\.(self_attn\.(q_proj|k_proj|v_proj|o_proj)|mlp\.(gate_proj|up_proj|down_proj))"

def batches(clips, size, epoch):
    """Clips of similar length together, batches in random order, half phone and half clean, 3 in 10 with the keyword list."""
    rng = random.Random(f"{SEED}-{epoch}")
    order = sorted(clips, key=lambda c: c["seconds"] * rng.uniform(.9, 1.1))
    groups = [order[i:i + size] for i in range(0, len(order), size)]; rng.shuffle(groups)
    return [[(c, "phone" if rng.random() < .5 else "clean", WORDS if rng.random() < .3 else "") for c in g] for g in groups]

def tensors(m, group, xs):
    prefix = [m._build_text_prompt(context=k, force_language="English") for _, _, k in group]
    eos = m.processor.tokenizer.eos_token
    full = m.processor(text=[p + c["reference"] + eos for p, (c, _, _) in zip(prefix, group)], audio=xs, return_tensors="pt", padding=True)
    lens = [len(m.processor.tokenizer(c["reference"] + eos)["input_ids"]) for c, _, _ in group]
    ids, mask = full["input_ids"], full["attention_mask"]
    labels = torch.full_like(ids, -100)
    for i, n in enumerate(lens):  # the answer is the last n real tokens, on either padding side
        real = mask[i].nonzero()[:, 0]; labels[i, real[-n:]] = ids[i, real[-n:]]
    full["labels"] = labels
    return dict(full)

def answer_loss(net, x):
    """Mean loss over the answer. The output layer is skipped inside the model and applied here to the answer alone."""
    labels = x.pop("labels"); head = net.get_base_model().lm_head
    keep, head.forward = head.forward, lambda h: h
    try: hidden = net(**x, use_cache=False).logits
    finally: head.forward = keep
    at = labels[:, 1:] != -100
    return torch.nn.functional.cross_entropy(head(hidden[:, :-1][at]).float(), labels[:, 1:][at])

def main():
    p = argparse.ArgumentParser()
    p.add_argument("name"); p.add_argument("--hours", type=float, default=2.5); p.add_argument("--lr", type=float, default=1e-4)
    p.add_argument("--rank", type=int, default=16); p.add_argument("--batch", type=int, default=4); p.add_argument("--clips", default="train")
    p.add_argument("--max-clips", type=int); p.add_argument("--steps", type=int); p.add_argument("--keep", type=int, default=0); p.add_argument("--minutes", type=float, default=1e9); p.add_argument("--save-every", type=int, default=25)
    a = p.parse_args()
    from peft import LoraConfig, PeftModel, get_peft_model
    out = ROOT / "runs" / a.name; last = out / "last"; out.mkdir(parents=True, exist_ok=True)
    clips = index(a.clips)
    held = {c["session"] for c in index("tune")} if a.clips == "train" else set()
    assert not held & {c["session"] for c in clips} and all("/primock/" not in c["audio"] and "/eka/" not in c["audio"] for c in clips)
    proved = ROOT / "runs/proof/proved.json"
    if a.clips == "train":
        if not proved.exists(): raise SystemExit("STOP: the trial has not proved saving and loading yet")
        if (hours := sum(c["seconds"] for c in clips) / 3600) < MIN_HOURS: raise SystemExit(f"STOP: only {hours:.1f} h of training clips, {MIN_HOURS} needed")
        plan = out / "steps.json"
        if not a.steps and not plan.exists():
            speed = json.loads(proved.read_text())["real_time"]; mean = sum(c["seconds"] for c in clips) / len(clips)
            fits = int(a.hours * 3600 * speed * .9 / (mean * a.batch)); two = 2 * math.ceil(len(clips) / a.batch)
            plan.write_text(json.dumps(dict(steps=min(fits, two), fits=fits, two_passes=two, real_time=speed)))
        a.steps = a.steps or json.loads(plan.read_text())["steps"]
    if a.max_clips: clips = random.Random(SEED).sample(clips, a.max_clips)
    torch.manual_seed(SEED)
    m = qwen_model(dtype=torch.float16)
    if last.exists():
        net = PeftModel.from_pretrained(m.model.thinker, str(last), is_trainable=True); state = torch.load(last / "state.pt", weights_only=True)
    else:
        net = get_peft_model(m.model.thinker, LoraConfig(r=a.rank, lora_alpha=2 * a.rank, lora_dropout=.05, target_modules=TARGET.replace(r"thinker\.", ""))); state = None
    net.gradient_checkpointing_enable(dict(use_reentrant=False))  # keeps less in memory and works it out again on the way back
    params = [x for x in net.parameters() if x.requires_grad]
    opt = torch.optim.AdamW(params, lr=a.lr, weight_decay=.01); step = 0; spent = 0.0
    if state: opt.load_state_dict(state["opt"]); step, spent = state["step"], state["spent"]
    print(f"{len(clips)} clips, {sum(c['seconds'] for c in clips)/3600:.2f} h, trainable {sum(x.numel() for x in params)/1e6:.1f} M, start at step {step}", flush=True)
    warm = max(1, a.steps // 20)
    rate = lambda s: a.lr * min((s + 1) / warm, max(0.05, .5 * (1 + math.cos(math.pi * min(1, s / a.steps)))))
    def store():
        tmp = out / "tmp"; shutil.rmtree(tmp, ignore_errors=True); net.save_pretrained(tmp)
        torch.save(dict(opt=opt.state_dict(), step=step, spent=spent), tmp / "state.pt")
        shutil.rmtree(last, ignore_errors=True); tmp.rename(last)
    net.train(); pool = ThreadPoolExecutor(3); log = open(out / "log.jsonl", "a"); t0 = time.time(); base = spent; audio = 0
    per = math.ceil(len(clips) / a.batch)
    def group(s): return batches(clips, a.batch, s // per)[s % per]
    ahead = {}; bad = 0
    while step < a.steps and spent < a.hours * 3600 and time.time() - t0 < a.minutes * 60:
        for s in range(step, min(step + 4, a.steps)):
            if s not in ahead: g = group(s); ahead[s] = (g, [pool.submit(read, c, q) for c, q, _ in g])  # threads only for audio: the tokenizer cannot be shared
        g, xs = ahead.pop(step); x = tensors(m, g, [f.result() for f in xs])
        for q in opt.param_groups: q["lr"] = rate(step)
        x = {k: v.to(DEVICE, torch.float16 if v.is_floating_point() else v.dtype) for k, v in x.items()}
        loss = answer_loss(net, x); (loss * SCALE).backward(); value = loss.item()
        for q in params: q.grad.div_(SCALE)
        norm = torch.nn.utils.clip_grad_norm_(params, 1.0)
        if math.isfinite(value) and math.isfinite(norm.item()): opt.step(); bad = 0
        else:
            bad += 1; print(f"step {step} skipped: number overflow", flush=True)
            if bad >= 5: raise SystemExit("five overflows in a row")
        opt.zero_grad(set_to_none=True); step += 1; audio += sum(c["seconds"] for c, _, _ in g); spent = base + time.time() - t0
        log.write(json.dumps(dict(step=step, loss=round(value, 4), norm=round(norm.item(), 3), spent=round(spent, 1), gpu=round(torch.mps.driver_allocated_memory() / 1e9, 2))) + "\n"); log.flush()
        if step % 10 == 0 or step <= 3: print(f"step {step}/{a.steps} loss {value:.3f} {spent/60:.1f} min, {audio/(time.time()-t0):.1f}x real time", flush=True)
        if step % a.save_every == 0:
            store()
            if a.keep and step % a.keep == 0: shutil.copytree(last, out / f"step{step}", dirs_exist_ok=True, ignore=shutil.ignore_patterns("state.pt"))
            if shutil.disk_usage(ROOT).free < 10e9: raise SystemExit("STOP: under 10 GB free")
    store(); print("saved", last, "at step", step, flush=True); pool.shutdown(cancel_futures=True)
    if step >= a.steps or spent >= a.hours * 3600:
        (out / "complete.json").write_text(json.dumps(dict(step=step, steps=a.steps, spent=round(spent), lr=a.lr, rank=a.rank, batch=a.batch, clips=len(clips),
                                                           real_time=round(audio / (time.time() - t0), 2))))
    sys.exit(0 if step >= a.steps or spent >= a.hours * 3600 else 10)

if __name__ == "__main__":
    main()
