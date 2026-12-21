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
  shell(el("div", {class:"stage"}, el("p", {class:"prompt"}, "Éclate tous les ballons qui disent…"), again, sky));
  await wait(300); if (!alive(e)) return;
  await play("n_balloons"); if (!alive(e)) return;
  await say(); if (alive(e)) busy = false;
};

/* Feed Pistache: drag (or tap) the syllable cookie he asks for, 3 rounds */
ACT.feed = async ({sp}) => {
  const e = newScreen("game");
  const pool = knownSyl(S.ql);
  if (pool.length < 2){ finishAct(); return; }
  const targets = [sp, ...shuffle(pool.filter(x => x !== sp)).slice(0, 1), sp];
  let round = 0, misses = 0, busy = true, target = null;
  const mouth = el("div", {class:"bigdragon"}, img(MASCOT));
  const plate = el("div", {class:"plate"});
  const say = () => { stopAll(); return play("syl_" + sylAudio(target)); };
  async function eat(c, x){
    busy = true;
    if (sylAudio(x) === sylAudio(target)){
      const m = mouth.getBoundingClientRect(), r = c.getBoundingClientRect();
      c.style.transform = `translate(${m.left + m.width / 2 - r.left - r.width / 2}px,${m.top + m.height * .4 - r.top - r.height / 2}px) scale(.2)`;
      c.classList.add("eaten"); mouth.classList.remove("munch"); void mouth.offsetWidth; mouth.classList.add("munch"); pop();
      await play("syl_" + sylAudio(x)); if (!alive(e)) return; chime();
      round++;
      if (round >= targets.length){ score(misses === 0, "s:" + sp); mascot("jump"); await praise(); if (alive(e)) finishAct(); return; }
      await wait(300); if (alive(e)) setRound();
    } else {
      misses++; boop(); c.style.transform = ""; c.classList.remove("wrong"); void c.offsetWidth; c.classList.add("wrong");
      await play("syl_" + sylAudio(x)); if (!alive(e)) return; await wait(250); await say(); if (alive(e)) busy = false;
    }
  }
  function cookie(x){
    const c = el("button", {class:"cookie", "aria-label":"biscuit"}, spellEl(x));
    let sx = 0, sy = 0, moved = false, down = false;
    c.addEventListener("pointerdown", ev => { if (busy) return; down = true; moved = false; sx = ev.clientX; sy = ev.clientY; try { c.setPointerCapture(ev.pointerId); } catch(_){} c.classList.add("drag"); });
    c.addEventListener("pointermove", ev => { if (!down) return; const dx = ev.clientX - sx, dy = ev.clientY - sy; if (Math.hypot(dx, dy) > 8) moved = true; c.style.transform = `translate(${dx}px,${dy}px) scale(1.1)`; });
    c.addEventListener("pointerup", () => {
      if (!down) return; down = false; c.classList.remove("drag");
      const m = mouth.getBoundingClientRect(), r = c.getBoundingClientRect();
      const near = Math.hypot((r.left + r.width / 2) - (m.left + m.width / 2), (r.top + r.height / 2) - (m.top + m.height * .45)) < m.width * .7;
      if (!moved || near) eat(c, x); else c.style.transform = "";
    });
    c.addEventListener("pointercancel", () => { down = false; c.style.transform = ""; c.classList.remove("drag"); });
    return c;
  }
  async function setRound(){
    target = targets[round];
    const opts = shuffle([target, ...shuffle(pool.filter(x => sylAudio(x) !== sylAudio(target))).slice(0, 2)]);
    plate.replaceChildren(...opts.map(cookie));
    busy = true; await wait(200); await say(); if (alive(e)) busy = false;
  }
  const again = el("button", {class:"speak", "aria-label":"Réécouter", onclick:() => { if (!busy) say(); }}, "🔊");
  shell(el("div", {class:"stage feedstage"}, el("p", {class:"prompt"}, "Pistache a faim ! Donne-lui…"), again, mouth, plate), {noMascot:true});
  await wait(300); if (!alive(e)) return;
  await play("n_feed"); if (!alive(e)) return;
  setRound();
};
