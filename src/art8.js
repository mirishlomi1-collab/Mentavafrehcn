/* ================= v8 art: rescue pups + colouring pictures ================= */
// Each drawing: viewBox, regions [{c: colour name, s: svg shape}], top: svg drawn above (eyes, lines).
const INK = "#2b2350";
const COLS = {bleu:"#2f6fe4", rouge:"#e5484d", jaune:"#ffc23d", marron:"#b5743a", rose:"#ff7eb6", vert:"#2fbf71", gris:"#9aa3b5", orange:"#ff9a3c", violet:"#8f6bff", beige:"#f3d9a8"};
const PUPS = {
  policier: {hat:"bleu", body:"marron", trim:"jaune"},
  pompier: {hat:"rouge", body:"gris", trim:"jaune"},
  pilote: {hat:"rose", body:"beige", trim:"bleu"},
};
function pupArt(kind){
  const P = PUPS[kind];
  const hat = kind === "policier"
    ? [`<path d="M44 74 Q100 18 156 74 Z"/>`, `<path d="M36 80 Q100 62 164 80 Q156 94 100 88 Q44 94 36 80 Z"/>`]
    : kind === "pompier"
    ? [`<path d="M40 80 Q100 2 160 80 Z"/>`, `<path d="M26 84 Q100 66 174 84 Q170 96 100 92 Q30 96 26 84 Z"/>`]
    : [`<path d="M42 84 Q100 14 158 84 Q100 70 42 84 Z"/>`];
  const badge = kind === "policier" ? `<circle cx="100" cy="52" r="11"/>` : kind === "pompier" ? `<path d="M100 30 L112 42 L108 58 L92 58 L88 42 Z"/>` : `<path d="M66 58 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0 M108 58 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0"/>`;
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
  policier: pupArt("policier"), pompier: pupArt("pompier"), pilote: pupArt("pilote"),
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
