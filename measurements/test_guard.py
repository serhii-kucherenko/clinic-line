"""The guard on harmless dummy jobs. No model."""
import os, subprocess, sys, time, unittest
import guard

CALM = dict(available=30.0, swap=5.0, pressure=1, disk=50.0, load=1, charger=True, battery=100)
SLEEP = [sys.executable, "-c", "import time; time.sleep(60)"]
FAMILY = [sys.executable, "-c", "import subprocess,time; subprocess.Popen(['sleep','61.5']); time.sleep(60)"]
EAT = [sys.executable, "-c", "import time\nb=[]\nfor i in range(40): b.append(bytearray(b'x'*50_000_000)); time.sleep(.1)\ntime.sleep(60)"]

def after(n, **change):
    calls = []
    def sensor(): calls.append(1); return dict(CALM, **change) if len(calls) > n else dict(CALM)
    return sensor

class Guard(unittest.TestCase):
    def go(self, cmd, kind="light", **kw): return guard.run(cmd, kind, subprocess.DEVNULL, every=.3, **kw)

    def test_each_trouble_ends_only_our_job(self):
        neighbour = subprocess.Popen(SLEEP)  # same program and arguments as the job, not ours to touch
        try:
            for change, word in ((dict(swap=6.1), "swap"), (dict(pressure=2), "pressure"), (dict(disk=14.0), "disk"), (dict(charger=False, battery=50), "battery")):
                r = self.go(SLEEP, sensor=after(2, **change)); self.assertIn(word, r["why"]); self.assertLess(r["seconds"], 15)
                self.assertIsNone(neighbour.poll())
        finally: neighbour.kill(); neighbour.wait()

    def test_children_of_the_job_end_too(self):
        self.go(FAMILY, sensor=after(4, pressure=2)); time.sleep(.5)
        self.assertEqual(subprocess.run(["pgrep", "-f", "^sleep 61.5"], capture_output=True, text=True).stdout, "")

    def test_a_job_that_eats_memory_is_ended_and_measured(self):
        old = guard.KINDS["light"]["job"]; guard.KINDS["light"]["job"] = .6
        try: r = self.go(EAT, sensor=after(10**6))
        finally: guard.KINDS["light"]["job"] = old
        self.assertIn("our job used", r["why"]); self.assertGreater(r["peak"], .6); self.assertLess(r["peak"], 1.6)

    def test_a_calm_job_ends_by_itself(self):
        r = self.go([sys.executable, "-c", "raise SystemExit(10)"], sensor=after(10**6)); self.assertEqual((r["code"], r["why"]), (10, ""))

    def test_start_check(self):
        self.assertEqual(guard.room("light", CALM), ""); self.assertEqual(guard.room("train", CALM), "")
        for kind, change in (("light", dict(available=9.9)), ("train", dict(available=13.9)), ("light", dict(disk=16.4)), ("train", dict(disk=17.4)), ("train", dict(charger=False)), ("light", dict(charger=False, battery=50))):
            self.assertTrue(guard.room(kind, dict(CALM, **change)), (kind, change))
        self.assertEqual(guard.room("light", dict(CALM, charger=False, battery=51, disk=16.5)), "")

    def test_graphics_memory_cap(self):
        code = "import asr, torch\ntry: x = torch.ones(300_000_000, device='mps'); print('NO CAP')\nexcept RuntimeError as e: print('CAPPED')"
        r = subprocess.run([sys.executable, "-B", "-c", code], capture_output=True, text=True, env=dict(os.environ, MPS_CAP_GB="0.3"), cwd=guard.HERE)
        self.assertIn("CAPPED", r.stdout, r.stderr[-500:])

if __name__ == "__main__":
    unittest.main()
