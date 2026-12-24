// Moving traffic (2026-12-22, London): a small pool of cars, cabs, vans and buses, each built once (citycars.js) and then only
// moved by its matrix. They keep left along the main roads' real lines, obey the one-ways, stop at the red lights that are
// drawn (world.js idx.stops) and behind each other, slow for bends, and give way to the rider everywhere: nothing comes up
// behind inside the camera's distance, what is ahead on the rider's own side keeps moving, crossing traffic waits.
import { C, state, route, store } from './core.js';
import { viewer } from './scenery.js';
import { cityLooks } from './citybuild.js';
import { cityLife } from './citylife.js';
import { SUN } from './citylight.js';

const MAIN = /^(trunk|primary|secondary|tertiary)(_link)?$/, SIDE = /^(unclassified|residential|living_street)$/;
const KINDS = ['car', 'bus', 'cab', 'car', 'car', 'cab', 'car', 'bus', 'car', 'car', 'cab', 'car', 'bus', 'car', 'car', 'car'];
const SIZE = { car: [4.4, 1.9], cab: [4.6, 1.9], bus: [10.8, 2.55] }, HIGH = { car: 1.5, cab: 1.8, bus: 4.3 };
const T = { idx: null, cars: [], prims: [], net: null, last: 0, tryAt: 0 };
export const traffic = T; // (for looking at from tests)

const count = () => { const g = state.gpu; if (!g || g.software || store.get('traffic', '1') === '0') return 0; /* (rw.traffic = 0: none) */ return g.name === 'mobile' ? 6 : g.tier <= 1 ? 8 : KINDS.length; };
export function clearTraffic() { for (const p of T.prims) viewer?.scene.primitives.remove(p); T.idx = null; T.cars = []; T.prims = []; T.net = null; T.me = null; T.tryAt = 0; }

// the streets: per junction the ways out, per edge its line in metres
function network(W, idx) {
  const R = W.roads, out = new Map(), add = (j, s) => { if (!out.has(j)) out.set(j, []); out.get(j).push(s); }, main = [];
  R.edges.forEach((e, i) => {
    const m = MAIN.test(e.hw); if ((!m && !SIDE.test(e.hw)) || e.deckModel || e.dead || e.pts.length < 2) return;
    if (e.oneway !== -1) add(e.a, { i, rev: false }); if (e.oneway !== 1) add(e.b, { i, rev: true });
    if (m && e.pts.length > 1) { const q = e.pts[e.pts.length >> 1], [x, y] = idx.xy(q[0], q[1]); main.push({ i, x, y }); }
  });
  return { E: R.edges, out, main, lines: new Map() };
}
const line = (s) => { const k = s.i * 2 + (s.rev ? 1 : 0); let L = T.net.lines.get(k); if (!L) { const p = T.net.E[s.i].pts.map((q) => [...T.idx.xy(q[0], q[1]), q[2]]); L = s.rev ? p.reverse() : p; if (T.net.lines.size > 1500) T.net.lines.clear(); T.net.lines.set(k, L); } return L; };
const endOf = (s) => (s.rev ? T.net.E[s.i].a : T.net.E[s.i].b), hyp = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const way = (P, end) => { const n = P.length; let a, b; if (end) { b = P[n - 1]; a = P[n - 2]; for (let k = n - 2; k >= 0 && hyp(P[k], b) < 12; k--) a = P[Math.max(0, k - 1)]; } else { a = P[0]; b = P[1]; for (let k = 1; k < n && hyp(a, P[k]) < 12; k++) b = P[Math.min(n - 1, k + 1)]; } return Math.atan2(b[1] - a[1], b[0] - a[0]); };
const norm = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// how far left of the road's middle this one drives
function laneOf(e, c) {
  const w = e.w || 6; if (SIDE.test(e.hw)) return 0; // (parked cars both sides)
  if (e.oneway === 1 || e.oneway === -1) return w > 10.5 ? (c.lane > 0 ? 0 : -3) : w >= 6.4 ? (c.lane * w) / 4 : 0; // (over 10.5 m: buses stand at the stops)
  return w > 10.5 ? 1.55 : Math.max(1.2, w / 4);
}
function shifted(P, o) {
  return P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = hyp(a, b) || 1; return [p[0] - ((b[1] - a[1]) / l) * o, p[1] + ((b[0] - a[0]) / l) * o, p[2]]; });
}
// a line without its first a and last b metres
function trimmed(P, a, b) {
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + hyp(P[i - 1], P[i])); const L = D.at(-1); if (L - a - b < 0.5) { const m = L / 2; a = m - 0.2; b = m - 0.2; } if (L < 0.5) return [P[0], P.at(-1)];
  const at = (d) => { let i = 1; while (i < P.length - 1 && D[i] < d) i++; const t = (d - D[i - 1]) / (D[i] - D[i - 1] || 1); return P[i - 1].map((v, k) => v + (P[i][k] - v) * t); };
  const lo = Math.max(0, a), hi = Math.min(L, L - b); return [at(lo), ...P.filter((_, i) => D[i] > lo + 0.3 && D[i] < hi - 0.3), at(hi)];
}
function push(c, p) { const q = c.path.at(-1); if (!q) { c.path.push(p); c.D.push(0); return; } const d = hyp(q, p); if (d > 0.05) { c.path.push(p); c.D.push(c.D.at(-1) + d); } }
// the next street on the path: its lane, joined to the last one by a curve across the junction
function extend(c, s) {
  const e = T.net.E[s.i], P = shifted(line(s), laneOf(e, c)), r = Math.min(9, Math.max(3, (e.w || 6) * 0.8)), body = trimmed(P, c.path.length ? r : 0, r);
  if (c.path.length) {
    const a = c.path.at(-1), a0 = c.path.at(-2) || a, b = body[0], b1 = body[1], ta = Math.atan2(a[1] - a0[1], a[0] - a0[0]), tb = Math.atan2(b1[1] - b[1], b1[0] - b[0]), g = hyp(a, b), k = g * 0.38;
    const p1 = [a[0] + Math.cos(ta) * k, a[1] + Math.sin(ta) * k], p2 = [b[0] - Math.cos(tb) * k, b[1] - Math.sin(tb) * k], n = Math.max(3, Math.ceil(g / 1.5));
    for (let i = 1; i < n; i++) { const t = i / n, u = 1 - t, m = (A, B, G, H) => u * u * u * A + 3 * u * u * t * B + 3 * u * t * t * G + t * t * t * H; push(c, [m(a[0], p1[0], p2[0], b[0]), m(a[1], p1[1], p2[1], b[1]), a[2] + (b[2] - a[2]) * t]); }
  }
  const k0 = Math.max(0, c.path.length - 1); for (const p of body) push(c, p);
  // the lights on it: where along the path each stop line is
  for (const q of T.idx.stops?.get(s.i) || []) {
    let best = null; for (let i = Math.max(1, k0); i < c.path.length; i++) { const a = c.path[i - 1], b = c.path[i], vx = b[0] - a[0], vy = b[1] - a[1], l2 = vx * vx + vy * vy || 1; if (vx * q.tx + vy * q.ty <= 0) continue; const t = Math.max(0, Math.min(1, ((q.x - a[0]) * vx + (q.y - a[1]) * vy) / l2)), d = Math.hypot(q.x - a[0] - vx * t, q.y - a[1] - vy * t); if (!best || d < best.d) best = { d, s: c.D[i - 1] + t * Math.sqrt(l2) }; }
    if (best && best.d < 9) c.stops.push({ s: best.s, ph: q.ph });
  }
  c.stops.sort((a, b) => a.s - b.s); c.step = s;
}
function onward(c) {
  const s = c.step, inA = way(line(s), true), opts = []; for (const o of T.net.out.get(endOf(s)) || []) { if (o.i === s.i) continue; const e = T.net.E[o.i], t = Math.abs(norm(way(line(o), false) - inA)); if (t > 2.1) continue; const m = MAIN.test(e.hw); if (c.kind === 'bus' && (!m || t > 1.75)) continue; opts.push([o, (m ? 1 : 0.02) * (0.15 + Math.max(0, Math.cos(t))) * (e.name && e.name === T.net.E[s.i].name ? 2 : 1)]); }
  if (!opts.length) return false; let r = Math.random() * opts.reduce((t, q) => t + q[1], 0); for (const [o, w] of opts) if ((r -= w) <= 0) { extend(c, o); return true; } extend(c, opts[0][0]); return true;
}
function at(c, s) { const { path: P, D } = c; let lo = 1, hi = D.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (D[m] < s) lo = m + 1; else hi = m; } const a = P[lo - 1], b = P[lo], t = Math.max(0, Math.min(1, (s - D[lo - 1]) / (D[lo] - D[lo - 1] || 1))); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }

// ---------- the bodies: built at the world's middle, once ----------
function build(kind, n) {
  const { ll } = T.idx, looks = cityLooks(viewer.scene.context), prims = [], [L, W] = SIZE[kind];
  const add = (geometry, appearance, color) => prims.push(viewer.scene.primitives.add(new C.Primitive({ geometryInstances: new C.GeometryInstance({ geometry, attributes: color ? { color: new C.ColorGeometryInstanceAttribute(...color, 1) } : {} }), appearance, asynchronous: false, allowPicking: false, compressVertices: false, show: false })));
  for (const q of cityLife([[kind, 0, 0, 0, 7919 * (n + 3), 0]], ll)) add(q.geometry, looks[q.look], q.tint.map((v) => Math.min(1, v * 0.9)));
  const [la, lo] = ll(0, 0), base = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(lo, la, 0)), inv = C.Matrix4.inverseTransformation(base, new C.Matrix4());
  // a soft patch underneath (st.x: how dark, falling off over the outer ring)
  const pos = [], nor = [], st = [], idx = [], N = 20, up = C.Matrix4.multiplyByPointAsVector(base, new C.Cartesian3(0, 0, 1), new C.Cartesian3());
  for (let r = 0; r < 3; r++) for (let i = 0; i < N; i++) { const a = (i / N) * 2 * Math.PI, sq = (v) => Math.sign(v) * Math.sqrt(Math.abs(v)), g = [0, -0.15, 0.55][r], p = C.Matrix4.multiplyByPoint(base, new C.Cartesian3(r ? sq(Math.cos(a)) * (L / 2 + g) : 0, r ? sq(Math.sin(a)) * (W / 2 + g) : 0, 0), new C.Cartesian3()); pos.push(p.x, p.y, p.z); nor.push(up.x, up.y, up.z); st.push(r < 2 ? 1 : 0, 0); if (r) { const j = (i + 1) % N, A = (r - 1) * N, B = r * N; idx.push(A + i, B + i, B + j, A + i, B + j, A + j); } }
  const at3 = (n2, v, Ty, dt) => new C.GeometryAttribute({ componentDatatype: dt, componentsPerAttribute: n2, values: new Ty(v) });
  add(new C.Geometry({ attributes: { position: at3(3, pos, Float64Array, C.ComponentDatatype.DOUBLE), normal: at3(3, nor, Float32Array, C.ComponentDatatype.FLOAT), st: at3(2, st, Float32Array, C.ComponentDatatype.FLOAT) }, indices: new Uint16Array(idx), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(pos) }), looks.shade, null);
  T.prims.push(...prims); return { kind, n, prims, shade: prims.at(-1), inv, L, on: false, lane: n % 3 ? 1 : -1, cruise: kind === 'bus' ? 7.6 : 8.6 + (n % 5) * 0.55 };
}
const M1 = new C.Matrix4(), HP = new C.HeadingPitchRoll();
function draw(c, off) {
  const f = at(c, c.s + c.L * 0.3), b = at(c, Math.max(0, c.s - c.L * 0.3)), h = Math.hypot(f[0] - b[0], f[1] - b[1]) || 1, x = (f[0] + b[0]) / 2, y = (f[1] + b[1]) / 2, z = (f[2] + b[2]) / 2 + off + 0.03;
  c.x = x; c.y = y; c.ux = (f[0] - b[0]) / h; c.uy = (f[1] - b[1]) / h;
  const set = (p, X, Y, Z) => { const [la, lo] = T.idx.ll(X, Y); HP.heading = -Math.atan2(c.uy, c.ux); HP.pitch = Math.atan2(f[2] - b[2], h); HP.roll = 0; C.Transforms.headingPitchRollToFixedFrame(C.Cartesian3.fromDegrees(lo, la, Z), HP, undefined, undefined, M1); p.modelMatrix = C.Matrix4.multiply(M1, c.inv, p.modelMatrix === C.Matrix4.IDENTITY ? new C.Matrix4() : p.modelMatrix); };
  for (const p of c.prims) if (p !== c.shade) set(p, x, y, z);
  const k = (HIGH[c.kind] / Math.tan(SUN.el)) * 0.32, a = SUN.az; set(c.shade, x - Math.sin(a) * k, y - Math.cos(a) * k, z + 0.03);
}
const show = (c, v) => { c.on = v; for (const p of c.prims) p.show = v; };

function spawn(c, me, far) {
  const cam = viewer.camera, [cla, clo] = [C.Math.toDegrees(cam.positionCartographic.latitude), C.Math.toDegrees(cam.positionCartographic.longitude)], [cx, cy] = T.idx.xy(cla, clo), hx = Math.sin(cam.heading), hy = Math.cos(cam.heading), near = [];
  for (const m of T.net.main) { const d = Math.hypot(m.x - me.x, m.y - me.y); if (d < 70 || d > far) continue; const dx = m.x - cx, dy = m.y - cy, dc = Math.hypot(dx, dy), front = (dx * hx + dy * hy) / dc > 0.45; if (front ? dc < 190 : dc < 60) continue; near.push([m.i, front ? 2 : 1]); }
  if (!near.length) return false;
  // (most of them where they'll be met: the roads the rider is about to ride and the ones crossing them)
  const R = []; for (let d = 60; d <= 460; d += 40) { const q = route.at(Math.min(route.length, state.dist + d)); R.push(T.idx.xy(q.lat, q.lon)); } const met = near.filter(([i]) => line({ i, rev: false }).some((p) => R.some((r) => Math.hypot(p[0] - r[0], p[1] - r[1]) < 45)));
  for (let k = 0; k < 6; k++) {
    const from = met.length && Math.random() < 0.7 ? met : near, [i, w] = from[(Math.random() * from.length) | 0]; if (w < 2 && Math.random() < 0.5) continue; const e = T.net.E[i], rev = e.oneway === -1 || (e.oneway !== 1 && Math.random() < 0.5), s = { i, rev };
    c.path = []; c.D = []; c.stops = []; extend(c, s); let guard = 0; while (c.D.at(-1) < 160 && guard++ < 25 && onward(c)); if (c.D.at(-1) < 100) continue;
    c.s = c.L * 0.5 + 0.5; const p = at(c, c.s); if (T.cars.some((o) => o !== c && o.on && Math.hypot(o.x - p[0], o.y - p[1]) < 16)) continue;
    c.v = c.cruise * 0.8; c.still = 0; c.x = p[0]; c.y = p[1]; show(c, true); return true;
  }
  return false;
}

// lit(ph): 0 while that signal shows red (world.js lightState)
export function updateTraffic(W, idx, off, isGreen) {
  const n = count(); if (!n || !Number.isFinite(off) || !viewer) { if (T.idx) clearTraffic(); return; }
  if (T.idx !== idx) { clearTraffic(); T.idx = idx; T.net = network(W, idx); T.last = performance.now(); }
  const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - T.last) / 1000)); T.last = now;
  if (T.cars.length < n) T.cars.push(build(KINDS[T.cars.length], T.cars.length)); // (one a frame)
  const q = route.at(state.dist), [x, y] = idx.xy(q.lat, q.lon), h = route.tangent(state.dist), me = { x, y, ux: Math.sin(h), uy: Math.cos(h) };
  me.v = T.me && dt > 0 ? Math.min(25, Math.hypot(x - T.me.x, y - T.me.y) / dt) : 0; T.me = me; const far = state.gpu.name === 'mobile' ? 330 : 430;
  if (now - T.tryAt > 200) { T.tryAt = now; const c = T.cars.find((o) => !o.on); if (c) spawn(c, me, far); }
  for (const c of T.cars) {
    if (!c.on) continue;
    if (Math.hypot(c.x - x, c.y - y) > far + 60) { show(c, false); continue; }
    if (c.ux === undefined || c.fresh !== c.path) { c.fresh = c.path; draw(c, off); }
    c.waits = null; let want = c.cruise, hurry = false, red = false; const gap = (d) => { want = Math.min(want, Math.sqrt(2 * 2.6 * Math.max(0, d))); };
    // the rider
    const dx = x - c.x, dy = y - c.y, al = dx * c.ux + dy * c.uy, la = Math.abs(dx * c.uy - dy * c.ux), same = c.ux * me.ux + c.uy * me.uy;
    if (same > 0.6 && la < 5) { if (al > 0 && al < 90) gap(al - 42); else if (al <= 0 && al > -45 - me.v) { hurry = true; want = Math.max(want, me.v + 2.5); } } else if (al > -1 && al < 20 && la < (same < -0.7 ? 1.9 : 14)) gap(al - c.L / 2 - 6);
    // the others
    // (whoever is on the way this one will take, looked at along its own path: a bus standing round the bend; then those about
    // to cross it or join it, by turns)
    let ahead = null; for (const o of T.cars) { if (o === c || !o.on || o.ux === undefined) continue; const ex = o.x - c.x, ey = o.y - c.y; if (Math.abs(ex) > 40 || Math.abs(ey) > 40) continue;
      if (!ahead) { ahead = []; for (let d = c.L / 2; d < c.L / 2 + 6 + c.v * 3; d += 1.4) ahead.push([d, ...at(c, c.s + d)]); }
      const sm = c.ux * o.ux + c.uy * o.uy, hl = o.L / 2 - 0.8, wide = (c.kind === 'bus' ? 0.35 : 0) + (o.kind === 'bus' ? 0.35 : 0) + 1.85; let hit = 0;
      for (const [d, px, py] of ahead) { const rx = px - o.x, ry = py - o.y, u = Math.max(-hl, Math.min(hl, rx * o.ux + ry * o.uy)); if (Math.hypot(rx - o.ux * u, ry - o.uy * u) < wide) { hit = d; break; } }
      const a = ex * c.ux + ey * c.uy, behind = -ex * o.ux - ey * o.uy; // (behind: how far this one is in front of the other's nose)
      if (hit) { if (!(sm > 0.5 && a < 0 && behind > 0) && !(o.waits === c && c.still < 6)) { gap(hit - c.L / 2 - 1.8); c.waits = o; } } // (not for one alongside that is further back; two that wait for each other: the first goes)
      else if (o.v > 0.5 && sm > -0.8 && c.still < 9 && o.n < c.n) { let m = 0; for (const [d, px, py] of ahead) { for (const q of [1, 2]) { const z = at(o, Math.min(o.D.at(-1), o.s + o.L / 2 + o.v * q)); if (Math.hypot(px - z[0], py - z[1]) < 2.4) { m = d; break; } } if (m) break; } if (m && !(sm > 0.5 && a < 0)) gap(m - c.L / 2 - 3); } }
    // the lights
    if (!hurry) for (const t of c.stops) { const d = t.s - c.s - c.L / 2 - 0.6; if (d < -1.5 || d > 60) continue; if (!isGreen(t.ph) && d > (c.v * c.v) / 9 - 0.6) { gap(d); red = true; } break; }
    // the bend ahead
    { const s1 = c.s + Math.max(4, c.v * 1.1), A = at(c, s1), B = at(c, s1 + 4), t = Math.abs(norm(Math.atan2(B[1] - A[1], B[0] - A[0]) - Math.atan2(c.uy, c.ux))), R = (s1 + 2 - c.s) / Math.max(0.01, t); want = Math.min(want, Math.max(hurry ? 6 : 3, Math.sqrt(2.4 * R))); }
    c.v = c.v < want ? Math.min(want, c.v + (hurry ? 3 : 1.5) * dt) : Math.max(want, c.v - 5 * dt); if (c.v < 0.05) c.v = 0; c.still = c.v < 0.3 && !red ? c.still + dt : 0;
    const L = c.D.at(-1); if (L - c.s < 120) onward(c);
    if (c.s + c.L < c.D.at(-1)) c.s += c.v * dt; else c.still += dt;
    if (c.still > 20 && Math.hypot(dx, dy) > 60) { show(c, false); continue; }
    if (c.path.length > 400) { let k = 0; while (c.D[k + 1] < c.s - 30) k++; c.path.splice(0, k); c.D.splice(0, k); c.stops = c.stops.filter((t) => t.s > c.s - 10); c.fresh = c.path; }
    draw(c, off);
  }
}
