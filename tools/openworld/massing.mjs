// A city's buildings as they really stand up (2026-12-22). Two things world files lacked:
//   - buildings with a road through their outline were left out altogether (London: 316, among them Waterloo, London Bridge and
//     St Pancras stations): the road's corridor is cut out of the outline instead, and where the map says the road runs
//     UNDER the building (tunnel / covered) the part over it is kept, starting 5.2 m up (`z0`)
//   - one height per building made every podium-and-tower a box: the laser surface (1 m, first return less the ground) is
//     read over each big outline, turned to its own walls, and the roof levels that stand 3 m+ over the main one become
//     their own blocks on top (`z0` = the level they rise from, `up`)
// Options `massing`. After bheights.mjs, before landmarks.mjs.   node tools/openworld/massing.mjs <world file> [--options id]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'); process.env.LIDAR_CACHE ||= path.join(ROOT, 'data', 'cache', 'lidar');
const { heightAt, toBNG } = await import('../routes/bristol/lidar.mjs');
const args = process.argv.slice(2), file = args[0], id = args.includes('--options') ? args[args.indexOf('--options') + 1] : path.basename(file, '.json').replace(/-next$/, '');
let on = false; try { on = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/openworld/options', id + '.json'), 'utf8')).massing; } catch {}
if (!on) { console.log('massing: not on for', id); process.exit(0); }
const W = JSON.parse(fs.readFileSync(file, 'utf8')), E = W.roads.edges;
if (W.build?.slim) { console.log('massing: this file is finished (cityslim.mjs); rebuild the world instead'); process.exit(1); }
W.buildings = W.buildings.filter((b) => !b.up && !b.cut || b.src).map((b) => b.src || b); // (run again: from the untouched outlines)
{ const seen = new Set(); W.buildings = W.buildings.filter((b) => { const k = JSON.stringify(b.pts); if (seen.has(k)) return false; seen.add(k); return true; }); }
// National Grid metres, and back (straight over a building's width)
const inv = (la0, lo0) => { const o = toBNG(la0, lo0), a = toBNG(la0 + 1e-3, lo0), b = toBNG(la0, lo0 + 1e-3), m = [(a.E - o.E) / 1e-3, (b.E - o.E) / 1e-3, (a.N - o.N) / 1e-3, (b.N - o.N) / 1e-3], d = m[0] * m[3] - m[1] * m[2]; return (x, y) => { const e = x - o.E, n = y - o.N; return [+(la0 + (m[3] * e - m[1] * n) / d).toFixed(7), +(lo0 + (-m[2] * e + m[0] * n) / d).toFixed(7)]; }; };
const HWF = { trunk: 8, primary: 7.5, secondary: 7, tertiary: 6.5, unclassified: 5, residential: 5.5 }, G = 25, RG = new Map();
E.forEach((e, i) => { if (/^(steps)$/.test(e.hw)) return; const P = e.pts.map(([la, lo]) => { const q = toBNG(la, lo); return [q.E, q.N]; }), hw = (e.w || HWF[e.hw.replace('_link', '')] || 3) / 2; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], s = [a[0], a[1], b[0], b[1], hw, e.tunnel ? 1 : e.bridge ? 2 : 0, e.off ? 1 : 0]; for (let x = Math.floor((Math.min(a[0], b[0]) - 6) / G); x <= Math.floor((Math.max(a[0], b[0]) + 6) / G); x++) for (let y = Math.floor((Math.min(a[1], b[1]) - 6) / G); y <= Math.floor((Math.max(a[1], b[1]) + 6) / G); y++) { const q = x + ',' + y; if (!RG.has(q)) RG.set(q, []); RG.get(q).push(s); } } });
const segD = (s, x, y) => { const vx = s[2] - s[0], vy = s[3] - s[1], t = Math.max(0, Math.min(1, ((x - s[0]) * vx + (y - s[1]) * vy) / (vx * vx + vy * vy || 1))); return Math.hypot(x - s[0] - vx * t, y - s[1] - vy * t); };
const areaOf = (P) => { let a = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += (P[j][0] + P[i][0]) * (P[j][1] - P[i][1]); return Math.abs(a / 2); };
// the outlines of a set of cells (outer rings only), simplified
function rings(mask, w, h) { // mask[y*w+x]
  const next = new Map(); const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x]; const add = (a, b) => { if (!next.has(a)) next.set(a, []); next.get(a).push(b); }; const K = (x, y) => y * (w + 1) + x;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (at(x, y)) { if (!at(x, y - 1)) add(K(x, y), K(x + 1, y)); if (!at(x + 1, y)) add(K(x + 1, y), K(x + 1, y + 1)); if (!at(x, y + 1)) add(K(x + 1, y + 1), K(x, y + 1)); if (!at(x - 1, y)) add(K(x, y + 1), K(x, y)); }
  const out = []; while (next.size) { const s = next.keys().next().value; const R = []; let c = s; do { const l = next.get(c), n = l.pop(); if (!l.length) next.delete(c); R.push([c % (w + 1), Math.floor(c / (w + 1))]); c = n; } while (c !== s && next.has(c)); let a = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a += R[j][0] * R[i][1] - R[i][0] * R[j][1]; if (a > 0) out.push(R); }
  return out; }
function simplify(R, tol) { // Douglas-Peucker round a ring, from its two furthest points
  let i0 = 0, i1 = 0, m = -1; for (let i = 0; i < R.length; i++) { const d = Math.hypot(R[i][0] - R[0][0], R[i][1] - R[0][1]); if (d > m) { m = d; i1 = i; } }
  const dp = (P) => { if (P.length < 3) return P; const [a, b] = [P[0], P.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let k = 0, mx = 0; for (let i = 1; i < P.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (P[i][1] - a[1]) - (b[1] - a[1]) * (P[i][0] - a[0])) / L; if (d > mx) { mx = d; k = i; } } return mx <= tol ? [a, b] : [...dp(P.slice(0, k + 1)).slice(0, -1), ...dp(P.slice(k))]; };
  return [...dp(R.slice(i0, i1 + 1)).slice(0, -1), ...dp([...R.slice(i1), R[0]]).slice(0, -1)]; }
const out = []; let nCut = 0, nOver = 0, nGone = 0, nUp = 0, sid = 0; const t0 = Date.now();
for (const b of W.buildings) {
  sid++; const pts = b.pts, B = pts.map(([la, lo]) => { const q = toBNG(la, lo); return [q.E, q.N]; }), A = areaOf(B);
  if (A < 6 || b.st) { out.push(b); continue; }
  // its own axis: the longest wall
  let ax = 0, best = 0; for (let i = 0; i < B.length; i++) { const p = B[i], q = B[(i + 1) % B.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > best) { best = l; ax = Math.atan2(q[1] - p[1], q[0] - p[0]); } }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of B) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const segs = new Set(); for (let x = Math.floor(x0 / G); x <= Math.floor(x1 / G); x++) for (let y = Math.floor(y0 / G); y <= Math.floor(y1 / G); y++) for (const s of RG.get(x + ',' + y) || []) segs.add(s);
  const inP = (x, y) => { let c = false; for (let i = 0, j = B.length - 1; i < B.length; j = i++) { const a = B[i], q = B[j]; if ((a[1] > y) !== (q[1] > y) && x < ((q[0] - a[0]) * (y - a[1])) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
  const cross = [...segs].filter((s) => s[5] !== 2 && [0, 0.25, 0.5, 0.75, 1].some((t) => inP(s[0] + (s[2] - s[0]) * t, s[1] + (s[3] - s[1]) * t)));
  // (a tower too tall for bheights.mjs' 80 m limit had no height at all and stood 5 m high)
  if (!b.lh && A > 60) { const v = []; for (let x = x0 + 1; x < x1; x += 2) for (let y = y0 + 1; y < y1; y += 2) if (inP(x, y)) { try { const q = (await heightAt('dsm', x, y)) - (await heightAt('dtm', x, y)); if (Number.isFinite(q)) v.push(q); } catch {} } v.sort((p, q) => p - q); const z = v[Math.floor(v.length * 0.4)]; if (v.length > 8 && z > 2 && z < 320) { b.lh = +z.toFixed(1); b.lr = b.lh; } }
  const wantUp = A > 250 && b.lh; if (!cross.length && !wantUp) { out.push(b); continue; }
  const co = Math.cos(ax), si = Math.sin(ax), ox = B[0][0], oy = B[0][1], to = (x, y) => [(x - ox) * co + (y - oy) * si, -(x - ox) * si + (y - oy) * co], from = (u, v) => [ox + u * co - v * si, oy + u * si + v * co];
  const U = B.map(([x, y]) => to(x, y)); let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity; for (const [u, v] of U) { u0 = Math.min(u0, u); v0 = Math.min(v0, v); u1 = Math.max(u1, u); v1 = Math.max(v1, v); } u0 -= 1; v0 -= 1; u1 += 1; v1 += 1;
  const cell = A > 20000 ? 2 : 1, w = Math.ceil((u1 - u0) / cell), h = Math.ceil((v1 - v0) / cell); const In = new Uint8Array(w * h), Over = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [X, Y] = from(u0 + (x + 0.5) * cell, v0 + (y + 0.5) * cell); if (!inP(X, Y)) continue; let k = 1; for (const s of cross) { const d = segD(s, X, Y); if (d < s[4] + (s[6] ? 0.8 : 1.8)) { k = s[5] === 1 && k !== 0 ? 2 : 0; if (!k) break; } } if (k === 1) In[y * w + x] = 1; else if (k === 2) Over[y * w + x] = 1; }
  const back = inv(...pts[0]), poly = (R, tol) => simplify(R, tol).map(([x, y]) => back(...from(u0 + x * cell, v0 + y * cell))), rA = (R) => { let a = 0; for (let i = 0, j = R.length - 1; i < R.length; j = i++) a += R[j][0] * R[i][1] - R[i][0] * R[j][1]; return Math.abs(a / 2) * cell * cell; };
  const src = { ...b }; let bases = [];
  if (b.k === 'transportation' && cross.some((s) => s[5] !== 1 && !s[6])) { nGone++; continue; } // (a station's outline across an open street: its halls below, Bank)
  if (cross.length) { nCut++; for (const R of rings(In, w, h)) { if (rA(R) < 20) continue; const p = poly(R, 1.2 / cell); if (p.length > 2) bases.push({ ...b, pts: [...p, p[0]], cut: 1, sid }); } for (const R of rings(Over, w, h)) { if (rA(R) < 12) continue; const p = poly(R, 1.2 / cell); if (p.length > 2 && (b.lh || 9) > 7) { nOver++; bases.push({ ...b, pts: [...p, p[0]], cut: 1, z0: 5.2, sid }); } } if (bases.length) bases[0].src = src; else { if (b.k === 'roof' || cross.some((s) => s[5] === 1)) out.push(b); else nGone++; continue; } } // (nothing left of it beside the road: not a building)
  else bases = [{ ...b, sid }];
  // roof levels over the main one
  let ups = []; if (wantUp) { const H = new Float32Array(w * h).fill(NaN), hs = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!In[y * w + x] && !Over[y * w + x]) continue; const [X, Y] = from(u0 + (x + 0.5) * cell, v0 + (y + 0.5) * cell); try { const v = (await heightAt('dsm', X, Y)) - (await heightAt('dtm', X, Y)); if (Number.isFinite(v)) { H[y * w + x] = v; hs.push(v); } } catch {} }
    if (hs.length > 60) { hs.sort((a, c) => a - c); let lev = b.lh; const top = hs[Math.floor(hs.length * 0.995)];
      // (a big outline's main level: the lowest roof level covering a tenth of it, not courtyards)
      for (let z = Math.max(3, hs[Math.floor(hs.length * 0.05)]); z < b.lh; z += 1) { const n = hs.filter((v) => v >= z - 1 && v < z + 1.5).length; if (n > hs.length * 0.12) { lev = Math.min(lev, z); break; } }
      if (A > 700 && lev < b.lh - 2.5) for (const q of bases) { q.lh = +lev.toFixed(1); q.lr = +lev.toFixed(1); }
      const base = bases[0].lh; let from0 = base; 
      for (let z = base + 3; z < Math.min(300, top); ) { const m = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { let c = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (H[(y + j) * w + x + i] >= z) c++; if (c >= 5) m[y * w + x] = 1; }
        let any = false; const lv = []; for (const R of rings(m, w, h)) { const a = rA(R); if (a < Math.max(25, A * 0.012)) continue; const X = R.map((q) => q[0]), Y = R.map((q) => q[1]), xa = Math.min(...X), xb = Math.max(...X), ya = Math.min(...Y), yb = Math.max(...Y), bx = (xb - xa) * (yb - ya) * cell * cell; // (squared off, unless that would put a corner of it over a road)
          const road = () => { let c = 0; for (let y = Math.max(0, ya); y < Math.min(h, yb); y++) for (let x = Math.max(0, xa); x < Math.min(w, xb); x++) { if (m[y * w + x]) continue; const [X, Y] = from(u0 + (x + 0.5) * cell, v0 + (y + 0.5) * cell); for (const s of segs) if (s[5] !== 2 && segD(s, X, Y) < s[4] + 0.5) { if (++c > 3) return true; break; } } return false; };
          const S = a / bx > 0.78 && !road() ? [[xa, ya], [xb, ya], [xb, yb], [xa, yb]] : simplify(R, 1.6 / cell); if (S.length < 3) continue; any = true; const v = []; for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) if (m[y * w + x]) v.push(H[y * w + x]); v.sort((p, q) => p - q); lv.push({ S, hi: v[Math.floor(v.length * 0.3)] }); }
        if (!any) break; for (const { S, hi } of lv) { const p = S.map(([x, y]) => back(...from(u0 + x * cell, v0 + y * cell))); ups.push({ k: b.k, h: null, roof: 'flat', pts: [...p, p[0]], lh: +Math.max(z, hi).toFixed(1), lr: +Math.max(z, hi).toFixed(1), z0: +from0.toFixed(1), up: 1, sid }); }
        // the next level up starts over the lowest of these blocks
        const nz = Math.min(...lv.map((q) => q.hi)); from0 = Math.max(z, nz); z = from0 + 3; if (ups.length > 24) break; }
      if (ups.length > 24) ups = ups.slice(0, 24); } }
  if (ups.length) { nUp += ups.length; bases[0].src ||= src; for (const q of bases) { q.roof = 'flat'; q.lr = q.lh; } }
  // (what the whole building is, for its pieces' style: its ground area and its top)
  if (ups.length || bases[0].cut) { const hi = Math.max(...[...bases, ...ups].map((q) => q.lh || 0)); for (const q of [...bases, ...ups]) { q.pa = Math.round(A); q.pt = +hi.toFixed(1); } }
  out.push(...bases, ...ups);
}
// streets no wider than the gap the buildings leave (15th percentile along each piece, so one porch doesn't pinch a whole street)
{ const G2 = 20, bg = new Map(), KY = 111200, KX = 111320 * Math.cos((out[0].pts[0][0] * Math.PI) / 180), xy = ([a, o]) => [o * KX, a * KY]; for (const b of out) { if (b.up || b.z0) continue; const P = b.pts.map(xy), X = P.map((p) => p[0]), Y = P.map((p) => p[1]); for (let x = Math.floor(Math.min(...X) / G2); x <= Math.floor(Math.max(...X) / G2); x++) for (let y = Math.floor(Math.min(...Y) / G2); y <= Math.floor(Math.max(...Y) / G2); y++) { const k = x + ',' + y; if (!bg.has(k)) bg.set(k, []); bg.get(k).push(P); } }
  const hit = (x, y) => (bg.get(Math.floor(x / G2) + ',' + Math.floor(y / G2)) || []).some((P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], q = P[j]; if ((a[1] > y) !== (q[1] > y) && x < ((q[0] - a[0]) * (y - a[1])) / (q[1] - a[1]) + a[0]) c = !c; } return c; });
  let nw = 0; for (const e of E) { if (!e.w || e.bridge || e.tunnel) continue; const hw = e.w / 2, cl = []; for (let k = 1; k < e.pts.length; k++) { const a = xy(e.pts[k - 1]), b = xy(e.pts[k]), L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) continue; const nx = (b[1] - a[1]) / L, ny = -(b[0] - a[0]) / L; for (let d = 1; d < L; d += 3) { let c = hw + 0.6; for (const s of [-1, 1]) for (let o = 0.6; o < c; o += 0.4) if (hit(a[0] + ((b[0] - a[0]) * d) / L + nx * o * s, a[1] + ((b[1] - a[1]) * d) / L + ny * o * s)) { c = o; break; } cl.push(c); } } if (!cl.length) continue; cl.sort((p, q) => p - q); const c = cl[Math.floor(cl.length * 0.15)]; if (c < hw + 0.5) { const w = Math.max(3, +(2 * (c - 0.5)).toFixed(1)); if (w < e.w) { e.w = w; nw++; } } } console.log('streets narrowed to fit:', nw); }
W.buildings = out; W.build = { ...(W.build || {}), massing: true };
fs.writeFileSync(file + '.tmp', JSON.stringify(W), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
console.log(`massing ${id}: ${nCut} outlines cut for roads (${nOver} parts kept over one), ${nUp} upper blocks, ${nGone} all in a road left out; ${out.length} pieces in ${((Date.now() - t0) / 1000).toFixed(0)} s, ${(fs.statSync(file).size / 1e6).toFixed(0)} MB`);
