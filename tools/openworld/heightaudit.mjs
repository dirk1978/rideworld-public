// Every road of an open world checked for height faults (2026-12-22, the owner: "all of the weird road dropoffs and height
// issues fixed"); bridgecheck.mjs only looks at bridges. Reads the world file and its .dtm grid; changes nothing.
//   step   roads meeting at a junction at different heights (> 0.3 m)
//   steep  a slope over a 10 m chord, along the road and on through each junction (> limit %, default 12)
//   hump   a rise or dip of > 0.45 m against the straight line 12 m either side
//   float  a road (no bridge / tunnel) > 0.8 m above or below the ground model under it
//   ledge  two roads side by side (< 9 m apart, within 30 degrees, same level) with different heights (> 0.3 m)
//   node tools/openworld/heightaudit.mjs <world id or file> [--json out.json] [--top 15] [--steep 12]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), id = args[0], opt = (k, d) => { const i = args.indexOf('--' + k); return i < 0 ? d : args[i + 1]; };
if (!id) { console.error('usage: heightaudit.mjs <world id or file> [--json out] [--top n] [--steep %]'); process.exit(1); }
const file = id.endsWith('.json') ? id : path.join(ROOT, 'data', 'world', id + '.json'), TOP = +opt('top', 15), STEEP = +opt('steep', 12) / 100;
const W = JSON.parse(fs.readFileSync(file, 'utf8')), E = W.roads.edges, J = W.roads.junctions;
const lat0 = J[0][0], KX = 111320 * Math.cos((lat0 * Math.PI) / 180), KY = 110540;
const xy = (p) => [p[1] * KX, p[0] * KY], dist = (a, b) => Math.hypot((a[1] - b[1]) * KX, (a[0] - b[0]) * KY);
// the ground model
const dtmFile = opt('dtm', path.join(ROOT, 'data', 'world', path.basename(file).replace(/(-next)?\.json.*$/, '') + '.dtm'));
let ground = () => NaN;
if (fs.existsSync(dtmFile)) {
  const b = fs.readFileSync(dtmFile), H = JSON.parse(b.subarray(0, 256).toString()), G = new Uint16Array(b.buffer.slice(b.byteOffset + 256, b.byteOffset + b.length));
  const g = (c, r) => { if (c < 0 || r < 0 || c >= H.nx || r >= H.ny) return NaN; const v = G[r * H.nx + c]; return v === 65535 ? NaN : v / 100 - (H.base || 0); };
  ground = (la, lo) => { const x = (lo - H.w) / H.dLon, y = (H.n - la) / H.dLat, c = Math.floor(x), r = Math.floor(y), u = x - c, v = y - r; return (g(c, r) * (1 - u) + g(c + 1, r) * u) * (1 - v) + (g(c, r + 1) * (1 - u) + g(c + 1, r + 1) * u) * v; };
}
const SMALL = /^(footway|path|cycleway|bridleway|track|steps)$/;
const at = Array.from({ length: J.length }, () => []);
E.forEach((e, i) => { e.i = i; e.cum = [0]; for (let k = 1; k < e.pts.length; k++) e.cum.push(e.cum[k - 1] + dist(e.pts[k - 1], e.pts[k])); e.L = e.cum.at(-1); at[e.a].push([i, 0]); at[e.b].push([i, 1]); });
const hAt = (e, d) => { const c = e.cum; if (d <= 0) return e.pts[0][2]; if (d >= e.L) return e.pts.at(-1)[2]; let k = 1; while (c[k] < d) k++; const f = (d - c[k - 1]) / (c[k] - c[k - 1] || 1); return e.pts[k - 1][2] + (e.pts[k][2] - e.pts[k - 1][2]) * f; };
const pAt = (e, d) => { const c = e.cum; let k = 1; while (k < c.length - 1 && c[k] < d) k++; const f = Math.max(0, Math.min(1, (d - c[k - 1]) / (c[k] - c[k - 1] || 1))); return [e.pts[k - 1][0] + (e.pts[k][0] - e.pts[k - 1][0]) * f, e.pts[k - 1][1] + (e.pts[k][1] - e.pts[k - 1][1]) * f]; };
const F = []; const add = (kind, size, e, p, more = {}) => F.push({ kind, size: +size.toFixed(2), name: e.name || '(unnamed)', hw: e.hw, e: e.i, at: [+p[0].toFixed(6), +p[1].toFixed(6)], ...(e.bridge ? { bridge: 1 } : {}), ...(e.tunnel ? { tunnel: 1 } : {}), ...more });

// steps
at.forEach((L, j) => { if (L.length < 2) return; let lo = null, hi = null; for (const [i, end] of L) { const h = (end ? E[i].pts.at(-1) : E[i].pts[0])[2]; if (!lo || h < lo[0]) lo = [h, i]; if (!hi || h > hi[0]) hi = [h, i]; } if (hi[0] - lo[0] > 0.3) add('step', hi[0] - lo[0], E[hi[1]], J[j], { to: E[lo[1]].name || E[lo[1]].hw, j }); });
// a run of road: this edge, and 15 m on through each end along the straightest other road
const dirOut = (i, end) => { const e = E[i], a = xy(end ? e.pts.at(-1) : e.pts[0]), b = xy(pAt(e, end ? Math.max(0, e.L - 8) : Math.min(e.L, 8))); const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; };
const onward = (i, end) => { const j = end ? E[i].b : E[i].a, d = dirOut(i, end); let best = null; for (const [k, en] of at[j]) { if (k === i) continue; const q = dirOut(k, en), c = -(q[0] * d[0] + q[1] * d[1]); if (c > 0.5 && (!best || c > best.c)) best = { k, en, c }; } return best; };
for (const e of E) {
  if (e.L < 1) continue;
  const prof = []; const EXT = 15, pre = onward(e.i, 0), post = onward(e.i, 1);
  const h = (d) => { if (d >= 0 && d <= e.L) return hAt(e, d); const o = d < 0 ? pre : post; if (!o) return NaN; const q = E[o.k], over = d < 0 ? -d : d - e.L; return over > q.L ? NaN : hAt(q, o.en ? q.L - over : over); };
  for (let d = -EXT; d <= e.L + EXT; d += 1) prof.push([d, h(d)]);
  let st = null, hu = null;
  for (let k = 0; k < prof.length; k++) {
    const [d, z] = prof[k]; if (!Number.isFinite(z)) continue;
    const q = prof[k + 10]; if (q && Number.isFinite(q[1]) && d >= -5 && q[0] <= e.L + 5) { const s = Math.abs(q[1] - z) / 10; if (s > STEEP && (!st || s > st.s)) st = { s, d: d + 5 }; }
    const a = prof[k - 12], b = prof[k + 12]; if (a && b && Number.isFinite(a[1]) && Number.isFinite(b[1]) && d >= 0 && d <= e.L) { const v = z - (a[1] + b[1]) / 2; if (Math.abs(v) > 0.45 && (!hu || Math.abs(v) > Math.abs(hu.v))) hu = { v, d }; }
  }
  if (st) add('steep', st.s * 100, e, pAt(e, Math.max(0, Math.min(e.L, st.d))));
  if (hu) add('hump', Math.abs(hu.v), e, pAt(e, hu.d), { dir: hu.v > 0 ? 'hump' : 'dip' });
  if (!e.bridge && !e.tunnel) { let fl = null; for (let d = 0; d <= e.L; d += 4) { const p = pAt(e, d), g = ground(p[0], p[1]), v = hAt(e, d) - g; if (Number.isFinite(v) && Math.abs(v) > 0.8 && (!fl || Math.abs(v) > Math.abs(fl.v))) fl = { v, p }; } if (fl) add('float', Math.abs(fl.v), e, fl.p, { dir: fl.v > 0 ? 'above' : 'below' }); }
}
// ledges
const cell = 12, grid = new Map(), key = (x, y) => Math.floor(x / cell) + ',' + Math.floor(y / cell);
for (const e of E) { if (e.tunnel) continue; for (let d = 2; d < e.L - 1; d += 4) { const p = pAt(e, d), q = pAt(e, Math.min(e.L, d + 2)), a = xy(p), b = xy(q), n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, s = { e: e.i, x: a[0], y: a[1], ux: (b[0] - a[0]) / n, uy: (b[1] - a[1]) / n, h: hAt(e, d), p }; const k = key(...a); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(s); } }
const pairs = new Map();
for (const [k, L] of grid) { const [cx, cy] = k.split(',').map(Number); for (const s of L) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const t of grid.get(cx + i + ',' + (cy + j)) || []) {
  if (t.e <= s.e || !!E[t.e].bridge !== !!E[s.e].bridge) continue; const dx = t.x - s.x, dy = t.y - s.y, along = dx * s.ux + dy * s.uy, side = Math.abs(dx * s.uy - dy * s.ux);
  if (Math.abs(along) > 2.5 || side > 9 || side < 0.5 || Math.abs(s.ux * t.ux + s.uy * t.uy) < 0.87) continue; const v = Math.abs(s.h - t.h); if (v < 0.3 || v > 4) continue;
  const id2 = s.e + '-' + t.e, o = pairs.get(id2); if (!o || v > o.v) pairs.set(id2, { v, s, t, side }); } }
for (const o of pairs.values()) add('ledge', o.v, E[o.s.e], o.s.p, { with: E[o.t.e].name || E[o.t.e].hw, e2: o.t.e, apart: +o.side.toFixed(1) });

const kinds = ['step', 'steep', 'hump', 'float', 'ledge'];
const km = E.reduce((s, e) => s + e.L, 0) / 1000;
console.log(`${path.basename(file)}: ${E.length} pieces, ${km.toFixed(0)} km`);
for (const k of kinds) { const L = F.filter((f) => f.kind === k).sort((a, b) => b.size - a.size), road = L.filter((f) => !SMALL.test(f.hw)); const big = { step: 0.6, steep: 20, hump: 0.8, float: 1.5, ledge: 0.7 }[k];
  console.log(`\n${k.toUpperCase()}: ${L.length} (${road.length} on roads), ${L.filter((f) => f.size >= big).length} of them >= ${big}`);
  for (const f of L.slice(0, TOP)) console.log(`  ${String(f.size).padStart(6)} ${f.name.slice(0, 30).padEnd(30)} ${f.hw.padEnd(12)} #${f.e}${f.bridge ? ' B' : ''}${f.tunnel ? ' T' : ''} ${f.at.join(',')} ${f.to ? '-> ' + f.to : ''}${f.with ? '|| ' + f.with + ' ' + f.apart + ' m' : ''}${f.dir || ''}`); }
if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(F));
