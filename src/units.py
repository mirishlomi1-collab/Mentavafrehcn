import re
VSOUND = {"a":"a","â":"a","e":"e","i":"i","î":"i","o":"o","ô":"o","au":"o","eau":"o","u":"u","û":"u","é":"é","è":"è","ê":"è",
          "ou":"ou","on":"on","an":"an","in":"in","oi":"oi","eu":"eu"}
CONS = set("l m r t s f v ch j n p b d c g z x".split())
CONT = set("l m r s f v n z j ch".split())
def parse(spell):
    """'(ch)e-val' -> list of syllables, each a list of units {t, silent, team}"""
    syls=[]
    for s in spell.split("-"):
        units=[]; i=0; silent=False
        while i < len(s):
            ch=s[i]
            if ch=="[": silent=True; i+=1; continue
            if ch=="]": silent=False; i+=1; continue
            if ch=="(":
                j=s.index(")",i); units.append(dict(t=s[i+1:j],silent=silent,team=True)); i=j+1; continue
            units.append(dict(t=ch,silent=silent,team=False)); i+=1
        syls.append(units)
    return syls
def kind(u):
    if u["silent"]: return "s"
    return "v" if u["t"] in VSOUND else "c"
def snd(u):
    t=u["t"]; return VSOUND.get(t, t)
def pieces(syl):
    """split a syllable into onset consonants, vowel, coda consonants (sound ids), silent dropped"""
    sp=[u for u in syl if not u["silent"]]
    vi=[i for i,u in enumerate(sp) if kind(u)=="v"]
    if not vi: return [snd(u) for u in sp], None, []
    v=vi[0]
    return [snd(u) for u in sp[:v]], snd(sp[v]), [snd(u) for u in sp[v+1:]]
def syl_key(syl):
    on,v,co=pieces(syl)
    return "".join(on)+"_"+(v or "")+("_"+"".join(co) if co else "")
def plain(spell): return re.sub(r"[()\[\]\-]","",spell)
