// The true shape of a city's streets (2026-12-22): one kerb line per side of every road, worked out once and used for
// everything that follows it (the painted tarmac, kerbs, gutters, yellow lines: paintcity.js; the raised pavements: world.js).
// Before, tarmac was a stroke of each road's own width, so junctions were notched where widths changed and corners were
// the overlap of two round caps. Here, at every junction, each pair of neighbouring roads shares a corner: a curve where
// they meet at an angle, an easing of width where one runs straight into the other. Plain metres, no Cesium (workers).
//   roads: [{ P: [[x, y]], hw, a, b (junctions), city (has kerbs) }] -> new RoadShape(roads)
//   .corners(i, end) -> [{ x: [X], t1, t2, curve: [[x, y, nx, ny]] }]   .side(i, s) -> [[x, y, nx, ny]] kerb line (s = 1 right, -1 left)
const len = (P) => { let L = 0; for (let k = 1; k < P.length; k++) L += Math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]); return L; };
export class RoadShape {
  constructor(roads) {
    this.R = roads; this.L = roads.map((r) => len(r.P)); this.at = new Map(); this.ends = new Map(); this.cache = new Map(); this.cs = new Map();
    roads.forEach((r, i) => { if (!r.city || r.P.length < 2) return; for (const [j, end] of [[r.a, 0], [r.b, 1]]) { if (!this.at.has(j)) this.at.set(j, []); this.at.get(j).push([i, end]); } });
    // every carriageway's centre line in a 16 m grid (a kerb never stands on another road's tarmac)
    this.G = new Map(); roads.forEach((r, i) => { if (!r.city || r.over) return; for (let k = 1; k < r.P.length; k++) { const a = r.P[k - 1], b = r.P[k], x0 = Math.floor((Math.min(a[0], b[0]) - 7) / 16), x1 = Math.floor((Math.max(a[0], b[0]) + 7) / 16), y0 = Math.floor((Math.min(a[1], b[1]) - 7) / 16), y1 = Math.floor((Math.max(a[1], b[1]) + 7) / 16); for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const q = x * 1e6 + y; let l = this.G.get(q); if (!l) this.G.set(q, (l = [])); l.push([a[0], a[1], b[0], b[1], r.hw, i]); } } });
  }
  covered(x, y, i, m) { for (const [ax, ay, bx, by, hw, j] of this.G.get(Math.floor(x / 16) * 1e6 + Math.floor(y / 16)) || []) { if (j === i) continue; const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1))); if (Math.hypot(x - ax - vx * t, y - ay - vy * t) < hw + m) return true; } return false; }
  // the direction a road leaves a junction in (over its first ~7 m)
  dir(i, end) { const P = this.R[i].P, n = P.length; let k = 1, acc = 0; const q = (m) => P[end ? n - 1 - m : m]; while (k < n - 1 && (acc += Math.hypot(q(k)[0] - q(k - 1)[0], q(k)[1] - q(k - 1)[1])) < 7) k++; const dx = q(k)[0] - q(0)[0], dy = q(k)[1] - q(0)[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; }
  // the junction's corners: between each road and the next one round (anticlockwise)
  junction(j) {
    if (this.cs.has(j)) return this.cs.get(j);
    const legs = (this.at.get(j) || []).map(([i, end]) => { const D = this.dir(i, end), P = this.R[i].P; return { i, end, D, an: Math.atan2(D[1], D[0]), hw: this.R[i].hw, J: end ? P[P.length - 1] : P[0], L: this.L[i] }; }).sort((a, b) => a.an - b.an), out = [];
    if (legs.length >= 2) for (let k = 0; k < legs.length; k++) {
      const A = legs[k], B = legs[(k + 1) % legs.length]; let th = B.an - A.an; if (th <= 0) th += 2 * Math.PI; if (A === B) continue;
      // A's left kerb and B's right kerb (looking out from the junction) meet round this corner
      const nA = [-A.D[1], A.D[0]], nB = [B.D[1], -B.D[0]], J = A.J, c = { A, B, th, tA: 0, tB: 0, curve: null, X: null };
      if (th > 0.3 && th < 2.75) { // an angle: rounded, 5.5 m where big roads meet, 3 m in narrow streets
        const s = Math.sin(th), r = Math.max(2.5, Math.min(6, (A.hw + B.hw) * 0.75)), xa = (B.hw + A.hw * Math.cos(th)) / s, xb = (A.hw + B.hw * Math.cos(th)) / s; // how far along each road its kerb reaches the other's
        const t = Math.min(r / Math.tan(th / 2), 14, Math.max(0.5, A.L * 0.48 - xa), Math.max(0.5, B.L * 0.48 - xb)); c.X = [J[0] + A.D[0] * xa + nA[0] * A.hw, J[1] + A.D[1] * xa + nA[1] * A.hw]; c.tA = Math.max(0, xa + t); c.tB = Math.max(0, xb + t);
        const T1 = [c.X[0] + A.D[0] * t, c.X[1] + A.D[1] * t], T2 = [c.X[0] + B.D[0] * t, c.X[1] + B.D[1] * t]; c.curve = [];
        for (let m = 0; m <= 8; m++) { const u = m / 8, v = 1 - u, x = v * v * T1[0] + 2 * u * v * c.X[0] + u * u * T2[0], y = v * v * T1[1] + 2 * u * v * c.X[1] + u * u * T2[1], dx = 2 * v * (c.X[0] - T1[0]) + 2 * u * (T2[0] - c.X[0]), dy = 2 * v * (c.X[1] - T1[1]) + 2 * u * (T2[1] - c.X[1]), l = Math.hypot(dx, dy) || 1; c.curve.push([x, y, -dy / l, dx / l]); }
        // (the normal must point into the pavement: away from the junction)
        const mid = c.curve[4]; if ((mid[0] - J[0]) * mid[2] + (mid[1] - J[1]) * mid[3] < 0) for (const q of c.curve) { q[2] = -q[2]; q[3] = -q[3]; }
      } else if (th >= 2.75 && th < 3.6) c.ease = Math.max(A.hw, B.hw); // straight on: the narrower eases out to the wider over 12 m
      else if (th >= 3.6) { // the outside of a bend: the kerb carries on round it, centred on the junction
        const a0 = Math.atan2(nA[1], nA[0]), sw = th - Math.PI; c.X = [J[0], J[1]]; c.curve = [];
        for (let m = 0; m <= 8; m++) { const u = m / 8, a = a0 + sw * u, h = A.hw + (B.hw - A.hw) * u; c.curve.push([J[0] + Math.cos(a) * h, J[1] + Math.sin(a) * h, Math.cos(a), Math.sin(a)]); }
      }
      out.push(c);
    }
    this.cs.set(j, out); return out;
  }
  // one side's kerb line, from the first corner to the last, points every ~3 m with the outward normal
  side(i, s) {
    const key = i * 2 + (s > 0 ? 1 : 0); if (this.cache.has(key)) return this.cache.get(key);
    const r = this.R[i], L = this.L[i]; let t0 = 0, t1 = 0, e0 = null, e1 = null;
    // (at the start junction, looking out: the road's left is s = -1; at the end, looking out backwards: its left is s = 1)
    for (const c of this.junction(r.a)) { if (c.A.i === i && c.A.end === 0 && s < 0) { t0 = c.tA; e0 = c.ease; } if (c.B.i === i && c.B.end === 0 && s > 0) { t0 = c.tB; e0 = c.ease; } }
    for (const c of this.junction(r.b)) { if (c.A.i === i && c.A.end === 1 && s > 0) { t1 = c.tA; e1 = c.ease; } if (c.B.i === i && c.B.end === 1 && s < 0) { t1 = c.tB; e1 = c.ease; } }
    const out = [], ease = (d, w) => (w && w > r.hw && d < 12 ? (w - r.hw) * (0.5 + 0.5 * Math.cos((Math.PI * d) / 12)) : 0);
    if (L - t0 - t1 > 0.5) { const n = Math.max(1, Math.ceil((L - t0 - t1) / 3)); let k = 1, acc = 0;
      for (let m = 0; m <= n; m++) { const d = t0 + ((L - t0 - t1) * m) / n; while (k < r.P.length - 1 && (acc + Math.hypot(r.P[k][0] - r.P[k - 1][0], r.P[k][1] - r.P[k - 1][1]) < d || Math.hypot(r.P[k][0] - r.P[k - 1][0], r.P[k][1] - r.P[k - 1][1]) < 0.01)) { acc += Math.hypot(r.P[k][0] - r.P[k - 1][0], r.P[k][1] - r.P[k - 1][1]); k++; }
        const a = r.P[k - 1], b = r.P[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, f = Math.min(1, (d - acc) / l), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l; let nx = uy * s, ny = -ux * s;
        // (round a bend: the normal eased between the two pieces)
        const o = f > 0.5 ? r.P[k + 1] : r.P[k - 2], q = f > 0.5 ? b : a; if (o) { const vx = f > 0.5 ? o[0] - q[0] : q[0] - o[0], vy = f > 0.5 ? o[1] - q[1] : q[1] - o[1], vl = Math.hypot(vx, vy) || 1, w = Math.max(0, 0.5 - (Math.abs(f - (f > 0.5 ? 1 : 0)) * l) / 8); nx = nx * (1 - w) + (vy / vl) * s * w; ny = ny * (1 - w) + (-vx / vl) * s * w; const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl; }
        const h = r.hw + Math.max(ease(d, e0), ease(L - d, e1)); out.push([a[0] + ux * f * l + nx * h, a[1] + uy * f * l + ny * h, nx, ny]); } }
    this.cache.set(key, out); return out;
  }
  // kerb lines ready to draw for a road: both sides, cut where another road's tarmac covers them
  kerbs(i) {
    const r = this.R[i]; if (r.kerbs) return r.kerbs; const out = [];
    r.thin = []; // (islands under 1.2 m across are tarmac, not two kerbs back to back: runs for the painter)
    for (const s of [-1, 1]) { let cur = [], th = []; const flush = () => { if (th.length > 1) r.thin.push(th); th = []; }; for (const p of this.side(i, s)) { const cov = this.covered(p[0], p[1], i, -0.12), thin = !cov && this.covered(p[0] + p[2] * 1.2, p[1] + p[3] * 1.2, i, 0); if (thin) th.push(p); else flush(); if (cov || thin) { if (cur.length > 1) out.push(cur); cur = []; } else cur.push(p); } flush(); if (cur.length > 1) out.push(cur); }
    return (r.kerbs = out);
  }
  // the rounded corners at a junction: { X, curve } (tarmac fills between the curve and X), cut the same way
  corners(j) { return this.junction(j).filter((c) => c.curve && !this.covered(c.curve[4][0], c.curve[4][1], -1, -0.15) && !this.covered(c.curve[4][0] + c.curve[4][2] * 1.2, c.curve[4][1] + c.curve[4][3] * 1.2, -1, 0)); }
  // (corners whose island is too thin: the painter lays tarmac there)
  thinCorners(j) { return this.junction(j).filter((c) => c.curve && !this.covered(c.curve[4][0], c.curve[4][1], -1, -0.15) && this.covered(c.curve[4][0] + c.curve[4][2] * 1.2, c.curve[4][1] + c.curve[4][3] * 1.2, -1, 0)); }
}
