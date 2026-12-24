// Parked cars (2026-12-22, London; before: a side outline drawn out across its width). A rounded body lofted from
// cross-sections, a cabin with real panes standing on it, wheels in dark arches, lamps, plates and mirrors. Two meshes: the
// painted parts (q: tinted, the 'gloss' look, drawPaint's sheet) and everything else (o: citylife's own sheet, no tint).
// x forward, y left, z up; the origin on the ground under the middle. About 330 triangles each.

// body: [x, height of its top edge, width (share of the full)]; cabin: base and roof from / to x, roof height
const TYPES = {
  hatch: { L: 4.1, W: 1.78, lo: 0.2, R: 0.32, ax: [-1.28, 1.3], body: [[-2.05, 0.62, 0.86], [-2.0, 0.86, 0.93], [-1.8, 0.95, 0.98], [-0.6, 0.96, 1], [0.8, 0.94, 1], [1.45, 0.85, 0.98], [1.9, 0.74, 0.92], [2.05, 0.58, 0.82]], cab: [-1.93, 1.1, -1.5, 0.22, 1.47] },
  saloon: { L: 4.6, W: 1.82, lo: 0.19, R: 0.33, ax: [-1.4, 1.45], body: [[-2.3, 0.66, 0.84], [-2.24, 0.9, 0.92], [-1.9, 0.98, 0.97], [-0.8, 0.97, 1], [0.8, 0.94, 1], [1.6, 0.84, 0.98], [2.12, 0.73, 0.92], [2.3, 0.56, 0.8]], cab: [-1.72, 1.12, -0.92, 0.18, 1.44] },
  suv: { L: 4.5, W: 1.88, lo: 0.27, R: 0.37, ax: [-1.36, 1.4], body: [[-2.25, 0.7, 0.88], [-2.2, 1.0, 0.95], [-2.0, 1.08, 0.99], [-0.6, 1.09, 1], [0.9, 1.07, 1], [1.6, 1.0, 0.99], [2.1, 0.88, 0.94], [2.25, 0.66, 0.86]], cab: [-2.12, 1.15, -1.8, 0.35, 1.69] },
  van: { L: 4.85, W: 1.95, lo: 0.25, R: 0.33, ax: [-1.45, 1.6], van: true, body: [[-2.42, 0.8, 0.95], [-2.4, 1.05, 0.98], [-2.2, 1.12, 1], [0, 1.12, 1], [1.3, 1.1, 1], [1.85, 0.98, 0.98], [2.28, 0.84, 0.93], [2.42, 0.62, 0.86]], cab: [-2.38, 1.62, -2.34, 0.85, 1.96] },
  cab: { L: 4.6, W: 1.85, lo: 0.22, R: 0.34, ax: [-1.4, 1.45], body: [[-2.3, 0.68, 0.86], [-2.25, 0.98, 0.93], [-2.0, 1.06, 0.98], [-0.6, 1.07, 1], [0.9, 1.05, 1], [1.55, 0.98, 0.97], [2.12, 0.86, 0.9], [2.3, 0.6, 0.8]], cab: [-2.05, 1.12, -1.62, 0.5, 1.82] },
};
// the painted sheet: a car's side seen square on (u: back to front, v: ground to 1.25 m), white where the tint colours it
const VZ = 1.25;
export function drawPaint() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d'), Y = (z) => 128 - (z / VZ) * 128; g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#c4c4c4'; g.fillRect(0, Y(0.36), 512, 128); g.fillStyle = '#e2e2e2'; g.fillRect(0, Y(0.4), 512, 5); // the sill and bumpers turn under
  g.strokeStyle = '#6d6d6d'; g.lineWidth = 2; for (const u of [0.285, 0.485, 0.7]) { g.beginPath(); g.moveTo(u * 512, Y(0.88)); g.lineTo(u * 512, Y(0.34)); g.stroke(); } g.beginPath(); g.moveTo(0.285 * 512, Y(0.34)); g.lineTo(0.7 * 512, Y(0.34)); g.stroke();
  g.fillStyle = '#8a8a8a'; for (const u of [0.31, 0.51]) g.fillRect(u * 512, Y(0.8), 20, 4); return c;
}
// a grid of points as one smooth surface; `mid`: a point inside it (the normals point away from that)
function loft(q, rows, mid, st) {
  const m = q.m, b = m.pos.length / 3, R = rows.length, K = rows[0].length, sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], [, , , c, s] = q.o;
  rows.forEach((row, i) => row.forEach((p, j) => {
    const u = sub(rows[Math.min(R - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]), v = sub(row[Math.min(K - 1, j + 1)], row[Math.max(0, j - 1)]); let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const l = Math.hypot(...n), o = sub(p, mid(p)); if (l < 1e-9) n = o; const d = (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0 ? -1 : 1) / (Math.hypot(...n) || 1);
    const w = q.P(p); q.f.push(m.pos, w[0], w[1], w[2]); m.nor.push(...q.f.dir((n[0] * c - n[1] * s) * d, (n[0] * s + n[1] * c) * d, n[2] * d)); m.st.push(...st(p)); }));
  for (let i = 0; i < R - 1; i++) for (let j = 0; j < K - 1; j++) { const a = b + i * K + j; m.idx.push(a, a + 1, a + K + 1, a, a + K + 1, a + K); }
}
// a wheel at the body's side s, in a dark arch cut off at the sill
function wheel(o, x, s, hw, R, lo) { const y = s * (hw + 0.012), n = [0, s, 0], N = 12, A = R + 0.065, a0 = Math.asin(Math.max(-1, Math.min(1, (lo - R) / A))), disc = (r, yy, k, from, to, tex) => { const P = [], U = []; for (let i = 0; i < N; i++) { const a = from + ((to - from) * i) / (tex ? N : N - 1); P.push([x + Math.cos(a) * r, yy, R + Math.sin(a) * r]); U.push(tex ? [0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49] : [0.5, 0.5]); } o.face(P, n, k, U); };
  disc(A, y, 'black', a0, Math.PI - a0, false); disc(R, y + s * 0.016, 'wheel', 0, 6.2832, true); o.rod([x, s * (hw - 0.2), R], [x, y + s * 0.015, R], R, R, 'black', 12, false); }
// a red double decker: a box with rounded corners and roof edges, its painted panels on the flat parts
export function buildBus(o) {
  const L = 5.4, W = 1.26, r = 0.26, z0 = 0.3, z1 = 4.06, ZT = 4.32, K = 4, ring = []; // [x, y, nx, ny]
  for (const [cx, cy, a0] of [[L - r, -W + r, -Math.PI / 2], [L - r, W - r, 0], [-L + r, W - r, Math.PI / 2], [-L + r, -W + r, Math.PI]]) for (let i = 0; i <= K; i++) { const a = a0 + (i / K) * (Math.PI / 2); ring.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  const n = ring.length, v = (z1 - z0) / (ZT - z0), P = [[0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]], flat = { [K]: ['busFront', (W - r) / (2 * W)], [2 * K + 1]: ['busSide', 0], [3 * K + 2]: ['busBack', 0], [4 * K + 3]: ['busSide', 0] };
  const RZ = [[z1, 0, 0.35], [4.2, 0.07, 0.8], [ZT - 0.02, 0.24, 1]]; // the roof's edge: height, how far in, how much it faces up
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], N = [[a[2], a[3], 0], [b[2], b[3], 0], [b[2], b[3], 0], [a[2], a[3], 0]], k = flat[i]?.[0];
    // (a panel runs its whole side; the corners take its ends off. The far side's lettering still reads left to right: u from x)
    const u = (p) => (k === 'busSide' ? p[0] / (2 * L) + 0.5 : k === 'busFront' ? p[1] / (2 * W) + 0.5 : 0.5 - p[1] / (2 * W)); o.face([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]], N, k || 'red', k ? [[u(a), 0], [u(b), 0], [u(b), v], [u(a), v]] : P);
    for (let q = 0; q < 2; q++) { const [ha, ia, ta] = RZ[q], [hb, ib, tb] = RZ[q + 1], pt = (p, h, d) => [p[0] - p[2] * d, p[1] - p[3] * d, h], nn = (p, t) => { const l = Math.hypot(1 - t, t) || 1; return [(p[2] * (1 - t)) / l, (p[3] * (1 - t)) / l, t / l]; }; o.face([pt(a, ha, ia), pt(b, ha, ia), pt(b, hb, ib), pt(a, hb, ib)], [nn(a, ta), nn(b, ta), nn(b, tb), nn(a, tb)], 'red', P); } }
  o.face(ring.map((p) => [p[0] - p[2] * 0.24, p[1] - p[3] * 0.24, ZT - 0.02]), [0, 0, 1], 'white', ring.map(() => [0.5, 0.5]));
  for (const s of [-1, 1]) { o.box(-3.6, Math.min(s * W, s * (W + 0.02)), 2.4, 1.8, Math.max(s * W, s * (W + 0.02)), 2.77, { x: 'red', X: 'red', y: 'ad', Y: 'ad', Z: 'red' }); for (const x of [-3.2, 3.13]) wheel(o, x, s, W, 0.48, z0); o.rod([L - 0.1, s * (W - 0.12), 2.35], [L + 0.18, s * (W + 0.16), 2.2], 0.025, 0.025, 'black', 5, false); o.box(L + 0.12, Math.min(s * (W + 0.04), s * (W + 0.26)), 1.75, L + 0.2, Math.max(s * (W + 0.04), s * (W + 0.26)), 2.2, 'black'); }
  o.box(-L * 0.95, -W * 0.9, 0.2, L * 0.95, W * 0.9, 0.32, 'black');
}
export function buildCar(q, o, type) {
  const t = TYPES[type], hw = t.W / 2, { lo, L } = t, st = (p) => [Math.max(0.004, Math.min(0.996, p[0] / L + 0.5)), Math.max(0.01, Math.min(0.99, p[2] / VZ))], plain = () => [0.1, 0.8];
  // ---------- the body: each cross-section from one sill over the top to the other
  const sec = ([x, z, k]) => { const w = hw * k, H = [[w * 0.93, lo], [w, lo + (z - lo) * 0.3], [w * 0.995, lo + (z - lo) * 0.72], [w * 0.95, z - 0.03], [w * 0.8, z + 0.012], [0, z + 0.035]]; return [...H.map(([y, h]) => [x, -y, h]), ...H.slice(0, -1).reverse().map(([y, h]) => [x, y, h])]; };
  const S = t.body.map(sec), inside = (p) => [p[0] * 0.8, 0, 0.55]; loft(q, S, inside, st);
  for (const e of [S[0], S.at(-1)]) { const x = e[0][0], z = Math.max(...e.map((p) => p[2])), n = [Math.sign(x), 0, 0], y = Math.abs(e[1][1]); loft(q, [e, e.map((p) => [x + n[0] * 0.001, p[1] * 0.02, lo + (z - lo) * 0.5])], () => [0, 0, 0.5], st); // the closed end
    const X = x + n[0] * 0.012, F = n[0] > 0, P = (y0, z0, y1, z1, k) => o.face([[X, y0, z0], [X, y1, z0], [X, y1, z1], [X, y0, z1]], n, k); P(-y * 0.93, lo + 0.01, y * 0.93, lo + 0.13, 'black'); if (F) P(-y * 0.55, lo + 0.17, y * 0.55, z - 0.06, 'black'); const pz = F ? lo + 0.16 : (lo + z) / 2 - 0.02; o.face([[X + n[0] * 0.012, -0.26, pz], [X + n[0] * 0.012, 0.26, pz], [X + n[0] * 0.012, 0.26, pz + 0.11], [X + n[0] * 0.012, -0.26, pz + 0.11]], n, F ? 'white' : 'plate'); }
  // lamps wrap round the corners: on the slope between the last two sections
  for (const [i, j, k] of [[S.length - 1, S.length - 2, 'lamp'], [0, 1, 'tail']]) for (const s of [0, 1]) { const g = (r, c) => { const p = S[r][s ? 10 - c : c]; return p; }, mix = (a, b, f) => a.map((v, d) => v + (b[d] - v) * f), a = mix(g(i, 2), g(i, 1), 0.35), b = mix(g(i, 3), g(i, 2), 0.15), c = mix(b, g(j, 3), 0.75), d = mix(a, g(j, 2), 0.75), out = [Math.sign(S[i][0][0]) * 0.012, (s ? 1 : -1) * 0.014, 0.004], T = [a, d, c, b].map((p) => p.map((v, e) => v + out[e])); o.face(T, [Math.sign(out[0]) * 0.7, (s ? 1 : -1) * 0.7, 0.1], k); const yi = a[1] * 0.62, fx = S[i][0][0] + out[0]; o.face([[fx, a[1], a[2]], [fx, yi, a[2] + 0.02], [fx, yi, b[2] - 0.02], [fx, b[1], b[2]]], [Math.sign(out[0]), 0, 0], k); }
  // ---------- the cabin: rings from the waist to the roof
  const [b0, b1, r0, r1, top] = t.cab, zb = t.body[3][1] - 0.02, wb = hw * 0.93, wr = hw * (t.van ? 0.86 : 0.74), ring = (x0, x1, w, z, c = 0.09) => [[x0 + c, -w], [x1 - c, -w], [x1, -w + c * 1.6], [x1, w - c * 1.6], [x1 - c, w], [x0 + c, w], [x0, w - c * 1.6], [x0, -w + c * 1.6], [x0 + c, -w]].map(([x, y]) => [x, y, z]);
  const zf = top - 0.075, rows = [ring(b0, b1, wb, zb), ring(r0, r1, wr, zf), ring(r0 + 0.07, r1 - 0.1, wr - 0.07, top - 0.018), ring(r0 + 0.35, r1 - 0.4, wr * 0.45, top)], mid = (p) => [Math.max(r0 + 0.3, Math.min(r1 - 0.3, p[0])), 0, zb]; loft(q, rows, mid, plain); q.face(rows[3].slice(0, 8), [0, 0, 1], null, rows[3].slice(0, 8).map(() => [0, 0]));
  // panes a centimetre proud of it. (x, z) of the cabin's front and back edges at a height; the side leans in with height
  const at = (z) => { const f = (z - zb) / (zf - zb); return [b0 + (r0 - b0) * f, b1 + (r1 - b1) * f, wb + (wr - wb) * f + 0.012]; }, z0 = zb + 0.07, z1 = zf - 0.035, lean = (wb - wr) / (zf - zb);
  const lowE = at(z0), upE = at(z1), pane = (u0, u1, sl0 = u0, sl1 = u1) => { for (const s of [-1, 1]) o.face([[u0, s * lowE[2], z0], [u1, s * lowE[2], z0], [sl1, s * upE[2], z1], [sl0, s * upE[2], z1]], [0, s, lean], 'pane'); }, B = (lowE[0] + lowE[1]) / 2 - 0.05, G = 0.17;
  if (t.van) pane(0.42, lowE[1] - G, 0.42, upE[1] - G); else { pane(B + 0.05, lowE[1] - G, B + 0.05, upE[1] - G * 0.9); pane(lowE[0] + G * 1.3, B - 0.05, upE[0] + G, B - 0.05); }
  for (const [e, s] of [[1, 1], [0, -1]]) { const xl = lowE[e] + s * 0.03, xu = upE[e] + s * 0.03, yl = lowE[2] - 0.13, yu = upE[2] - 0.13; o.face([[xl, -yl, z0], [xl, yl, z0], [xu, yu, z1], [xu, -yu, z1]], [s * (z1 - z0), 0, Math.abs(xl - xu)], 'pane'); }
  for (const s of [-1, 1]) { const x = lowE[1] - 0.3, y = s * (hw + 0.02); q.box(x, Math.min(y, y + s * 0.14), zb + 0.05, x + 0.09, Math.max(y, y + s * 0.14), zb + 0.16, {}); } // mirrors
  // ---------- wheels in their arches, the dark underneath
  o.box(-L * 0.42, -hw * 0.84, lo - 0.07, L * 0.42, hw * 0.84, lo + 0.03, 'black');
  for (const x of t.ax) for (const s of [-1, 1]) wheel(o, x, s, hw, t.R, lo);
  if (type === 'cab') { o.box(0.1, -0.3, top - 0.02, 0.32, 0.3, top + 0.13, 'amber'); }
}
export const pickCar = (r) => { const v = r(); return v < 0.4 ? 'hatch' : v < 0.62 ? 'saloon' : v < 0.9 ? 'suv' : 'van'; };
