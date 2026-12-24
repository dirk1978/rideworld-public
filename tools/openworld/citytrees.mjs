// A city's trees, cleaned (2026-12-22): the laser's tree finder counts one big plane crown several times, and takes vans,
// awnings and roof edges for small trees. Kept: one tree per crown (the tallest first; the next must stand clear of it),
// none inside buildings or on the tarmac (moved to just behind the kerb when close), and beside streets nothing under
// 6 m unless OpenStreetMap has a tree there. Options `massing` (city worlds).   node tools/openworld/citytrees.mjs <world file>
import fs from 'fs';
const file = process.argv[2], W = JSON.parse(fs.readFileSync(file, 'utf8')); if (!W.build?.massing || !W.lidarTrees) { console.log('citytrees: not a city world'); process.exit(0); }
if (W.build.slim) { console.log('citytrees: this file is finished (cityslim.mjs)'); process.exit(1); }
W.lidarTreesRaw ||= W.lidarTrees; const la0 = W.lidarTreesRaw[0][0], KY = 111200, KX = 111320 * Math.cos((la0 * Math.PI) / 180), xy = (la, lo) => [lo * KX, la * KY];
const grid = (G) => { const m = new Map(); return { m, add(x0, y0, x1, y1, v) { for (let x = Math.floor(x0 / G); x <= Math.floor(x1 / G); x++) for (let y = Math.floor(y0 / G); y <= Math.floor(y1 / G); y++) { const k = x * 1e7 + y; let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(v); } }, at: (x, y) => m.get(Math.floor(x / G) * 1e7 + Math.floor(y / G)) || [] }; };
const B = grid(20), R = grid(20), O = grid(8), K = grid(16);
for (const b of W.buildings) { if (b.up) continue; const P = b.pts.map(([a, o]) => xy(a, o)), X = P.map((p) => p[0]), Y = P.map((p) => p[1]); B.add(Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y), P); }
const HW = { trunk: 8, primary: 7.5, secondary: 7, tertiary: 6.5, unclassified: 5, residential: 5.5, living_street: 4.5, service: 4 };
for (const e of W.roads.edges) { if (e.bridge || e.tunnel) continue; const hw = (e.w || HW[e.hw.replace('_link', '')] || 2.5) / 2, st = !!e.pw; for (let i = 1; i < e.pts.length; i++) { const a = xy(...e.pts[i - 1]), b = xy(...e.pts[i]); R.add(Math.min(a[0], b[0]) - 9, Math.min(a[1], b[1]) - 9, Math.max(a[0], b[0]) + 9, Math.max(a[1], b[1]) + 9, [a, b, hw, st]); } }
for (const [a, o] of W.trees || []) { const [x, y] = xy(a, o); O.add(x - 7, y - 7, x + 7, y + 7, [x, y]); }
const inP = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], q = P[j]; if ((a[1] > y) !== (q[1] > y) && x < ((q[0] - a[0]) * (y - a[1])) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
const out = [], n = { building: 0, road: 0, small: 0, same: 0, moved: 0 };
for (const [la, lo, h, cr] of [...W.lidarTreesRaw].sort((a, b) => b[2] - a[2])) {
  let [x, y] = xy(la, lo); const osm = O.at(x, y).some((q) => Math.hypot(q[0] - x, q[1] - y) < 6);
  let nr = null; for (const [a, b, hw, st] of R.at(x, y)) { const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1))), px = a[0] + vx * t, py = a[1] + vy * t, d = Math.hypot(x - px, y - py) - hw; if (!nr || d < nr.d) nr = { d, px, py, hw, st }; }
  if (nr && nr.d < 0.9) { if (nr.d < -Math.min(3, nr.hw) || (nr.st && h < 6 && !osm)) { n.road++; continue; } const l = Math.hypot(x - nr.px, y - nr.py) || 1, k = (nr.hw + 1) / l; x = nr.px + (x - nr.px) * k; y = nr.py + (y - nr.py) * k; n.moved++; if (R.at(x, y).some(([a, b, hw]) => { const vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t) < hw + 0.5; })) { n.road++; continue; } }
  if (nr && nr.st && nr.d < 9 && h < 6 && !osm) { n.small++; continue; }
  if (B.at(x, y).some((P) => inP(P, x, y))) { n.building++; continue; }
  const r = Math.max(cr, Math.min(8, h * 0.3)); if (K.at(x, y).some((q) => Math.hypot(q[0] - x, q[1] - y) < Math.max(3, q[2] * 0.85 + r * 0.35))) { n.same++; continue; }
  K.add(x - 12, y - 12, x + 12, y + 12, [x, y, r]); out.push([+(y / KY).toFixed(6), +(x / KX).toFixed(6), +h.toFixed(1), +r.toFixed(1)]);
}
W.lidarTrees = out; fs.writeFileSync(file + '.tmp', JSON.stringify(W), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
console.log(`citytrees: ${W.lidarTreesRaw.length} -> ${out.length}`, JSON.stringify(n));
