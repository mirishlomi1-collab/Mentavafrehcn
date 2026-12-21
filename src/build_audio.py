import json, os, subprocess, base64, sys, numpy as np
sys.path.insert(0,'/tmp/b'); import curriculum as C; from units import *
R='/tmp/lsf/app/src/main/res/raw'; G='/tmp/gc/voices/fr'; SR=22050
def ff(path, filt):
    p=subprocess.run(['ffmpeg','-loglevel','error','-i',path,'-af',','.join(filt),'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True,check=True)
    return np.frombuffer(p.stdout,dtype=np.float32).copy()
TRIM='silenceremove=start_periods=1:start_threshold=-45dB:stop_periods=1:stop_threshold=-45dB:stop_duration=0.05'
_cache={}
def load(name, tempo=None):
    k=(name,tempo)
    if k not in _cache:
        f=[TRIM]
        if tempo: f.append(f'rubberband=tempo={tempo}:transients=smooth:window=long:formant=preserved')
        _cache[k]=ff(f'{R}/{name}.mp3', f)
    return _cache[k].copy()
def fade(a,ms=12):
    n=max(1,min(len(a)//3,int(SR*ms/1000))); a=a.copy(); a[:n]*=np.linspace(0,1,n); a[-n:]*=np.linspace(1,0,n); return a
def join(parts, xf=0.03):
    parts=[p for p in parts if p is not None and len(p)]
    n=int(SR*xf); out=parts[0].copy()
    for p in parts[1:]:
        k=min(n,len(out)//2,len(p)//2); out[-k:]=out[-k:]*np.linspace(1,0,k)+p[:k]*np.linspace(0,1,k); out=np.concatenate([out,p[k:]])
    return out
def norm(a): return a/(np.abs(a).max() or 1)*0.9
def enc(a, br='48k'):
    a=norm(a)
    p=subprocess.run(['ffmpeg','-loglevel','error','-f','f32le','-ar',str(SR),'-ac','1','-i','-','-b:a',br,'-f','mp3','-'],input=a.astype(np.float32).tobytes(),capture_output=True,check=True)
    return base64.b64encode(p.stdout).decode()
CF={'c':'k','ch':'ch'}
def cvfile(c,v):
    if v not in 'aeiou': return None
    f=CF.get(c,c)+v
    f={'do':'doo','ge':'gue','gi':'gui'}.get(f,f)
    return f if os.path.exists(f'{R}/{f}.mp3') else None
VF={'a':'a','e':'e','i':'i','o':'o','u':'u','é':'et','ou':'ou','on':'on','an':'an','in':'inn','oi':'oi','è':'ai'}
STRETCH=0.35
def vowel(v, slow):
    if v=='eu':
        a=load('euil', STRETCH if slow else None); return fade(a[:int(len(a)*0.55)],25)
    return fade(load(VF[v], STRETCH if slow else None))
def held(c, slow):
    a=load(cvfile(c,'a'),0.3); a=a[:int(len(a)*0.33)]
    if not slow: a=a[:int(SR*0.16)]
    return fade(a,30)
def burst(c):
    a=load(cvfile(c,'a')); fr=int(SR*0.005)
    e=np.array([np.sqrt(np.mean(a[i:i+fr]**2)) for i in range(0,len(a)-fr,fr)])
    on=int(np.argmax(e>0.35*e.max()))
    return fade(a[:max(fr*4,(on-1)*fr)],5)
def cons(c, slow):
    return held(c, slow) if c in CONT else burst(c)
NEAR={'ou':'o','on':'o','an':'a','in':'e','é':'i','è':'e','oi':'o','eu':'e'}
def onset_cut(a):
    fr=int(SR*0.005); w=4
    e=np.array([np.sqrt(np.mean(a[i:i+fr*w]**2)) for i in range(0,len(a)-fr*w,fr)])
    return int(np.argmax(e>0.4*e.max()))*fr + int(SR*0.03)
def cv(c, v, slow):
    f=cvfile(c,v)
    if f: return fade(load(f, STRETCH if slow else None)), True
    src=load(cvfile(c,NEAR[v]) or cvfile(c,'a'), STRETCH if slow else None)
    cut=onset_cut(src)
    if slow and c in CONT: pass
    head=src[:cut]
    head[:int(SR*0.005)]*=np.linspace(0,1,int(SR*0.005))
    return join([head, vowel(v,slow)], 0.035), False
def splitc(s):
    out=[]; i=0
    while i<len(s):
        if s[i:i+2]=='ch': out.append('ch'); i+=2
        else: out.append(s[i]); i+=1
    return out
FALLBACK=set()
def syl_audio(key, slow):
    on,v,co=key.split('_')[0], key.split('_')[1], (key.split('_')[2] if key.count('_')>1 else '')
    on=splitc(on); co=splitc(co); parts=[]
    for c in on[:-1] if v else on: parts.append(cons(c,slow))
    if v:
        if on:
            a,rec=cv(on[-1],v,slow); parts.append(a)
            if not rec: FALLBACK.add((on[-1],v))
        else: parts.append(vowel(v,slow))
    for c in co: parts.append(cons(c,slow) if c in CONT else join([burst(c), np.zeros(int(SR*0.04),np.float32)]))
    return join(parts, 0.02)
out={}
# narration from the old build (Piper) + new lines
old=json.load(open('/tmp/claude-0/z/lia-lit/audio.json'))
for k,v in old.items():
    if k.startswith('n_'): out[k]=v
# grapheme sounds
graphemes=sorted({g for L in C.LESSONS if L[1]!='boss' for g in L[1]})
for g in graphemes:
    s=VSOUND.get(g)
    if s: out['snd_'+g]=enc(vowel(s,True))
    elif len(g)==2 and g!='ch':  # pair like tr: burst + r held
        out['snd_'+g]=enc(join([cons(g[0],True), held(g[1],True)],0.01))
    elif g in CONT: out['snd_'+g]=enc(held(g,True))
    else: out['snd_'+g]=enc(fade(load({'p':'pe','t':'te','b':'be','d':'de','c':'ke','g':'gue'}[g])))
# syllables used by words + practice syllables
syl_keys=set(); words={}
def known_upto(i):
    ks=set()
    for L in C.LESSONS[:i+1]:
        if L[1]!='boss': ks|=set(L[1])
    return ks
practice=[]
def sp1(c): return "(ch)" if c=="ch" else c
def spv(v): return "("+v+")" if len(v)>1 else v
for i,(w,new,ws) in enumerate(C.LESSONS):
    for sp,k in ws+([C.WORLDS[w]['boss']] if new=='boss' else []): words[sp]=k
    if new=='boss': practice.append([]); continue
    kn=known_upto(i); vows=[g for g in ['a','i','o','u','e','é','ou','on','an','oi','in','eu','au','è'] if g in kn]
    cons_=[g for g in ['l','m','r','t','s','f','v','ch','n','j','p','b','d','c','g','z'] if g in kn]
    soft=('e','i','é','è','in','eu')
    P=[]
    for g in new:
        if g in VSOUND:
            for c in [c for c in cons_ if not (c in 'cg' and g in soft)][-6:]: P.append(sp1(c)+spv(g))
        elif len(g)==2 and g!='ch':
            for v in [x for x in vows if x in 'aiou'][:4]: P.append(g+v)
        else:
            for v in vows[:6]:
                if g in 'cg' and v in soft: continue
                P.append(sp1(g)+spv(v))
    P=list(dict.fromkeys(P))[:6]; practice.append(P)
    for p in P: syl_keys.add(syl_key(parse(p)[0]))
for sp in words:
    for s in parse(sp): syl_keys.add(syl_key(s))
for k in sorted(syl_keys):
    out['syl_'+k]=enc(syl_audio(k,False)); out['str_'+k]=enc(syl_audio(k,True))
for sp,k in words.items():
    out['ws_'+sp]=enc(join([syl_audio(syl_key(s),True) for s in parse(sp)],0.04))
# GCompris whole words for every picture used
pics=set(words.values())|{v[0] for v in C.STORY.values()}|{v[2] for v in C.STORY.values() if v[2]}|set(sum(C.CATCH.values(),[]))
for k in sorted(pics):
    out['gw_'+k]=enc(ff(f'{G}/words/{k}.ogg',[TRIM]),'40k')
for k in ['super','great','fantastic','perfect','awesome','waytogo','good','congratulation','try_again','welcome']:
    out['gm_'+k]=enc(ff(f'{G}/misc/{k}.ogg',[TRIM]),'40k')
json.dump(dict(practice=practice, fallback=[list(x) for x in FALLBACK]), open('/tmp/b/meta.json','w'), ensure_ascii=False)
json.dump(out, open('/tmp/b/audio_core.json','w'))
[print(c, round(len(burst(c))/SR,3)) for c in 'ptkbdg' if cvfile(c,'a')]
print(len(out),'clips', sum(len(v) for v in out.values())//1000,'KB; fallback syllables:',len(FALLBACK)); print(practice)
