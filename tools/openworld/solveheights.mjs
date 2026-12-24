// All of an open world's road heights settled together (2026-12-22, the owner: "all of the weird road dropoffs and height
// issues fixed"). build.mjs fixes heights piece by piece (decks, ramps, fills), which leaves steps where several short
// links meet a bridge end, and slopes no street has (London: up to 69%). Here every road point is one unknown and roads
// share their junction's height, so there can be no step; the heights found
//   - stay as near the surveyed ones as they can (absolute differences, so a pit or a stray reading is left behind
//     instead of being averaged in; bridge decks count much more),
//   - keep every slope under a limit (a real hill of 60 m+ that is steeper keeps its own slope),
//   - bend gently along each road, straight on through junctions,
//   - agree between roads side by side that were nearly level already (each levels the ground across its own width, so a
//     difference stood as a ledge between them). A big difference (a ramp beside a road) is real and is left.
// Iteratively reweighted least squares, conjugate gradients. Options (options/<id>.json `solveHeights`): { max: slope %,
// small: slope % for paths, side: metres }. Only worlds with the option are changed.
//   node tools/openworld/solveheights.mjs <world file> [--options <id>] [--out file] (default: in place)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2), file = args[0], opt = (k) => { const i = args.indexOf('--' + k); return i < 0 ? null : args[i + 1]; };
const id = opt('options') || path.basename(file, '.json').replace(/-next$/, '');
let O = null; try { O = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/openworld/options', id + '.json'), 'utf8')).solveHeights; } catch {}
if (!O) { console.log('solveheights: not on for', id); process.exit(0); }
const MAX = (O.max ?? 7) / 100, SMALLMAX = (O.small ?? 9) / 100, SIDE = O.side ?? 1.0;
const W = JSON.parse(fs.readFileSync(file, 'utf8')), E = W.roads.edges, J = W.roads.junctions, NJ = J.length;
const KX = 111320 * Math.cos((J[0][0] * Math.PI) / 180), KY = 110540, dist = (a, b) => Math.hypot((a[1] - b[1]) * KX, (a[0] - b[0]) * KY);
const SMALL = /^(footway|path|cycleway|bridleway|track|steps)$/;
// unknowns: one a junction, one an inner point
let n = NJ; const ids = E.map((e) => e.pts.map((_, k) => (k === 0 ? e.a : k === e.pts.length - 1 ? e.b : n++)));
const X = new Float64Array(n), Y = new Float64Array(n);
const obs = []; // [node, height, weight]
const seg = []; // [i, j, d, limit]
const D = E.map((e) => { const d = []; for (let k = 1; k < e.pts.length; k++) d.push(Math.max(0.5, dist(e.pts[k - 1], e.pts[k]))); return d; });
E.forEach((e, ei) => {
  const L = D[ei].reduce((a, b) => a + b, 0), cum = [0]; D[ei].forEach((d) => cum.push(cum.at(-1) + d));
  // a real hill: the slope kept over 60 m of this same piece
  let hill = 0; for (let a = 0, b = 0; a < cum.length; a++) { while (b < cum.length && cum[b] - cum[a] < 60) b++; if (b >= cum.length) break; hill = Math.max(hill, Math.abs(e.pts[b][2] - e.pts[a][2]) / (cum[b] - cum[a])); }
  const lim = Math.max(SMALL.test(e.hw) ? SMALLMAX : MAX, Math.min(O.hill ? O.hill / 100 : 0.12, hill * 1.1)); // (the cap is on the real-hill allowance only: round everything, it held Clent's 40% bridleways to 12% and lifted them 13 m off the hill)
  const w0 = e.bridge ? (L > 12 ? 8 : 3) : e.tunnel ? 0.6 : SMALL.test(e.hw) ? 0.5 : 1;
  e.pts.forEach((p, k) => { const i = ids[ei][k], len = ((D[ei][k - 1] || 0) + (D[ei][k] || 0)) / 2; X[i] = p[1] * KX; Y[i] = p[0] * KY; obs.push([i, p[2], (w0 * Math.min(12, Math.max(0.5, len))) / 8]); if (k) seg.push([ids[ei][k - 1], i, D[ei][k - 1], lim]); });
});
// fresh readings (2026-12-22, the owner: "if you can decide a better sampling strategy, do it"): the heights build.mjs left
// had been through ramps, deck guesses and fills. Every point is read again from the raw 1 m survey, across the
// carriageway: the ground model (right on ordinary streets; a hole at a building site or an untagged bridge) and the first-return
// surface (sees the street itself on any bridge; fooled by trees and by a railway overhead). They fail in different
// places, and a wrong one breaks the line of the street, so all are given to the solver and the network decides.
if (O.sample !== false) {
  process.env.LIDAR_CACHE ||= path.join(ROOT, 'data', 'cache', 'lidar');
  const { heightAt, toBNG } = await import('../routes/bristol/lidar.mjs');
  const keep = new Map(); obs.forEach((o, q) => { if (!keep.has(o[0])) keep.set(o[0], []); keep.get(o[0]).push(q); });
  let two = 0, differ = 0, nTot = 0; const t0 = Date.now();
  for (let ei = 0; ei < E.length; ei++) { const e = E[ei]; if (e.tunnel) continue; const half = SMALL.test(e.hw) ? 0.8 : /trunk|primary|secondary/.test(e.hw) ? 3 : 2;
    for (let k = 0; k < e.pts.length; k++) {
      const p = e.pts[k], a = e.pts[Math.max(0, k - 1)], b = e.pts[Math.min(e.pts.length - 1, k + 1)], P = toBNG(p[0], p[1]), A = toBNG(a[0], a[1]), B = toBNG(b[0], b[1]), l = Math.hypot(B.E - A.E, B.N - A.N) || 1, ux = (B.E - A.E) / l, uy = (B.N - A.N) / l;
      const G = [], S = []; for (const t of [-1.5, 1.5]) for (const c of [-1, -0.5, 0, 0.5, 1]) { const x = P.E + ux * t - uy * c * half, y = P.N + uy * t + ux * c * half; let g = NaN, q = NaN; try { g = await heightAt('dtm', x, y); q = await heightAt('dsm', x, y); } catch {} if (Number.isFinite(g) && g > -50) G.push(g); if (Number.isFinite(q) && q > -50) S.push(q); }
      G.sort((x, y) => x - y); S.sort((x, y) => x - y); nTot++;
      const i = ids[ei][k], w = obs[keep.get(i)[0]][2]; const len = ((D[ei][k - 1] || 0) + (D[ei][k] || 0)) / 2, w1 = ((SMALL.test(e.hw) ? 0.5 : 1) * Math.min(12, Math.max(0.5, len))) / 8;
      if (G.length >= 5 && !e.bridge) obs.push([i, G[G.length >> 1], w1]);
      // (a surface: the lower half of the readings within 35 cm; leaves and cars are not)
      if (S.length >= 8 && S[4] - S[0] < 0.35) { two++; obs.push([i, S[2], (e.bridge ? 3 : 1) * w1]); if (G.length && Math.abs(S[2] - G[G.length >> 1]) > 0.7) differ++; }
    } }
  console.log(`  read ${nTot} points across the road in ${((Date.now() - t0) / 1000).toFixed(0)} s: a clear surface at ${two}, ${differ} of them off the ground model`);
}
// a road that passes under a mapped bridge: the survey sees the deck or its embankment there, not the road (Timberhonger
// Lane climbed 9 m over the M5 instead of going under it). Its readings from the crossing out to where the ground is well
// below the deck are dropped, and the road runs through between. Never clear of the deck within 60 m: not really under it.
if (O.under) { const G = new Map(), C = 25, xy = (q) => [q[1] * KX, q[0] * KY], cells = (a, b, f) => { const m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); let last = ''; for (let i = 0; i <= m; i++) { const k = Math.floor((a[0] + ((b[0] - a[0]) * i) / m) / C) + ',' + Math.floor((a[1] + ((b[1] - a[1]) * i) / m) / C); if (k !== last) f((last = k)); } };
  E.forEach((e) => { if (!e.bridge) return; for (let k = 1; k < e.pts.length; k++) { const a = xy(e.pts[k - 1]), b = xy(e.pts[k]), q = [a, b, e.pts[k - 1][2], e.pts[k][2]]; cells(a, b, (c) => { if (!G.has(c)) G.set(c, new Set()); G.get(c).add(q); }); } });
  for (const m of W.motorways || []) if (m.bridge && m.dk) for (let k = 1; k < m.pts.length; k++) { const a = xy(m.pts[k - 1]), b = xy(m.pts[k]), q = [a, b, m.dk[k - 1], m.dk[k]]; cells(a, b, (c) => { if (!G.has(c)) G.set(c, new Set()); G.get(c).add(q); }); }
  const drop = new Map(); let roads = 0; E.forEach((e, ei) => { if (e.bridge || e.tunnel) return; let any = false; for (let k = 1; k < e.pts.length; k++) { const a = xy(e.pts[k - 1]), b = xy(e.pts[k]), seen = new Set(); cells(a, b, (c) => { for (const q of G.get(c) || []) { if (seen.has(q)) continue; seen.add(q); const [p, r, z0, z1] = q, d = (b[0] - a[0]) * (r[1] - p[1]) - (b[1] - a[1]) * (r[0] - p[0]); if (Math.abs(d) < 1e-6) continue; const t = ((p[0] - a[0]) * (r[1] - p[1]) - (p[1] - a[1]) * (r[0] - p[0])) / d, u = ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / d; if (t <= 0 || t >= 1 || u < 0 || u > 1) continue; const deck = z0 + (z1 - z0) * u;
        if (Math.max(e.pts[k - 1][2], e.pts[k][2]) < deck - 3.6) continue; const out = []; let ok = true; for (const dir of [-1, 1]) { let j = dir < 0 ? k - 1 : k, run = 0; while (j > 0 && j < e.pts.length - 1 && run < 60 && e.pts[j][2] > deck - 4.2) { out.push(j); run += D[ei][dir < 0 ? j - 1 : j]; j += dir; } if (e.pts[j][2] > deck - 4.2) { ok = false; break; } for (let m = 0; m < 2 && j > 0 && j < e.pts.length - 1; m++, j += dir) out.push(j); } if (!ok) continue; any = true; for (const j of out) drop.set(ids[ei][j], deck - 5); } }); } if (any) roads++; });
  for (let i = obs.length - 1; i >= 0; i--) if (drop.has(obs[i][0])) obs.splice(i, 1); for (const [i, z] of drop) obs.push([i, z, 1e-4]); console.log(`  ${roads} roads taken under a bridge (${drop.size} readings of the deck left out)`); }
// bends: along each piece, and on through a junction to the straightest other road
const bend = []; const at = Array.from({ length: NJ }, () => []);
E.forEach((e, ei) => { for (let k = 1; k < ids[ei].length - 1; k++) bend.push([ids[ei][k - 1], ids[ei][k], ids[ei][k + 1], D[ei][k - 1], D[ei][k]]); at[e.a].push([ids[ei][1], D[ei][0]]); at[e.b].push([ids[ei].at(-2), D[ei].at(-1)]); });
at.forEach((L, j) => { const used = new Set(), C = []; for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const [p, d1] = L[a], [q, d2] = L[b]; if (p === q || p === j || q === j) continue; const c = -((X[p] - X[j]) * (X[q] - X[j]) + (Y[p] - Y[j]) * (Y[q] - Y[j])) / (d1 * d2); if (c > 0.6) C.push([c, a, b]); }
  C.sort((x, y) => y[0] - x[0]); for (const [, a, b] of C) { if (used.has(a) || used.has(b)) continue; used.add(a); used.add(b); bend.push([L[a][0], j, L[b][0], L[a][1], L[b][1]]); } });
// side by side
const h0 = new Float64Array(n), hw = new Float64Array(n); for (const [i, h, w] of obs) { h0[i] += h * w; hw[i] += w; } for (let i = 0; i < n; i++) h0[i] /= hw[i] || 1;
const side = []; { const cell = 10, G = new Map(), S = [];
  E.forEach((e, ei) => { if (e.tunnel) return; for (let k = 1; k < ids[ei].length; k++) { const a = ids[ei][k - 1], b = ids[ei][k], d = D[ei][k - 1]; S.push([a, b, d, ei]); const s = S.length - 1; for (let t = 0; t <= d; t += 5) { const f = t / d, key = Math.floor((X[a] + (X[b] - X[a]) * f) / cell) + ',' + Math.floor((Y[a] + (Y[b] - Y[a]) * f) / cell); if (!G.has(key)) G.set(key, new Set()); G.get(key).add(s); } } });
  E.forEach((e, ei) => { if (e.tunnel) return; for (let k = 1; k < ids[ei].length - 1; k++) { const i = ids[ei][k], cx = Math.floor(X[i] / cell), cy = Math.floor(Y[i] / cell), seen = new Map(), ux = X[ids[ei][k + 1]] - X[i], uy = Y[ids[ei][k + 1]] - Y[i], un = Math.hypot(ux, uy) || 1;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of G.get(cx + a + ',' + (cy + b)) || []) { const [p, q, d, ej] = S[s]; if (ej === ei || !!E[ej].bridge !== !!e.bridge) continue; const vx = X[q] - X[p], vy = Y[q] - Y[p], f = ((X[i] - X[p]) * vx + (Y[i] - Y[p]) * vy) / (d * d); if (f < 0 || f > 1) continue; const o = Math.hypot(X[i] - X[p] - vx * f, Y[i] - Y[p] - vy * f); if (o > 9 || o < 0.3 || Math.abs((ux * vx + uy * vy) / (un * d)) < 0.87) continue; const dh = Math.abs(h0[i] - h0[p] * (1 - f) - h0[q] * f); if (dh > SIDE) continue; const c = seen.get(ej); if (!c || o < c[0]) seen.set(ej, [o, p, q, f]); }
    for (const [o, p, q, f] of seen.values()) side.push([i, p, q, f, o < 6 ? 1 : 0.5]); } }); }
console.log(`solveheights ${id}: ${n} heights, ${seg.length} slopes, ${bend.length} bends, ${side.length} side by side`);

// A h = r with A applied term by term; terms: [weight, target, i, ci, j, cj, k, ck]
let h = h0.slice();
const T = seg.length + bend.length + side.length;
const ti = new Int32Array(T * 3), tc = new Float64Array(T * 3), tw = new Float64Array(T), tt = new Float64Array(T), dw = new Float64Array(n), dr = new Float64Array(n);
const mul = (v, out) => { for (let i = 0; i < n; i++) out[i] = dw[i] * v[i]; for (let t = 0; t < T; t++) { const w = tw[t]; if (!w) continue; const a = t * 3, s = w * (tc[a] * v[ti[a]] + tc[a + 1] * v[ti[a + 1]] + tc[a + 2] * v[ti[a + 2]]); out[ti[a]] += tc[a] * s; out[ti[a + 1]] += tc[a + 1] * s; out[ti[a + 2]] += tc[a + 2] * s; } };
{ let t = 0; const put = (i, a, j, b, k, c) => { ti.set([i, j, k], t * 3); tc.set([a, b, c], t * 3); t++; };
  for (const [i, j] of seg) put(i, -1, j, 1, j, 0);
  for (const [a, b, c, d1, d2] of bend) put(a, 1 / d1, b, -1 / d1 - 1 / d2, c, 1 / d2);
  for (const [i, p, q, f] of side) put(i, 1, p, f - 1, q, -f); }
const r = new Float64Array(n), z = new Float64Array(n), p = new Float64Array(n), Ap = new Float64Array(n), diag = new Float64Array(n);
for (let it = 0; it < 40; it++) {
  dw.fill(0); dr.fill(0);
  for (const [i, v, w] of obs) { const q = w / Math.max(0.08, Math.abs(h[i] - v)); dw[i] += q; dr[i] += q * v; }
  let t = 0, over = 0;
  for (const [i, j, d, lim] of seg) { const s = h[j] - h[i], ex = Math.abs(s) - lim * d; if (ex > 0) { over++; tw[t] = 400 / d; tt[t] = Math.sign(s) * lim * d; } else { tw[t] = 0.02 / d; tt[t] = s; } t++; }
  for (const [, , , d1, d2] of bend) { tw[t] = (O.bend ?? 30) * Math.min(12, (d1 + d2) / 2); tt[t] = 0; t++; }
  for (const [, , , , w] of side) { tw[t] = 6 * w; tt[t] = 0; t++; }
  diag.set(dw); for (let u = 0; u < T; u++) { const a = u * 3; for (let k = 0; k < 3; k++) { diag[ti[a + k]] += tw[u] * tc[a + k] ** 2; dr[ti[a + k]] += tw[u] * tt[u] * tc[a + k]; } }
  mul(h, Ap); let rz = 0; for (let i = 0; i < n; i++) { r[i] = dr[i] - Ap[i]; z[i] = r[i] / (diag[i] || 1); p[i] = z[i]; rz += r[i] * z[i]; }
  const rz0 = rz; for (let c = 0; c < 400 && rz > rz0 * 1e-10 && rz > 1e-9; c++) { mul(p, Ap); let pa = 0; for (let i = 0; i < n; i++) pa += p[i] * Ap[i]; const al = rz / pa; let rn = 0; for (let i = 0; i < n; i++) { h[i] += al * p[i]; r[i] -= al * Ap[i]; z[i] = r[i] / (diag[i] || 1); rn += r[i] * z[i]; } const be = rn / rz; rz = rn; for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i]; }
  if (it % 8 === 7) console.log(`  round ${it + 1}: ${over} slopes over the limit`);
}
let moved = [0, 0, 0], worst = [];
E.forEach((e, ei) => { let m = 0; e.pts.forEach((q, k) => { const v = +h[ids[ei][k]].toFixed(2), dv = Math.abs(v - q[2]); m = Math.max(m, dv); q[2] = v; }); if (m > 0.3) moved[0]++; if (m > 1) moved[1]++; if (m > 3) { moved[2]++; worst.push([m, e.name || e.hw, ei]); } });
W.build = { ...(W.build || {}), solved: { max: MAX * 100, small: SMALLMAX * 100 } };
fs.writeFileSync((opt('out') || file) + '.tmp', JSON.stringify(W), { mode: 0o600 }); fs.renameSync((opt('out') || file) + '.tmp', opt('out') || file);
worst.sort((a, b) => b[0] - a[0]);
console.log(`  moved > 0.3 m: ${moved[0]} pieces, > 1 m: ${moved[1]}, > 3 m: ${moved[2]}`, worst.slice(0, 12).map((x) => `${x[1]} ${x[0].toFixed(1)}`).join('; '));
