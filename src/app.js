(() => {
"use strict";
const DATA = /*DATA*/;
const {WORLDS, LESSONS, STORY, CATCH, FALLBACK, OLDMAP} = DATA;
const SENT = /*SENT*/;
const TALES = /*TALES*/;

/* ================= spelling helpers ================= */
const VSOUND = {a:"a",â:"a",e:"e",i:"i",î:"i",o:"o",ô:"o",au:"o",eau:"o",u:"u",û:"u",é:"é",è:"è",ê:"è",ou:"ou",on:"on",an:"an",in:"in",oi:"oi",eu:"eu"};
function parse(sp){
  return sp.split("-").map(s => {
    const units = []; let i = 0, silent = false;
    while (i < s.length){
      const ch = s[i];
      if (ch === "["){ silent = true; i++; continue; }
      if (ch === "]"){ silent = false; i++; continue; }
      if (ch === "("){ const j = s.indexOf(")", i); units.push({t:s.slice(i+1, j), silent, team:true}); i = j + 1; continue; }
      units.push({t:ch, silent, team:false}); i++;
    }
    return units;
  });
}
const kindOf = u => u.silent ? "s" : (u.t in VSOUND ? "v" : (/^[^a-zàâçéèêëîïôûùüÿœ]+$/i.test(u.t) ? "p" : "c"));
const sndOf = u => VSOUND[u.t] || u.t;
function sylKey(units){
  const sp = units.filter(u => !u.silent);
  const vi = sp.findIndex(u => kindOf(u) === "v");
  if (vi < 0) return sp.map(sndOf).join("") + "_";
  const on = sp.slice(0, vi).map(sndOf).join(""), v = sndOf(sp[vi]), co = sp.slice(vi + 1).map(sndOf).join("");
  return on + "_" + v + (co ? "_" + co : "");
}
const plainWord = sp => sp.replace(/[()\[\]\-]/g, "");
const isVowelG = g => g in VSOUND;
const isPair = g => g.length === 2 && !(g in VSOUND) && g !== "ch";

/* ================= curriculum objects ================= */
const word = (sp, pic) => ({sp, pic, plain: plainWord(sp), syls: parse(sp)});
LESSONS.forEach((L, i) => {
  L.index = i;
  L.isBoss = L.new === "boss";
  L.wordObjs = (L.words || []).map(([sp, pic]) => word(sp, pic));
  if (L.isBoss){ const [sp, pic] = WORLDS[L.world].boss; L.bossWord = word(sp, pic); }
});
const ALLWORDS = {};
LESSONS.forEach(L => { L.wordObjs.forEach(w => ALLWORDS[w.sp] = w); if (L.bossWord) ALLWORDS[L.bossWord.sp] = L.bossWord; });
const knownG = upto => LESSONS.slice(0, upto + 1).filter(L => !L.isBoss).flatMap(L => L.new);
const knownWords = upto => LESSONS.slice(0, upto + 1).flatMap(L => L.isBoss ? [L.bossWord] : L.wordObjs);
const worldLessons = w => LESSONS.filter(L => L.world === w);
const knownSyl = upto => [...new Set(LESSONS.slice(0, upto + 1).flatMap(L => L.practice || []))];

/* ================= state ================= */
const KEY = "lia-lit-v5";
const fresh = () => ({cur:0, stars:{}, zoo:[], miss:{}, q:null, qi:0, ql:-1, tally:{ok:0, n:0}, name:"Lia",
  settings:{sessionMin:10, stretch:1, narr:true, mic:false}, updatedAt:0});
function migrate(s){
  if (s.ver === 7) return s;
  const m = i => OLDMAP[Math.min(+i, OLDMAP.length - 1)] || 0;
  const stars = {}; Object.entries(s.stars || {}).forEach(([k, v]) => stars[m(k)] = v);
  return Object.assign(s, {ver:7, cur: m(s.cur || 0), stars, q:null, qi:0, ql:-1, tally:{ok:0, n:0}});
}
let S = fresh(); S.ver = 7;
try { const raw = localStorage.getItem(KEY); if (raw) S = migrate(Object.assign(fresh(), JSON.parse(raw))); } catch(e){}
let docRef = null, dbTimer = null, dbBusy = false, dbDirty = false;
function save(){
  S.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){}
  if (docRef){ dbDirty = true; clearTimeout(dbTimer); dbTimer = setTimeout(flush, 1500); }
}
async function flush(){
  if (!docRef || dbBusy || !dbDirty) return;
  dbBusy = true; dbDirty = false;
  try { await docRef.set(JSON.parse(JSON.stringify(S))); } catch(e){ if (e && e.code === "invalid_argument") docRef = null; }
  dbBusy = false; if (dbDirty) flush();
}
(async () => {
  try {
    if (!window.claude || !window.claude.use) return;
    const [d, u] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    if (!d || !u) return;
    const id = await u.id(); if (!id) return;
    docRef = d.doc("data/users/" + id + "/progress5");
    const snap = await docRef.get();
    if (snap.exists){
      const remote = snap.data();
      if ((remote.updatedAt || 0) > (S.updatedAt || 0)){
        S = migrate(Object.assign(fresh(), JSON.parse(JSON.stringify(remote))));
        try { localStorage.setItem(KEY, JSON.stringify(S)); } catch(e){}
        if (view === "map") showMap();
      }
    } else if (S.updatedAt){ dbDirty = true; flush(); }
  } catch(e){ docRef = null; }
})();

/* ================= assets ================= */
let RAW = {}, PICS = {}, actx = null;
const BUF = {};
const assetsReady = Promise.all([
  fetch("audio.json").then(r => r.json()).then(j => RAW = j).catch(() => {}),
  fetch("pics.json").then(r => r.json()).then(j => PICS = j).catch(() => {}),
]);
const picURL = k => PICS[k] ? "data:image/webp;base64," + PICS[k] : "";
const img = (k, cls) => el("img", {src: picURL(k), alt: "", class: cls || "", draggable: "false"});
function ctx(){
  if (!actx){ const C = window.AudioContext || window.webkitAudioContext; actx = new C(); }
  if (actx.state === "suspended") actx.resume();
  return actx;
}
async function buffer(key){
  if (BUF[key]) return BUF[key];
  await assetsReady;
  const b64 = RAW[key]; if (!b64) return null;
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  BUF[key] = await new Promise((res, rej) => ctx().decodeAudioData(bin.buffer, res, rej)).catch(() => null);
  return BUF[key];
}
const playing = new Set();
function stopAll(){ playing.forEach(p => p.stop()); playing.clear(); }
function startBuf(b, {offset=0, rate=1, onend}={}){
  const c = ctx(), src = c.createBufferSource();
  src.buffer = b; src.playbackRate.value = rate; src.connect(c.destination);
  const h = {start:c.currentTime, offset, rate, stopped:false,
    stop(){ if (!h.stopped){ h.stopped = true; try { src.stop(); } catch(e){} playing.delete(h); onend && onend(); } },
    pos(){ return h.offset + (c.currentTime - h.start) * h.rate; }};
  src.onended = () => { if (!h.stopped){ h.stopped = true; playing.delete(h); onend && onend(); } };
  playing.add(h); src.start(0, Math.max(0, offset));
  return h;
}
function play(key, opts={}){
  return new Promise(async resolve => {
    if (!key || (key.startsWith("n_") && S.settings.narr === false)){ resolve(); return; }
    const b = await buffer(key);
    if (!b){ setTimeout(resolve, 150); return; }
    startBuf(b, Object.assign({}, opts, {onend: resolve}));
  });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
function tone(freqs, type="sine", gap=.09, len=.35, vol=.14){
  try {
    const c = ctx(), t = c.currentTime;
    freqs.forEach((f, i) => {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t + i*gap); g.gain.exponentialRampToValueAtTime(vol, t + i*gap + .02);
      g.gain.exponentialRampToValueAtTime(.0001, t + i*gap + len);
      o.connect(g).connect(c.destination); o.start(t + i*gap); o.stop(t + i*gap + len + .05);
    });
  } catch(e){}
}
const chime = () => tone([659, 880, 1175]);
const pop = () => tone([520, 780], "triangle", .05, .15, .12);
const boop = () => tone([300, 240], "sine", .08, .2, .08);
const PRAISE = ["gm_super", "gm_great", "gm_fantastic", "gm_perfect", "gm_awesome", "gm_waytogo", "gm_good"];
const praise = () => play(PRAISE[Math.floor(Math.random() * PRAISE.length)]);
const rate = () => S.settings.stretch || 1;
const sylAudio = sp => sylKey(parse(sp)[0]);

/* ================= DOM helpers ================= */
const app = document.getElementById("app");
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--){ const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
function el(tag, attrs={}, ...kids){
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)){
    if (v == null) continue;
    if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (k === "text") n.textContent = v; else if (k === "html") n.innerHTML = v; else n.setAttribute(k, v);
  }
  kids.flat(Infinity).forEach(c => c != null && n.append(c.nodeType ? c : document.createTextNode(c)));
  return n;
}
const SVGNS = "http://www.w3.org/2000/svg";
function svg(tag, attrs={}){ const n = document.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; }
const sylOn = () => S.settings.sylColor !== false;
const altCls = si => si == null || !sylOn() ? "" : " a" + (si % 2);
function unitSpan(u, si){
  const k = kindOf(u);
  return el("span", {class: "g " + k + (u.team && !u.silent ? " t" : "") + altCls(si)}, u.t);
}
function gEl(g){
  if (isPair(g)) return el("span", {}, [...g].map(ch => unitSpan({t:ch, silent:false, team:false})));
  return unitSpan({t:g, silent:false, team: g.length > 1});
}
function spellEl(sp){ const P = parse(sp); return el("span", {}, P.flatMap((s, si) => s.map(u => unitSpan(u, P.length > 1 ? si : null)))); }
function wordLine(w){
  return el("div", {class:"wordline"}, w.syls.map((s, si) => {
    const sv = svg("svg", {viewBox:"0 0 100 16", preserveAspectRatio:"none"});
    sv.append(svg("path", {d:"M6 2 Q50 22 94 2", "vector-effect":"non-scaling-stroke"}));
    return el("div", {class:"syl"}, el("div", {}, s.map(u => unitSpan(u, w.syls.length > 1 ? si : null))), sv);
  }));
}

/* ================= scenes ================= */
const PAL = [
  {sky:["#ffd9ec","#fff3e0"], hills:["#c7b8f5","#a99be8","#8c7fd9"], sun:"#ffcf5a"},
  {sky:["#a8dcff","#e6f6ff"], hills:["#7cc576","#4f9e55","#2f7a45"], sun:"#ffe066"},
  {sky:["#9fd8ff","#eaf8ff"], hills:["#c8e27a","#a3cf5a","#7fb84a"], sun:"#ffe066"},
  {sky:["#ffc58a","#fff1d6"], hills:["#f2cf8a","#e0b066","#c99448"], sun:"#ff9d3a"},
  {sky:["#8fe3d9","#e2fbf6"], hills:["#5fc48a","#33a06a","#167a52"], sun:"#ffe066"},
  {sky:["#a6d8ff","#f0f9ff"], hills:["#9edc7e","#7cc865","#5cae4f"], sun:"#ffe066"},
  {sky:["#c7e3ff","#f5faff"], hills:["#b7cde6","#8fb0d6","#6f94c2"], sun:"#fff1a8"},
  {sky:["#ff9f7a","#ffd9a8"], hills:["#9c6b9e","#7a4f86","#5a3a6e"], sun:"#ffd166"},
];
function hill(y, amp, ph, col, wl=1){
  let d = `M0 700 L0 ${y}`;
  for (let x = 0; x <= 1000; x += 25) d += ` L${x} ${(y + Math.sin((x / 1000) * Math.PI * 2 * wl + ph) * amp).toFixed(1)}`;
  return `<path d="${d} L1000 700 Z" fill="${col}"/>`;
}
const pine = (x, y, s, c="#2f6e3c") => `<g class="sway" transform="translate(${x} ${y}) scale(${s})"><rect x="-6" y="-10" width="12" height="24" fill="#7a4a24"/><path d="M0 -110 L40 -40 L22 -40 L50 0 L-50 0 L-22 -40 L-40 -40 Z" fill="${c}"/><path d="M0 -110 L18 -78 L-6 -60 Z" fill="#ffffff" opacity=".12"/></g>`;
const round = (x, y, s, c="#4caf50") => `<g class="sway" transform="translate(${x} ${y}) scale(${s})"><rect x="-7" y="-40" width="14" height="44" rx="5" fill="#8a5a2b"/><circle cx="0" cy="-70" r="44" fill="${c}"/><circle cx="-30" cy="-50" r="28" fill="${c}"/><circle cx="30" cy="-50" r="28" fill="${c}"/><circle cx="-14" cy="-86" r="14" fill="#fff" opacity=".18"/></g>`;
const acacia = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-4 0 L4 0 L6 -60 L30 -90 L26 -94 L2 -68 L-2 -100 L-8 -100 L-6 -66 L-30 -88 L-34 -84 L-8 -58 Z" fill="#6b4423"/><ellipse cx="0" cy="-104" rx="80" ry="20" fill="#7a9a3a"/><ellipse cx="-10" cy="-112" rx="56" ry="14" fill="#8fb04a"/></g>`;
const palm = (x, y, s, f=1) => `<g class="sway" transform="translate(${x} ${y}) scale(${s*f} ${s})"><path d="M-6 0 Q-14 -80 10 -160 L20 -158 Q2 -80 8 0 Z" fill="#9a6a3a"/>${[[-70,-150,-25],[70,-150,25],[-50,-175,-60],[50,-175,60],[0,-185,0]].map(([dx,dy,r]) => `<ellipse cx="${15+dx/2}" cy="${dy+10}" rx="56" ry="13" transform="rotate(${r} ${15+dx/2} ${dy+10})" fill="#2e9a4e"/>`).join("")}<circle cx="10" cy="-150" r="9" fill="#7a4a24"/><circle cx="22" cy="-148" r="9" fill="#7a4a24"/></g>`;
const barn = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-80 0 L-80 -90 L0 -150 L80 -90 L80 0 Z" fill="#d6453d"/><path d="M-92 -84 L0 -158 L92 -84" stroke="#fff" stroke-width="10" fill="none" stroke-linejoin="round"/><rect x="-30" y="-70" width="60" height="70" fill="#fff"/><path d="M-30 -70 L30 0 M30 -70 L-30 0" stroke="#d6453d" stroke-width="7"/><circle cx="0" cy="-110" r="14" fill="#fff"/></g>`;
const fence = (x0, x1, y) => { let s = `<rect x="${x0}" y="${y-36}" width="${x1-x0}" height="8" fill="#f4e3c4"/><rect x="${x0}" y="${y-18}" width="${x1-x0}" height="8" fill="#f4e3c4"/>`; for (let x = x0; x <= x1; x += 34) s += `<path d="M${x} ${y} L${x} ${y-44} L${x+7} ${y-52} L${x+14} ${y-44} L${x+14} ${y} Z" fill="#fff4dc" stroke="#d9c49c" stroke-width="2"/>`; return s; };
const peak = (x, y, w, h, c) => `<path d="M${x-w} ${y} L${x} ${y-h} L${x+w} ${y} Z" fill="${c}"/><path d="M${x-w*.32} ${y-h*.68} L${x} ${y-h} L${x+w*.32} ${y-h*.68} L${x+w*.14} ${y-h*.6} L${x} ${y-h*.7} L${x-w*.14} ${y-h*.6} Z" fill="#fff"/>`;
const flowers = (y, n, seed) => { let s = ""; for (let i = 0; i < n; i++){ const x = (i * 137 + seed * 61) % 1000, yy = y + ((i * 53) % 60); const c = ["#ff7eb6","#ffd23f","#fff","#9b7bff"][i % 4]; s += `<g transform="translate(${x} ${yy})"><circle r="7" cx="-6" fill="${c}"/><circle r="7" cx="6" fill="${c}"/><circle r="7" cy="-6" fill="${c}"/><circle r="7" cy="6" fill="${c}"/><circle r="5" fill="#ffb300"/></g>`; } return s; };
function sceneSVG(w){
  const P = PAL[w], [h1, h2, h3] = P.hills;
  let back = "", mid = "", front = "";
  if (w === 0){ back = peak(780, 470, 220, 260, "#b9a6ee"); mid = `<g transform="translate(800 470)"><ellipse rx="110" ry="34" fill="#8a5a2b"/><ellipse cx="-40" cy="-24" rx="26" ry="34" fill="#fff6e8"/><ellipse cx="0" cy="-30" rx="28" ry="38" fill="#e9fbe1"/><ellipse cx="40" cy="-22" rx="25" ry="32" fill="#ffeef7"/><circle cx="-6" cy="-40" r="5" fill="#7cc576"/><circle cx="8" cy="-24" r="4" fill="#7cc576"/><path d="M-110 0 Q0 40 110 0" stroke="#6b4423" stroke-width="10" fill="none"/></g>`; front = flowers(600, 14, 1); }
  if (w === 1){ back = [80,190,300,640,760,900].map((x, i) => pine(x, 470 + (i % 2) * 18, .9 + (i % 3) * .2, "#3f8a4a")).join(""); front = [40,250,560,860,960].map((x, i) => pine(x, 640 + (i % 2) * 20, 1.4 + (i % 2) * .3)).join(""); }
  if (w === 2){ back = barn(760, 470, 1.1) + fence(40, 560, 520); front = flowers(600, 12, 3) + round(120, 650, 1.1, "#5cb85c"); }
  if (w === 3){ back = acacia(200, 460, 1.3) + acacia(820, 450, 1); front = acacia(560, 640, 1.6) + `<g fill="#c99448">${[100,330,700,940].map(x => `<path d="M${x} 640 l8 -30 l8 30 l8 -26 l8 26" stroke="#a87a35" stroke-width="3" fill="none"/>`).join("")}</g>`; }
  if (w === 4){ back = palm(140, 480, 1.1) + palm(860, 470, 1.2, -1) + palm(640, 490, .9); front = palm(60, 660, 1.6) + palm(960, 660, 1.5, -1) + `<path d="M0 0 Q120 120 60 260 M1000 0 Q880 160 940 300" stroke="#2e8a46" stroke-width="10" fill="none"/>`; }
  if (w === 5){ back = `<g transform="translate(780 470)"><path d="M-120 0 L-120 -80 L0 -170 L120 -80 L120 0 Z" fill="#ff6b6b"/><path d="M-120 -80 L0 -170 L-60 -80 Z M0 -170 L60 -80 L120 -80 Z" fill="#fff" opacity=".85"/><path d="M0 -170 L0 -210" stroke="#555" stroke-width="5"/><path d="M0 -210 L34 -198 L0 -186 Z" fill="#ffd23f"/><rect x="-28" y="-60" width="56" height="60" rx="28" fill="#7a2f2f"/></g>` + fence(20, 520, 520); front = [[160,"#ff7eb6"],[230,"#ffd23f"],[300,"#7cc8ff"]].map(([x, c]) => `<g class="sway"><path d="M${x} 640 Q${x+10} 560 ${x} 480" stroke="#555" stroke-width="2" fill="none"/><ellipse cx="${x}" cy="455" rx="30" ry="38" fill="${c}"/></g>`).join("") + flowers(620, 8, 5); }
  if (w === 6){ back = peak(220, 480, 260, 330, "#8fb0d6") + peak(620, 480, 300, 380, "#7c9fca") + peak(900, 480, 200, 260, "#94b5da"); front = pine(120, 650, 1.3, "#2f6e5c") + pine(880, 640, 1.2, "#2f6e5c"); }
  if (w === 7){ back = `<g transform="translate(700 480)"><path d="M-260 0 L-70 -260 L70 -260 L260 0 Z" fill="#5a3a6e"/><path d="M-70 -260 L70 -260 L40 -230 L10 -250 L-20 -226 L-50 -248 Z" fill="#ff6a3d"/><path d="M-20 -230 Q-40 -150 -90 -60 Q-60 -100 -30 -160 Z M30 -236 Q50 -140 110 -50 Q70 -100 40 -170 Z" fill="#ff8a3d"/>${[0,1,2].map(i => `<circle class="smoke" style="animation-delay:${i*1.3}s" cx="${-10+i*14}" cy="-290" r="${30+i*6}" fill="#c9b6c9"/>`).join("")}</g>`; front = `<g fill="#3d2650">${[60,200,880].map(x => `<path d="M${x-50} 700 L${x} 590 L${x+50} 700 Z"/>`).join("")}</g>`; }
  return `<svg viewBox="0 0 1000 700" preserveAspectRatio="xMidYMax slice" xmlns="${SVGNS}">
<defs><linearGradient id="sky${w}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.sky[0]}"/><stop offset="1" stop-color="${P.sky[1]}"/></linearGradient></defs>
<rect width="1000" height="700" fill="url(#sky${w})"/>
<g transform="translate(140 120)"><g class="sunrays">${Array.from({length:12}, (_, i) => `<rect x="-4" y="-95" width="8" height="30" rx="4" fill="${P.sun}" opacity=".55" transform="rotate(${i*30})"/>`).join("")}</g><circle r="54" fill="${P.sun}"/><circle r="40" fill="#fff" opacity=".25"/></g>
${hill(470, 22, w, h1, 1.2)}${back}${hill(540, 26, w + 2, h2, .9)}${mid}${hill(620, 18, w + 4, h3, 1.4)}${front}</svg>`;
}
function cloudEl(top, dur, delay, scale){
  const c = el("div", {class:"cloud", style:`top:${top}%;animation-duration:${dur}s;animation-delay:-${delay}s;transform-origin:left`});
  c.innerHTML = `<svg width="${160*scale}" height="${70*scale}" viewBox="0 0 160 70"><path d="M20 60 Q0 60 4 44 Q8 30 26 32 Q30 10 56 12 Q72 0 92 12 Q118 6 124 30 Q150 28 154 46 Q156 60 136 60 Z" fill="#fff"/></svg>`;
  return c;
}
function scene(w){
  const s = el("div", {class:"scene"});
  s.innerHTML = sceneSVG(w);
  s.append(cloudEl(8, 70, 10, 1), cloudEl(18, 95, 50, .7), cloudEl(4, 120, 90, .55));
  return s;
}

/* ================= navigation ================= */
let view = "map", epoch = 0, sessionStart = 0;
function newScreen(v){ view = v; epoch++; stopAll(); document.querySelectorAll(".overlay").forEach(o => o.remove()); return epoch; }
const alive = e => e === epoch;
function rbtn(icon, label, fn){ return el("button", {class:"rbtn", "aria-label":label, onclick:fn}, icon); }
const MASCOT = "dragon";
function mascotEl(){ return el("div", {class:"mascot", id:"mascot"}, img(MASCOT)); }
function mascot(cls){ const m = document.getElementById("mascot"); if (!m) return; m.classList.remove("jump", "tilt"); void m.offsetWidth; m.classList.add(cls); }

/* ================= map ================= */
function lessonLabel(L){ return L.isBoss ? "" : L.new.join(" "); }
function showMap(){
  newScreen("map");
  const map = el("div", {class:"map"});
  let curNode = null;
  WORLDS.forEach((W, wi) => {
    const sec = el("section", {class:"world"});
    sec.append(scene(wi));
    sec.append(el("div", {class:"banner"}, W.name, el("small", {}, "Monde " + (wi + 1))));
    const ls = worldLessons(wi), n = ls.length;
    const pts = ls.map((L, k) => {
      const y = 30 + (k / (n - 1)) * 58;
      const x = L.isBoss ? 50 : 50 + 26 * Math.sin(k * 1.9 + wi);
      return {x, y, L};
    });
    const ps = svg("svg", {class:"pathsvg", viewBox:"0 0 100 100", preserveAspectRatio:"none"});
    let d = `M${pts[0].x} ${pts[0].y}`;
    for (let k = 1; k < n; k++){ const a = pts[k-1], b = pts[k]; d += ` C${a.x} ${(a.y+b.y)/2} ${b.x} ${(a.y+b.y)/2} ${b.x} ${b.y}`; }
    ps.append(svg("path", {d, "vector-effect":"non-scaling-stroke"}));
    sec.append(ps);
    pts.forEach(({x, y, L}) => {
      const i = L.index, done = S.stars[i] != null, now = i === S.cur, locked = i > S.cur;
      const node = el("button", {class:"node" + (L.isBoss ? " boss" : "") + (done ? " done" : "") + (now ? " now" : "") + (locked ? " locked" : ""),
        style:`left:${x}%;top:${y}%`, "aria-label": L.isBoss ? "Le gros défi" : "Leçon " + (i + 1)});
      if (L.isBoss) node.append(img(L.bossWord.pic));
      else node.append(el("span", {class:"L" + (L.new.join("").length > 2 ? " sm" : "")}, L.new.map((g, k) => [k ? " " : "", gEl(g)])));
      if (done) node.append(el("div", {class:"stars"}, "⭐".repeat(S.stars[i])));
      node.addEventListener("click", () => { if (locked){ boop(); node.classList.remove("wrong"); void node.offsetWidth; node.classList.add("wrong"); return; } startSession(i); });
      sec.append(node);
      if (now){ curNode = node; sec.append(el("div", {class:"pin", style:`left:${x}%;top:${y}%`}, img(MASCOT))); }
    });
    map.append(sec);
  });
  const name = S.name || "";
  app.replaceChildren(map,
    el("div", {class:"hud"}, el("div", {class:"hello"}, "Bonjour ", name, " !"), el("div", {class:"spacer"}),
      rbtn("🦁", "Mon zoo", showZoo), parentGate()),
    S.cur < LESSONS.length ? el("button", {class:"playbig", onclick:() => startSession(S.cur)}, "Jouer", el("span", {}, "▶")) : null);
  requestAnimationFrame(() => { if (curNode) curNode.scrollIntoView({block:"center"}); });
}
function parentGate(){
  const sv = svg("svg", {viewBox:"0 0 72 72"}); sv.append(svg("circle", {cx:36, cy:36, r:34}));
  const btn = el("button", {class:"rbtn", "aria-label":"Espace parents (rester appuyé)"}, "⚙️");
  const wrap = el("div", {class:"gate"}, btn, sv);
  let t = null;
  const start = e => { e.preventDefault(); wrap.classList.add("holding"); t = setTimeout(() => { wrap.classList.remove("holding"); showParent(); }, 2000); };
  const stop = () => { wrap.classList.remove("holding"); clearTimeout(t); };
  btn.addEventListener("pointerdown", start); ["pointerup","pointerleave","pointercancel"].forEach(ev => btn.addEventListener(ev, stop));
  btn.addEventListener("keydown", e => { if (e.key === "Enter") showParent(); });
  return wrap;
}

/* ================= lesson builder ================= */
function weightedOld(items, k){
  // items: [{key, act}] — pick k, favouring what she missed
  const out = [], pool = items.slice();
  while (out.length < k && pool.length){
    const ws = pool.map(it => 1 + 3 * (S.miss[it.key] || 0));
    let r = Math.random() * ws.reduce((a, b) => a + b, 0), j = 0;
    while (r > ws[j]){ r -= ws[j]; j++; }
    out.push(pool.splice(j, 1)[0].act);
  }
  return out;
}
function reviewItems(upto){
  const items = [];
  LESSONS.slice(0, upto).forEach(L => {
    if (L.isBoss) return;
    L.new.forEach(g => items.push({key:"g:" + g, act:{t:"find", g}}));
    (L.practice || []).forEach(sp => items.push({key:"s:" + sp, act:{t: pick(["slide", "feed", "train", "meet", "alive"]), sp}}));
    L.wordObjs.filter(shortOK).forEach(w => items.push({key:"w:" + w.sp, act:{t: Math.random() < .5 ? "word" : "pick", w:w.sp}}));
  });
  return items;
}
function buildQueue(i){
  const L = LESSONS[i], q = [];
  if (L.isBoss){
    const ws = worldLessons(L.world).filter(x => !x.isBoss);
    const gs = ws.flatMap(x => x.new), words = ws.flatMap(x => x.wordObjs);
    q.push({t:"bossintro"});
    shuffle(gs).slice(0, 3).forEach(g => q.push({t:"find", g}));
    const sw = words.filter(shortOK);
    shuffle(sw).slice(0, 3).forEach(w => q.push({t:"word", w:w.sp}));
    if (knownWords(i).length >= 3) shuffle(sw).slice(0, 2).forEach(w => q.push({t:"pick", w:w.sp}));
    q.push({t:"boss", w:L.bossWord.sp});
    if (SENT[L.world]) q.push({t:"sentence", n:L.world});
    if (TALES[L.world]) q.push({t:"tale", n:L.world});
    return q;
  }
  const g = L.new[0], pr = L.practice || [], all = knownSyl(i);
  q.push({t:"story", g}, {t:"trace", g});
  if ((CATCH[g] || []).length >= 2) q.push({t:"catch", g});
  q.push({t:"find", g}, {t:"find", g});
  if (i > 0) q.push({t:"find", g: pick(knownG(i - 1))});
  q.push({t:"find", g});
  if (pr.length){
    // new syllables twice as often as old ones, shuffled, never the same twice in a row
    const bag = shuffle([...pr, ...pr, ...shuffle(all.filter(x => !pr.includes(x))).slice(0, 3)]);
    let b = 0; const nx = () => { const x = bag[b % bag.length]; b++; return x; };
    q.push({t:"meet", sp: pr[0]});
    { const two = pr.filter(x => parse(x)[0].filter(u => !u.silent).length === 2); if (two.length) q.push({t:"alive", sp: two[1 % two.length]}); }
    if (all.length >= 2){
      q.push({t:"slide", sp: nx()}, {t:"balloons", sp: nx()}, {t:"slide", sp: nx()}, {t:"feed", sp: nx()}, {t:"meet", sp: nx()});
      if (all.length >= 3) q.push({t:"train", sp: nx()});
      q.push({t:"findsyl", sp: nx()}, {t:"slide", sp: nx()}, {t:"balloons", sp: nx()});
      if (all.length >= 3) q.push({t:"train", sp: nx()});
    } else q.push({t:"slide", sp: pr[0]}, {t:"catch", g}, {t:"find", g}, {t:"slide", sp: pr[0]});
  }
  if (all.length >= 4){ const arts = ["policier", "elephant", "pompier", "chantier", "dragon", "pilote", "marin", "nature"]; q.push({t:"color", art: arts[i % arts.length]}); }
  const short = L.wordObjs.filter(shortOK);
  short.slice(0, 4).forEach(w => q.push({t:"word", w:w.sp}));
  if (knownWords(i).length >= 3 && short.length) shuffle(short).slice(0, 2).forEach(w => q.push({t:"pick", w:w.sp}));
  if (i > 0) q.push(...weightedOld(reviewItems(i), 3));
  return spread(q);
}

/* ================= session ================= */
function startSession(i){
  ctx(); chime();
  if (S.ql !== i || !S.q){ S.q = buildQueue(i); S.qi = 0; S.ql = i; S.tally = {ok:0, n:0}; save(); }
  sessionStart = Date.now();
  next(true);
}
const sessionOver = () => S.settings.sessionMin > 0 && Date.now() - sessionStart > S.settings.sessionMin * 60000;
function next(first){
  if (!S.q){ showMap(); return; }
  if (!first && sessionOver()){ endSession(); return; }
  if (S.qi >= S.q.length){ lessonDone(); return; }
  const a = S.q[S.qi];
  ACT[a.t](a);
}
function finishAct(){ if (!S.q) return; S.qi++; save(); next(false); }
function score(ok, key){
  S.tally.n++; if (ok) S.tally.ok++;
  if (key){ S.miss[key] = ok ? Math.max(0, (S.miss[key] || 0) - 1) : (S.miss[key] || 0) + 1; }
}
function shell(stage, opts={}){
  const L = LESSONS[S.ql], frac = S.q.length ? S.qi / S.q.length : 0;
  const rider = el("div", {class:"rider", style:`left:${frac*100}%`}, img(MASCOT));
  const top = el("div", {class:"top"}, rbtn("🏠", "Carte", showMap),
    el("div", {class:"track"}, el("div", {class:"fill", style:`width:${frac*100}%`}), rider),
    el("div", {class:"starcount"}, "⭐", String(S.tally.ok)));
  app.replaceChildren(scene(L.world), top, stage, opts.noMascot ? null : mascotEl());
  requestAnimationFrame(() => { if (!S.q) return; const f = (S.qi + .5) / S.q.length; top.querySelector(".fill").style.width = f * 100 + "%"; rider.style.left = f * 100 + "%"; });
}
const firstTime = t => !S.q.slice(0, S.qi).some(a => a.t === t);

/* ================= activities ================= */
const ACT = {};

ACT.story = async ({g}) => {
  const e = newScreen("game");
  const st = STORY[g] || [null, null, null];
  const [pic, cap, gw] = st;
  const letter = el("button", {class:"bigletter", "aria-label":"lettre " + g}, gEl(g));
  const dots = el("div", {class:"tapdots"}, [0,1,2].map(() => el("span")));
  const hand = el("div", {class:"taphand", "aria-hidden":"true", hidden:true}, "👆");
  const echo = el("div", {class:"echo"}, [0,1,2].map(() => el("span", {}, gEl(g))));
  const frame = el("div", {class:"frame"}, pic ? img(pic) : null, echo);
  const card = el("div", {class:"story"}, frame, el("div", {class:"right-col"}, el("p", {class:"caption"}, cap || ""), el("div", {class:"tapwrap"}, letter, hand), dots));
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Un nouveau son ! Touche la lettre 3 fois."), card));
  let taps = 0, sounding = false, intro = true;
  const ready = () => { letter.classList.add("next"); hand.hidden = false; };
  const sound = async () => { sounding = true; letter.classList.add("sounding"); echo.classList.add("go"); await play("snd_" + g, {rate: rate()}); letter.classList.remove("sounding"); echo.classList.remove("go"); sounding = false; };
  letter.addEventListener("click", async () => {
    if (sounding) return;
    if (intro){ intro = false; stopAll(); }   // a tap during the intro counts: never ignore her
    taps++; dots.children[taps - 1].classList.add("on"); letter.classList.remove("next"); hand.hidden = true; pop();
    await sound(); if (!alive(e)) return;
    if (taps >= 3){ mascot("jump"); chime(); score(true); await praise(); if (alive(e)) finishAct(); }
    else ready();
  });
  await wait(300); if (!alive(e) || !intro) return;
  if (g.length > 1 && !isPair(g) && g !== "é" && g !== "è"){ await play("n_team"); if (!alive(e) || !intro) return; await wait(150); }
  if (cap) await play("st_" + g); else if (gw) await play("gw_" + gw);
  if (!alive(e) || !intro) return; await wait(150);
  await sound(); if (!alive(e) || !intro) return;
  await wait(200); await play("n_tap3"); if (!alive(e) || !intro) return;
  intro = false; ready();
};

ACT.catch = async ({g}) => {
  const e = newScreen("game");
  const targets = shuffle(CATCH[g]).slice(0, 2);
  const others = shuffle(Object.entries(CATCH).filter(([k]) => k !== g && !(CATCH[g] || []).some(p => (CATCH[k] || []).includes(p))).flatMap(([, v]) => v).filter(p => !targets.includes(p) && !CATCH[g].includes(p))).slice(0, 2);
  const items = shuffle([...targets, ...others]);
  const box = el("div", {class:"bubbles"});
  let found = 0, misses = 0, busy = true;
  const spots = [[8,8],[56,4],[22,52],[66,48]];
  items.forEach((p, k) => {
    const b = el("button", {class:"bubble", style:`left:${spots[k][0]}%;top:${spots[k][1]}%;animation-delay:-${k*0.8}s`, "aria-label":"image"}, img(p));
    b.addEventListener("click", async () => {
      if (busy || b.classList.contains("got")) return;
      busy = true; stopAll();
      await play("gw_" + p); if (!alive(e)) return;
      if (targets.includes(p)){
        b.classList.add("got"); pop(); found++;
        await play("snd_" + g); if (!alive(e)) return;
        b.classList.add("pop");
        if (found >= targets.length){ score(misses === 0, "c:" + g); mascot("jump"); chime(); await praise(); if (alive(e)) finishAct(); return; }
      } else { misses++; boop(); b.classList.remove("wrong"); void b.offsetWidth; b.classList.add("wrong"); mascot("tilt"); }
      busy = false;
    });
    box.append(b);
  });
  const again = el("button", {class:"speak", "aria-label":"Réécouter", onclick:() => { if (!busy) play("snd_" + g); }}, gEl(g));
  again.style.fontSize = "40px";
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Attrape les images qui débutent par…"), again, box));
  await wait(300); if (!alive(e)) return;
  await play("n_catch"); if (!alive(e)) return;
  await play("snd_" + g, {rate: rate()}); if (alive(e)) busy = false;
};

function choiceGame({prompt, narr, target, options, label, sound, key, picTiles, after, onFail}){
  const e = newScreen("game");
  let misses = 0, locked = true;
  const say = () => { stopAll(); return play(sound); };
  const tiles = options.map(o => {
    const b = el("button", {class:"tile" + (picTiles ? " pic" : ""), "aria-label":"choix"}, label(o));
    b.addEventListener("click", async () => {
      if (locked) return;
      if (o === target){
        locked = true; b.classList.add("right"); chime(); mascot("jump"); score(misses === 0, key);
        if (after) await after(); else await praise();
        await wait(300); if (alive(e)) finishAct();
      } else {
        misses++; boop(); mascot("tilt"); b.classList.remove("wrong"); void b.offsetWidth; b.classList.add("wrong");
        if (misses >= 2){
          locked = true; tiles[options.indexOf(target)].classList.add("hint");
          await play("n_voila"); if (!alive(e)) return; if (sound) await say(); else if (onFail) await onFail(); await wait(900);
          if (alive(e)){ score(false, key); finishAct(); }
        } else { locked = true; await play("n_encore"); if (!alive(e)) return; if (sound) await say(); locked = false; }
      }
    });
    return b;
  });
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, prompt),
    sound ? el("button", {class:"speak", "aria-label":"Réécouter", onclick:() => { if (!locked) say(); }}, "🔊") : null,
    el("div", {class:"choices"}, tiles)));
  (async () => { await wait(300); if (narr){ await play(narr); if (!alive(e)) return; await wait(150); } if (sound) await say(); if (alive(e)) locked = false; })();
}

ACT.find = ({g}) => {
  const known = [...new Set(knownG(S.ql))];
  const others = shuffle(known.filter(x => x !== g && !(isVowelG(x) && VSOUND[x] === VSOUND[g])));
  const options = shuffle([g, ...others.slice(0, Math.min(2, others.length))]);
  if (options.length < 2){ finishAct(); return; }
  choiceGame({prompt:"Écoute… quelle lettre ?", narr: firstTime("find") ? "n_find" : null, target:g, options, label:gEl, sound:"snd_" + g, key:"g:" + g});
};

ACT.findsyl = ({sp}) => {
  const L = LESSONS[S.ql];
  const pool = [...new Set([...L.practice, ...LESSONS.slice(0, S.ql).flatMap(x => x.practice || [])])].filter(x => x !== sp && sylAudio(x) !== sylAudio(sp));
  const near = pool.filter(x => L.practice.includes(x));
  const opts = shuffle([sp, ...shuffle(near).slice(0, 1), ...shuffle(pool.filter(x => !near.includes(x))).slice(0, 1)]);
  while (opts.length < 3 && pool.length > opts.length - 1){ const c = pick(pool); if (!opts.includes(c)) opts.push(c); }
  choiceGame({prompt:"Écoute… quelle syllabe ?", narr: firstTime("findsyl") ? "n_findsyl" : null, target:sp, options:shuffle(opts), label:spellEl, sound:"syl_" + sylAudio(sp), key:"s:" + sp});
};

ACT.pick = ({w}) => {
  const W = ALLWORDS[w];
  const others = shuffle(knownWords(S.ql).filter(x => x.pic !== W.pic)).slice(0, 2);
  if (others.length < 2){ finishAct(); return; }
  const opts = shuffle([W, ...others]);
  choiceGame({prompt:"Lis le mot… quelle image ?", narr: firstTime("pick") ? "n_read" : null, target:W, options:opts,
    label: o => img(o.pic), picTiles:true, key:"w:" + w,
    after: async () => { addZoo(W.pic); await play("gw_" + W.pic); await praise(); },
    onFail: () => play("gw_" + W.pic)});
  // show the word above the pictures
  const stage = app.querySelector(".stage"); if (stage) stage.insertBefore(wordLine(W), stage.querySelector(".choices"));
};

ACT.sleep = async () => {
  const e = newScreen("game");
  const W = word("ra[t]", "rat");
  const line = wordLine(W);
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Chut… cette lettre dort !"), line));
  await wait(400); if (!alive(e)) return;
  await play("n_sleep"); if (!alive(e)) return;
  const z = line.querySelector(".g.s"); if (z) z.classList.add("sounding");
  await wait(1200); if (z) z.classList.remove("sounding");
  score(true); if (alive(e)) finishAct();
};

ACT.bossintro = async () => {
  const e = newScreen("game");
  const L = LESSONS[S.ql];
  const card = el("div", {class:"flip"}, el("div", {class:"inner"}, el("div", {class:"face q"}, "?"), el("div", {class:"face pic"}, img(L.bossWord.pic))));
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Le gros défi !"), card, el("p", {class:"prompt"}, "Qui se cache sous la carte ?")));
  await wait(300); if (!alive(e)) return;
  await play("n_boss"); if (!alive(e)) return;
  await play("n_rev"); if (alive(e)) finishAct();
};

/* ---------- toboggan ---------- */
function glisse({units, stretchKey, prompt, narr, onDone, voice}){
  const e = newScreen("game");
  const letters = units;
  const W = 760, H = 480;
  const root = svg("svg", {viewBox:`0 0 ${W} ${H}`, class:"tobog", role:"img", "aria-label":"toboggan"});
  const D = "M90 150 C230 140 250 260 370 310 S560 390 670 440";
  root.append(svg("path", {d:"M78 150 L52 470 M118 150 L92 470 M55 420 L95 420 M60 360 L100 360 M65 300 L106 300 M70 240 L111 240 M75 190 L116 190", class:"ladder"}));
  const bed = svg("path", {d:D, class:"slidebed"}), top = svg("path", {d:D, class:"slidetop"}), done = svg("path", {d:D, class:"slidedone"}), gloss = svg("path", {d:D, class:"slidegloss"});
  const water = svg("ellipse", {cx:"675", cy:"453", rx:"70", ry:"16", class:"pool"});
  root.append(bed, top, gloss, done, water);
  const len = top.getTotalLength();
  done.setAttribute("stroke-dasharray", `0 ${len}`);
  const n = letters.length, a0 = .1, a1 = .86;
  const lt = letters.map((_, i) => n === 1 ? .5 : a0 + (a1 - a0) * i / (n - 1));
  const texts = letters.map((u, i) => {
    const p = top.getPointAtLength(lt[i] * len);
    const t = svg("text", {x:p.x, y:p.y - 62, class:"sl " + kindOf(u) + (u.team && !u.silent ? " t" : "") + altCls(u.si), "text-anchor":"middle"});
    t.textContent = u.t; root.append(t); return t;
  });
  const dragon = svg("image", {href: picURL(MASCOT), width:"84", height:"84"}); root.append(dragon);
  const hand = el("div", {class:"hand2", "aria-hidden":"true"}, "👆");
  const box = el("div", {class:"tobwrap"}, root, hand);
  const spoken = letters.map((u, i) => u.silent ? -1 : i).filter(i => i >= 0);
  const t0 = lt[0] - .06, tSound = lt[spoken[spoken.length - 1]] + .05, tBottom = .98;
  let t = t0, dragging = false, finished = false, ready = false, buf = null, src = null, heardTo = 0, lastMove = 0, raf = 0, voiceMode = false;
  const reveal = el("div", {class:"revealbox"});
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, prompt), box, reveal), {noMascot:true});
  buffer(stretchKey).then(b => buf = b);
  function place(){
    const p = top.getPointAtLength(t * len);
    dragon.setAttribute("x", p.x - 42); dragon.setAttribute("y", p.y - 66);
    done.setAttribute("stroke-dasharray", `${t * len} ${len}`);
    texts.forEach((tx, i) => tx.classList.toggle("lit", Math.abs(t - lt[i]) < .05));
    const r = root.getBoundingClientRect(), s = r.width / W;
    hand.style.left = (p.x * s - 10) + "px"; hand.style.top = (p.y * s + 20) + "px";
  }
  place();
  const frac = () => Math.max(0, Math.min(1, (t - t0) / (tSound - t0)));
  function nearestT(cx, cy){
    const r = root.getBoundingClientRect(), s = W / r.width;
    const x = (cx - r.left) * s, y = (cy - r.top) * s;
    let best = t, bd = 1e9;
    for (let k = 0; k <= 120; k++){ const tt = k / 120, p = top.getPointAtLength(tt * len), d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd){ bd = d; best = tt; } }
    return {t:best, dist:Math.sqrt(bd)};
  }
  function stopSrc(){ if (src){ heardTo = src.pos(); src.stop(); src = null; } }
  function loop(){
    raf = requestAnimationFrame(loop);
    if (!buf || finished || voiceMode) return;
    const target = frac() * buf.duration, moving = performance.now() - lastMove < 180;
    if (src){
      if (src.stopped){ heardTo = Math.min(buf.duration, src.pos()); src = null; }
      else if (src.pos() > target + .06 || !moving) stopSrc();
    } else if (dragging && moving && target > heardTo + .03 && heardTo < buf.duration - .02){
      src = startBuf(buf, {offset:heardTo, rate:rate()});
    }
  }
  raf = requestAnimationFrame(loop);
  function resetTop(){ heardTo = 0; t = t0; place(); hand.hidden = false; }
  root.addEventListener("pointerdown", ev => {
    if (finished || !ready || voiceMode) return;
    const q = nearestT(ev.clientX, ev.clientY);
    if (q.dist > 100 || Math.abs(q.t - t) > .14) return;
    dragging = true; hand.hidden = true; lastMove = performance.now();
    try { root.setPointerCapture(ev.pointerId); } catch(_){}
  });
  root.addEventListener("pointermove", ev => {
    if (!dragging || finished) return;
    const q = nearestT(ev.clientX, ev.clientY);
    if (q.t <= t || q.t - t > .15) return;
    t = q.t; lastMove = performance.now(); place();
    if (t >= tBottom - .02) finish();
  });
  const release = async () => {
    if (!dragging) return; dragging = false;
    if (finished) return;
    stopSrc(); ready = false; mascot("tilt");
    await play("n_lift"); if (!alive(e)) return;
    resetTop(); ready = true;
  };
  root.addEventListener("pointerup", release); root.addEventListener("pointercancel", release);
  async function finish(){
    finished = true; dragging = false; t = Math.max(t, tBottom); place();
    if (src && !src.stopped){ await new Promise(r => { const iv = setInterval(() => { if (!src || src.stopped){ clearInterval(iv); r(); } }, 50); }); }
    else if (!voiceMode && buf && heardTo < buf.duration - .05){ await play(stretchKey, {offset:heardTo, rate:rate()}); }
    cancelAnimationFrame(raf); texts.forEach(tx => tx.classList.remove("lit"));
    if (!alive(e)) return;
    water.classList.add("splash"); pop();
    await wait(200);
    await onDone(reveal, e);
  }
  async function startVoice(){
    const mic = await getMic(); if (!mic || !alive(e)) return false;
    voiceMode = true; hand.hidden = true; resetTop();
    const data = new Float32Array(mic.an.fftSize);
    const level = () => { mic.an.getFloatTimeDomainData(data); let s = 0; for (const v of data) s += v * v; return Math.sqrt(s / data.length); };
    let quiet = 0; for (let k = 0; k < 10; k++){ quiet = Math.max(quiet, level()); await wait(40); }
    const thr = Math.max(.02, quiet * 3), total = 2600 / rate();
    let started = false, silentSince = 0, last = performance.now();
    (function tick(){
      if (!alive(e) || finished) return;
      const now = performance.now(), dt = now - last; last = now;
      if (level() > thr){ started = true; silentSince = 0; t = Math.min(tBottom, t + (tBottom - t0) * dt / total); place(); }
      else if (started){ if (!silentSince) silentSince = now; if (now - silentSince > 450){ started = false; silentSince = 0; play("n_voice_stop"); resetTop(); hand.hidden = true; } }
      if (t >= tBottom - .01){ finish(); return; }
      requestAnimationFrame(tick);
    })();
    return true;
  }
  (async () => {
    await wait(300);
    if (voice && S.settings.mic){
      if (firstTime("slide")){ await play("n_voice"); if (!alive(e)) return; }
      await play(stretchKey, {rate:rate()}); if (!alive(e)) return;
      if (await startVoice()) return;
    }
    if (narr) await play(narr);
    if (alive(e)) ready = true;
  })();
}
let MIC = null;
async function getMic(){
  if (MIC) return MIC;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true, noiseSuppression:false, autoGainControl:false}});
    const c = ctx(), an = c.createAnalyser(); an.fftSize = 1024;
    c.createMediaStreamSource(stream).connect(an);
    MIC = {stream, an}; return MIC;
  } catch(e){ return null; }
}
ACT.slide = ({sp}) => {
  const k = sylAudio(sp);
  glisse({units: parse(sp)[0], stretchKey:"str_" + k, voice:true,
    prompt: S.settings.mic ? "Fais glisser Pistache avec ta voix !" : "Glisse Pistache jusqu'en bas, sans lever le doigt.",
    narr: firstTime("slide") ? "n_slide" : null,
    onDone: async (reveal, e) => {
      reveal.replaceChildren(el("div", {class:"fireworks"}, [0,1,2].map(i => el("span", {class:"fw f" + i}, spellEl(sp)))));
      fireworks();
      for (let i = 0; i < 2; i++){ await play("syl_" + k); if (!alive(e)) return; await wait(150); }
      chime(); score(true, "s:" + sp); await praise(); await wait(300); if (alive(e)) finishAct();
    }});
};
function wordSlide(w, boss){
  const W = ALLWORDS[w];
  glisse({units: W.syls.flatMap((s, si) => s.map(u => Object.assign({}, u, {si: W.syls.length > 1 ? si : null}))), stretchKey:"ws_" + W.sp,
    prompt: boss ? "Lis le mot, et découvre qui se cache !" : "Glisse Pistache… quel est ce mot ?",
    narr: !boss && firstTime("word") ? "n_word" : null,
    onDone: async (reveal, e) => {
      const card = el("div", {class:"flip"}, el("div", {class:"inner"}, el("div", {class:"face q"}, "?"), el("div", {class:"face pic"}, img(W.pic))));
      reveal.replaceChildren(card); await wait(60); card.classList.add("open"); chime();
      await wait(500); await play("gw_" + W.pic); if (!alive(e)) return;
      addZoo(W.pic); score(true, "w:" + w);
      if (boss){ bossReveal(W); return; }
      await praise(); await wait(400); if (alive(e)) finishAct();
    }});
}
ACT.word = ({w}) => shortOK(ALLWORDS[w]) ? wordSlide(w, false) : sylBySyl(w, false);
ACT.boss = ({w}) => shortOK(ALLWORDS[w]) ? wordSlide(w, true) : sylBySyl(w, true);
async function bossReveal(W){
  const e = newScreen("reward");
  confetti(); fireworks();
  const ov = el("div", {class:"overlay"}, el("div", {class:"burst"}),
    el("div", {class:"sticker"}, img(W.pic)), el("h2", {}, el("span", {class:"L"}, W.plain), " !"),
    el("p", {class:"sub"}, "Il va habiter chez toi !"));
  document.body.append(ov);
  await play("gw_" + W.pic); if (!alive(e)) return;
  await play("n_bossdone"); await wait(800);
  if (alive(e)){ ov.remove(); finishAct(); }
}

/* ================= rewards ================= */
function addZoo(p){ if (!S.zoo.includes(p)){ S.zoo.push(p); save(); } }
function confetti(){
  const c = el("canvas", {class:"confetti"}); document.body.append(c);
  const g = c.getContext("2d"); const W = c.width = innerWidth, H = c.height = innerHeight;
  const cols = ["#e5484d","#2f6fe4","#ffc23d","#17a35a","#8f6bff","#ff7eb6"];
  const bits = Array.from({length:120}, () => ({x:Math.random()*W, y:-20-Math.random()*H*.6, vy:2+Math.random()*3, vx:-1+Math.random()*2, r:Math.random()*6.28, c:pick(cols), s:6+Math.random()*6}));
  let f = 0;
  (function tick(){
    g.clearRect(0, 0, W, H);
    bits.forEach(b => { b.x += b.vx + Math.sin((f + b.r * 20) / 20); b.y += b.vy; b.r += .1; g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.fillStyle = b.c; g.fillRect(-b.s/2, -b.s/3, b.s, b.s*.6); g.restore(); });
    if (++f < 200) requestAnimationFrame(tick); else c.remove();
  })();
}
function fireworks(){
  const c = el("canvas", {class:"confetti"}); document.body.append(c);
  const g = c.getContext("2d"); const W = c.width = innerWidth, H = c.height = innerHeight;
  const cols = ["#ffc23d","#e5484d","#2f6fe4","#17a35a","#8f6bff","#ff7eb6"], sp = [];
  for (let b = 0; b < 3; b++){ const cx = W * (.25 + .25 * b), cy = H * (.28 + .1 * (b % 2)), col = cols[b * 2 % cols.length];
    for (let i = 0; i < 40; i++){ const a = Math.PI * 2 * i / 40, v = 2 + Math.random() * 3; sp.push({x:cx, y:cy, vx:Math.cos(a)*v, vy:Math.sin(a)*v, c: Math.random() < .5 ? col : pick(cols), d:b * 12}); } }
  let f = 0;
  (function tick(){
    g.clearRect(0, 0, W, H);
    sp.forEach(s => { if (f < s.d) return; s.x += s.vx; s.y += s.vy; s.vy += .05; g.globalAlpha = Math.max(0, 1 - (f - s.d) / 70); g.fillStyle = s.c; g.beginPath(); g.arc(s.x, s.y, 3.5, 0, 7); g.fill(); });
    if (++f < 100) requestAnimationFrame(tick); else c.remove();
  })();
}
ACT.sentence = async ({n}) => {
  const e = newScreen("game");
  const Sx = SENT[n]; if (!Sx){ finishAct(); return; }
  let next = 0, busy = true;
  const finger = el("div", {class:"sfinger", "aria-hidden":"true"}, "👆");
  let sc = 0;
  const words = Sx.words.map((sp, i) => {
    const syls = parse(sp), base = sc; sc += syls.length;
    const b = el("button", {class:"sword", "aria-label": plainWord(sp)},
      syls.map((s, si) => el("span", {class:"ssyl"}, s.map(u => unitSpan(u, base + si)))));
    b.addEventListener("click", async () => {
      if (busy) return;
      if (i !== next){ stopAll(); play("sw_" + n + "_" + i); return; }
      busy = true; b.classList.add("lit"); finger.remove();
      await wait(900); if (!alive(e)) return;
      await play("sw_" + n + "_" + i); if (!alive(e)) return;
      b.classList.add("read"); next++;
      if (next < words.length){ words[next].append(finger); busy = false; return; }
      await wait(300); await play("sen_" + n); if (!alive(e)) return;
      card.classList.add("open"); chime(); mascot("jump");
      await wait(900); if (!alive(e)) return;
      await play("n_funny"); if (!alive(e)) return;
      score(true); await wait(600); if (alive(e)) finishAct();
    });
    return b;
  });
  const [p0, p1, ...rest] = Sx.pics;
  const scene2 = el("div", {class:"funny" + (Sx.on ? " on" : "")},
    el("div", {class:"grp"}, p1 ? el("div", {class:"base"}, img(p1)) : null, el("div", {class:"rider2"}, img(p0))), rest.map(k => el("div", {class:"side"}, img(k))));
  const card = el("div", {class:"flip wide"}, el("div", {class:"inner"}, el("div", {class:"face q"}, "?"), el("div", {class:"face pic"}, scene2)));
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Une phrase rigolote ! Lis chaque mot."), el("div", {class:"sentence"}, words, el("span", {class:"g p"}, "!")), card));
  words[0].append(finger);
  await wait(300); if (!alive(e)) return;
  await play("n_sentence"); if (!alive(e)) return;
  busy = false;
};
/* Balloons: pop every balloon that says the syllable */
ACT.balloons = async ({sp}) => {
  const e = newScreen("game");
  const others = shuffle(knownSyl(S.ql).filter(x => sylAudio(x) !== sylAudio(sp)));
  if (!others.length){ finishAct(); return; }
  const items = shuffle([sp, sp, sp, others[0], others[1 % others.length], others[2 % others.length]]);
  const cols = ["#ff7eb6", "#ffc23d", "#5ec8ff", "#8f6bff", "#2fbf71", "#ff8a5c"];
  let left = 3, misses = 0, busy = true;
  const say = () => { stopAll(); return play("syl_" + sylAudio(sp)); };
  const sky = el("div", {class:"balloonsky"});
  items.forEach((x, k) => {
    const b = el("button", {class:"balloon", style:`--c:${cols[k]};left:${2 + k * 16.3}%;animation-delay:-${(k * 1.3) % 4}s`, "aria-label":"ballon"},
      el("span", {class:"bl"}, spellEl(x)), el("i", {class:"str"}));
    b.addEventListener("click", async () => {
      if (busy || b.classList.contains("popped")) return;
      if (sylAudio(x) === sylAudio(sp)){
        b.classList.add("popped"); pop(); left--; busy = true;
        await play("syl_" + sylAudio(sp)); if (!alive(e)) return;
        if (!left){ score(misses === 0, "s:" + sp); mascot("jump"); chime(); await praise(); if (alive(e)) finishAct(); return; }
        busy = false;
      } else {
        misses++; boop(); mascot("tilt"); b.classList.remove("wrong"); void b.offsetWidth; b.classList.add("wrong");
        busy = true; await play("syl_" + sylAudio(x)); if (!alive(e)) return; await wait(250); await say(); if (alive(e)) busy = false;
      }
    });
    sky.append(b);
  });
  const again = el("button", {class:"speak", "aria-label":"Réécouter", onclick:() => { if (!busy) say(); }}, "🔊");
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Éclate tous les ballons qui disent…"), again, sky, el("div", {class:"flyby"}, pupEl("pilote"))));
  await wait(300); if (!alive(e)) return;
  await play("n_balloons"); if (!alive(e)) return;
  await say(); if (alive(e)) busy = false;
};

/* crunchy chewing noise */
function crunch(times = 3){
  const c = ctx();
  for (let i = 0; i < times; i++){
    const len = .09, buf = c.createBuffer(1, Math.floor(c.sampleRate * len), c.sampleRate), d = buf.getChannelData(0);
    for (let j = 0; j < d.length; j++) d[j] = (Math.random() * 2 - 1) * Math.pow(1 - j / d.length, 2);
    const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    f.type = "bandpass"; f.frequency.value = 1800 + Math.random() * 1200; g.gain.value = .5;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(c.destination);
    src.start(c.currentTime + i * .22);
  }
}
function crumbs(x, y){
  const box = el("div", {class:"crumbs", style:`left:${x}px;top:${y}px`});
  for (let i = 0; i < 14; i++){
    const a = Math.random() * 6.28, r = 50 + Math.random() * 90;
    box.append(el("i", {style:`--x:${Math.cos(a) * r}px;--y:${Math.sin(a) * r * .7 + 40}px;animation-delay:${Math.random() * .15}s`}));
  }
  ["💛", "⭐", "💛"].forEach((h, i) => box.append(el("b", {style:`--x:${(i - 1) * 60}px;animation-delay:${.2 + i * .12}s`}, h)));
  document.body.append(box); setTimeout(() => box.remove(), 1600);
}
const YUM = ["n_yum1", "n_yum2", "n_yum3", "gw_yum"];

/* Feed Pistache: a very hungry dragon. Drag (or tap) the syllable cookie he asks for, 3 rounds */
ACT.feed = async ({sp}) => {
  const e = newScreen("game");
  const pool = knownSyl(S.ql);
  if (pool.length < 2){ finishAct(); return; }
  const targets = [sp, ...shuffle(pool.filter(x => x !== sp)).slice(0, 1), sp];
  let round = 0, misses = 0, busy = true, target = null;
  const tummy = el("div", {class:"tummy"}, [0, 1, 2].map(() => el("span")));
  const mouth = el("div", {class:"bigdragon hungry"}, img(MASCOT), el("div", {class:"chomp"}), el("div", {class:"bib"}, "🍪"));
  const plate = el("div", {class:"plate"});
  const say = () => { stopAll(); return play("syl_" + sylAudio(target)); };
  const mouthPt = () => { const m = mouth.getBoundingClientRect(); return [m.left + m.width * .26, m.top + m.height * .36]; };
  async function eat(c, x){
    busy = true; mouth.classList.remove("lean");
    if (sylAudio(x) === sylAudio(target)){
      const [mx, my] = mouthPt(), r = c.getBoundingClientRect();
      mouth.classList.add("open");
      c.style.transition = "transform .45s cubic-bezier(.5,-.3,.7,1), opacity .45s";
      c.style.transform = `translate(${mx - r.left - r.width / 2}px,${my - r.top - r.height / 2}px) scale(.15) rotate(220deg)`;
      c.classList.add("eaten");
      await wait(420); if (!alive(e)) return;
      mouth.classList.remove("open", "hungry", "chew"); void mouth.offsetWidth; mouth.classList.add("chew");
      crunch(3); crumbs(mx, my);
      tummy.children[round].classList.add("full");
      await wait(700); if (!alive(e)) return;
      await play("syl_" + sylAudio(x)); if (!alive(e)) return;
      round++;
      await play(round >= targets.length ? "n_yumdone" : pick(YUM)); if (!alive(e)) return;
      if (round >= targets.length){ score(misses === 0, "s:" + sp); mouth.classList.add("happy"); chime(); await praise(); if (alive(e)) finishAct(); return; }
      mouth.classList.remove("chew"); mouth.classList.add("hungry");
      await wait(200); if (alive(e)) setRound();
    } else {
      misses++; c.style.transform = ""; c.classList.remove("wrong"); void c.offsetWidth; c.classList.add("wrong");
      mouth.classList.remove("hungry", "yuck"); void mouth.offsetWidth; mouth.classList.add("yuck"); boop();
      await play("n_beurk"); if (!alive(e)) return;
      await play("syl_" + sylAudio(x)); if (!alive(e)) return; await wait(250);
      mouth.classList.remove("yuck"); mouth.classList.add("hungry");
      await say(); if (alive(e)) busy = false;
    }
  }
  function cookie(x){
    const c = el("button", {class:"cookie", "aria-label":"biscuit"}, spellEl(x));
    let sx = 0, sy = 0, moved = false, down = false;
    c.addEventListener("pointerdown", ev => { if (busy) return; down = true; moved = false; sx = ev.clientX; sy = ev.clientY; try { c.setPointerCapture(ev.pointerId); } catch(_){} c.classList.add("drag"); });
    c.addEventListener("pointermove", ev => {
      if (!down) return; const dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.hypot(dx, dy) > 8) moved = true;
      c.style.transform = `translate(${dx}px,${dy}px) scale(1.1)`;
      const [mx, my] = mouthPt(), r = c.getBoundingClientRect();
      mouth.classList.toggle("lean", Math.hypot(r.left + r.width / 2 - mx, r.top + r.height / 2 - my) < 260);
    });
    c.addEventListener("pointerup", () => {
      if (!down) return; down = false; c.classList.remove("drag");
      const m = mouth.getBoundingClientRect(), r = c.getBoundingClientRect();
      const near = Math.hypot((r.left + r.width / 2) - (m.left + m.width / 2), (r.top + r.height / 2) - (m.top + m.height * .45)) < m.width * .7;
      if (!moved || near) eat(c, x); else { c.style.transform = ""; mouth.classList.remove("lean"); }
    });
    c.addEventListener("pointercancel", () => { down = false; c.style.transform = ""; c.classList.remove("drag"); mouth.classList.remove("lean"); });
    return c;
  }
  async function setRound(){
    target = targets[round];
    const opts = shuffle([target, ...shuffle(pool.filter(x => sylAudio(x) !== sylAudio(target))).slice(0, 2)]);
    plate.replaceChildren(...opts.map(cookie));
    busy = true; await wait(200); await say(); if (alive(e)) busy = false;
  }
  const again = el("button", {class:"speak", "aria-label":"Réécouter", onclick:() => { if (!busy) say(); }}, "🔊");
  shell(el("div", {class:"stage feedstage"}, el("p", {class:"prompt"}, "Pistache a très faim ! Donne-lui…"), again,
    el("div", {class:"feedrow"}, mouth, tummy), plate), {noMascot:true});
  await wait(300); if (!alive(e)) return;
  await play("n_feed"); if (!alive(e)) return;
  setRound();
};

/* Sound train (harder): hear a syllable, then BUILD it: hook the right consonant wagon and the right vowel wagon */
ACT.train = async ({sp}) => {
  const e = newScreen("game");
  const units = parse(sp)[0].filter(u => !u.silent);
  const vi = units.findIndex(u => kindOf(u) === "v");
  if (vi <= 0){ finishAct(); return; }
  const cons = units.slice(0, vi).map(u => u.t).join(""), vow = units[vi].t;
  const syl = knownSyl(S.ql);
  const parts = x => { const u = parse(x)[0].filter(y => !y.silent), i = u.findIndex(y => kindOf(y) === "v"); return i > 0 ? [u.slice(0, i).map(y => y.t).join(""), u[i].t] : null; };
  const allC = [...new Set(syl.map(parts).filter(Boolean).map(p => p[0]))], allV = [...new Set(syl.map(parts).filter(Boolean).map(p => p[1]))];
  const cOpts = shuffle([cons, ...shuffle(allC.filter(c => c !== cons)).slice(0, 2)]);
  const vOpts = shuffle([vow, ...shuffle(allV.filter(v => VSOUND[v] !== VSOUND[vow])).slice(0, 2)]);
  if (cOpts.length < 2 && vOpts.length < 2){ finishAct(); return; }
  let misses = 0, busy = true, gotC = false, gotV = false;
  const say = () => { stopAll(); return play("syl_" + sylAudio(sp)); };
  const slotC = el("div", {class:"wagon slot c"}, "?"), slotV = el("div", {class:"wagon slot v"}, "?");
  const train = el("div", {class:"train"}, el("div", {class:"loco"}, pupEl(pick(Object.keys(PUPS)), "driver"), el("span", {class:"smoke"})), slotC, slotV);
  const wagon = (g, isC) => {
    const b = el("button", {class:"wagon pick " + (isC ? "c" : "v"), "aria-label":"wagon " + g}, gEl(g));
    b.addEventListener("click", async () => {
      if (busy || b.classList.contains("used")) return;
      if ((isC && gotC) || (!isC && gotV)) return;
      busy = true; stopAll();
      const ok = isC ? g === cons : VSOUND[g] === VSOUND[vow];
      await play("snd_" + g, {rate: rate()}); if (!alive(e)) return;
      if (ok){
        b.classList.add("used"); pop();
        const slot = isC ? slotC : slotV; slot.replaceChildren(gEl(g)); slot.classList.remove("slot"); slot.classList.add("hooked");
        if (isC) gotC = true; else gotV = true;
        if (gotC && gotV){
          await wait(300); if (!alive(e)) return;
          train.classList.add("join"); await wait(500); if (!alive(e)) return;
          await play("str_" + sylAudio(sp), {rate: rate()}); if (!alive(e)) return;
          tone([392, 523, 659, 784], "square", .12, .25, .06); train.classList.add("go");
          await play("syl_" + sylAudio(sp)); if (!alive(e)) return;
          score(misses === 0, "s:" + sp); await praise(); await wait(500); if (alive(e)) finishAct(); return;
        }
      } else {
        misses++; boop(); b.classList.remove("wrong"); void b.offsetWidth; b.classList.add("wrong"); mascot("tilt");
        await wait(200); await say(); if (!alive(e)) return;
      }
      busy = false;
    });
    return b;
  };
  shell(el("div", {class:"stage trainstage"}, el("p", {class:"prompt"}, "Construis le train qui dit…"),
    el("button", {class:"speak", "aria-label":"Réécouter", onclick:() => { if (!busy) say(); }}, "🔊"),
    el("div", {class:"rails"}, train),
    el("div", {class:"yard"}, el("div", {class:"yrow"}, cOpts.map(g => wagon(g, true))), el("div", {class:"yrow"}, vOpts.map(g => wagon(g, false))))), {noMascot:true});
  await wait(300); if (!alive(e)) return;
  if (firstTime("train")){ await play("n_train"); if (!alive(e)) return; }
  await say(); if (alive(e)) busy = false;
};

/* Story mix: the two sound-story friends meet. Drag the consonant friend into the vowel friend: her held sound
   plays while she drags, and when they touch they say the syllable together. */
ACT.meet = async ({sp}) => {
  const e = newScreen("game");
  const units = parse(sp)[0].filter(u => !u.silent);
  const vi = units.findIndex(u => kindOf(u) === "v");
  if (vi !== 1){ finishAct(); return; }
  const c = units[0].t, v = units[1].t, vg = v;
  const card = (g, cls) => {
    const st = STORY[g] || STORY[VSOUND[g]] || [null];
    return el("div", {class:"friend " + cls}, el("div", {class:"fpic"}, st[0] ? img(st[0]) : null), el("div", {class:"flet"}, gEl(g)));
  };
  const A = card(c, "fc"), B = card(vg, "fv");
  const hand = el("div", {class:"taphand meethand", "aria-hidden":"true"}, "👆");
  const field = el("div", {class:"meetfield"}, A, el("div", {class:"heart"}, "💞"), B, hand);
  const result = el("div", {class:"meetres"});
  shell(el("div", {class:"stage meetstage"}, el("p", {class:"prompt"}, "Les deux amis se rencontrent…"), field, result));
  let down = false, sx = 0, sy = 0, done = false, busy = true, h = null;
  const hold = () => { if (h && !h.stopped) return; buffer("snd_" + c).then(b => { if (b && down && !done) h = startBuf(b, {rate: rate()}); }); };
  A.addEventListener("pointerdown", ev => { if (busy || done) return; down = true; hand.hidden = true; sx = ev.clientX; sy = ev.clientY; try { A.setPointerCapture(ev.pointerId); } catch(_){} A.classList.add("drag"); hold(); });
  A.addEventListener("pointermove", ev => {
    if (!down || done) return;
    A.style.transform = `translate(${ev.clientX - sx}px,${ev.clientY - sy}px)`; hold();
    const a = A.getBoundingClientRect(), b = B.getBoundingClientRect();
    if (a.right > b.left + b.width * .25 && a.left < b.right && a.bottom > b.top && a.top < b.bottom) meet();
  });
  const up = () => { if (!down || done) return; down = false; A.classList.remove("drag"); A.style.transform = ""; if (h) h.stop(); };
  A.addEventListener("pointerup", up); A.addEventListener("pointercancel", up);
  async function meet(){
    done = true; down = false; if (h) h.stop(); stopAll();
    A.classList.remove("drag"); A.style.transform = ""; field.classList.add("met"); pop();
    await play("str_" + sylAudio(sp), {rate: rate()}); if (!alive(e)) return;
    result.replaceChildren(el("div", {class:"fireworks"}, [0, 1, 2].map(i => el("span", {class:"fw f" + i}, spellEl(sp))))); fireworks(); chime();
    await play("n_meet"); if (!alive(e)) return;
    for (let i = 0; i < 2; i++){ await play("syl_" + sylAudio(sp)); if (!alive(e)) return; await wait(200); }
    score(true, "s:" + sp); await praise(); await wait(300); if (alive(e)) finishAct();
  }
  await wait(300); if (!alive(e)) return;
  await play("snd_" + c, {rate: rate()}); if (!alive(e)) return; await wait(200);
  await play("snd_" + vg, {rate: rate()}); if (!alive(e)) return;
  if (firstTime("meet")){ await play("n_meetgo"); if (!alive(e)) return; }
  busy = false;
};

/* Long words (4+ sounds) are read one syllable at a time until "Mots longs" is on */
const nSounds = w => w.syls.flat().filter(u => !u.silent).length;
const shortOK = w => S.settings.longWords || nSounds(w) <= 3;
function sylBySyl(w, boss){
  const W = ALLWORDS[w];
  let k = 0;
  const next = () => {
    const syl = W.syls[k], key = sylKey(syl);
    glisse({units: syl.map(u => Object.assign({}, u, {si: k})), stretchKey:"str_" + key, voice:true,
      prompt: (boss ? "Le gros mot, un morceau à la fois ! " : "Un mot en morceaux ! ") + (k + 1) + " / " + W.syls.length,
      onDone: async (reveal, e) => {
        reveal.replaceChildren(el("div", {class:"wordbits"}, W.syls.map((s, j) => el("span", {class: j <= k ? "on" : ""}, s.map(u => unitSpan(u, j))))));
        await play("syl_" + key); if (!alive(e)) return;
        k++;
        if (k < W.syls.length){ await wait(300); if (alive(e)) next(); return; }
        const card = el("div", {class:"flip"}, el("div", {class:"inner"}, el("div", {class:"face q"}, "?"), el("div", {class:"face pic"}, img(W.pic))));
        reveal.append(card); await wait(60); card.classList.add("open"); chime();
        await wait(500); await play("gw_" + W.pic); if (!alive(e)) return;
        addZoo(W.pic); score(true, "w:" + w);
        if (boss){ bossReveal(W); return; }
        await praise(); await wait(400); if (alive(e)) finishAct();
      }});
  };
  next();
}

/* never the same syllable twice in a row */
function spread(q){
  for (let k = 1; k < q.length; k++){
    if (q[k].sp && q[k - 1].sp === q[k].sp){
      const j = q.findIndex((x, m) => m > k && x.sp && x.sp !== q[k].sp && (!q[m - 1] || q[m - 1].sp !== q[k].sp) && (!q[m + 1] || q[m + 1].sp !== q[k].sp));
      if (j > 0) [q[k], q[j]] = [q[j], q[k]];
    }
  }
  return q;
}

/* Letters come to life (Miri's idea): colour the two letters of a syllable; each one wakes up (eyes, smile)
   and says its sound; when both are awake they hop together and say the syllable. */
function letterPainter(g, W, H, onDone){
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const cv = el("canvas", {class:"tracecv"});
  cv.style.width = W + "px"; cv.style.height = H + "px"; cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext("2d"); c.scale(dpr, dpr);
  const mk = () => { const x = document.createElement("canvas"); x.width = W * dpr; x.height = H * dpr; const k = x.getContext("2d"); k.scale(dpr, dpr); return [x, k]; };
  const [mask, mk2] = mk(), [paint, pk] = mk(), [tmp, tk] = mk();
  let size = H * .92;
  const font = s => `700 ${s}px Andika, sans-serif`;
  mk2.font = font(size); const tw = mk2.measureText(g).width; if (tw > W * .88) size *= W * .88 / tw;
  const glyph = (k, fill, stroke) => { k.font = font(size); k.textAlign = "center"; k.textBaseline = "middle"; if (fill){ k.fillStyle = fill; k.fillText(g, W / 2, H * .52); } if (stroke){ k.setLineDash([10, 12]); k.lineWidth = 4; k.strokeStyle = stroke; k.strokeText(g, W / 2, H * .52); } };
  glyph(mk2, "#000");
  const data = mk2.getImageData(0, 0, mask.width, mask.height).data, pts = [], step = 8;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step){ if (data[(Math.round(y * dpr) * mask.width + Math.round(x * dpr)) * 4 + 3] > 128) pts.push([x, y, false]); }
  const brush = Math.max(18, size * .08);
  const col = isVowelG(g) ? ["#e5484d", "#ff7eb6", "#ff9a3c"] : ["#2f6fe4", "#5ec8ff", "#8f6bff"];
  let hue = 0, covered = 0, done = false, down = false, last = null, h = null;
  function draw(){
    c.clearRect(0, 0, W, H); glyph(c, "#f3efff", "#b7a8e6");
    tk.clearRect(0, 0, W, H); tk.globalCompositeOperation = "source-over"; tk.drawImage(mask, 0, 0, W, H);
    tk.globalCompositeOperation = "source-in"; tk.drawImage(paint, 0, 0, W, H); tk.globalCompositeOperation = "source-over";
    c.drawImage(tmp, 0, 0, W, H);
  }
  draw();
  const pos = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) * W / r.width, (ev.clientY - r.top) * H / r.height]; };
  function dab(x, y){
    pk.fillStyle = col[Math.floor(hue) % col.length]; hue += .05;
    const n = last ? Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / (brush / 3))) : 1;
    for (let s = 1; s <= n; s++){
      const px = last ? last[0] + (x - last[0]) * s / n : x, py = last ? last[1] + (y - last[1]) * s / n : y;
      pk.beginPath(); pk.arc(px, py, brush, 0, 7); pk.fill();
      pts.forEach(p => { if (!p[2] && (p[0] - px) ** 2 + (p[1] - py) ** 2 < brush * brush){ p[2] = true; covered++; } });
    }
    last = [x, y]; draw();
    if (!done && covered >= pts.length * .75){
      done = true; down = false; if (h) h.stop();
      pk.fillStyle = col[0]; pts.forEach(p => { if (!p[2]){ pk.beginPath(); pk.arc(p[0], p[1], step, 0, 7); pk.fill(); } }); draw();
      onDone();
    }
  }
  const sing = () => { if (h && !h.stopped) return; buffer("snd_" + g).then(b => { if (b && down && !done) h = startBuf(b, {rate: rate()}); }); };
  cv.addEventListener("pointerdown", ev => { if (done || cv.dataset.locked) return; down = true; last = null; try { cv.setPointerCapture(ev.pointerId); } catch(_){} sing(); dab(...pos(ev)); });
  cv.addEventListener("pointermove", ev => { if (!down || done) return; dab(...pos(ev)); sing(); });
  const up = () => { down = false; last = null; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  return cv;
}
const FACE = `<svg viewBox="0 0 100 60" class="face"><ellipse cx="32" cy="22" rx="13" ry="16" fill="#fff" stroke="#2b2350" stroke-width="4"/><ellipse cx="68" cy="22" rx="13" ry="16" fill="#fff" stroke="#2b2350" stroke-width="4"/><circle class="pu" cx="34" cy="25" r="6" fill="#2b2350"/><circle class="pu" cx="70" cy="25" r="6" fill="#2b2350"/><path d="M34 44 Q50 58 66 44" fill="none" stroke="#2b2350" stroke-width="5" stroke-linecap="round"/></svg>`;

ACT.alive = async ({sp}) => {
  const e = newScreen("game");
  const units = parse(sp)[0].filter(u => !u.silent);
  if (units.length !== 2){ finishAct(); return; }
  try { await document.fonts.load("700 200px Andika"); } catch(_){}
  if (!alive(e)) return;
  const [g1, g2] = units.map(u => u.t);
  const W = Math.min(innerWidth * .4, 330), H = Math.min(innerHeight * .46, 330);
  let awake = 0, busy = true;
  const make = g => {
    const box = el("div", {class:"livebox"});
    const face = el("div", {class:"facewrap"}); face.innerHTML = FACE;
    const cv = letterPainter(g, W, H, async () => {
      box.classList.add("awake"); pop();
      await play("snd_" + g, {rate: rate()}); if (!alive(e)) return;
      if (++awake === 2) together();
    });
    box.append(cv, face);
    return box;
  };
  const b1 = make(g1), b2 = make(g2);
  const row = el("div", {class:"liverow"}, b1, b2);
  const res = el("div", {class:"meetres"});
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Colorie les lettres… elles vont se réveiller !"), row, res));
  async function together(){
    await wait(300); if (!alive(e)) return;
    row.classList.add("hug"); chime();
    await play("str_" + sylAudio(sp), {rate: rate()}); if (!alive(e)) return;
    res.replaceChildren(el("div", {class:"fireworks"}, [0, 1, 2].map(i => el("span", {class:"fw f" + i}, spellEl(sp))))); fireworks();
    row.classList.add("dance");
    for (let i = 0; i < 2; i++){ await play("syl_" + sylAudio(sp)); if (!alive(e)) return; await wait(200); }
    score(true, "s:" + sp); await praise(); await wait(400); if (alive(e)) finishAct();
  }
  await wait(300); if (!alive(e)) return;
  if (firstTime("alive")){ await play("n_alive"); if (!alive(e)) return; }
  busy = false;
};

/* Tracing: paint the new letter with a finger; the sound plays while she paints */
ACT.trace = async ({g}) => {
  const e = newScreen("game");
  try { await document.fonts.load("700 200px Andika"); } catch(_){}
  if (!alive(e)) return;
  const cv = el("canvas", {class:"tracecv"});
  const stars = el("div", {class:"tracestars"});
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Avec ton doigt, colorie la lettre !"), el("div", {class:"tracebox"}, cv, stars)));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.min(innerWidth * .86, 620), H = Math.min(innerHeight * .56, 440);
  cv.style.width = W + "px"; cv.style.height = H + "px"; cv.width = W * dpr; cv.height = H * dpr;
  const c = cv.getContext("2d"); c.scale(dpr, dpr);
  const mk = () => { const x = document.createElement("canvas"); x.width = W * dpr; x.height = H * dpr; const k = x.getContext("2d"); k.scale(dpr, dpr); return [x, k]; };
  const [mask, mk2] = mk(), [paint, pk] = mk(), [tmp, tk] = mk();
  let size = H * .95;
  const font = s => `700 ${s}px Andika, sans-serif`;
  mk2.font = font(size); const tw = mk2.measureText(g).width; if (tw > W * .9) size *= W * .9 / tw;
  const glyph = (k, fill, stroke) => { k.font = font(size); k.textAlign = "center"; k.textBaseline = "middle"; if (fill){ k.fillStyle = fill; k.fillText(g, W / 2, H * .52); } if (stroke){ k.setLineDash([10, 12]); k.lineWidth = 4; k.strokeStyle = stroke; k.strokeText(g, W / 2, H * .52); } };
  glyph(mk2, "#000");
  // target points inside the letter
  const data = mk2.getImageData(0, 0, mask.width, mask.height).data, pts = [], step = 9;
  for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step){ if (data[(Math.round(y * dpr) * mask.width + Math.round(x * dpr)) * 4 + 3] > 128) pts.push([x, y, false]); }
  const brush = Math.max(22, size * .075);
  const cols = ["#e5484d", "#ffc23d", "#2fbf71", "#2f6fe4", "#8f6bff", "#ff7eb6"];
  let hue = 0, covered = 0, done = false, down = false, last = null, playingH = null;
  function draw(){
    c.clearRect(0, 0, W, H);
    glyph(c, "#efe9ff", "#b7a8e6");
    tk.clearRect(0, 0, W, H); tk.globalCompositeOperation = "source-over"; tk.drawImage(mask, 0, 0, W, H);
    tk.globalCompositeOperation = "source-in"; tk.drawImage(paint, 0, 0, W, H); tk.globalCompositeOperation = "source-over";
    c.drawImage(tmp, 0, 0, W, H);
  }
  draw();
  const pos = ev => { const r = cv.getBoundingClientRect(); return [(ev.clientX - r.left) * W / r.width, (ev.clientY - r.top) * H / r.height]; };
  function dab(x, y){
    pk.fillStyle = cols[Math.floor(hue) % cols.length]; hue += .04;
    const steps = last ? Math.max(1, Math.ceil(Math.hypot(x - last[0], y - last[1]) / (brush / 3))) : 1;
    for (let s = 1; s <= steps; s++){
      const px = last ? last[0] + (x - last[0]) * s / steps : x, py = last ? last[1] + (y - last[1]) * s / steps : y;
      pk.beginPath(); pk.arc(px, py, brush, 0, 7); pk.fill();
      pts.forEach(p => { if (!p[2] && (p[0] - px) ** 2 + (p[1] - py) ** 2 < brush * brush){ p[2] = true; covered++; } });
    }
    last = [x, y]; draw();
    if (!done && covered >= pts.length * .8) finish();
  }
  function sing(){ if (playingH && !playingH.stopped) return; buffer("snd_" + g).then(b => { if (b && down && !done) playingH = startBuf(b, {rate: rate()}); }); }
  cv.addEventListener("pointerdown", ev => { if (done) return; down = true; last = null; try { cv.setPointerCapture(ev.pointerId); } catch(_){} sing(); dab(...pos(ev)); });
  cv.addEventListener("pointermove", ev => { if (!down || done) return; dab(...pos(ev)); sing(); });
  const up = () => { down = false; last = null; };
  cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  async function finish(){
    done = true; down = false;
    pk.fillStyle = "#ffc23d"; pts.forEach(p => { if (!p[2]){ pk.beginPath(); pk.arc(p[0], p[1], step, 0, 7); pk.fill(); } }); draw();
    stars.append(...Array.from({length:10}, (_, i) => el("span", {style:`left:${8 + Math.random() * 84}%;top:${10 + Math.random() * 70}%;animation-delay:${i * .07}s`}, "✨")));
    stopAll(); chime(); mascot("jump"); score(true);
    await play("snd_" + g, {rate: rate()}); if (!alive(e)) return;
    await praise(); await wait(300); if (alive(e)) finishAct();
  }
  await wait(300); if (!alive(e)) return;
  await play("n_trace"); if (!alive(e)) return;
  await play("snd_" + g, {rate: rate()});
};

/* ================= v8 art: rescue pups + colouring pictures ================= */
// Each drawing: viewBox, regions [{c: colour name, s: svg shape}], top: svg drawn above (eyes, lines).
const INK = "#2b2350";
const COLS = {bleu:"#2f6fe4", rouge:"#e5484d", jaune:"#ffc23d", marron:"#b5743a", rose:"#ff7eb6", vert:"#2fbf71", gris:"#9aa3b5", orange:"#ff9a3c", violet:"#8f6bff", beige:"#f3d9a8"};
const PUPS = {
  policier: {hat:"bleu", body:"marron", trim:"jaune"},
  pompier: {hat:"rouge", body:"gris", trim:"jaune"},
  pilote: {hat:"rose", body:"beige", trim:"bleu"},
  chantier: {hat:"jaune", body:"marron", trim:"orange"},
  marin: {hat:"orange", body:"beige", trim:"bleu"},
  nature: {hat:"vert", body:"gris", trim:"marron"},
};
function pupArt(kind){
  const P = PUPS[kind];
  const hat = kind === "chantier"
    ? [`<path d="M44 80 Q100 10 156 80 Z"/>`, `<path d="M30 84 L170 84 L166 94 L34 94 Z"/>`]
    : kind === "marin"
    ? [`<path d="M48 80 Q100 30 152 80 Z"/>`]
    : kind === "nature"
    ? [`<path d="M44 82 Q100 24 156 82 Q100 72 44 82 Z"/>`, `<path d="M150 80 Q182 76 186 90 Q160 94 150 86 Z"/>`]
    : kind === "policier"
    ? [`<path d="M44 74 Q100 18 156 74 Z"/>`, `<path d="M36 80 Q100 62 164 80 Q156 94 100 88 Q44 94 36 80 Z"/>`]
    : kind === "pompier"
    ? [`<path d="M40 80 Q100 2 160 80 Z"/>`, `<path d="M26 84 Q100 66 174 84 Q170 96 100 92 Q30 96 26 84 Z"/>`]
    : [`<path d="M42 84 Q100 14 158 84 Q100 70 42 84 Z"/>`];
  const badge = kind === "chantier" ? `<path d="M92 34 L108 34 L104 72 L96 72 Z"/>` : kind === "marin" ? `<path d="M100 40 a12 12 0 1 0 .1 0 Z M100 46 a6 6 0 1 1 -.1 0 Z"/>` : kind === "nature" ? `<path d="M100 40 Q114 50 100 66 Q86 50 100 40 Z"/>` : kind === "policier" ? `<circle cx="100" cy="52" r="11"/>` : kind === "pompier" ? `<path d="M100 30 L112 42 L108 58 L92 58 L88 42 Z"/>` : `<path d="M66 58 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M108 58 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0"/>`;
  return {vb:"0 0 200 210", regions:[
    {c:P.body, g:"b", lx:40, ly:112, s:`<ellipse cx="46" cy="96" rx="18" ry="34" transform="rotate(20 46 96)"/>`},
    {c:P.body, g:"b", lx:160, ly:112, s:`<ellipse cx="154" cy="96" rx="18" ry="34" transform="rotate(-20 154 96)"/>`},
    {c:P.trim, s:`<path d="M58 168 Q100 186 142 168 L146 182 Q100 202 54 182 Z"/>`},
    {c:P.body, g:"b", nolab:true, s:`<circle cx="100" cy="112" r="58"/>`},
    {c:"beige", s:`<ellipse cx="100" cy="138" rx="34" ry="25"/>`, fixed:true},
    ...hat.map((s, i) => ({c:P.hat, g:"h", nolab:i > 0, lx:70, ly:64, s})),
    {c:P.trim, s:badge, fixed:true},
  ], top:`<ellipse cx="100" cy="126" rx="11" ry="8" fill="${INK}"/><circle cx="78" cy="106" r="8" fill="${INK}"/><circle cx="122" cy="106" r="8" fill="${INK}"/><circle cx="81" cy="103" r="2.5" fill="#fff"/><circle cx="125" cy="103" r="2.5" fill="#fff"/><path d="M86 146 Q100 156 114 146" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round"/>`};
}
const ART = {
  elephant: {vb:"0 0 400 300", regions:[
    {c:"gris", lx:280, ly:150, s:`<ellipse cx="225" cy="165" rx="125" ry="80"/>`},
    {c:"gris", s:`<rect x="140" y="205" width="44" height="70" rx="14"/>`},
    {c:"gris", s:`<rect x="262" y="205" width="44" height="70" rx="14"/>`},
    {c:"gris", s:`<path d="M80 140 Q40 205 62 258 Q78 272 92 258 Q78 210 108 165 Z"/>`},
    {c:"gris", lx:84, ly:150, s:`<circle cx="115" cy="118" r="66"/>`},
    {c:"rose", s:`<ellipse cx="158" cy="118" rx="42" ry="56"/>`},
    {c:"rouge", s:`<path d="M175 80 Q225 40 275 80 Q225 96 175 80 Z"/>`},
  ], top:`<circle cx="92" cy="104" r="8" fill="${INK}"/><circle cx="95" cy="101" r="2.5" fill="#fff"/><path d="M350 160 Q372 176 366 196" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`},
  dragon: {vb:"0 0 400 300", regions:[
    {c:"violet", lx:262, ly:95, s:`<path d="M205 140 Q215 40 300 30 Q282 62 312 74 Q284 96 306 118 Q260 112 205 140 Z"/>`},
    {c:"vert", s:`<path d="M280 210 Q360 230 380 170 Q370 220 300 240 Z"/>`},
    {c:"vert", lx:285, ly:180, s:`<ellipse cx="230" cy="190" rx="85" ry="62"/>`},
    {c:"jaune", s:`<ellipse cx="215" cy="205" rx="48" ry="38"/>`},
    {c:"vert", s:`<circle cx="120" cy="115" r="58"/>`},
    {c:"orange", s:`<path d="M95 62 L105 30 L120 58 L135 28 L142 64 Z"/>`},
    {c:"orange", s:`<path d="M60 130 Q20 120 10 140 Q30 150 60 145 Z"/>`},
  ], top:`<circle cx="105" cy="102" r="9" fill="${INK}"/><circle cx="108" cy="99" r="3" fill="#fff"/><path d="M92 140 Q118 156 146 138" fill="none" stroke="${INK}" stroke-width="5" stroke-linecap="round"/>`},
  policier: pupArt("policier"), pompier: pupArt("pompier"), pilote: pupArt("pilote"), chantier: pupArt("chantier"), marin: pupArt("marin"), nature: pupArt("nature"),
};
function artSVG(key, colourAll){
  const A = ART[key];
  const root = svg("svg", {viewBox:A.vb, class:"art"});
  root.innerHTML = A.regions.map((r, i) => r.s.replace(/^<(\w+)/, `<$1 class="z${r.fixed || colourAll ? " on" : ""}" data-i="${i}" fill="${r.fixed || colourAll ? COLS[r.c] : "#fff"}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"`)).join("") + A.top;
  return root;
}
/* parent photos for the pups (IndexedDB, this iPad only) */
const PHOTOS = {};
async function loadPhotos(){ const all = await recAll(); Object.entries(all).forEach(([k, blob]) => { if (k.startsWith("photo_")) PHOTOS[k.slice(6)] = URL.createObjectURL(blob); }); }
function pupEl(kind, cls){
  if (PHOTOS[kind]) return el("img", {src:PHOTOS[kind], class:(cls || "") + " photo", alt:"", draggable:"false"});
  const s = artSVG(kind, true); if (cls) s.classList.add(cls); return s;
}

/* Colour by syllable: each colour is a crayon that says a syllable; paint the parts marked with it */
ACT.color = async ({art}) => {
  const e = newScreen("game");
  const A = ART[art]; if (!A){ finishAct(); return; }
  const cnames = [...new Set(A.regions.filter(r => !r.fixed).map(r => r.c))];
  const L = LESSONS[S.ql], fresh = shuffle(L.practice || []), pool = shuffle(knownSyl(S.ql).filter(x => !fresh.includes(x)));
  const syls = []; [...fresh, ...pool].forEach(x => { if (syls.length < cnames.length && !syls.some(y => sylAudio(y) === sylAudio(x))) syls.push(x); });
  if (syls.length < cnames.length){ finishAct(); return; }
  const sylOf = {}; cnames.forEach((c, i) => sylOf[c] = syls[i]);
  const pic = artSVG(art, false);
  let sel = null, left = 0, misses = 0, busy = true;
  // label every region with its syllable
  const labels = svg("g", {class:"zl"}); pic.append(labels);
  const crayons = cnames.map(c => {
    const b = el("button", {class:"crayon", style:`--c:${COLS[c]}`, "aria-label":"crayon"}, el("span", {}, spellEl(sylOf[c])));
    b.addEventListener("click", () => { if (busy) return; sel = c; crayons.forEach(x => x.classList.toggle("sel", x === b)); stopAll(); play("syl_" + sylAudio(sylOf[c])); });
    return b;
  });
  shell(el("div", {class:"stage colorstage"}, el("p", {class:"prompt"}, "Prends un crayon, et colorie les bonnes parties !"),
    el("div", {class:"colorrow"}, el("div", {class:"artbox"}, pic), el("div", {class:"crayons"}, crayons))));
  requestAnimationFrame(() => {
    const zs = [...pic.querySelectorAll(".z:not(.on)")];
    const groupOf = z => { const r = A.regions[+z.dataset.i]; return r.g ? zs.filter(y => A.regions[+y.dataset.i].g === r.g) : [z]; };
    const groups = new Set();
    zs.forEach(z => {
      const r = A.regions[+z.dataset.i], bb = z.getBBox();
      const key = r.g || "z" + z.dataset.i; if (!groups.has(key)){ groups.add(key); left++; }
      let t = null;
      if (!r.nolab){
        t = svg("text", {x: r.lx != null ? r.lx : bb.x + bb.width / 2, y: r.ly != null ? r.ly : bb.y + bb.height / 2, class:"zt", "text-anchor":"middle", "dominant-baseline":"central"});
        t.textContent = plainWord(sylOf[r.c]); labels.append(t);
      }
      z._label = t;
      z.addEventListener("click", async () => {
        if (busy || z.classList.contains("on")) return;
        const grp = groupOf(z);
        if (!sel){ stopAll(); play("syl_" + sylAudio(sylOf[r.c])); crayons.forEach(x => { x.classList.remove("wiggle"); void x.offsetWidth; x.classList.add("wiggle"); }); return; }
        if (sel === r.c){
          grp.forEach(y => { y.classList.add("on"); y.setAttribute("fill", COLS[r.c]); if (y._label) y._label.classList.add("gone"); }); pop(); left--;
          if (!left){ busy = true; score(misses === 0, "s:" + sylOf[r.c]); confetti(); chime(); mascot("jump"); pic.classList.add("done"); await praise(); await wait(900); if (alive(e)) finishAct(); }
        } else { misses++; boop(); z.classList.remove("nope"); void z.getBBox(); z.classList.add("nope"); stopAll(); await play("syl_" + sylAudio(sylOf[r.c])); }
      });
    });
  });
  await wait(300); if (!alive(e)) return;
  await play("n_color"); if (!alive(e)) return;
  busy = false;
};

/* Rescue-pup stories: Denise reads, Lia reads the missing word (2 choices), the picture follows her choice */
ACT.tale = async ({n}) => {
  const T = TALES[n]; if (!T){ finishAct(); return; }
  let page = 0;
  const showPage = async () => {
    const e = newScreen("game");
    const P = T.pages[page];
    const slot = el("div", {class:"taleslot"}, el("div", {class:"q"}, "?"));
    const scene2 = el("div", {class:"talescene"}, pupEl(P.pup || T.pup, "talepup"), slot);
    const text = el("p", {class:"taletext"}, P.text.split("___")[0], el("span", {class:"blank"}, "?"), P.text.split("___")[1] || "");
    let busy = true;
    const opts = P.opts.map((sp, k) => {
      const w = word(sp, P.pics[k]);
      const b = el("button", {class:"taleopt", "aria-label": w.plain}, spellEl(sp));
      b.addEventListener("click", async () => {
        if (busy) return; busy = true;
        opts.forEach(x => x.classList.toggle("chosen", x === b));
        text.querySelector(".blank").replaceChildren(spellEl(sp)); text.querySelector(".blank").classList.add("filled");
        slot.replaceChildren(img(w.pic)); slot.classList.add("pop"); chime();
        stopAll(); await play(`tl_${n}_${page}_${k}`); if (!alive(e)) return;
        await wait(500); if (!alive(e)) return;
        page++;
        if (page < T.pages.length) showPage();
        else { score(true); confetti(); mascot("jump"); await play("n_taledone"); if (alive(e)) finishAct(); }
      });
      return b;
    });
    shell(el("div", {class:"stage talestage"}, el("p", {class:"prompt"}, T.title), scene2, text, el("div", {class:"taleopts"}, opts)), {noMascot:true});
    if (page === 0){ await wait(300); await play("n_tale"); if (!alive(e)) return; }
    await play(`tp_${n}_${page}`); if (!alive(e)) return;
    busy = false;
  };
  showPage();
};

function lessonDone(){
  newScreen("reward");
  const i = S.ql, L = LESSONS[i];
  const ratio = S.tally.n ? S.tally.ok / S.tally.n : 1;
  const stars = ratio >= .9 ? 3 : ratio >= .75 ? 2 : 1;
  const passed = ratio >= .75;
  S.stars[i] = Math.max(S.stars[i] || 0, stars);
  if (passed && S.cur === i) S.cur = i + 1;
  S.q = null; S.ql = -1; S.qi = 0;
  const pics = L.isBoss ? [L.bossWord.pic] : L.wordObjs.map(w => w.pic);
  const st = pics[0] || (STORY[L.new && L.new[0]] || [])[0] || MASCOT;
  save(); chime(); confetti();
  const worldEnd = L.isBoss;
  const ov = el("div", {class:"overlay"}, el("div", {class:"burst"}),
    el("div", {class:"sticker"}, img(st)),
    el("div", {class:"bigstars"}, [1,2,3].map(k => el("span", {class: k <= stars ? "" : "off"}, "⭐"))),
    el("h2", {}, "Bravo " + (S.name || "") + " !"),
    el("p", {class:"sub"}, passed ? (worldEnd ? "Ce pays est fini !" : "Leçon réussie !") : "On la refait la prochaine fois."),
    el("div", {class:"btnrow"},
      S.cur < LESSONS.length ? el("button", {class:"pbtn", onclick:() => { ov.remove(); startSession(S.cur); }}, "Encore ▶") : null,
      el("button", {class:"pbtn alt", onclick:() => { ov.remove(); showMap(); }}, "Carte 🗺️")));
  document.body.append(ov);
  play(worldEnd ? "n_world" : "n_sticker");
}
function endSession(){
  newScreen("reward"); confetti(); play("n_bye");
  const ov = el("div", {class:"overlay"}, el("div", {class:"burst"}),
    el("div", {class:"sticker"}, img(MASCOT)),
    el("h2", {}, "Bravo " + (S.name || "") + " !"),
    el("p", {class:"sub"}, "C'est fini pour aujourd'hui. À demain !"),
    el("div", {class:"btnrow"}, el("button", {class:"pbtn alt", onclick:() => { ov.remove(); showMap(); }}, "Carte 🗺️")));
  document.body.append(ov);
}

/* ================= zoo ================= */
function showZoo(){
  newScreen("zoo"); ctx();
  const all = Object.values(ALLWORDS);
  const grid = el("div", {class:"zoogrid"}, all.map(w => {
    const got = S.zoo.includes(w.pic);
    return el("button", {class:"zcard" + (got ? "" : " no"), onclick:() => { if (got){ stopAll(); play("gw_" + w.pic); } }}, img(w.pic), el("div", {class:"w"}, spellEl(w.sp)));
  }));
  app.replaceChildren(scene(5), el("div", {class:"top"}, rbtn("🗺️", "Carte", showMap), el("div", {class:"hello"}, "Mon zoo · " + S.zoo.length + " / " + all.length)), el("div", {class:"zoo"}, grid));
}

/* ================= recordings (parent) ================= */
let IDB = null;
function idb(){
  if (IDB) return IDB;
  IDB = new Promise((res) => {
    try {
      const r = indexedDB.open("lia-lit", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("rec");
      r.onsuccess = () => res(r.result); r.onerror = () => res(null);
    } catch(e){ res(null); }
  });
  return IDB;
}
async function recPut(name, blob){ const db = await idb(); if (!db) return; await new Promise(r => { const tx = db.transaction("rec", "readwrite"); tx.objectStore("rec").put(blob, name); tx.oncomplete = r; tx.onerror = r; }); }
async function recDel(name){ const db = await idb(); if (!db) return; await new Promise(r => { const tx = db.transaction("rec", "readwrite"); tx.objectStore("rec").delete(name); tx.oncomplete = r; tx.onerror = r; }); }
async function recAll(){
  const db = await idb(); if (!db) return {};
  return new Promise(res => {
    const out = {}, tx = db.transaction("rec"), st = tx.objectStore("rec"), cur = st.openCursor();
    cur.onsuccess = () => { const c = cur.result; if (c){ out[c.key] = c.value; c.continue(); } else res(out); };
    cur.onerror = () => res(out);
  });
}
function trimBuf(b){
  const d = b.getChannelData(0); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v));
  const th = m * .06; let s = 0, e = d.length - 1;
  while (s < d.length && Math.abs(d[s]) < th) s++;
  while (e > s && Math.abs(d[e]) < th) e--;
  s = Math.max(0, s - Math.floor(b.sampleRate * .03)); e = Math.min(d.length, e + Math.floor(b.sampleRate * .06));
  const out = ctx().createBuffer(1, Math.max(1, e - s), b.sampleRate);
  out.copyToChannel(d.slice(s, e), 0); return out;
}
async function useRecording(name, blob){
  const ab = await blob.arrayBuffer();
  const b = await new Promise((res, rej) => ctx().decodeAudioData(ab, res, rej)).catch(() => null);
  if (!b) return false;
  const t = trimBuf(b), [c, v] = name.split("|");
  BUF["syl_" + c + "_" + v] = t; BUF["str_" + c + "_" + v] = t;
  return true;
}
const RECS = {};
async function loadRecordings(){ const all = await recAll(); for (const [k, blob] of Object.entries(all)){ if (k.startsWith("photo_")) continue; RECS[k] = true; useRecording(k, blob); } }
function recName([c, v]){ const vs = {o:"au"}; return (c === "c" ? "c" : c) + (vs[v] || v); }

/* ================= parent page ================= */
function showParent(){
  newScreen("parent"); ctx();
  const nameIn = el("input", {value:S.name || "", maxlength:"20"});
  nameIn.addEventListener("change", () => { S.name = nameIn.value.trim(); save(); });
  const sel = (opts, cur, fn) => { const s = el("select", {}, opts.map(([v, t]) => { const o = el("option", {value:String(v)}, t); if (String(v) === String(cur)) o.selected = true; return o; })); s.addEventListener("change", () => fn(s.value)); return s; };
  const sess = sel([[5,"5 minutes"],[10,"10 minutes"],[15,"15 minutes"],[0,"Pas de limite"]], S.settings.sessionMin, v => { S.settings.sessionMin = +v; save(); });
  const str = sel([[1,"Normal"],[.85,"Plus lent"],[.7,"Très lent"]], S.settings.stretch, v => { S.settings.stretch = +v; save(); play("str_m_a", {rate:+v}); });
  const syc = sel([["on","Une couleur par syllabe (Apili)"],["off","Voyelles rouges, consonnes bleues"]], sylOn() ? "on" : "off", v => { S.settings.sylColor = v === "on"; save(); });
  const lw = sel([["off","Pas encore (syllabe par syllabe)"],["on","Oui"]], S.settings.longWords ? "on" : "off", v => { S.settings.longWords = v === "on"; save(); });
  const narr = sel([["on","Oui"],["off","Non (seulement les sons)"]], S.settings.narr === false ? "off" : "on", v => { S.settings.narr = v === "on"; save(); });
  const micNote = el("p", {}, "Avec le micro, Pistache ne glisse que si Lia tient le son sans s'arrêter. Le micro marche sur le site web du jeu (pas dans Claude).");
  const mic = sel([["off","Non, avec le doigt"],["on","Oui, avec la voix"]], S.settings.mic ? "on" : "off", async v => {
    if (v === "on" && !(await getMic())){ S.settings.mic = false; micNote.textContent = "Le micro n'est pas disponible ici. Ouvrez le jeu depuis son site web et autorisez le micro."; save(); showParent(); return; }
    S.settings.mic = v === "on"; save();
  });
  let confirm = false;
  const reset = el("button", {class:"sbtn warn"}, "Tout recommencer");
  reset.addEventListener("click", () => { if (!confirm){ confirm = true; reset.textContent = "Appuyer encore pour confirmer"; return; } S = Object.assign(fresh(), {name:S.name, settings:S.settings}); save(); showParent(); });
  // recorder rows
  const canRec = !!(window.MediaRecorder && navigator.mediaDevices);
  const rows = FALLBACK.map(pair => {
    const name = pair.join("|"), label = recName(pair);
    const mine = el("span", {class:"mine"}, RECS[name] ? "✓ votre voix" : "");
    const recBtn = el("button", {class:"rec"}, "● Enregistrer");
    let mr = null;
    recBtn.addEventListener("click", async () => {
      if (mr){ mr.stop(); return; }
      const m = await getMic(); if (!m){ mine.textContent = "micro indisponible ici"; return; }
      const chunks = []; mr = new MediaRecorder(m.stream);
      mr.ondataavailable = ev => chunks.push(ev.data);
      mr.onstop = async () => {
        recBtn.classList.remove("on"); recBtn.textContent = "● Enregistrer"; mr = null;
        const blob = new Blob(chunks, {type: chunks[0] && chunks[0].type || "audio/mp4"});
        if (await useRecording(name, blob)){ await recPut(name, blob); RECS[name] = true; mine.textContent = "✓ votre voix"; stopAll(); play("syl_" + pair[0] + "_" + pair[1]); }
        else mine.textContent = "échec, réessayez";
      };
      mr.start(); recBtn.classList.add("on"); recBtn.textContent = "■ Stop";
      setTimeout(() => { if (mr) mr.stop(); }, 3000);
    });
    return el("div", {class:"recrow"}, el("span", {class:"syl"}, label),
      el("button", {onclick:() => { stopAll(); play("syl_" + pair[0] + "_" + pair[1]); }}, "▶ Écouter"),
      canRec ? recBtn : null,
      el("button", {onclick: async () => { await recDel(name); delete RECS[name]; mine.textContent = ""; delete BUF["syl_" + pair[0] + "_" + pair[1]]; delete BUF["str_" + pair[0] + "_" + pair[1]]; }}, "✕"), mine);
  });
  const done = Object.keys(S.stars).length;
  app.replaceChildren(el("div", {class:"parent"},
    el("div", {class:"top"}, rbtn("🗺️", "Retour", showMap), el("div", {class:"hello"}, "Espace parents")),
    el("div", {class:"pcard"}, el("h2", {}, "Progrès"),
      el("p", {}, `Leçon ${Math.min(S.cur + 1, LESSONS.length)} sur ${LESSONS.length}, ${done} leçons faites, ${S.zoo.length} mots lus. Une leçon passe à la suivante si Lia réussit au moins 75 % du premier coup. Sinon elle refait la leçon.`),
      el("p", {}, "Toucher une leçon pour y aller directement."),
      el("div", {class:"lgrid"}, LESSONS.map((L, i) => el("button", {class:(S.stars[i] != null ? "done" : "") + (i === S.cur ? " now" : ""),
        onclick:() => { S.cur = i; S.q = null; S.ql = -1; save(); showParent(); }}, L.isBoss ? "★" + (L.world + 1) : L.new.join(" ")))),
      (() => { const hard = Object.entries(S.miss).filter(([, v]) => v >= 2).map(([k]) => k.split(":")[1]); return hard.length ? el("p", {}, "À revoir : " + hard.join(", ")) : null; })()),
    el("div", {class:"pcard"}, el("h2", {}, "Réglages"),
      el("div", {class:"prow"}, el("label", {}, "Prénom à l'écran"), nameIn),
      el("div", {class:"prow"}, el("label", {}, "Durée d'une séance"), sess),
      el("div", {class:"prow"}, el("label", {}, "Sons étirés"), str),
      el("div", {class:"prow"}, el("label", {}, "Couleurs des mots"), syc),
      el("div", {class:"prow"}, el("label", {}, "Mots de 4 sons ou plus"), lw),
      el("div", {class:"prow"}, el("label", {}, "Consignes parlées"), narr),
      el("div", {class:"prow"}, el("label", {}, "Glisser avec la voix"), mic), micNote),
    el("div", {class:"pcard"}, el("h2", {}, "Les chiots sauveteurs"),
      el("p", {}, "Prenez en photo ses propres jouets : les histoires utiliseront vos photos à la place des dessins. Les photos restent sur cet iPad."),
      Object.keys(PUPS).map(k => {
        const prev = el("div", {class:"pupprev"}, pupEl(k));
        const inp = el("input", {type:"file", accept:"image/*", style:"display:none"});
        inp.addEventListener("change", async () => { const f = inp.files && inp.files[0]; if (!f) return; await recPut("photo_" + k, f); PHOTOS[k] = URL.createObjectURL(f); prev.replaceChildren(pupEl(k)); });
        return el("div", {class:"recrow"}, prev, el("span", {class:"syl wide"}, "Le chiot " + k), inp,
          el("button", {onclick:() => inp.click()}, "📷 Photo"),
          el("button", {onclick: async () => { await recDel("photo_" + k); delete PHOTOS[k]; prev.replaceChildren(pupEl(k)); }}, "✕"));
      })),
    el("div", {class:"pcard"}, el("h2", {}, "Vos enregistrements"),
      el("p", {}, "Ces syllabes n'existent dans aucun enregistrement libre, alors le jeu les fabrique en collant deux sons. Votre voix sera plus juste : touchez « Enregistrer », dites la syllabe lentement en la tenant (« lllouuu »), puis « Stop ». Commencez par celles du monde où Lia arrive."),
      canRec ? null : el("p", {}, "L'enregistrement marche sur le site web du jeu, pas dans Claude."),
      rows),
    el("div", {class:"pcard"}, el("h2", {}, "Sons et images"),
      el("p", {}, "Sons et syllabes : appli libre « Les Sons en Français » (GPL-3). Mots et images : GCompris (voix GPL-3, images art4apps CC BY-SA). Consignes et phrases : voix de synthèse Microsoft (/*VOICE*/)."),
      el("div", {class:"prow"}, reset))));
}

if (location.hash === "#debug") window.__t = {get S(){ return S; }, ACT, startSession, showZoo, showParent, showMap, lessonDone, LESSONS, buildQueue, bossReveal: w => bossReveal(ALLWORDS[w])};
/* ================= boot ================= */
const loading = el("div", {class:"loading"}, "Chargement…");
document.body.append(loading);
assetsReady.then(() => { loading.remove(); loadRecordings(); loadPhotos(); showMap(); });
})();
