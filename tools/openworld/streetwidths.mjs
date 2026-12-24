// Streets as wide as they really are (2026-12-22): every road used to be drawn at one width for its class (a primary 7.5 m),
// whether an alley or Whitehall. Here the gap between the building fronts is measured across each street every few metres
// and the carriageway (e.w) and pavement (e.pw) are sized to fit it. Same-street neighbours are evened out.
// City worlds only (options `streetWidths`).   node tools/openworld/streetwidths.mjs <world file> [--options <id>]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'), args = process.argv.slice(2), file = args[0];
const id = args.includes('--options') ? args[args.indexOf('--options') + 1] : path.basename(file, '.json').replace(/-next$/, '');
let on = false; try { on = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/openworld/options', id + '.json'), 'utf8')).streetWidths; } catch {}
if (!on) { console.log('streetwidths: not on for', id); process.exit(0); }
const W = JSON.parse(fs.readFileSync(file, 'utf8')), E = W.roads.edges, KX = 111320 * Math.cos((W.roads.box.s * Math.PI) / 180), KY = 110540;
const xy = (p) => [p[1] * KX, p[0] * KY];
const BASE = { trunk: 8, primary: 7.5, secondary: 7, tertiary: 6.5, unclassified: 5, residential: 5.5, living_street: 4.5 }, MAX = { trunk: 11, primary: 10.5, secondary: 9.5, tertiary: 8.5, unclassified: 7, residential: 7, living_street: 5.5 };
// building walls and other roads' lines in a grid
const C = 20, B = new Map(), Rd = new Map(); const put = (M, a, b, v) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 10)); let last = ''; for (let i = 0; i <= n; i++) { const k = Math.floor((a[0] + ((b[0] - a[0]) * i) / n) / C) + ',' + Math.floor((a[1] + ((b[1] - a[1]) * i) / n) / C); if (k === last) continue; last = k; if (!M.has(k)) M.set(k, []); M.get(k).push(v); } };
for (const P0 of [...W.buildings.map((b) => b.pts), ...(W.hidden || [])]) { const P = P0.map(xy); for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; put(B, a, b, [a, b]); } }
E.forEach((e, i) => { if (e.off || e.tunnel) return; for (let k = 1; k < e.pts.length; k++) { const a = xy(e.pts[k - 1]), b = xy(e.pts[k]); put(Rd, a, b, [a, b, i]); } });
const hit = (M, o, d, R, skip) => { let best = R; const seen = new Set(); for (let t = 0; t <= R + C; t += C / 2) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.floor((o[0] + d[0] * t) / C) + i) + ',' + (Math.floor((o[1] + d[1] * t) / C) + j); if (seen.has(k)) continue; seen.add(k); for (const s of M.get(k) || []) { if (skip && skip(s)) continue; const [a, b] = s, ex = b[0] - a[0], ey = b[1] - a[1], den = d[0] * ey - d[1] * ex; if (Math.abs(den) < 1e-9) continue; const qx = a[0] - o[0], qy = a[1] - o[1], u = (qx * ey - qy * ex) / den, v = (qx * d[1] - qy * d[0]) / den; if (u > 0.2 && u < best && v >= 0 && v <= 1) best = u; } } return best; };
let n = 0; const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const want = E.map((e, i) => {
  const cls = e.hw.replace('_link', ''); if (e.off || e.tunnel || !BASE[cls] || e.rb) return null;
  const base = BASE[cls] - (/_link/.test(e.hw) ? 1.5 : 0), L = [], Rr = []; let twin = 0, m = 0; const tws = [];
  for (let k = 1; k < e.pts.length; k++) { const a = xy(e.pts[k - 1]), b = xy(e.pts[k]), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1) continue; const ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l;
    for (let s = Math.min(4, l / 2); s < l; s += 8) { const o = [a[0] + ux * s, a[1] + uy * s]; const g1 = hit(B, o, [-uy, ux], 28), g2 = hit(B, o, [uy, -ux], 28); L.push(g1); Rr.push(g2); m++;
      const sk = (q) => q[2] === i || !BASE[E[q[2]].hw.replace('_link', '')] || !!E[q[2]].bridge !== !!e.bridge || Math.abs(((q[1][0] - q[0][0]) * ux + (q[1][1] - q[0][1]) * uy) / (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) || 1)) < 0.85; const r = Math.min(hit(Rd, o, [-uy, ux], 16, sk), hit(Rd, o, [uy, -ux], 16, sk)); if (r < 15) { twin++; tws.push(r); e._tw = Math.min(e._tw ?? 99, r); } } }
  if (!m) return null; const side = Math.min(med(L), med(Rr)), tw = twin / m > 0.5 ? med(tws) : null; delete e._tw;
  const pw = side > 11 ? 3.6 : side > 8 ? 3 : side > 6 ? 2.4 : 1.8;
  let w = 2 * (side - pw); w = Math.max(Math.min(base, 3.4), Math.min(e.oneway ? Math.min(MAX[cls], base + 1.5) : MAX[cls], w)); if (side > 24) w = Math.max(base, Math.min(w, base + 1)); // (open ground: nothing to measure)
  // a dual carriageway's half: a real island between the two (1.4 m+), or none (the two meet: no sliver of kerb)
  if (tw != null && tw >= 4.5) w = tw - w < 1.4 ? (tw > w + 0.6 ? tw - 1.4 : tw + 0.15) : w; else if (tw != null) w = Math.min(w, base, tw + 0.15); w = Math.max(3, w);
  if (e.bridge) w = Math.max(base, Math.min(w, base + 1));
  return { w, pw }; });
E.forEach((e) => { delete e._tw; });
// evened out along each street (same name and class through a junction, in about the same direction)
const at = Array.from({ length: W.roads.junctions.length }, () => []); E.forEach((e, i) => { if (want[i]) { at[e.a].push(i); at[e.b].push(i); } });
for (let r = 0; r < 12; r++) { const nx = want.map((q, i) => { if (!q) return null; let s = q.w * 2, p = q.pw * 2, c = 2; for (const j of [E[i].a, E[i].b]) for (const k of at[j]) if (k !== i && E[k].name === E[i].name && E[k].hw === E[i].hw && !!E[k].oneway === !!E[i].oneway) { s += want[k].w; p += want[k].pw; c++; } return { w: s / c, pw: p / c }; }); nx.forEach((q, i) => { want[i] = q; }); }
// streets set by hand (options streetWidths: { "The Mall": [carriageway, pavement] }): two-way pieces only
if (typeof on === 'object') E.forEach((e, i) => { const q = on[e.name]; if (q && want[i] && !e.oneway) want[i] = { w: q[0], pw: q[1] }; });
const hist = {}; E.forEach((e, i) => { delete e.w; delete e.pw; if (!want[i]) return; e.w = +want[i].w.toFixed(1); e.pw = +want[i].pw.toFixed(1); n++; const k = e.hw + ' ' + Math.round(e.w); hist[k] = (hist[k] || 0) + 1; });
W.build = { ...(W.build || {}), widths: true, ...(on.red ? { red: on.red } : {}) }; fs.writeFileSync(file + '.tmp', JSON.stringify(W), { mode: 0o600 }); fs.renameSync(file + '.tmp', file);
console.log(`streetwidths ${id}: ${n} streets measured`, Object.entries(hist).filter(([, v]) => v > 60).sort().map(([k, v]) => k + ':' + v).join('  '));
for (const nm of ['Whitehall', 'Regent Street', 'Oxford Street', 'Old Compton Street', 'Park Lane', 'Fleet Street', 'The Mall', 'Strand']) { const q = E.filter((e) => e.name === nm && e.w); if (q.length) console.log(' ', nm, med(q.map((e) => e.w)), 'm, pavement', med(q.map((e) => e.pw))); }
