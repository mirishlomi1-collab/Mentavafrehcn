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
