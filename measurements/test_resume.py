"""A stopped interview continues at the batch where it stopped and gives the same pieces. No model needed."""
import json, pathlib, sys, tempfile, types
import numpy as np
import fareez
calls = []
def whisper(xs):
    if len(calls) == stop_at: raise KeyboardInterrupt
    calls.append(len(xs)); return [f"{len(x)}" for x in xs]
sys.modules["asr"] = types.SimpleNamespace(load=lambda name: whisper)
x = np.random.default_rng(0).normal(size=fareez.SR * 600).astype("float32")
fareez.sessions = lambda: (["A"], []); fareez.rows = lambda: (lambda s: (x, "text"))
def go(folder):
    fareez.OUT = pathlib.Path(folder)
    try: fareez.write("tune", 1e9)
    except SystemExit as e: return e.code
    except KeyboardInterrupt: return "stopped"
with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
    stop_at = -1; assert go(a) == 0; whole = json.loads((fareez.OUT / "A.json").read_text()); n = len(calls)
    calls.clear(); stop_at = 2; assert go(b) == "stopped" and not (fareez.OUT / "A.json").exists()
    stop_at = -1; assert go(b) == 0 and len(calls) == n, (len(calls), n)
    assert json.loads((fareez.OUT / "A.json").read_text()) == whole and not list(fareez.OUT.glob("*.part"))
print(f"ok: {n} batches, stopped after 2, none done twice")
