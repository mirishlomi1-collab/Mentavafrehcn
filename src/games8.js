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
