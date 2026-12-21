# Lia lit 7 (2026-12-21, Miri: slower, more repetition, no silent letters yet, more games).
# Turns data5.json into data7.json: one new sound per lesson, all recorded syllables of known sounds as practice,
# only words with no silent letters, new boss for world 2 (ours instead of loup).
import json, sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(HERE, 'data5.json')))
audio = set(json.load(open(sys.argv[1])))
VS = {"a":"a","â":"a","e":"e","i":"i","o":"o","u":"u","é":"é","è":"è","ou":"ou","on":"on","an":"an","in":"in","oi":"oi","eu":"eu","au":"o","eau":"o"}
HARD_ONLY = {"c","g"}            # c/g only before a o u ou on an oi au
SOFT = {"e","i","é","è","in","eu"}
def spell(c, v):
    cs = f"({c})" if len(c) > 1 and c not in ("tr","dr","gr","cr","fl","br") else c
    vs = f"({v})" if len(v) > 1 else v
    return cs + vs
def key(c, v): return f"{c}_{VS[v]}"
d['WORLDS'][1]['boss'] = ["(ou)rs", "bear"]
known_c, known_v, out = [], [], []
words_by = {}
for L in d['LESSONS']:
    if L['new'] == 'boss':
        out.append(dict(world=L['world'], new='boss', words=[], practice=[])); continue
    clean = [w for w in L['words'] if '[' not in w[0]]
    for j, g in enumerate(L['new']):
        if g in VS:
            if g not in ("eau",): known_v.append(g)
        else: known_c.append(g)
        def ok(c, v): return not (c in HARD_ONLY and v in SOFT) and f"syl_{key(c,v)}" in audio and f"str_{key(c,v)}" in audio
        sp = (lambda c, v: spell(c, "eau") if g == "eau" and v == "au" else spell(c, v))
        new = [sp(c, v) for c in known_c for v in known_v if (c == g or v == g or (g == "eau" and v == "au")) and ok(c, v)]
        old = [spell(c, v) for c in known_c for v in known_v if not (c == g or v == g) and ok(c, v)]
        out.append(dict(world=L['world'], new=[g], words=clean if j == len(L['new']) - 1 else [], practice=new, old=old))
# old (v5) lesson index -> new index, to keep Lia's place
oldmap = []
for L in d['LESSONS']:
    if L['new'] == 'boss': oldmap.append(next(i for i, x in enumerate(out) if x['new'] == 'boss' and x['world'] == L['world']))
    else: oldmap.append(next(i for i, x in enumerate(out) if x['new'] != 'boss' and x['new'][0] == L['new'][0]))
oldmap.append(len(out))
d['OLDMAP'] = oldmap
d['LESSONS'] = out
json.dump(d, open(os.path.join(HERE, 'data7.json'), 'w'), ensure_ascii=False)
for i, L in enumerate(out): print(i, L['world'], L['new'], L['practice'], [w[0] for w in L['words']], len(L.get('old', [])))
