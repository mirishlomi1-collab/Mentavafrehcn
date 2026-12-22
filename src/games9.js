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
  const train = el("div", {class:"train"}, el("div", {class:"loco"}, img(MASCOT), el("span", {class:"smoke"})), slotC, slotV);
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
