// A city's street life (2026-12-22, London): phone and post boxes, bins, benches, bus stops, bollards, parked cars, cabs and
// buses, people. All drawn here: one 1024 px sheet of panels (drawLife) and simple solid shapes merged into one mesh per
// square. Where they stand is planLife (world.js: along the true kerb lines, clear of junctions, crossings and doors).
import { C } from './core.js';
import { Mesh, frameAt } from './citybuild.js';
import { SUN } from './citylight.js';
import { buildCar, buildBus, pickCar } from './citycars.js';

// ---------- the sheet: panels [x, y, w, h] in px, y down ----------
const S = 1024, CELL = { phone: [0, 0, 128, 330], shelter: [136, 0, 330, 200], busSide: [0, 340, 1016, 330], busFront: [474, 0, 190, 330], busBack: [672, 0, 190, 330], pane: [0, 690, 64, 64], wheel: [80, 690, 128, 128], flag: [870, 0, 60, 90], wood: [870, 100, 60, 60], stone: [870, 170, 60, 60], bin: [940, 0, 80, 130], ad: [420, 920, 580, 40] };
// plain colours in 24 px squares along the sheet's lower right
const PLAIN = { red: '#b3201c', black: '#17181a', white: '#f4f3ef', grey: '#75777a', gold: '#b99a4a', lamp: '#fff3cf', amber: '#f2a531', iron: '#23262a', skin1: '#e8b999', skin2: '#c08a63', skin3: '#7c523a', denim: '#33425e', stone2: '#a39d90', hair1: '#2a201a', hair2: '#7a5634', tail: '#8c1512', plate: '#f0c53a' }, PK = Object.keys(PLAIN);
PK.forEach((k, i) => { CELL[k] = i < 16 ? [420 + i * 36, 870, 30, 30] : [220 + (i - 16) * 36, 690, 30, 30]; });
export function drawLife() {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.fillStyle = '#808080'; g.fillRect(0, 0, S, S);
  const cell = (k, f) => { const [x, y, w, h] = CELL[k]; g.save(); g.translate(x, y); g.beginPath(); g.rect(-3, -3, w + 6, h + 6); g.clip(); f(w, h); g.restore(); }, box = (col, x, y, w, h) => { g.fillStyle = col; g.fillRect(x, y, w, h); };
  const GL = '#3a4c63', GLL = '#52677f', rr = (col, x, y, w, h, r) => { g.fillStyle = col; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); }, text = (t, col, size, x, y, w, font = 'Arial') => { g.fillStyle = col; g.font = `bold ${size}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y, w); };
  for (const k of PK) cell(k, (w, h) => box(PLAIN[k], -3, -3, w + 6, h + 6));
  cell('phone', (w, h) => { box('#b01d1a', -3, -3, w + 6, h + 6); box('#8d1412', 6, 44, w - 12, h - 60); box('#c22723', 10, 48, w - 20, h - 68); rr('#f3efe2', 14, 12, w - 28, 22, 3); text('TELEPHONE', '#1a1a1a', 13, w / 2, 24, w - 34); for (let r = 0; r < 8; r++) { const y = 56 + r * 28; box(GLL, 18, y, 14, 23); box(GL, 36, y, w - 72, 23); box(GLL, w - 32, y, 14, 23); } box('#7c100f', 0, h - 8, w, 11); });
  cell('shelter', (w, h) => { box('#22262b', -3, -3, w + 6, h + 6); for (let i = 0; i < 3; i++) { box('#5d7288', 6 + i * (w / 3), 10, w / 3 - 12, h - 34); g.fillStyle = 'rgba(200,220,240,0.35)'; g.beginPath(); g.moveTo(20 + i * w / 3, 10); g.lineTo(60 + i * w / 3, 10); g.lineTo(30 + i * w / 3, h - 24); g.lineTo(6 + i * w / 3, h - 24); g.fill(); } });
  cell('flag', (w, h) => { box('#c3221e', -3, -3, w + 6, h + 6); box('#ffffff', 6, 8, w - 12, 26); text('BUS', '#c3221e', 20, w / 2, 22, w - 14); text('STOP', '#fff', 17, w / 2, 50, w - 10); box('#f2c230', 6, 66, w - 12, 16); });
  cell('ad', (w, h) => { box('#f1ede2', -3, -3, w + 6, h + 6); text('SEE LONDON BY BIKE', '#23406e', 28, w / 2, h / 2 + 1, w * 0.9); });
  cell('wood', (w, h) => { box('#8a6238', -3, -3, w + 6, h + 6); for (let y = 0; y < h; y += 12) { box(y % 24 ? '#94693c' : '#7f5932', -3, y, w + 6, 10); box('#4a321c', -3, y + 10, w + 6, 2); } }); cell('stone', (w, h) => box('#b1ab9c', -3, -3, w + 6, h + 6));
  cell('bin', (w, h) => { box('#1b1d20', -3, -3, w + 6, h + 6); box('#08090a', 14, 16, w - 28, 22); box('#b99a4a', 0, 46, w, 4); for (let x = 8; x < w; x += 12) box('#2c3035', x, 56, 4, h - 66); });
  // vehicles face right; windows bluish (citylook.js makes those reflect the sky), bodies white where the tint colours them
  cell('busSide', (w, h) => { box('#bb1f1b', -3, -3, w + 6, h + 6); box('#9c1613', 0, h * 0.47, w, 5); box('#d43a33', 0, h * 0.02, w, 4); rr(GL, 20, h * 0.1, w - 40, h * 0.23, 10); for (let x = 130; x < w - 60; x += 118) box('#7e1210', x, h * 0.1, 7, h * 0.23); rr(GL, 90, h * 0.53, w - 220, h * 0.23, 8); for (let x = 208; x < w - 140; x += 118) box('#7e1210', x, h * 0.53, 7, h * 0.23);
    rr(GLL, w - 116, h * 0.52, 66, h * 0.4, 6); box('#7e1210', w - 85, h * 0.52, 4, h * 0.4); rr(GLL, w * 0.42, h * 0.52, 92, h * 0.4, 6); box('#7e1210', w * 0.42 + 44, h * 0.52, 4, h * 0.4);  box('#17181a', 0, h - 14, w, 17); });
  const bus = (front) => (w, h) => { box('#bb1f1b', -3, -3, w + 6, h + 6); if (front) { rr(GL, 10, h * 0.07, w - 20, h * 0.24, 10); rr(GL, 10, h * 0.47, w - 20, h * 0.33, 10); rr('#121314', 20, h * 0.355, w - 40, h * 0.085, 3); text('11  FULHAM', '#ffb52e', 20, w / 2, h * 0.4, w - 50); } else { rr(GL, 24, h * 0.09, w - 48, h * 0.2, 8); box('#9c1613', 14, h * 0.56, w - 28, h * 0.26); text('11', '#ffb52e', 24, w / 2, h * 0.42); } const L = front ? '#fff6d8' : '#e0322a'; rr(L, 10, h * 0.85, 30, 16, 5); rr(L, w - 40, h * 0.85, 30, 16, 5); rr(front ? '#f4f2ea' : '#f0c53a', w / 2 - 26, h * 0.89, 52, 13, 2); box('#17181a', 0, h - 12, w, 15); };
  cell('busFront', bus(true)); cell('busBack', bus(false));
  cell('pane', (w, h) => { box('#1c2a3c', -3, -3, w + 6, h + 6); box('#26374c', -3, -3, w + 6, h * 0.35); }); cell('wheel', (w, h) => { box('#111214', -3, -3, w + 6, h + 6); g.fillStyle = '#a7aaae'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.36, 0, 7); g.fill(); g.fillStyle = '#26282b'; for (let i = 0; i < 5; i++) { const a = i * 1.2566; g.beginPath(); g.moveTo(w / 2 + Math.cos(a - 0.36) * w * 0.32, h / 2 + Math.sin(a - 0.36) * w * 0.32); g.lineTo(w / 2 + Math.cos(a + 0.36) * w * 0.32, h / 2 + Math.sin(a + 0.36) * w * 0.32); g.lineTo(w / 2 + Math.cos(a) * w * 0.1, h / 2 + Math.sin(a) * w * 0.1); g.fill(); } });
  return c;
}

// ---------- shapes ----------
const uv = (k, u, v) => { if (!k) return [0.1, 0.8]; /* (plain paint: citycars.js) */ const [x, y, w, h] = CELL[k]; return [(x + u * w) / S, 1 - (y + (1 - v) * h) / S]; }; // (v up)
class Kit {
  constructor(ll, x, y) { this.f = frameAt(ll, x, y); this.m = new Mesh(); }
  // stand at a spot, turned so that +X runs along `a`
  at(x, y, z, a) { this.o = [x, y, z, Math.cos(a), Math.sin(a)]; return this; }
  P(p) { const [x, y, z, c, s] = this.o; return [x + p[0] * c - p[1] * s, y + p[0] * s + p[1] * c, z + p[2]]; }
  face(pts, n, k, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const m = this.m, b = m.pos.length / 3, [, , , c, s] = this.o; pts.forEach((p, i) => { const q = this.P(p); this.f.push(m.pos, q[0], q[1], q[2]); const N = n.length === 3 && !Array.isArray(n[0]) ? n : n[i]; m.nor.push(...this.f.dir(N[0] * c - N[1] * s, N[0] * s + N[1] * c, N[2])); m.st.push(...uv(k, uvs[i][0], uvs[i][1])); }); for (let i = 2; i < pts.length; i++) m.idx.push(b, b + i - 1, b + i); }
  // a box from corner to corner; k: one panel, or { x, X, y, Y, Z } (back, front, right, left, top)
  box(x0, y0, z0, x1, y1, z1, k) { const q = typeof k === 'string' ? { x: k, X: k, y: k, Y: k, Z: k } : k; this.face([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], q.X); this.face([[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]], [-1, 0, 0], q.x); this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], q.y); this.face([[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]], [0, 1, 0], q.Y, [[1, 0], [0, 0], [0, 1], [1, 1]].map((e, i) => (q.Y === q.y && /Side/.test(q.y) ? e : [[0, 0], [1, 0], [1, 1], [0, 1]][i]))); this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], q.Z); }
  // a round post / limb between two points
  rod(a, b, r0, r1, k, n = 8, cap = true) { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-6) return; d.forEach((v, i) => { d[i] = v / L; }); const e = Math.abs(d[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1], u = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], l = Math.hypot(...u); u.forEach((v, i) => { u[i] = v / l; }); const w = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], N = [], A = [], B = []; for (let i = 0; i < n; i++) { const t = (i / n) * 6.2832, c = Math.cos(t), s = Math.sin(t), q = u.map((v, j) => v * c + w[j] * s); N.push(q); A.push(a.map((v, j) => v + q[j] * r0)); B.push(b.map((v, j) => v + q[j] * r1)); }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.face([A[i], A[j], B[j], B[i]], [N[i], N[j], N[j], N[i]], k, [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]]); } if (cap && r1 > 0.02) this.face(B, d, k, B.map(() => [0.5, 0.5])); }
  ball(x, y, z, r, k, n = 8, sz = 1) { const R = 5; for (let i = 0; i < R; i++) for (let j = 0; j < n; j++) { const p = (a, b) => { const t = (a / R) * Math.PI, q = (b / n) * 6.2832; return [Math.sin(t) * Math.cos(q), Math.sin(t) * Math.sin(q), Math.cos(t)]; }, c = [p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), p(i, j)]; this.face(c.map((v) => [x + v[0] * r, y + v[1] * r, z + v[2] * r * sz]), c.map((v) => { const l = Math.hypot(v[0], v[1], v[2] / sz); return [v[0] / l, v[1] / l, v[2] / sz / l]; }), k, c.map(() => [0.5, 0.5])); } }
}
CELL.busGlass = [150, 90, 70, 50]; // (a clear bit of the shelter's glass)

const T = { // each stands on z = 0; +X along the kerb, +Y away from the road
  phone(q) { q.box(-0.52, -0.52, 0, 0.52, 0.52, 0.12, 'stone'); q.box(-0.46, -0.46, 0.12, 0.46, 0.46, 2.36, { x: 'phone', X: 'phone', y: 'phone', Y: 'phone', Z: 'red' }); q.box(-0.5, -0.5, 2.36, 0.5, 0.5, 2.46, 'red'); q.ball(0, 0, 2.44, 0.46, 'red', 10, 0.45); },
  post(q) { q.rod([0, 0, 0], [0, 0, 0.22], 0.26, 0.26, 'black', 14); q.rod([0, 0, 0.22], [0, 0, 1.38], 0.235, 0.235, 'red', 14); q.rod([0, 0, 1.38], [0, 0, 1.46], 0.29, 0.29, 'red', 14); q.rod([0, 0, 1.46], [0, 0, 1.56], 0.27, 0.12, 'red', 14); q.box(-0.13, -0.25, 1.18, 0.13, -0.2, 1.23, 'black'); q.box(-0.09, -0.245, 0.86, 0.09, -0.2, 1.08, 'white'); },
  bin(q) { q.box(-0.25, -0.25, 0, 0.25, 0.25, 1.05, { x: 'bin', X: 'bin', y: 'bin', Y: 'bin', Z: 'black' }); q.box(-0.28, -0.28, 1.05, 0.28, 0.28, 1.1, 'black'); },
  bench(q) { for (const x of [-0.75, 0.75]) { q.box(x - 0.04, -0.25, 0, x + 0.04, 0.25, 0.42, 'iron'); q.box(x - 0.04, 0.2, 0.42, x + 0.04, 0.27, 0.9, 'iron'); } q.box(-0.95, -0.27, 0.42, 0.95, 0.2, 0.47, 'wood'); q.box(-0.95, 0.2, 0.55, 0.95, 0.25, 0.92, 'wood'); },
  bollard(q) { q.rod([0, 0, 0], [0, 0, 0.12], 0.12, 0.1, 'black', 8); q.rod([0, 0, 0.12], [0, 0, 0.92], 0.075, 0.065, 'black', 8); q.ball(0, 0, 0.97, 0.09, 'black', 8); q.rod([0, 0, 0.74], [0, 0, 0.8], 0.078, 0.078, 'white', 8, false); },
  shelter(q) { q.box(-2.1, 0.62, 0.15, 2.1, 0.68, 2.3, { x: 'iron', X: 'iron', y: 'shelter', Y: 'shelter', Z: 'iron' }); q.box(-2.15, -0.7, 2.3, 2.15, 0.75, 2.42, 'red'); for (const x of [-2.05, 2.05]) q.box(x - 0.04, -0.55, 0, x + 0.04, -0.47, 2.3, 'iron'); q.box(-1.6, 0.25, 0.5, 1.6, 0.55, 0.56, 'red'); q.rod([3.2, -0.3, 0], [3.2, -0.3, 2.9], 0.045, 0.045, 'grey', 8); q.box(2.68, -0.32, 2.15, 3.16, -0.28, 2.88, { x: 'red', X: 'red', y: 'flag', Y: 'flag', Z: 'red' }); },
  bus: buildBus,
  person(q, r, tops) { const skin = ['skin1', 'skin1', 'skin2', 'skin3'][(r() * 4) | 0], hair = ['hair1', 'hair1', 'hair2', 'grey', 'gold'][(r() * 5) | 0], legs = ['denim', 'black', 'denim', 'stone2', 'grey'][(r() * 5) | 0], top = tops[(r() * tops.length) | 0], h = 0.94 + r() * 0.12, w = r() * 0.1, Z = (z) => z * h; for (const s of [-1, 1]) { q.rod([0.02 + s * w, s * 0.09, Z(0.06)], [0, s * 0.085, Z(0.88)], 0.055, 0.085, legs, 7); q.box(-0.09 + s * w, s * 0.09 - 0.05, 0, 0.17 + s * w, s * 0.09 + 0.05, 0.08, 'black'); const el = [-0.02 - s * w * 0.6, s * 0.25, Z(1.12)]; q.rod([0, s * 0.19, Z(1.42)], el, 0.055, 0.045, top, 6); q.rod(el, [0.12 + r() * 0.1, s * 0.2, Z(0.92 + r() * 0.25)], 0.042, 0.034, r() < 0.7 ? top : skin, 6); }
    q.rod([0, 0, Z(0.84)], [0, 0, Z(1.18)], 0.155, 0.165, top, 9); q.rod([0, 0, Z(1.18)], [0, 0, Z(1.46)], 0.165, 0.12, top, 9); q.rod([0, 0, Z(1.44)], [0.01, 0, Z(1.55)], 0.05, 0.05, skin, 6); q.ball(0.02, 0, Z(1.65), 0.105, skin, 9, 1.2); q.ball(-0.018, 0, Z(1.69), 0.112, hair, 9, 1.05); },
};
const TOPS = ['red', 'black', 'denim', 'white', 'grey', 'stone2', 'gold', 'tail'];
// parked cars' colours as London's are: mostly greys, black, white, some blue and red
const PAINT = [[0.92, 0.92, 0.92], [0.2, 0.21, 0.23], [0.52, 0.54, 0.57], [0.7, 0.72, 0.74], [0.13, 0.2, 0.38], [0.52, 0.08, 0.08], [0.14, 0.27, 0.23], [0.07, 0.07, 0.08]], CAB = PAINT.length - 1; // (the last: black cabs)

// list: [[kind, x, y, along (rad), seed, ground]] -> [{ geometry, tint }] for one square
// its shadow: a soft patch on the ground, drawn out away from the sun. [half length along, half width, height]
const FOOT = { phone: [0.5, 0.5, 2.4], post: [0.26, 0.26, 1.5], bin: [0.28, 0.28, 1.1], bench: [0.95, 0.28, 0.7], bollard: [0.09, 0.09, 0.95], shelter: [2.1, 0.7, 2.3], car: [2.1, 0.9, 1.1], cab: [2.3, 0.95, 1.4], bus: [5.4, 1.3, 4], person: [0.2, 0.24, 1.6] };
function shade(m, f, [kind, x, y, a, , g]) { const [l, w, h] = FOOT[kind], k = Math.min(3.2, h / Math.tan(SUN.el)), sx = -Math.sin(SUN.az) * k, sy = -Math.cos(SUN.az) * k, c = Math.cos(a), s = Math.sin(a), up = f.dir(0, 0, 1), E = 0.16;
  // the footprint swept along the sun: its outline's hull, dark inside and fading over the last 16 cm (st.x = how dark)
  const K = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([p, q]) => [x + p * c - q * s, y + p * s + q * c]), A = [...K, ...K.map(([p, q]) => [p + sx, q + sy])].sort((p, q) => p[0] - q[0] || p[1] - q[1]), cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]), half = (L) => { const H = []; for (const p of L) { while (H.length > 1 && cr(H.at(-2), H.at(-1), p) <= 0) H.pop(); H.push(p); } H.pop(); return H; }, H = [...half(A), ...half(A.slice().reverse())], n = H.length; if (n < 3) return; const mx = H.reduce((q, p) => q + p[0], 0) / n, my = H.reduce((q, p) => q + p[1], 0) / n, b = m.pos.length / 3, z = g + 0.035;
  const put = (p, d) => { f.push(m.pos, p[0], p[1], z); m.nor.push(...up); m.st.push(d, 0); }; put([mx, my], 1); for (const p of H) { const L = Math.hypot(p[0] - mx, p[1] - my) || 1, t = Math.max(0.2, 1 - E / L); put([mx + (p[0] - mx) * t, my + (p[1] - my) * t], 1); put([mx + ((p[0] - mx) * (L + E)) / L, my + ((p[1] - my) * (L + E)) / L], 0); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = b + 1 + i * 2, q = b + 1 + j * 2; m.idx.push(b, p, q, p, p + 1, q + 1, p, q + 1, q); } }
export function lifeShade(list, ll) { if (!list.length) return null; const f = frameAt(ll, list[0][1], list[0][2]), m = new Mesh(); for (const q of list) if (FOOT[q[0]]) shade(m, f, q); const g = m.geometry(); if (g) delete g.attributes.band; return g; }
export function cityLife(list, ll) {
  if (!list.length) return []; const kits = new Map(), K = (t) => { if (!kits.has(t)) kits.set(t, new Kit(ll, list[0][1], list[0][2])); return kits.get(t); };
  for (const [kind, x, y, a, seed, g] of list) { let sd = (Math.abs(seed | 0) % 2147483646) + 1; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); r(); if (kind === 'car' || kind === 'cab') { let ti = kind === 'cab' ? CAB : (r() * CAB) | 0; const type = kind === 'cab' ? 'cab' : pickCar(r); if (type === 'van' && r() < 0.75) ti = 0; buildCar(K(ti).at(x, y, g, a), K(-1).at(x, y, g, a), type); } else T[kind]?.(K(-1).at(x, y, g, a), r, TOPS); }
  return [...kits].map(([t, k]) => ({ geometry: k.m.geometry(), tint: t < 0 ? [1, 1, 1] : PAINT[t], look: t < 0 ? 'life' : 'gloss' })).filter((q) => q.geometry).map((q) => { delete q.geometry.attributes.band; return q; });
}

// somebody walking, facing +X, in one mesh (the look that swings the limbs: citylook.js walkLook); fwd: +X as a direction
export function buildWalker(ll, seed) {
  let sd = (Math.abs(seed | 0) % 2147483646) + 1; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); r(); r();
  const q = new Kit(ll, 0, 0).at(0, 0, 0, 0), limb = [], P0 = q.P.bind(q); let tag = null; q.P = (p) => { limb.push(...(tag ? tag(p[2]) : [0, 0])); return P0(p); };
  const pick = (a) => a[(r() * a.length) | 0], skin = pick(['skin1', 'skin1', 'skin2', 'skin3']), hair = pick(['hair1', 'hair1', 'hair2', 'grey', 'gold']), legs = pick(['denim', 'black', 'denim', 'stone2', 'grey']), top = pick(TOPS), h = 0.93 + r() * 0.13, Z = (z) => z * h, bare = r() < 0.3, long = r() < 0.35;
  for (const s of [-1, 1]) {
    tag = (z) => [s * 0.42 * Math.max(0, Z(0.88) - z), s * Math.max(0, Z(0.48) - z)];
    q.rod([0, s * 0.09, Z(0.07)], [0, s * 0.09, Z(0.48)], 0.05, 0.062, legs, 7); q.rod([0, s * 0.09, Z(0.48)], [0, s * 0.085, Z(0.9)], 0.062, 0.086, legs, 7); q.box(-0.08, s * 0.09 - 0.045, 0, 0.18, s * 0.09 + 0.045, 0.085, 'black');
    tag = (z) => [-s * 0.34 * Math.max(0, Z(1.42) - z), 0]; const el = [-0.03, s * 0.225, Z(1.14)]; q.rod([0, s * 0.185, Z(1.42)], el, 0.055, 0.045, top, 6); q.rod(el, [0.09, s * 0.215, Z(0.9)], 0.042, 0.034, bare ? skin : top, 6); q.ball(0.1, s * 0.215, Z(0.87), 0.042, skin, 6);
  }
  tag = null; q.rod([0, 0, Z(long ? 0.62 : 0.84)], [0, 0, Z(1.18)], long ? 0.185 : 0.155, 0.165, top, 9); q.rod([0, 0, Z(1.18)], [0, 0, Z(1.46)], 0.165, 0.12, top, 9); q.rod([0, 0, Z(1.44)], [0.01, 0, Z(1.55)], 0.05, 0.05, skin, 6); q.ball(0.02, 0, Z(1.65), 0.105, skin, 9, 1.2); q.ball(-0.018, 0, Z(1.69), 0.112, hair, 9, 1.05);
  if (r() < 0.35) q.box(-0.3, -0.13, Z(1.02), -0.13, 0.13, Z(1.42), pick(['black', 'denim', 'red', 'grey'])); // (a rucksack)
  const g = q.m.geometry(); delete g.attributes.band; g.attributes.limb = new C.GeometryAttribute({ componentDatatype: C.ComponentDatatype.FLOAT, componentsPerAttribute: 2, values: new Float32Array(limb) }); return { geometry: g, fwd: q.f.dir(1, 0, 0) };
}

// Where things stand along one kerb line (pts: [x, y, nx, ny], the normal pointing to the pavement).
// street: { hw (class), w, pw, big (shops, offices), seed, end: metres kept clear at each end }; free(x, y, r): nothing else there
export function planLife(pts, street, free) {
  const out = [], n = pts.length; if (n < 2) return out; const D = [0]; for (let i = 1; i < n; i++) D.push(D[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const L = D[n - 1]; if (L < 30) return out;
  const p = (d) => { let i = 1; while (i < n - 1 && D[i] < d) i++; const t = Math.max(0, Math.min(1, (d - D[i - 1]) / (D[i] - D[i - 1] || 1))), a = pts[i - 1], b = pts[i]; let nx = a[2] + (b[2] - a[2]) * t, ny = a[3] + (b[3] - a[3]) * t; const l = Math.hypot(nx, ny); if (l < 0.2) [nx, ny] = [a[2], a[3]]; else { nx /= l; ny /= l; } return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, nx, ny]; };
  let sd = (Math.abs(street.seed * 7919) % 2147483646) + 1; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); r(); r();
  const put = (kind, d, off, turn = 0) => { const [x, y, nx, ny] = p(d), X = x + nx * off, Y = y + ny * off, along = Math.atan2(-nx, ny); if (!free(X, Y, kind === 'bus' ? 0 : 0.6)) return false; out.push([kind, X, Y, along + turn, (r() * 2e9) | 0]); return true; }; // (along: the pavement is on +Y)
  const { pw, w, big } = street, main = /^(trunk|primary|secondary|tertiary)$/.test(street.hw), e = 14;
  if (pw >= 2.2) { // the kerb strip of the pavement
    if (main && L > 70 && r() < 0.35 && pw >= 2.9) { const d = e + 10 + r() * (L - 2 * e - 20); if (put('shelter', d, 1.5)) { if (w > 10.5 && r() < 0.6) put('bus', d - 1, -1.4); for (let i = 0, k = 2 + ((r() * 4) | 0); i < k; i++) put('person', d - 1.8 + i * 1.1 + r() * 0.4, 1.0 + r() * 0.5, -1.57 + (r() - 0.5) * 1.6); } }
    for (const [kind, every, chance, off] of [['phone', 260, 0.5, 0.95], ['post', 230, 0.6, 0.7], ['bin', 75, big ? 0.6 : 0.2, 0.65], ['bench', 160, pw >= 3 ? 0.4 : 0, 1.0]]) for (let d = e + r() * every; d < L - e; d += every * (0.7 + r() * 0.6)) if (r() < chance) { put(kind, d, off, kind === 'bench' ? Math.PI : 0); if (kind === 'phone' && r() < 0.6) put('phone', d + 1.15, off); }
    if (big) for (let d = e + r() * 40; d < L - e; d += 14 + r() * 45) { const o = 1.1 + r() * Math.max(0.1, pw - 2), k = 1 + ((r() * 2.6) | 0), t = r() * 6.28; for (let i = 0; i < k; i++) put('person', d + (i % 2) * 0.75, o + (i > 1 ? 0.6 : 0), k > 1 ? (i % 2 ? Math.PI : 0) + (r() - 0.5) * 0.7 : t); }
  } else if (pw >= 1.5 && r() < 0.35) for (let d = e; d < L - e && d < e + 24; d += 2) put('bollard', d, 0.35);
  // parked along the kerb where that leaves a clear lane (the rider keeps to the middle)
  const room = w / 2 - 1.95; if (!main && room >= 1.3) for (let d = e + 3; d < L - e - 3;) { if (r() < 0.62) { put(r() < 0.08 ? 'cab' : 'car', d, -1.0, r() < 0.12 ? Math.PI : 0); d += 5.1 + r() * 0.8; } else d += 5 + r() * 12; }
  return out;
}
