"""Run one small job (under 2 GB, on the processor) under the guard, while the runner has no job. python small.py <script> <args>"""
import pathlib, sys, time
import guard, psutil
end = time.time() + 900
while time.time() < end:
    s = guard.sense(); why = guard.room("small", s)
    if not why and psutil.Process(int(pathlib.Path("runner.pid").read_text())).children(): why = "the runner has a job"
    if not why: break
    time.sleep(3)
else: raise SystemExit(f"no room: {why}")
print(s, flush=True); r = guard.run([sys.executable, "-B", "-W", "ignore", *sys.argv[1:]], "small", sys.stdout); print(r); sys.exit(r["code"] != 0)
