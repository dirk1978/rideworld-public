// A city's painted ground (2026-12-22, London only: paintcore.js hands over when the world's flavour is 'london'): slab
// pavements as wide as the street really has them, tarmac and kerbs from one true outline (roadshape.js: rounded corners,
// eased widths), gutters, yellow and red lines, give-way lines, lawns and back gardens, and every building's shadow cast
// by the sun (citylight.js), so streets have light and shade on any computer. Runs on the page or in a painter (worker).
import { RoadShape } from './roadshape.js';
import { SUN } from './citylight.js';

const PATHLIKE = /^(cycleway|footway|path|track|bridleway|steps)$/;
export function prepareCity(W, D, P) { // D: paintcore's data; plain values only (it's copied to the painters)
  const k = D.k;
  D.cr = W.roads.edges.map((e, i) => ({ P: P(e.pts).map(([x, y]) => [x * k, y * k]), hw: D.roads[i].w / 2, a: e.a, b: e.b, city: !e.off && !PATHLIKE.test(e.hw), over: !!(e.bridge || e.tunnel), one: e.oneway || 0, cls: e.hw.replace('_link', ''), pw: e.pw || 2.4, rb: !!e.rb, red: !!W.build?.red?.includes(e.name) }));
  D.rh = W.buildings.map((b) => Math.min(150, b.lr || b.lh || b.h || 9));
  D.baked = W.bakeShadows !== false;
}
let shapeOf = null, shape = null, TX = null;
const mk = (w, h = w) => { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function speck(g, S, r, n, a) { for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${a * r()})` : `rgba(255,255,255,${a * r()})`; const s = 1 + r() * 2.2; g.fillRect(r() * S, r() * S, s, s); } }
function textures() {
  if (TX) return TX; const T = {};
  // York stone: rows of slabs of mixed lengths, warm greys, fine joints (one repeat = 6 m)
  { const S = 512, c = mk(S), g = c.getContext('2d'), r = rng(77); g.fillStyle = '#8d887d'; g.fillRect(0, 0, S, S); const rows = 10, h = S / rows; for (let j = 0; j < rows; j++) { let x = -r() * 60; const x0 = x; while (x < S) { const w = 48 + r() * 46, v = 0.93 + r() * 0.13, warm = r(); const col = [184 * v + warm * 6, 178 * v + warm * 2, 164 * v]; for (const o of [0, S]) { g.fillStyle = `rgb(${col.map((q) => q | 0).join(',')})`; g.fillRect(x + 1 + (x < 0 ? o : 0), j * h + 1, Math.min(w - 2, S - x), h - 2); if (x >= 0) break; } if (r() < 0.1) { g.fillStyle = 'rgba(60,55,45,0.10)'; g.fillRect(x + 1, j * h + 1, w - 2, h - 2); } x += w; } void x0; } speck(g, S, r, 9000, 0.09); T.slab = c; }
  // tarmac: mid grey, fine stone, faint wear and a few repairs (one repeat = 12 m)
  { const S = 512, c = mk(S), g = c.getContext('2d'), r = rng(5), im = g.createImageData(S, S); for (let i = 0; i < S * S; i++) { const v = 92 + (r() - 0.5) * 20 + (r() < 0.03 ? 24 : 0); im.data[i * 4] = v; im.data[i * 4 + 1] = v + 1; im.data[i * 4 + 2] = v + 4; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0);
    for (let q = 0; q < 26; q++) { const x = r() * S, y = r() * S, R = 40 + r() * 90, gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.045)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { g.setTransform(1, 0, 0, 1, ox, oy); g.fillRect(x - R, y - R, 2 * R, 2 * R); } g.setTransform(1, 0, 0, 1, 0, 0); } T.road = c; }
  const lawn = (a, b, seed, n = 7000) => { const S = 256, c = mk(S), g = c.getContext('2d'), r = rng(seed); g.fillStyle = `rgb(${a})`; g.fillRect(0, 0, S, S); g.lineWidth = 1; for (let i = 0; i < n; i++) { const x = r() * S, y = r() * S, l = 2 + r() * 4, t = -1.57 + (r() - 0.5); g.strokeStyle = r() < 0.5 ? `rgba(${b},0.28)` : 'rgba(190,215,120,0.20)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(t) * l, y + Math.sin(t) * l); g.stroke(); } return c; };
  T.lawn = lawn('106,146,70', '50,86,30', 11); T.garden = lawn('112,136,80', '56,78,40', 12); T.rough = lawn('92,124,66', '44,70,30', 13); T.woodf = lawn('86,98,62', '46,52,30', 14); T.dry = lawn('128,140,92', '80,86,50', 15);
  { const S = 256, c = mk(S), g = c.getContext('2d'), r = rng(21); g.fillStyle = '#a39c8d'; g.fillRect(0, 0, S, S); speck(g, S, r, 9000, 0.16); T.gravel = c; }
  { const S = 256, c = mk(S), g = c.getContext('2d'), r = rng(22); g.fillStyle = '#8a8b8b'; g.fillRect(0, 0, S, S); speck(g, S, r, 6000, 0.10); T.yard = c; }
  { const S = 256, c = mk(S), g = c.getContext('2d'), r = rng(23); g.fillStyle = '#9a6a55'; g.fillRect(0, 0, S, S); speck(g, S, r, 5000, 0.10); T.play = c; }
  return (TX = T);
}
const REP = { slab: 6, road: 12, lawn: 5, garden: 5, rough: 6, woodf: 6, dry: 5, gravel: 4, yard: 5, play: 4 };
const LAND = { grass: 'lawn', park: 'lawn', golf: 'lawn', pitch: 'lawn', cemetery: 'rough', orchard: 'rough', allotments: 'dry', farmland: 'dry', scrub: 'rough', wetland: 'rough', wood: 'woodf', parking: 'yard', playground: 'play' };

export function drawCity({ g, D, x0, y1, mpp, SIZE, px, py, path, gather, m, pat: basePat }) {
  if (shapeOf !== D) { shape = new RoadShape(D.cr); shapeOf = D; }
  const T = textures(), k = D.k, gm = mpp * k; // (gm: real metres a pixel)
  const M = (v) => Math.max(0.5, v / gm);
  const pats = {}, pat = (n) => pats[n] ||= (() => { const p = g.createPattern(T[n], 'repeat'), per = REP[n] / k / mpp; p.setTransform(new DOMMatrix().translate((-x0 / mpp) % per, (y1 / mpp) % per).scale(per / T[n].width)); return p; })();
  const X = (x) => px(x / k), Y = (y) => py(y / k), line = (P) => { g.moveTo(X(P[0][0]), Y(P[0][1])); for (let i = 1; i < P.length; i++) g.lineTo(X(P[i][0]), Y(P[i][1])); };
  const x1 = x0 + SIZE * mpp, y0 = y1 - SIZE * mpp, G = (kind, e = m) => gather(kind, x0 - e, y0 - e, x1 + e, y1 + e);
  g.fillStyle = pat('slab'); g.fillRect(0, 0, SIZE, SIZE);
  const land = G('land').map((i) => D.land[i]);
  for (const a of land) if (a.t === 'residential') { path(a.P); g.closePath(); g.fillStyle = pat('garden'); g.fill(); }
  const roads = G('roads').map((i) => ({ ...D.roads[i], c: D.cr[i], i })), city = roads.filter((r) => r.c.city && !r.c.over);
  g.lineCap = 'round'; g.lineJoin = 'round';
  // the street's paving over the gardens: from the kerb back past the fronts
  g.strokeStyle = pat('slab'); for (const r of city) { path(r.P); g.lineWidth = M(r.w + 2 * r.c.pw + 5); g.stroke(); }
  for (const a of land) { if (!LAND[a.t]) continue; path(a.P); g.closePath(); g.fillStyle = pat(LAND[a.t]); g.fill(); if (a.t === 'pitch' && gm < 0.6) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = M(0.12); g.stroke(); } else if (gm < 0.5 && /^(grass|park)$/.test(a.t)) { g.strokeStyle = 'rgba(120,115,104,0.9)'; g.lineWidth = M(0.16); g.stroke(); } }
  for (const a of land) if (/^(water|river|riverShire)$/.test(a.t)) { path(a.P); g.closePath(); g.fillStyle = a.t === 'water' ? '#4f7f92' : '#4d5648'; g.fill(); }
  for (const i of G('water')) { const a = D.water[i]; path(a.P); g.strokeStyle = '#6d6a5d'; g.lineWidth = M(a.w * 0.85 + 0.8); g.stroke(); g.strokeStyle = a.lv ? '#3b3a2c' : '#4f7f92'; g.lineWidth = M(a.w * 0.85); g.stroke(); }
  for (const i of G('lines')) { const a = D.lines[i]; path(a.P); g.strokeStyle = '#7d766c'; g.lineWidth = M(4); g.stroke(); if (gm < 0.4) { g.lineCap = 'butt'; g.strokeStyle = '#5a544c'; g.lineWidth = M(2.4); g.setLineDash([M(0.25), M(0.4)]); g.stroke(); g.setLineDash([]); g.strokeStyle = '#a9a6a2'; g.lineWidth = M(1.6); g.stroke(); g.strokeStyle = '#6b645b'; g.lineWidth = M(1.44); g.stroke(); g.lineCap = 'round'; } }
  // paths: through parks as gravel or tarmac with an edging, in streets as part of the paving
  for (const r of roads) { if (r.c.city || r.nodraw || r.c.over) continue; const surf = r.surf || 'paved', cyc = r.hw === 'cycleway'; path(r.P); if (gm < 0.5) { g.strokeStyle = 'rgba(105,98,86,0.8)'; g.lineWidth = M(r.w + 0.24); g.stroke(); } g.strokeStyle = pat(cyc && surf === 'paved' ? 'road' : surf === 'paved' ? 'yard' : surf === 'grass' ? 'dry' : 'gravel'); g.lineWidth = M(r.w); g.stroke(); }
  // pavements, back over anything green right beside the road, then the tarmac
  g.strokeStyle = pat('slab'); for (const r of city) { path(r.P); g.lineWidth = M(r.w + 2 * Math.min(r.c.pw, 3)); g.stroke(); }
  g.strokeStyle = pat('road'); for (const r of city) { path(r.P); g.lineWidth = M(r.w); g.stroke(); }
  const js = new Set(); for (const r of city) { js.add(r.c.a); js.add(r.c.b); }
  if (gm < 1.2) {
    g.fillStyle = pat('road'); const corners = []; for (const j of js) for (const c of shape.corners(j)) corners.push(c);
    for (const c of corners) { g.beginPath(); line(c.curve); g.lineTo(X(c.X[0]), Y(c.X[1])); g.closePath(); g.fill(); g.strokeStyle = pat('road'); g.lineWidth = 1.2; g.stroke(); }
    { const red = city.filter((r) => r.c.red); if (red.length) { g.lineCap = 'butt'; g.strokeStyle = 'rgba(158,62,48,0.62)'; g.beginPath(); for (const r of red) { line(r.c.P); g.lineWidth = M(r.w); } g.stroke(); g.lineCap = 'round'; } } // (The Mall's red tarmac)
    const kerbs = []; for (const r of city) for (const P of shape.kerbs(r.i)) kerbs.push([P, r]);
    // (where a narrower road eases out to a wider one the tarmac follows the kerb)
    for (const [P, r] of kerbs) if (P.some((q) => shape.junction(r.c.a).concat(shape.junction(r.c.b)).some((c) => c.ease > r.c.hw + 0.1) && q)) { g.beginPath(); line(P); for (let i = P.length - 1; i >= 0; i--) g.lineTo(X(P[i][0] - P[i][2] * 1.8), Y(P[i][1] - P[i][3] * 1.8)); g.closePath(); g.fillStyle = pat('road'); g.fill(); }
    // (islands too thin to be islands: tarmac)
    g.strokeStyle = pat('road'); g.lineWidth = M(1.7); g.beginPath(); for (const r of city) for (const P of (shape.kerbs(r.i), shape.R[r.i].thin || [])) line(P.map(([x, y, nx, ny]) => [x + nx * 0.55, y + ny * 0.55])); for (const j of js) for (const c of shape.thinCorners(j)) line(c.curve.map(([x, y, nx, ny]) => [x + nx * 0.55, y + ny * 0.55])); g.stroke();
    if (gm < 0.5) {
      const off = (P, d) => P.map(([x, y, nx, ny]) => [x + nx * d, y + ny * d]), all = [...kerbs.map(([P]) => P), ...corners.map((c) => c.curve)];
      g.lineCap = 'butt';
      const st = (d, w, col) => { g.strokeStyle = col; g.lineWidth = M(w); g.beginPath(); for (const P of all) line(off(P, d)); g.stroke(); };
      st(0.14, 0.32, '#c9c5bb'); st(-0.02, 0.05, 'rgba(40,40,40,0.75)'); st(-0.16, 0.3, 'rgba(30,30,32,0.16)'); // granite kerb, its foot, the gutter
      // no-stopping lines along the gutter: red on red routes (trunk roads), yellow elsewhere; not in the smallest lanes
      if (gm < 0.25) for (const [test, col] of [[(r) => r.c.cls === 'trunk', '#b5382e'], [(r) => /^(primary|secondary|tertiary)$/.test(r.c.cls) && r.w > 4.6, '#d8b23a']]) { g.strokeStyle = col; g.lineWidth = M(0.1); g.beginPath(); for (const [P, r] of kerbs) if (test(r)) { line(off(P, -0.3)); line(off(P, -0.5)); } g.stroke(); }
      g.lineCap = 'round';
    }
  }
  if (gm < 0.6) { // white lines
    g.strokeStyle = 'rgba(236,236,230,0.92)'; g.lineCap = 'butt'; const dash = (P, w, a, b) => { if (P.length < 2) return; g.setLineDash([M(a), M(b)]); g.lineWidth = M(w); g.beginPath(); P.forEach(([x, y], q) => (q ? g.lineTo(px(x), py(y)) : g.moveTo(px(x), py(y)))); g.stroke(); };
    const shift = (P, d) => P.map((p, q) => { const a = P[Math.max(0, q - 1)], b = P[Math.min(P.length - 1, q + 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] + ((b[1] - a[1]) / L) * (d / k), p[1] - ((b[0] - a[0]) / L) * (d / k)]; });
    for (const r of city) { const P = r.D || r.P; if (r.w < 5.2 || r.c.rb) continue; if (r.c.one) { if (r.w >= 6.4) dash(P, 0.1, 2, 4); } else { dash(P, 0.12, r.w > 8 ? 4 : 2, r.w > 8 ? 2 : 4); if (r.w >= 11.4) { dash(shift(P, r.w / 4), 0.1, 1, 5); dash(shift(P, -r.w / 4), 0.1, 1, 5); } } }
    // give way where a side road meets a bigger one: two broken lines across its mouth, on the side of the road that arrives
    const RK = { trunk: 6, primary: 5, secondary: 4, tertiary: 3, unclassified: 2, residential: 2, living_street: 1 };
    for (const j of js) { const L = [...new Map(shape.junction(j).flatMap((c) => [c.A, c.B]).map((q) => [q.i * 2 + q.end, q])).values()]; if (L.length < 3) continue; const top = Math.max(...L.map((q) => RK[D.cr[q.i].cls] || 1)), main = L.filter((q) => (RK[D.cr[q.i].cls] || 1) === top); if (main.length < 2) continue;
      for (const q of L) { const r = D.cr[q.i]; if ((RK[r.cls] || 1) >= top || (r.one && (r.one > 0) !== (q.end === 1))) continue; const M0 = main[0], sn = Math.abs(M0.D[0] * q.D[1] - M0.D[1] * q.D[0]); if (sn < 0.4) continue; const d = (M0.hw + 0.25) / sn + 0.15, n = [q.D[1], -q.D[0]]; // (n: to the right looking out = the arriving side's left kerb)
        const from = r.one ? -q.hw + 0.5 : 0.1, to = q.hw - 0.4; g.setLineDash([M(0.6), M(0.3)]); g.lineWidth = M(0.2); for (const b of [0, 0.5]) { const o = [q.J[0] + q.D[0] * (d + b), q.J[1] + q.D[1] * (d + b)]; g.beginPath(); g.moveTo(X(o[0] - n[0] * to), Y(o[1] - n[1] * to)); g.lineTo(X(o[0] - n[0] * from), Y(o[1] - n[1] * from)); g.stroke(); } } }
    g.setLineDash([]); g.lineCap = 'round';
  }
  // light and shade: shadows cast by the buildings and trees, and the darkening at the foot of every wall
  if (gm < 5) {
    const PAD = 24, L = mk(SIZE + 2 * PAD), s = L.getContext('2d'), co = 1 / Math.tan(SUN.el), dx = -Math.sin(SUN.az) * co, dy = -Math.cos(SUN.az) * co, reach = Math.min(110, 30 + gm * 200), near = G('roofs', (reach + 20) / k);
    s.translate(PAD, PAD); s.fillStyle = '#000'; // (a margin round the tile: a blur that stopped at its border drew pale seams)
    // (each piece filled on its own: they turn either way round, and one big path would cancel itself out in places)
    if (D.baked) for (const i of near) { const P = D.roofs[i].P, h = Math.min(D.rh[i], 100), vx = (dx * h) / k, vy = (dy * h) / k, ax = px(P[0][0]), ay = py(P[0][1]), R = 40 + M(h * 2 + 60); if (ax < -R || ay < -R || ax > SIZE + R || ay > SIZE + R) continue;
      for (let a = P.length - 1, b = 0; b < P.length; a = b++) { const p = P[a], q = P[b]; s.beginPath(); s.moveTo(px(p[0]), py(p[1])); s.lineTo(px(q[0]), py(q[1])); s.lineTo(px(q[0] + vx), py(q[1] + vy)); s.lineTo(px(p[0] + vx), py(p[1] + vy)); s.closePath(); s.fill(); }
      s.beginPath(); P.forEach(([x, y], n) => (n ? s.lineTo(px(x + vx), py(y + vy)) : s.moveTo(px(x + vx), py(y + vy)))); s.closePath(); s.fill(); }
    if (gm < 2.2) for (const i of G('trees', 16 / k)) { const [x, y, cr] = D.trees[i], h = cr * 1.9, R = Math.max(0.8, M(cr * 0.8)); const vx = D.baked ? (dx * h) / k : 0, vy = D.baked ? (dy * h) / k : 0; for (const [a, b, q] of [[0, 0, 1], [0.55, 0.2, 0.62], [-0.5, 0.3, 0.6], [0.1, -0.6, 0.58]]) { s.beginPath(); s.arc(px(x + vx) + a * R, py(y + vy) + b * R, R * q, 0, 7); s.fill(); } }
    g.save(); g.globalAlpha = 0.36; try { g.filter = `blur(${Math.min(6, M(0.35)).toFixed(1)}px)`; } catch {} g.drawImage(L, -PAD, -PAD); g.restore();
    if (gm < 0.8) { const A = mk(SIZE + 2 * PAD), a = A.getContext('2d'); a.translate(PAD, PAD); a.strokeStyle = '#000'; a.lineJoin = 'round'; for (const [w, o] of [[2.6, 0.22], [1.2, 0.3]]) { a.globalAlpha = o; a.lineWidth = M(w); a.beginPath(); for (const i of G('roofs', 6 / k)) { const P = D.roofs[i].P; P.forEach(([x, y], n) => (n ? a.lineTo(px(x), py(y)) : a.moveTo(px(x), py(y)))); a.closePath(); } a.stroke(); } g.save(); try { g.filter = `blur(${Math.min(8, M(0.5)).toFixed(1)}px)`; } catch {} g.drawImage(A, -PAD, -PAD); g.restore(); }
  }
  const ROOF = ['#7d7a78', '#6b6d72', '#8b8478', '#74706c'];
  if (gm > 0.9) for (const i of G('roofs')) { const b = D.roofs[i]; path(b.P); g.closePath(); g.fillStyle = ROOF[b.c]; g.fill(); }
  if (gm >= 2.2) for (const i of G('trees')) { const [x, y, cr] = D.trees[i]; g.beginPath(); g.arc(px(x), py(y), Math.max(0.7, M(cr * 0.9)), 0, 7); g.fillStyle = 'rgba(66,96,44,0.8)'; g.fill(); }
}

