// Holes in the ground under real streets filled (2026-12-22): the laser survey caught building sites, railway cuttings and
// short unmarked bridges, so roads whose heights are right stood on causeways up to 11 m over their own ground. The ground
// grid (<id>.dtm) is raised to each such road and its pavements, then banks away at 1 in 2; never over water, a tunnel's
// mouth or a lower road beside it (an underpass keeps its cutting). The survey's own grid is kept as <id>.dtm.raw and
// always started from, so this can run again after any change of heights. Same option as solveheights.mjs.
//   node tools/openworld/dtmfill.mjs <id> [--world file] [--out file]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), id = args[0], opt = (k) => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
let O = null; try { O = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/openworld/options', id + '.json'), 'utf8')).solveHeights; } catch {}
if (!O) { console.log('dtmfill: not on for', id); process.exit(0); }
const D = path.join(ROOT, 'data', 'world'), cur = path.join(D, id + '.dtm'), raw = cur + '.raw', out = opt('out') || cur;
if (!fs.existsSync(raw)) fs.copyFileSync(cur, raw);
const b = fs.readFileSync(raw), H = JSON.parse(b.subarray(0, 256).toString()), G = new Uint16Array(b.buffer.slice(b.byteOffset + 256, b.byteOffset + b.length)), { nx, ny } = H, base = H.base || 0;
const W = JSON.parse(fs.readFileSync(opt('world') || path.join(D, id + '.json'), 'utf8')), E = W.roads.edges;
const mLa = H.dLat * 110540, mLo = H.dLon * 111320 * Math.cos((((H.s + H.n) / 2) * Math.PI) / 180); // metres a cell
const HW = { trunk: 6.5, primary: 6.5, secondary: 6, tertiary: 5.5, cycleway: 2, footway: 1.5, path: 1.5, track: 2, bridleway: 1.5 };
const samples = [];
for (const e of E) { const hw = HW[e.hw.replace('_link', '')] ?? 5; for (let k = 1; k < e.pts.length; k++) { const p = e.pts[k - 1], q = e.pts[k], d = Math.hypot(((q[1] - p[1]) / H.dLon) * mLo, ((q[0] - p[0]) / H.dLat) * mLa), n = Math.max(1, Math.ceil(d / 2)); for (let i = 0; i <= n; i++) { const f = i / n; samples.push([(p[1] + (q[1] - p[1]) * f - H.w) / H.dLon, (H.n - p[0] - (q[0] - p[0]) * f) / H.dLat, p[2] + (q[2] - p[2]) * f, hw, e.bridge ? 1 : e.tunnel ? 2 : 0]); } } }
// kept clear: water, and the lowest road over each cell (bridges aside)
const water = new Uint8Array(nx * ny), low = new Float32Array(nx * ny).fill(1e9);
for (const a of [...(W.land || []).filter((l) => l.t === 'water').map((l) => l.pts), ...(W.area ? [] : [])]) { const P = a.map(([la, lo]) => [(lo - H.w) / H.dLon, (H.n - la) / H.dLat]); let r0 = 1e9, r1 = -1e9; for (const p of P) { r0 = Math.min(r0, p[1]); r1 = Math.max(r1, p[1]); }
  for (let r = Math.max(0, Math.ceil(r0)); r <= Math.min(ny - 1, Math.floor(r1)); r++) { const xs = []; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > r) !== (P[j][1] > r)) xs.push(P[i][0] + ((P[j][0] - P[i][0]) * (r - P[i][1])) / (P[j][1] - P[i][1])); xs.sort((x, y) => x - y); for (let k = 0; k + 1 < xs.length; k += 2) for (let c = Math.max(0, Math.ceil(xs[k])); c <= Math.min(nx - 1, Math.floor(xs[k + 1])); c++) water[r * nx + c] = 1; } }
const around = (x, y, R, f) => { for (let r = Math.max(0, Math.ceil(y - R / mLa)); r <= Math.min(ny - 1, Math.floor(y + R / mLa)); r++) for (let c = Math.max(0, Math.ceil(x - R / mLo)); c <= Math.min(nx - 1, Math.floor(x + R / mLo)); c++) { const d = Math.hypot((c - x) * mLo, (r - y) * mLa); if (d <= R) f(r * nx + c, d); } };
for (const [x, y, h, hw, t] of samples) if (t !== 1) around(x, y, hw + (t === 2 ? 4 : 2.5), (i) => { if (h < low[i]) low[i] = h; });
const F = new Float32Array(nx * ny).fill(-1e9); let pts = 0;
for (const [x, y, h, hw, t] of samples) { if (t) continue; const i0 = Math.round(y) * nx + Math.round(x), g = G[i0] === 65535 ? NaN : G[i0] / 100 - base; const gap = h - g; if (!(gap > 0.4)) continue; pts++;
  around(x, y, Math.min(34, hw + 3 + gap * 2 + 2), (i, d) => { const v = h - 0.1 - Math.max(0, d - hw - 3) * 0.5; if (v > F[i]) F[i] = v; }); }
let n = 0, vol = 0, mx = 0;
for (let i = 0; i < F.length; i++) { if (F[i] < -1e8 || water[i] || G[i] === 65535) continue; const g = G[i] / 100 - base, v = Math.min(F[i], low[i] - 0.05); if (v > g + 0.05) { n++; vol += (v - g) * mLa * mLo; mx = Math.max(mx, v - g); G[i] = Math.round((v + base) * 100); } }
fs.writeFileSync(out + '.tmp', Buffer.concat([b.subarray(0, 256), Buffer.from(G.buffer)]), { mode: 0o600 }); fs.renameSync(out + '.tmp', out);
console.log(`dtmfill ${id}: ${pts} road points over holes; ${n} cells raised (${(n * mLa * mLo / 1e4).toFixed(1)} ha, at most ${mx.toFixed(1)} m)`);
