"""python hear.py <qwen|whisper|parakeet> <plain|listed> <line> [first N] (IDS=held.json and OUT=held for the 229 new recordings): one JSON line per clip, goes on where it stopped."""
import sys,json,pathlib,time,base64,os; sys.path.insert(0,str(pathlib.Path(__file__).parents[1]))
import numpy as np, soundfile as sf
from phrases import KEYWORDS
B=pathlib.Path(os.environ["BENCH"]); M=B/"models"; T=int(os.environ.get("THREADS","1")); MAX=256
def qwen(listed):
    import sherpa_onnx as s; d=M/"sherpa-onnx-qwen3-asr-0.6B-int8-2026-03-25"
    r=s.OfflineRecognizer.from_qwen3_asr(conv_frontend=str(d/"conv_frontend.onnx"),encoder=str(d/"encoder.int8.onnx"),decoder=str(d/"decoder.int8.onnx"),tokenizer=str(d/"tokenizer"),num_threads=T,max_total_len=1024,max_new_tokens=MAX,hotwords=",".join(KEYWORDS) if listed else "")
    def run(x):
        st=r.create_stream()
        if hasattr(st,"set_option"): st.set_option("language","English")
        st.accept_waveform(16000,x); r.decode_stream(st); return st.result.text.strip()
    return run
def parakeet(listed):
    import sherpa_onnx as s; d=M/"sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
    r=s.OfflineRecognizer.from_transducer(encoder=str(d/"encoder.int8.onnx"),decoder=str(d/"decoder.int8.onnx"),joiner=str(d/"joiner.int8.onnx"),tokens=str(d/"tokens.txt"),num_threads=T,model_type="nemo_transducer")
    def run(x): st=r.create_stream(); st.accept_waveform(16000,x); r.decode_stream(st); return st.result.text.strip()
    return run
def whisper(listed):
    import onnxruntime as o, tiktoken; d=M/"sherpa-onnx-whisper-turbo"
    so=o.SessionOptions(); so.intra_op_num_threads=T; so.inter_op_num_threads=1
    enc,dec=(o.InferenceSession(str(d/f"turbo-{n}.int8.onnx"),so) for n in("encoder","decoder"))
    ranks={base64.b64decode(a):int(b) for a,b in (l.split() for l in open(d/"turbo-tokens.txt") if len(l.split())==2)}; ranks={k:v for k,v in ranks.items() if v<50256}
    bpe=tiktoken.Encoding("w",pat_str=r"""'s|'t|'re|'ve|'m|'ll|'d| ?\p{L}+| ?\p{N}+| ?[^\s\p{L}\p{N}]+|\s+(?!\S)|\s+""",mergeable_ranks=ranks,special_tokens={})
    # The mel filters and scaling of the original Whisper.
    f=np.fft.rfftfreq(400,1/16000); hz=lambda m:np.where(m<15,m*200/3,1000*np.exp((m-15)*np.log(6.4)/27)); mel=lambda h:np.where(h<1000,h*3/200,15+np.log(np.maximum(h,1)/1000)*27/np.log(6.4))
    p=hz(np.linspace(mel(np.array(0.)),mel(np.array(8000.)),130)); up=(f[None]-p[:-2,None])/(p[1:-1]-p[:-2])[:,None]; dn=(p[2:,None]-f[None])/(p[2:]-p[1:-1])[:,None]
    F=np.maximum(0,np.minimum(up,dn))*(2/(p[2:]-p[:-2]))[:,None]; w=np.hanning(401)[:-1]
    def feats(x):
        x=np.pad(x[:480000],(0,max(0,480000-len(x)))); x=np.pad(x,200,mode="reflect"); fr=np.lib.stride_tricks.sliding_window_view(x,400)[::160][:3000]
        s=np.log10(np.maximum((np.abs(np.fft.rfft(fr*w,axis=1))**2)@F.T,1e-10)).T; s=np.maximum(s,s.max()-8); return ((s+4)/4).astype(np.float32)[None]
    start=[50258,50259,50360,50364]
    if listed: start=[50362,*bpe.encode(" "+", ".join(KEYWORDS)),*start]
    # Never written in the original either: special tokens, timestamps, and at the start a blank or nothing.
    sup=[t for t in range(50257,51866) if t!=50257]
    def run(x):
        k,v=enc.run(None,{"mel":feats(x)}); a=b=np.zeros((4,1,448,1280),np.float32); tok,off,out=np.array([start],np.int64),0,[]
        while len(out)<MAX:
            lg,a,b=dec.run(None,dict(tokens=tok,in_n_layer_self_k_cache=a,in_n_layer_self_v_cache=b,n_layer_cross_k=k,n_layer_cross_v=v,offset=np.array([off],np.int64)))
            z=lg[0,-1].copy(); z[sup]=-1e9
            if not out: z[[220,50257]]=-1e9
            n=int(z.argmax())
            if n==50257 or off+tok.shape[1]>=447: break
            out.append(n); off+=tok.shape[1]; tok=np.array([[n]],np.int64)
        return bpe.decode(out).strip()
    return run
if __name__=="__main__":
    e,how,line=sys.argv[1:4]; ids=json.load(open(B/"m"/os.environ.get("IDS","sample.json")))[:int(sys.argv[4]) if len(sys.argv)>4 else 999]
    out=B/os.environ.get("OUT","out")/f"{line}-{e}-{how}.jsonl"; out.parent.mkdir(exist_ok=True); part=int(os.environ.get("PART","0")); of=int(os.environ.get("OF","1"))
    if of>1: out=out.with_suffix(f".{part}")
    have={json.loads(l)["id"] for l in open(out)} if out.exists() else set(); todo=[i for n,i in enumerate(ids) if n%of==part and i not in have]
    left=len(todo); todo=todo[:int(os.environ.get('FEW','999'))]
    if not todo: raise SystemExit(0)
    t=time.time(); run=globals()[e](how=="listed"); t1=time.time(); sec=0
    with open(out,"a") as f:
        for i in todo:
            x=sf.read(B/f"snd/{line}/{i}.wav",dtype="float32")[0]; sec+=len(x)/16000; f.write(json.dumps(dict(id=i,text=run(x)),ensure_ascii=False)+"\n"); f.flush()
    print(e,how,line,part,len(todo),"load",round(t1-t),"s run",round(time.time()-t1),"s for",round(sec),"s sound, memory",__import__("resource").getrusage(0).ru_maxrss//1000,"MB",flush=True)
    raise SystemExit(0 if left==len(todo) else 10)
