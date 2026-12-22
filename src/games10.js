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
