// People walking along London's pavements (2026-12-22): a small pool, each built once (citylife.js buildWalker) and moved by
// its matrix; the limbs swing in the shader. They keep to the buildings' side of the pavement (the kerb side has the boxes,
// benches and shelters), the two directions a little apart, and turn round at the end of the street.
import { C, state, route, store } from './core.js';
import { viewer } from './scenery.js';
import { cityLooks } from './citybuild.js';
import { buildWalker } from './citylife.js';
import { walkLook } from './citylook.js';

const S = { idx: null, all: [], prims: [], ways: [], look: null, last: 0, tryAt: 0 }, PACE = 1.35;
export const walkers = S;
const count = () => { const g = state.gpu; if (!g || g.software || store.get('traffic', '1') === '0') return 0; return g.name === 'mobile' ? 6 : g.tier <= 1 ? 9 : 16; };
export function clearWalkers() { for (const p of S.prims) viewer?.scene.primitives.remove(p); S.idx = null; S.all = []; S.prims = []; S.ways = []; S.look = null; S.tryAt = 0; }

function streets(W, idx) {
  S.ways = []; for (const e of W.roads.edges) {
    if (e.off || e.tunnel || e.bridge || e.deckModel || e.rb || !((e.pw || 0) >= 2.8)) continue;
    const P = e.pts.map((q) => [...idx.xy(q[0], q[1]), q[2]]); let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (L < 48) continue;
    const m = P[P.length >> 1]; S.ways.push({ e, P, L, x: m[0], y: m[1] });
  }
}
// (a pavement that another street or island cuts into is left alone)
function clear(L) { for (let i = 1; i < L.P.length; i++) { const a = L.P[i - 1], b = L.P[i], n = Math.max(1, Math.ceil((L.D[i] - L.D[i - 1]) / 4)); for (let k = 0; k <= n; k++) { const s = L.D[i - 1] + ((L.D[i] - L.D[i - 1]) * k) / n; if (s < L.a || s > L.b) continue; const r = S.idx.nearRoad(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 14); if (r && r.d < r.hw + 0.5) return false; } } return true; }
// the line walked: `o` metres to one side of the road's middle, from `cut` m in to `cut` m before the end
function lineOf(w, o, cut) {
  const P = w.P.map((p, i) => { const a = w.P[Math.max(0, i - 1)], b = w.P[Math.min(w.P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * o, p[1] + ((b[0] - a[0]) / l) * o, p[2]]; });
  const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return { P, D, a: cut, b: D.at(-1) - cut };
}
function at(c, s) { const { P, D } = c.line; let i = 1; while (i < P.length - 1 && D[i] < s) i++; const t = Math.max(0, Math.min(1, (s - D[i - 1]) / (D[i] - D[i - 1] || 1))), a = P[i - 1], b = P[i]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]; }

function build(n) {
  const { ll } = S.idx, looks = cityLooks(viewer.scene.context), { geometry, fwd } = buildWalker(ll, 104729 * (n + 5)); S.look ||= walkLook(looks.life, fwd);
  const [la, lo] = ll(0, 0), inv = C.Matrix4.inverseTransformation(C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(lo, la, 0)), new C.Matrix4());
  const p = viewer.scene.primitives.add(new C.Primitive({ geometryInstances: new C.GeometryInstance({ geometry, attributes: { color: new C.ColorGeometryInstanceAttribute(0.95, 0.95, 0.95, (n * 0.381) % 1) } }), appearance: S.look, asynchronous: false, allowPicking: false, compressVertices: false, show: false }));
  S.prims.push(p); return { n, p, inv, on: false, pace: 1 };
}
const M = new C.Matrix4(), HP = new C.HeadingPitchRoll(), CG = new C.Cartographic();
function draw(c, off, dt, now) {
  const q = at(c, c.s), h = q[3] + (c.dir < 0 ? Math.PI : 0); if (c.h === undefined) c.h = h; const d = Math.atan2(Math.sin(h - c.h), Math.cos(h - c.h)); c.h += Math.sign(d) * Math.min(Math.abs(d), 4 * dt + (Math.abs(d) < 0.3 ? Math.abs(d) * 0.2 : 0)); c.x = q[0]; c.y = q[1]; c.turning = Math.abs(d) > 0.6;
  const [la, lo] = S.idx.ll(c.x, c.y); if (now > (c.askAt || 0)) { c.askAt = now + 400; CG.longitude = (lo * Math.PI) / 180; CG.latitude = (la * Math.PI) / 180; const g = viewer.scene.globe.getHeight(CG), road = q[2] + off; c.g = g !== undefined && Math.abs(g - road) < 2.5 ? g : road; if (c.z === undefined) c.z = c.g; }
  c.z += (c.g - c.z) * Math.min(1, dt * 5);
  HP.heading = -c.h; HP.pitch = HP.roll = 0; C.Transforms.headingPitchRollToFixedFrame(C.Cartesian3.fromDegrees(lo, la, c.z + 0.02), HP, undefined, undefined, M); c.p.modelMatrix = C.Matrix4.multiply(M, c.inv, c.p.modelMatrix);
}
function spawn(c, me, far) {
  const cam = viewer.camera, k = cam.positionCartographic, [cx, cy] = S.idx.xy(C.Math.toDegrees(k.latitude), C.Math.toDegrees(k.longitude)), hx = Math.sin(cam.heading), hy = Math.cos(cam.heading);
  const near = S.ways.filter((w) => Math.hypot(w.x - me.x, w.y - me.y) < far + 60); if (!near.length) return;
  const R = []; for (let d = 20; d <= 220; d += 25) { const q = route.at(Math.min(route.length, state.dist + d)); R.push(S.idx.xy(q.lat, q.lon)); } const on = near.filter((w) => w.P.some((p) => R.some((r) => Math.hypot(p[0] - r[0], p[1] - r[1]) < 30)));
  for (let i = 0; i < 8; i++) {
    const from = on.length && Math.random() < 0.8 ? on : near, w = from[(Math.random() * from.length) | 0], dir = Math.random() < 0.5 ? 1 : -1, sd = Math.random() < 0.5 ? 1 : -1, o = (w.e.w || 6) / 2 + w.e.pw - 0.75 + (dir * sd > 0 ? 0.25 : -0.25) - Math.random() * 0.1;
    c.line = lineOf(w, sd * o, 13); if (c.line.b - c.line.a < 15 || !clear(c.line)) continue; c.dir = dir; c.s = c.line.a + Math.random() * (c.line.b - c.line.a); const q = at(c, c.s), dx = q[0] - cx, dy = q[1] - cy, dc = Math.hypot(dx, dy), dm = Math.hypot(q[0] - me.x, q[1] - me.y);
    if (dm > far || ((dx * hx + dy * hy) / dc > 0.4 ? dc < 95 : dc < 15) || S.all.some((z) => z !== c && z.on && Math.hypot(z.x - q[0], z.y - q[1]) < 4)) continue; // (never out of thin air close by)
    c.h = c.z = undefined; c.askAt = 0; c.pace = 0.9 + Math.random() * 0.22; c.on = true; c.p.show = true; return;
  }
}
export function updateWalkers(W, idx, off) {
  const n = count(); if (!n || !Number.isFinite(off) || !viewer) { if (S.idx) clearWalkers(); return; }
  if (S.idx !== idx) { clearWalkers(); S.idx = idx; streets(W, idx); S.last = performance.now(); }
  const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - S.last) / 1000)); S.last = now; if (S.all.length < n) S.all.push(build(S.all.length));
  const q = route.at(state.dist), [x, y] = idx.xy(q.lat, q.lon), far = 190; if (now - S.tryAt > 150) { S.tryAt = now; const c = S.all.find((z) => !z.on); if (c) spawn(c, { x, y }, far); }
  if (S.look) S.look.uniforms.walkT = (S.look.uniforms.walkT + dt * PACE * 4.6) % (Math.PI * 2);
  for (const c of S.all) { if (!c.on) continue; if (c.x !== undefined && c.z !== undefined && Math.hypot(c.x - x, c.y - y) > far + 30) { c.on = false; c.p.show = false; continue; }
    if (!c.turning) c.s += c.dir * PACE * c.pace * dt; if (c.s > c.line.b) { c.s = c.line.b; c.dir = -1; } else if (c.s < c.line.a) { c.s = c.line.a; c.dir = 1; } draw(c, off, dt, now); }
}
