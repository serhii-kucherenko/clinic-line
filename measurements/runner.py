"""Works through queue.txt, one job at a time, only while the Mac has room. Started detached; see runner.log.

A queue line is `kind | name | arguments for python`. Exit code 0: next line, 10: same line again, other: an error.
After a guard stop it rests 10 minutes, after 5 stops in a row 30 minutes, then tries the same line again.
Writes NO PROGRESS to events.log when nothing new was saved for 3 hours. Two errors in a row: the line is left.
Under 27 GB of free disk it pauses, until more than 35 GB stay free for 15 minutes.
Stops when a file named STOP appears, and after 24 hours. New lines may be added while it runs.
"""
import json, os, pathlib, shlex, shutil, sys, time
import guard

ROOT = pathlib.Path(__file__).parent; STATE = ROOT / "runner_state.json"
CALM = 15  # seconds without a reason to wait before a job starts
# Start time and guard stops survive a restart within the 24 hours.
state = json.loads(STATE.read_text()) if STATE.exists() and time.time() - json.loads(STATE.read_text())["start"] < 24 * 3600 else dict(start=time.time(), stops={})
T0, stops = state["start"], state["stops"]
def keep(): STATE.write_text(json.dumps(state, indent=1))
stop = lambda: (ROOT / "STOP").exists() or time.time() - T0 > 24 * 3600
def say(text):
    with open(ROOT / "runner.log", "a") as f: f.write(f"{time.strftime('%F %T')} {text}\n")
def event(text): say("EVENT " + text); open(ROOT / "events.log", "a").write(f"{time.strftime('%F %T')} {text}\n")
def free(): return shutil.disk_usage(ROOT).free / guard.GB
def disk_pause():
    """True while the disk is too full. The pause survives a restart."""
    gb, now = free(), time.time()
    if gb < guard.STOP_DISK:
        if not state.get("full"): event(f"PAUSED, free disk {gb:.1f} GB")
        state["full"] = True; state["roomy"] = None; keep()
    elif state.get("full"):
        if gb <= 35: state["roomy"] = None
        elif not state.get("roomy"): state["roomy"] = now
        elif now - state["roomy"] >= 15 * 60: state["full"] = False; keep(); event(f"RESUMED, free disk {gb:.1f} GB")
    return bool(state.get("full"))
def nap(seconds):
    end = time.time() + seconds
    while time.time() < end and not stop(): disk_pause(); time.sleep(2)
def saved():
    """When our jobs last saved something new."""
    return max((f.stat().st_mtime for d in ("text/fareez_pieces", "results", "runs", "clips") for f in (ROOT / d).rglob("*") if f.is_file()), default=T0)
def watch(name):
    last = max(saved(), state.get("told", 0))
    if time.time() - last > 3 * 3600: event(f"NO PROGRESS for 3 hours: {name}"); state["told"] = time.time(); keep()
def wait_for_room(kind, name):
    said = None
    while not stop():
        calm = time.time(); why = ""
        while not why and not stop():
            s = guard.sense(); why = f"disk pause, {s['disk']} GB free" if disk_pause() else guard.room(kind, s)
            if not why and time.time() - calm >= CALM: return s
            nap(5)
        if said is None or time.time() - said > 900: say(f"waiting for room ({kind}): {why}"); said = time.time()
        watch(name); nap(10)  # room often opens for only a minute

def main():
    pid = ROOT / "runner.pid"
    if pid.exists():
        try: os.kill(int(pid.read_text()), 0); raise SystemExit("a runner is already working")
        except (ProcessLookupError, ValueError): pass
    pid.write_text(str(os.getpid())); done = ROOT / "queue.done"; done.touch(); say(f"runner {os.getpid()} started")
    keep(); errors, idle = {}, False
    try:
        while not stop():
            finished = set(done.read_text().splitlines())
            line = next((l for l in (ROOT / "queue.txt").read_text().splitlines() if l.strip() and not l.startswith("#") and l not in finished), None)
            if line is None:
                if not idle: event("queue is empty"); idle = True
                nap(20); continue
            idle = False; kind, name, args = (x.strip() for x in line.split("|", 2))
            s = wait_for_room(kind, name)
            if stop(): break
            say(f"start {name}: {json.dumps(s)}")
            with open(ROOT / "jobs.log", "a") as log:
                log.write(f"\n=== {time.strftime('%F %T')} {name}\n"); log.flush()
                r = guard.run([sys.executable, "-B", "-W", "ignore", *shlex.split(args)], kind, log, stop)
            say(f"end {name}: exit {r['code']}, peak {r['peak']} GB, {r['seconds']} s{', guard: ' + r['why'] if r['why'] else ''}")
            leave = ""
            if r["why"] == "STOP file": break
            if r["why"]:
                stops[line] = stops.get(line, 0) + 1; keep()
                minutes = 30 if stops[line] % 5 == 0 else 10
                say(f"stop {stops[line]} in a row, resting {minutes} minutes"); nap(minutes * 60)
            elif r["code"] in (0, 10):
                stops[line] = errors[line] = 0; keep()
                if r["code"] == 0: open(done, "a").write(line + "\n"); event(f"done {name}")
            else:
                errors[line] = errors.get(line, 0) + 1; nap(20)
                if errors[line] >= 2: leave = f"error, exit {r['code']}, see jobs.log"
            if leave: open(done, "a").write(line + "\n"); event(f"LEFT {name}: {leave}")
    finally:
        event("runner ended"); pid.unlink(missing_ok=True)

if __name__ == "__main__":
    main()
