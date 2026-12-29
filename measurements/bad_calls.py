"""Set A of the bad calls test in PLAN.md: PriMock57 clips made bad on purpose, before phone.sh (a3: after it).

  python bad_calls.py            writes clips/bad.jsonl: every clip with a mention, and 300 others by a fixed seed
  python bad_calls.py <id> <a1|a2|a3|a4> out.wav     one damaged clip, to listen to
a1 people talking behind the caller, 5 dB   a2 street, siren or crying child, 5 dB   a3 broken line, 10% of 20 ms frames lost
a4 far from the phone (room echo, 15 dB quieter) and people talking at 0 dB
The same clip and version always give the same sound. dB compares the voice, measured where somebody speaks, with the noise.
"""
import json, random, sys
from functools import lru_cache
import numpy as np, soundfile as sf
from audio import ROOT, SR, index, phone, write_index
from phrases import symptoms

SEED, FRAME = 20261228, SR // 50
LOST, BURST = .10, (3, 8)            # a3
ECHO, DRY, FAR = .5, 0., -15.        # a4: seconds until the echo is 60 dB down, voice against echo in dB, distance in dB

def loud(x):
    """Loudness of the voice: 20 ms frames within 30 dB of the loud ones, so that pauses do not count."""
    f = (x[:len(x) // FRAME * FRAME].reshape(-1, FRAME) ** 2).mean(1)
    return float(np.sqrt(f[f > np.percentile(f, 95) / 1000].mean()))

@lru_cache(1)
def quiet_talk():
    """Consultation -> clips in which neither the reference nor any system has one of our symptoms."""
    heard = [{(r := json.loads(l))["id"]: r["transcript"] for l in open(ROOT / f"results/primock_phone/{n}.jsonl", encoding="utf-8")} for n in ("1_qwen", "2_qwen_kw", "3_whisper", "4_whisper_kw")]
    out = {}
    for c in index("primock"):
        if c["seconds"] >= 5 and not any(symptoms(t) for t in (c["reference"], *(h[c["id"]] for h in heard))): out.setdefault(c["session"], []).append(c)
    return out

def loop(x, n, rng):
    """n samples of x, from a random place, again and again."""
    return np.tile(x, n // len(x) + 2)[(s := rng.randrange(len(x))):s + n]

def people(clip, n, rng):
    """4 to 6 clips of as many other consultations, all equally loud, on top of each other."""
    talk = quiet_talk(); total = np.zeros(n, np.float32)
    for s in rng.sample(sorted(set(talk) - {clip["session"]}), rng.randint(4, 6)):
        x = sf.read(ROOT / rng.choice(talk[s])["audio"], dtype="float32")[0]; total += loop(x / loud(x), n, rng)
    return total

def street(n, rng):
    return loop(sf.read(rng.choice(sorted((ROOT / "raw/esc50").glob("*.wav"))), dtype="float32")[0], n, rng)

def mix(x, noise, db): return x + noise * (loud(x) / (np.sqrt((noise ** 2).mean()) + 1e-9) * 10 ** (-db / 20))

def room(x, rng):
    t = np.arange(int(ECHO * SR)) / SR
    tail = np.random.default_rng(rng.getrandbits(32)).normal(size=len(t)) * 10 ** (-3 * t / ECHO); tail[:SR // 200] = 0  # the first echo comes after 5 ms
    n = len(x) + len(tail); wet = np.fft.irfft(np.fft.rfft(x, n) * np.fft.rfft(tail / np.sqrt((tail ** 2).sum()) * 10 ** (-DRY / 20), n), n)[:len(x)]
    return (x + wet).astype(np.float32)

def broken(x, rng):
    """Frames lost in bursts, filled with silence, until 10% are gone."""
    x = x.copy(); n = len(x) // FRAME; gone = set()
    while len(gone) < LOST * n:
        a = rng.randrange(n); gone |= set(range(a, min(n, a + rng.randint(*BURST))))
    for k in gone: x[k * FRAME:(k + 1) * FRAME] = 0
    return x

def damage(clip, how):
    rng = random.Random(f"{SEED}-{clip['id']}-{how}"); x = sf.read(ROOT / clip["audio"], dtype="float32")[0]
    if how == "a3": return broken(phone(x), rng)
    if how == "a1": y = mix(x, people(clip, len(x), rng), 5)
    elif how == "a2": y = mix(x, street(len(x), rng), 5)
    elif how == "a4":
        far = room(x, rng); far *= loud(x) / loud(far) * 10 ** (FAR / 20); y = mix(far, people(clip, len(x), rng), 0)
    top = np.abs(y).max(); return phone((y * min(1, .99 / top)).astype(np.float32))

if __name__ == "__main__":
    rows = {c["id"]: c for c in index("primock")}
    if len(sys.argv) == 4: sf.write(sys.argv[3], damage(rows[sys.argv[1]], sys.argv[2]), SR, subtype="PCM_16"); raise SystemExit
    said = [i for i, c in rows.items() if symptoms(c["reference"])]; rest = sorted(set(rows) - set(said))
    keep = set(said) | set(random.Random(SEED).sample(rest, 300)); out = [c for i, c in rows.items() if i in keep]
    write_index("bad", out)
    print(len(out), "clips,", len(said), "with a mention,", sum(len(symptoms(c["reference"])) for c in out), "mentions,", round(sum(c["seconds"] for c in out) / 3600, 2), "h;", len(quiet_talk()), "consultations to talk behind")
