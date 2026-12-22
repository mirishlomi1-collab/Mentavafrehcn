# Lia lit 6: rebuild site/ from src6 (app.js, style.css, sentences.json) + DATA and audio of the v5 site + new narration voice.
# usage: python3 build6.py <voice e.g. fr-FR-VivienneMultilingualNeural> <outdir>
import json, re, sys, os, shutil, base64, subprocess, asyncio, ssl, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); SITE = os.path.join(HERE, '..', 'site')
voice, out = sys.argv[1], sys.argv[2]
old = open(os.path.join(SITE, 'index.html')).read() if not os.path.exists(os.path.join(HERE,'data5.json')) else None
if old:
    m = re.search(r'const DATA = (\{.*?\});\nconst \{WORLDS', old, re.S); json.dump(json.loads(m.group(1)), open(os.path.join(HERE,'data5.json'),'w'), ensure_ascii=False)
    shutil.copy(os.path.join(SITE,'audio.json'), os.path.join(HERE,'..','audio5_base.json')) if not os.path.exists(os.path.join(HERE,'..','audio5_base.json')) else None
data = json.load(open(os.path.join(HERE,'data7.json')))
sent = json.load(open(os.path.join(HERE,'sentences.json')))
tales = json.load(open(os.path.join(HERE,'tales.json')))
# ---- narration texts
narr = {k: v[1] for k, v in json.load(open(os.path.join(HERE,'spec4.json'))).items()}
narr.update({k: v[1] for k, v in json.load(open(os.path.join(HERE,'spec5.json'))).items()})
narr.update({"n_sentence": "Une phrase rigolote ! Touche chaque mot, et lis-le.", "n_funny": "Ha ha ha ! C'est rigolo !", "n_tap3": "À toi ! Touche la lettre trois fois.", "n_balloons": "Éclate tous les ballons qui disent :", "n_feed": "Pistache a très, très faim ! Donne-lui le bon biscuit. Écoute :", "n_trace": "Avec ton doigt, colorie la lettre :", "n_color": "Coloriage ! Touche un crayon pour l'écouter, puis colorie les parties qui disent pareil.", "n_tale": "Une mission des chiots sauveteurs ! Écoute l'histoire, et lis le mot qui manque.", "n_taledone": "Mission réussie ! Bravo, l'équipe !", "n_yum1": "Miam miam miam !", "n_yum2": "Hmm, délicieux ! Encore !", "n_yum3": "Miam ! J'ai encore faim !", "n_yumdone": "Miam ! Mon ventre est tout plein. Merci !", "n_beurk": "Beurk ! Pas celui-là !", "n_alive": "Colorie les deux lettres avec ton doigt… et elles vont se réveiller !", "n_meet": "Ils se rencontrent, et ensemble, ils disent :", "n_meetgo": "Fais glisser le premier ami jusqu'à l'autre, sans lever le doigt !", "n_train": "Écoute bien. Choisis le bon wagon de chaque couleur pour construire le son."})
for n, T in enumerate(tales):
    if not T: continue
    for p, P in enumerate(T["pages"]):
        a, _, z = P["text"].partition("___")
        narr[f"tp_{n}_{p}"] = (a.rstrip() + "…" + (" " + z.strip() if z.strip() not in ("", ".", "!") else "")).strip()
        for k, w in enumerate(P["opts"]):
            narr[f"tl_{n}_{p}_{k}"] = a + re.sub(r"[()\[\]\-]", "", w) + z
for i, x in enumerate(sent):
    narr[f"sen_{i}"] = x["text"]
    for j, w in enumerate(x["words"]):
        narr[f"sw_{i}_{j}"] = re.sub(r"[()\[\]\-]", "", w)
# ---- TTS (cached per voice+text)
import edge_tts, edge_tts.communicate as C
C.SSL_CTX = ssl.create_default_context(cafile=os.environ.get("SSL_CERT_FILE", "/root/.ccr/ca-bundle.crt"))
cache = os.path.join(HERE, '..', 'tts_cache'); os.makedirs(cache, exist_ok=True)
async def one(k, t, sem):
    import hashlib
    f = os.path.join(cache, hashlib.md5((voice + "|" + t).encode()).hexdigest() + ".mp3")
    if not os.path.exists(f) or os.path.getsize(f) == 0:
        async with sem:
            await edge_tts.Communicate(t, voice, rate="-8%" if not k.startswith("sw_") else "-15%").save(f)
    return k, f
async def run():
    sem = asyncio.Semaphore(6)
    return await asyncio.gather(*[one(k, t, sem) for k, t in narr.items()])
files = asyncio.run(run())
audio = json.load(open(os.path.join(HERE,'..','audio5_base.json')))
# 2026-12-22 Miri: the 't' was wrong ('te' = 'teu'). Use the released t cut from the end of 'ette' (les_sons_en_francais).
for f in os.listdir(HERE):
    if f.startswith('snd_') and f.endswith('.mp3'): audio[f[:-4]] = base64.b64encode(open(os.path.join(HERE, f), 'rb').read()).decode()
for k, f in files:
    # trim silence, mono 48k mp3 like the rest
    p = subprocess.run(['ffmpeg','-loglevel','error','-i',f,'-af','silenceremove=start_periods=1:start_threshold=-50dB,areverse,silenceremove=start_periods=1:start_threshold=-50dB,areverse','-ac','1','-b:a','48k','-f','mp3','-'], capture_output=True, check=True)
    audio[k] = base64.b64encode(p.stdout).decode()
# ---- page
css = open(os.path.join(HERE,'style.css')).read()
vname = re.sub(r'^\w\w-\w\w-|(Multilingual)?Neural$', '', voice)
js = (open(os.path.join(HERE,'app.js')).read().replace('/*DATA*/', json.dumps(data, ensure_ascii=False))
      .replace('/*SENT*/', json.dumps(sent, ensure_ascii=False)).replace('/*TALES*/', json.dumps(tales, ensure_ascii=False)).replace('/*VOICE*/', vname))
fonts = '<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Andika:wght@400;700&family=Fredoka:wght@400;500;600;700&family=Playwrite+FR+Moderne&display=swap" rel="stylesheet">'
body = f'<title>Lia lit</title><meta name="claude:viewport-fit-sides" content="cover"><meta name="apple-mobile-web-app-capable" content="yes">{fonts}<style>{css}</style><div id="app"></div><script>{js}</script>'
top = ('<!doctype html><html lang="fr"><head><meta charset="utf-8">'
       '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no">'
       '<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="Lia lit">'
       '<meta name="claude:search" content="A French phonics reading game for young children on the iPad. A little dragon slides down a toboggan under letters to blend sounds into syllables and words, then the child reads funny sentences and collects animal pictures.">'
       '<link rel="apple-touch-icon" href="icon.png"><link rel="manifest" href="manifest.json"></head><body>')
os.makedirs(out, exist_ok=True)
open(os.path.join(out,'index.html'),'w').write(top + body + '</body></html>')
json.dump(audio, open(os.path.join(out,'audio.json'),'w'))
for f in ['pics.json','icon.png','manifest.json','LICENSE','README.md','CLAUDE.md']:
    if os.path.abspath(os.path.join(SITE,f)) != os.path.abspath(os.path.join(out,f)): shutil.copy(os.path.join(SITE,f), out)
print('ok', len(files), 'voice clips,', os.path.getsize(os.path.join(out,'audio.json'))//1000, 'KB audio')
