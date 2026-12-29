"""The runner keeps a stopped line, rests 5 minutes after each stop, reports 3 hours without progress, and leaves only on errors."""
import json, os, pathlib, tempfile, time
import guard, runner
with tempfile.TemporaryDirectory() as d:
    d = pathlib.Path(d); runner.ROOT, runner.STATE = d, d / "state.json"; runner.state.update(start=time.time(), stops={}, told=0, full=False, roomy=None); runner.stops = runner.state["stops"]
    (d / "queue.txt").write_text("light | a | a.py\nlight | b | b.py\nlight | c | c.py\n")
    naps, ends = [], [dict(code=-15, why="pressure")] * 6 + [dict(code=10, why=""), dict(code=0, why="")] + [dict(code=1, why="")] * 2 + [dict(code=0, why="")]
    runner.nap = lambda s: naps.append(s) or ((d / "STOP").touch() if not ends else None)
    runner.wait_for_room = lambda kind, name: {}
    guard.run = lambda cmd, *a: dict(ends.pop(0), peak=0, seconds=0)
    runner.main(); events = (d / "events.log").read_text()
    assert [n for n in naps if n >= 300] == [300] * 6, naps
    assert "done a" in events and "LEFT b" in events and "done c" in events and "LEFT a" not in events, events
    old = time.time() - 3 * 3600 - 60; (d / "runs").mkdir(); f = d / "runs/x"; f.touch(); os.utime(f, (old, old))
    runner.watch("a"); runner.watch("a"); assert (d / "events.log").read_text().count("NO PROGRESS") == 1
    gb, clock = [50], [1000.0]; runner.free = lambda: gb[0]; runner.time = type("T", (), dict(time=lambda: clock[0], strftime=time.strftime))
    def at(g, minutes=0): gb[0] = g; clock[0] += 60 * minutes; return runner.disk_pause()
    assert not at(27.5) and at(26.9) and at(34) and at(36) and at(36, 14) and at(34) and at(36) and at(36, 14.9) and not at(36, .2) and not at(28)
print("ok")
