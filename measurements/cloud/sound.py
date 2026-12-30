"""Every clip as the Mac cut it (both voices added up), then the 200 sample clips on each line. With the word new: the 229 clips kept apart for two AIs."""
import sys,json,pathlib,os; sys.path.insert(0,str(pathlib.Path(__file__).parents[1]))
from multiprocessing import Pool
import numpy as np, soundfile as sf
import audio, bad_calls as bc
B=pathlib.Path(os.environ["BENCH"]); idx=json.load(open(B/"m/clips-index.json"))["clips"]; by={c["id"]:c for c in idx}
for c in idx: c["audio"]=f"clips/{c['id']}.flac"
bc.ROOT=B; behind=json.load(open(B/"m/behind.json")); behind=behind.get("behind",behind)
bc.quiet_talk=lambda: {s:[by[i] for i in v] for s,v in behind.items()}
def cut(s):
    a,b=(sf.read(B/f"raw/audio/{s}_{w}.wav",dtype="float32")[0] for w in("doctor","patient")); n=max(len(a),len(b)); x=np.clip(np.pad(a,(0,n-len(a)))+np.pad(b,(0,n-len(b))),-1,1)
    for c in idx:
        if c["session"]==s: sf.write(B/c["audio"],x[c["start_sample"]:c["end_sample"]],16000,subtype="PCM_16")
def make(j):
    i,l=j; c=by[i]; y=audio.phone(sf.read(B/c["audio"],dtype="float32")[0]) if l=="good" else bc.damage(c,l)
    (B/"snd"/l).mkdir(parents=True,exist_ok=True); sf.write(B/f"snd/{l}/{i}.wav",y,16000,subtype="PCM_16"); return i,l,float(np.sqrt((y**2).mean())),len(y)
if __name__=="__main__":
    if sys.argv[1:]==["new"]:
        ids=json.load(open(B/"m/sample429.json"))[200:]; json.dump(ids,open(B/"m/held.json","w"))
        with Pool(4) as p: print(len(p.map(make,[(i,l) for l in("a1","a3","a4","good") for i in ids],chunksize=4)))
        raise SystemExit
    (B/"clips").mkdir(exist_ok=True); ids=json.load(open(B/"m/sample.json"))
    with Pool(4) as p:
        p.map(cut,sorted({c["session"] for c in idx}))
        chk={(r["id"],r["line"]):r for r in json.load(open(B/"m/sound-checks.json"))}
        jobs=[(i,l) for l in("a1","a3","a4","good") for i in ids]; jobs+=[k for k in chk if k not in set(jobs)]
        out=p.map(make,jobs,chunksize=4)
    print(len(out)); 
    for i,l,r,n in out:
        if (i,l) in chk: print(i,l,"rms",round(r,6),"mac",chk[i,l]["rms"],"samples",n==chk[i,l]["samples"])
