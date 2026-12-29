"""Run one job of ours and end it, and only it, before it can hurt the Mac.

The job gets its own process group. The guard signals that group through the handle it started, never by name.
"""
import ctypes, os, re, shutil, signal, subprocess, time
import psutil

GB = 1e9
HERE = os.path.dirname(os.path.abspath(__file__))
# Free disk: a job starts and runs only above the floor. The runner also waits for much more after a pause (runner.py).
# kind: memory and free disk that must be available to start, our job's own ceiling, graphics memory ceiling
KINDS = {"small": dict(room=6, disk=27, job=2, gpu=1), "lean": dict(room=8, disk=27, job=5, gpu=4),
         "light": dict(room=10, disk=27, job=7, gpu=5), "train": dict(room=14, disk=28, job=8, gpu=7)}
STOP_DISK, SWAP_GROWTH = 27, 1.0

def out(*cmd): return subprocess.run(cmd, capture_output=True, text=True).stdout

def sense():
    vm = out("vm_stat"); page = int(re.search(r"page size of (\d+)", vm)[1])
    n = lambda name: int(re.search(name + r":\s+(\d+)", vm)[1]) * page / GB
    swap = float(re.search(r"used = ([\d.]+)M", out("sysctl", "-n", "vm.swapusage"))[1]) * 2**20 / GB
    batt = out("pmset", "-g", "batt"); pct = re.search(r"(\d+)%", batt)
    return dict(available=round(n("Pages free") + n("File-backed pages"), 1), swap=round(swap, 2),
                pressure=int(out("sysctl", "-n", "kern.memorystatus_vm_pressure_level") or 1), disk=round(shutil.disk_usage(HERE).free / GB, 1),
                load=round(os.getloadavg()[0]), charger="AC Power" in batt, battery=int(pct[1]) if pct else 100)

class _Usage(ctypes.Structure):
    _fields_ = [("uuid", ctypes.c_uint8 * 16)] + [(f"f{i}", ctypes.c_uint64) for i in range(40)]
_proc = ctypes.CDLL("/usr/lib/libproc.dylib")

def footprint(pid):
    """Memory macOS charges to a process, graphics memory included (rusage_info_v2.ri_phys_footprint)."""
    u = _Usage()
    return u.f7 / GB if _proc.proc_pid_rusage(pid, 2, ctypes.byref(u)) == 0 else 0.0

def family(pid):
    try: p = psutil.Process(pid); return [pid] + [c.pid for c in p.children(recursive=True)]
    except psutil.Error: return [pid]

def room(kind, s):
    """'' when a job of this kind may start, else the reason to wait."""
    k = KINDS[kind]
    if s["available"] < k["room"]: return f"memory {s['available']} of {k['room']} GB"
    if s["disk"] < k["disk"]: return f"disk {s['disk']} of {k['disk']} GB"
    if s["pressure"] > 1: return "macOS reports memory pressure"
    if not s["charger"] and (kind == "train" or s["battery"] <= 50): return f"battery {s['battery']}%"
    return ""

def trouble(kind, first, s, used):
    k = KINDS[kind]
    if s["swap"] - first["swap"] > SWAP_GROWTH: return f"swap grew {s['swap'] - first['swap']:.1f} GB"
    if s["pressure"] > 1: return "macOS reports memory pressure"
    if s["disk"] < STOP_DISK: return f"free disk {s['disk']} GB"
    if used > k["job"]: return f"our job used {used:.1f} GB"
    if not s["charger"] and (kind == "train" or s["battery"] <= 50): return f"battery {s['battery']}%"
    return ""

def run(cmd, kind, log, stop=lambda: False, sensor=sense, every=2.0, env=None):
    """Returns dict(code, why, peak, seconds). why is '' when the job ended by itself."""
    first, peak, t0, why = sensor(), 0.0, time.time(), ""
    env = dict(os.environ, MPS_CAP_GB=str(KINDS[kind]["gpu"]), **(env or {}))
    job = subprocess.Popen(["nice", "-n", "15", *cmd], stdout=log, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, start_new_session=True, env=env, cwd=HERE)
    awake = subprocess.Popen(["caffeinate", "-i", "-w", str(job.pid)])
    try:
        while job.poll() is None:
            used = sum(map(footprint, family(job.pid))); peak = max(peak, used)
            why = "STOP file" if stop() else trouble(kind, first, sensor(), used)
            if why: break
            try: job.wait(every)
            except subprocess.TimeoutExpired: pass
    finally:
        if job.poll() is None:  # not yet reaped, so the id still belongs to our job
            os.killpg(job.pid, signal.SIGTERM)
            try: job.wait(8)
            except subprocess.TimeoutExpired: os.killpg(job.pid, signal.SIGKILL); job.wait()
        awake.terminate(); awake.wait()
    return dict(code=job.returncode, why=why, peak=round(peak, 2), seconds=round(time.time() - t0))
