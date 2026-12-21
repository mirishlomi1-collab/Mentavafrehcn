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
