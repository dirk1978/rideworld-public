// A city's buildings in 3D (2026-12-22, London): storeys from the atlas (cityatlas.js) at real bay widths, blank party
// walls, cornices and string courses that stand out from the wall, parapets, slate mansards with dormers, chimney stacks
// with pots, plant on big flat roofs. World.js hands over a footprint in local metres; geometry goes to citylook.js' looks.
import { C } from './core.js';
import { drawLife } from './citylife.js';
import { ATLAS, KINDS, drawAtlas, drawLeaves, drawRails } from './cityatlas.js';
import { cityLook, shadeLook } from './citylook.js';
import { drawPaint } from './citycars.js';
import { state } from './core.js';

let LOOKS = null, LOOKCTX = null;
export function cityLooks(ctx) { // (made once per 3D view: the textures belong to its graphics context)
  if (LOOKS && LOOKCTX === ctx) return LOOKS; LOOKCTX = ctx; LOOKS = {}; const scale = /^(basic|mobile|software)$/.test(state.gpu?.name) ? 0.5 : 1; // (half-size sheets for weak cards and phones; `tier` is a number: until 2026-12-22 this never matched)
  for (const k of KINDS) Object.defineProperty(LOOKS, k, { enumerable: true, configurable: true, get() { const v = cityLook(drawAtlas(k, scale), 'wall', true); Object.defineProperty(LOOKS, k, { value: v, enumerable: true }); return v; } });
  Object.defineProperty(LOOKS, 'leaves', { configurable: true, get() { const v = cityLook(drawLeaves(scale), 'leaf', false); Object.defineProperty(LOOKS, 'leaves', { value: v }); return v; } });
  Object.defineProperty(LOOKS, 'rails', { configurable: true, get() { const v = cityLook(drawRails(scale), 'rails', false); Object.defineProperty(LOOKS, 'rails', { value: v }); return v; } });
  Object.defineProperty(LOOKS, 'shade', { configurable: true, get() { const v = shadeLook(); Object.defineProperty(LOOKS, 'shade', { value: v }); return v; } });
  Object.defineProperty(LOOKS, 'gloss', { configurable: true, get() { const v = cityLook(drawPaint(), 'gloss', false); Object.defineProperty(LOOKS, 'gloss', { value: v }); return v; } });
  Object.defineProperty(LOOKS, 'life', { configurable: true, get() { const v = cityLook(drawLife(), 'wall', false); Object.defineProperty(LOOKS, 'life', { value: v }); return v; } });
  return LOOKS;
}
export const hash = (x, y, s = 1) => { const v = Math.sin(x * 12.9898 * s + y * 78.233 + s * 37.7) * 43758.5453; return v - Math.floor(v); };
// slow noise: neighbours in a street mostly match
const zone = (x, y, m, s) => hash(Math.floor(x / m), Math.floor(y / m), s);

const SHOPS = /^(shop|restaurant|cafe|fast_food|bank|pharmacy|hairdresser|ice_cream|bureau_de_change|post_office|dentist|doctors|veterinary|estate_agent|travel_agency|bakery|butcher|optician)$/;
// what each part of town is mostly built of: [lat, lon, radius m, { kind: weight }] (nearest wins, else the default)
const TOWN = [
  [51.4975, -0.1535, 650, { stucco: 7, georgian: 2, mansion: 1 }], [51.4895, -0.139, 650, { stucco: 7, georgian: 3 }], [51.4965, -0.176, 800, { stucco: 5, mansion: 4, georgian: 1 }], [51.513, -0.183, 900, { stucco: 7, georgian: 2, mansion: 1 }],
  [51.51, -0.148, 600, { mansion: 4, georgian: 3, portland: 3 }], [51.519, -0.153, 700, { georgian: 5, mansion: 4, portland: 1 }], [51.52, -0.126, 700, { georgian: 6, mansion: 2, portland: 2 }], [51.5125, -0.139, 450, { portland: 5, georgian: 3, stucco: 2 }],
  [51.5035, -0.1275, 550, { portland: 8, mansion: 2 }], [51.513, -0.088, 900, { portland: 6, modern: 2, glass: 2 }], [51.5115, -0.121, 450, { portland: 5, georgian: 3, mansion: 2 }], [51.488, -0.166, 800, { mansion: 6, georgian: 2, stucco: 2 }], [51.505, -0.09, 600, { georgian: 5, modern: 3, glass: 2 }], [51.495, -0.11, 900, { georgian: 5, flats: 4, modern: 1 }]];
const REST = { georgian: 6, mansion: 2, stucco: 1, flats: 1 };
const choose = (w, r) => { let s = 0; for (const k in w) s += w[k]; let v = r * s; for (const k in w) if ((v -= w[k]) <= 0) return k; return 'georgian'; };
// -> { kind, ground (row: 'door' | a shop row), roof: 'mansard' | 'parapet' | 'flat', tint }
export function cityStyle(b, la, lo) {
  const { cx: x, cy: y } = b, use = b.k || '', p = b.kind || '', A = b.pa || b.area || 100, top = b.pt || b.lh || 9, r = hash(x, y, 2), zr = zone(x, y, 70, 5) * 0.75 + r * 0.25;
  let w = REST, best = Infinity; for (const t of TOWN) { const d = Math.hypot((la - t[0]) * 111200, (lo - t[1]) * 69300) / t[2]; if (d < 1 && d < best) { best = d; w = t[3]; } }
  let kind = choose(w, b.up || b.cut || A > 900 ? hash(b.sid || 1, 3, 4) : zr);
  if (top > 60) kind = hash(b.sid || x, 7, 3) < 0.8 ? 'glass' : 'modern';
  else if (top > 34 && A > 500) kind = choose({ glass: 4, modern: 4, portland: 3, ...(best < 1 && w.portland > 5 ? { portland: 6 } : {}) }, hash(b.sid || x, 7, 3));
  else if (/^(industrial|warehouse|manufacture|hangar|shed|garages|garage|service|transportation|train_station)$/.test(use)) kind = A > 600 ? 'modern' : 'georgian';
  else if (/^(apartments)$/.test(use) && A > 300 && !(w.stucco > 4) && zr > 0.5) kind = 'flats';
  else if (/^(office|commercial|hospital|university|college|school)$/.test(use) && A > 700 && (kind === 'georgian' || kind === 'stucco')) kind = zr < 0.5 ? 'portland' : zr < 0.75 ? 'mansion' : 'modern';
  if (b.sty) kind = b.sty; // (named in the world's config)
  const isShop = !!b.shop || SHOPS.test(p) || use === 'retail' || (use === 'commercial' && A < 900), pub = p === 'pub' || p === 'bar' || use === 'pub';
  const ground = pub ? 'pub' : isShop && kind !== 'glass' ? 's' + Math.floor(hash(x, y, 6) * 7) : 'door';
  // paint, soot and cleaning: each building a little different from the next
  const v = 0.9 + hash(b.sid || x, b.sid ? 5 : y, 8) * 0.2, t = hash(b.sid || x, b.sid ? 6 : y, 9) - 0.5; const tint = kind === 'georgian' ? [v * (1 + t * 0.10), v, v * (1 - t * 0.12)] : kind === 'glass' ? [v * (1 + t * 0.1), v, v] : [v * (1 + t * 0.05), v, v * (1 - t * 0.07)];
  return { kind, ground, tint, old: /^(georgian|stucco|mansion|portland)$/.test(kind) };
}

export class Mesh { constructor() { this.pos = []; this.nor = []; this.st = []; this.band = []; this.idx = []; }
  // a quad between two plan points; heights z0a.. ; row of the atlas, u from ua to ub, v from va to vb (in storeys)
  quad(f, a, b, a2, b2, z0, z1, n, R, ua, ub, va = 0, vb = 1, v2 = null) { const s = this.pos.length / 3; for (const [q, z, u, v] of [[a, z0, ua, va], [b, z0, ub, va], [b2, z1, ub, vb], [a2, z1, ua, vb]]) { f.push(this.pos, q[0], q[1], z); this.nor.push(...n); this.st.push(u, v); this.band.push(R.v0, R.vh); } this.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); void v2; }
  tri(f, P, idx, z, n, R, m) { const s = this.pos.length / 3; for (const q of P) { f.push(this.pos, q[0], q[1], z); this.nor.push(...n); this.st.push(q[0] / 5.2, q[1] / m); this.band.push(R.v0, R.vh); } for (const i of idx) this.idx.push(s + i); }
  geometry() { if (!this.idx.length) return null; const A = (n, v, T, dt) => new C.GeometryAttribute({ componentDatatype: dt, componentsPerAttribute: n, values: new T(v) }); return new C.Geometry({ attributes: { position: A(3, this.pos, Float64Array, C.ComponentDatatype.DOUBLE), normal: A(3, this.nor, Float32Array, C.ComponentDatatype.FLOAT), st: A(2, this.st, Float32Array, C.ComponentDatatype.FLOAT), band: A(2, this.band, Float32Array, C.ComponentDatatype.FLOAT) }, indices: new Uint32Array(this.idx), primitiveType: C.PrimitiveType.TRIANGLES, boundingSphere: C.BoundingSphere.fromVertices(this.pos) }); } }
// a local frame at a point: plan metres + height -> earth-fixed, and directions
export function frameAt(ll, x, y) { const [la, lo] = ll(x, y), O = C.Cartesian3.fromDegrees(lo, la, 0), M = C.Transforms.eastNorthUpToFixedFrame(O); const [la2, lo2] = ll(x + 100, y), e = C.Cartesian3.fromDegrees(lo2, la2, 0), [la3, lo3] = ll(x, y + 100), n = C.Cartesian3.fromDegrees(lo3, la3, 0), kx = C.Cartesian3.distance(e, O) / 100, ky = C.Cartesian3.distance(n, O) / 100; const E = [M[0], M[1], M[2]], N = [M[4], M[5], M[6]], U = [M[8], M[9], M[10]];
  return { push(a, X, Y, z) { const dx = (X - x) * kx, dy = (Y - y) * ky; const c = z - (dx * dx + dy * dy) / 12742000; a.push(O.x + E[0] * dx + N[0] * dy + U[0] * c, O.y + E[1] * dx + N[1] * dy + U[1] * c, O.z + E[2] * dx + N[2] * dy + U[2] * c); }, dir: (dx, dy, dz) => [E[0] * dx + N[0] * dy + U[0] * dz, E[1] * dx + N[1] * dy + U[1] * dz, E[2] * dx + N[2] * dy + U[2] * dz] }; }
// the footprint: no doubled or in-line points, anticlockwise
export function tidy(P0) { let P = P0.slice(); if (P.length > 1 && Math.hypot(P[0][0] - P.at(-1)[0], P[0][1] - P.at(-1)[1]) < 0.05) P.pop(); let go = true; while (go && P.length > 3) { go = false; for (let i = 0; i < P.length && P.length > 3; i++) { const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1e-6; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3 || Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / L < 0.06) { P.splice(i, 1); go = true; i--; } } } let A = 0; for (let i = 0, j = P.length - 1; i < P.length; j = i++) A += P[j][0] * P[i][1] - P[i][0] * P[j][1]; if (A < 0) P.reverse(); return { P, area: Math.abs(A / 2) }; }
// moved in (d < 0) or out by d, corners mitred; null when it would fold over itself
export function offset(P, d) { const n = P.length, Q = []; for (let i = 0; i < n; i++) { const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], l1 = Math.hypot(b[0] - a[0], b[1] - a[1]), l2 = Math.hypot(c[0] - b[0], c[1] - b[1]), n1 = [(b[1] - a[1]) / l1, -(b[0] - a[0]) / l1], n2 = [(c[1] - b[1]) / l2, -(c[0] - b[0]) / l2], k = 1 + n1[0] * n2[0] + n1[1] * n2[1], m = Math.min(2.2, 1 / Math.max(0.2, k)); Q.push([b[0] + (n1[0] + n2[0]) * m * d, b[1] + (n1[1] + n2[1]) * m * d]); } for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n], p = Q[i], q = Q[(i + 1) % n]; if ((b[0] - a[0]) * (q[0] - p[0]) + (b[1] - a[1]) * (q[1] - p[1]) <= 0) return null; } return Q; }
const inside = (P, x, y) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], q = P[j]; if ((a[1] > y) !== (q[1] > y) && x < ((q[0] - a[0]) * (y - a[1])) / (q[1] - a[1]) + a[0]) c = !c; } return c; };

// next(x, y, not) -> the height (over ground) of another building there, or 0: from world.js' neighbours grid
// b: { P (metres), ... }, base: ground, bot / top: where its walls start and end, ridge: the laser's highest roof level
export function cityBuilding(b, style, ll, { ground, bot, top, ridge }, next, frontOf) {
  const { P, area } = tidy(b.P); if (P.length < 3 || area < 4) return null;
  const f = frameAt(ll, P[0][0], P[0][1]), A = ATLAS[style.kind], R = A.rows, wall = new Mesh(), roof = new Mesh(), shops = new Mesh(), RR = ATLAS.roof.rows, S = ATLAS.shop.rows, up = f.dir(0, 0, 1), down = f.dir(0, 0, -1);
  const H = top - bot, onRoof = !!b.up || !!b.z0, small = area < 14 || H < 3.2, n = P.length;
  // storeys: a ground floor, a tall first floor, ordinary floors, a lower top floor, stretched to fit the measured height
  const mansard = style.old && !b.up && !small && H > 8.5 && area > 45 && area < 1500 && (ridge - top > 1.3 || hash(b.cx, b.cy, 12) < 0.35); let eaves = top; if (mansard && ridge - top <= 1.3) eaves = top - 2.4; // (the laser's level is the roof: the slates are the top 2.4 m of it)
  const Hw = eaves - bot, rows = []; if (small) rows.push([Hw < 3.2 && !onRoof ? 'blank' : 'blank', Hw, Hw / R.blank.h]);
  else if (onRoof) rows.push(['mid', Hw, Math.max(1, Math.round(Hw / R.mid.h))]);
  else { const g = style.ground === 'door' ? R.door.h : 4.1; const rest = Hw - g; if (rest < 2) rows.push(['door', Hw, 1]); else { const want = [['first', R.first.h]]; let left = rest - R.first.h; if (left < 1.4) want[0][1] = rest; else { const k = Math.max(0, Math.round((left - R.top.h) / R.mid.h)); if (k) want.push(['mid', k * R.mid.h, k]); want.push(['top', R.top.h]); } const sum = g + want.reduce((s, q) => s + q[1], 0), sc = Hw / sum; rows.push(['door', g * sc, 1]); for (const [r, h, k] of want) rows.push([r, h * sc, k || 1]); } }
  let front = null, fs = -Infinity; const walls = [];
  for (let i = 0; i < n; i++) { const a = P[i], c = P[(i + 1) % n], L = Math.hypot(c[0] - a[0], c[1] - a[1]), nx = (c[1] - a[1]) / L, ny = -(c[0] - a[0]) / L, mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2; // the neighbour on this side: its height hides that much of the wall
    let hide = L < 0.4 ? 0 : Math.min(next(mx + nx * 0.7, my + ny * 0.7, b), next(a[0] + (c[0] - a[0]) * 0.15 + nx * 0.7, a[1] + (c[1] - a[1]) * 0.15 + ny * 0.7, b), next(a[0] + (c[0] - a[0]) * 0.85 + nx * 0.7, a[1] + (c[1] - a[1]) * 0.85 + ny * 0.7, b)); const low = hide - ((b.z0 || 0) && b.up ? b.z0 : 0) < (top - ground) * 0.45; if (low) hide = 0; const sc = L > 2.5 && !hide && frontOf ? frontOf(mx, my, nx, ny) : -9; if (sc > fs) { fs = sc; front = i; } walls.push({ a, c, L, nx, ny, hide, sc, N: f.dir(nx, ny, 0) }); }
  const party = (w) => w.hide > 0, shopRow = style.ground !== 'door' ? S[style.ground] : null;
  walls.forEach((w, i) => { const { a, c, L, N } = w, z1 = eaves;
    if (party(w)) { const z0 = Math.max(bot, ground + w.hide - 1.2); if (z0 < z1 - 0.05) wall.quad(f, a, c, a, c, z0, z1, N, R.blank, 0, L / A.w, 0, (z1 - z0) / R.blank.h); return; }
    const bays = Math.round(L / (A.w / 2)), plain = L < 1.9 || small, street = i === front || w.sc > 0.35; let z = bot;
    for (const [r, h, k] of rows) { const isG = r === 'door' && !onRoof; let row = R[r], mesh = wall, u = plain ? 0.02 : Math.max(1, bays) / 2, u0 = 0, reps = k; if (plain) { row = R.blank; reps = h / R.blank.h; u = L / A.w; } else if (isG && !street) { row = R.mid; } else if (isG && shopRow) { mesh = shops; row = shopRow; u = Math.max(1, Math.round(L / 5.2)); if (L < 3.4) { row = R.blank; mesh = wall; reps = h / R.blank.h; u = L / A.w; } } else if (r === 'first' && !street) row = R.mid; if (isG && street && !shopRow && bays === 1) u0 = 0.5; mesh.quad(f, a, c, a, c, z, z + h, N, row, u0, u0 + u, 0, reps); z += h; } });
  // mouldings: a cornice at the top and a string course over the ground floor, standing out from the wall
  const mould = (z, out, h, row = RR.stone) => { const Q = offset(P, out); if (!Q) return; walls.forEach((w, i) => { if (party(w) && w.hide + ground > z - 1) return; const a = w.a, c = w.c, a2 = Q[i], c2 = Q[(i + 1) % n], u = w.L / 5.2; roof.quad(f, a, c, a2, c2, z - out * 0.7, z, f.dir(w.nx * 0.5, w.ny * 0.5, -0.8), row, 0, u, 0, 0.2); roof.quad(f, a2, c2, a2, c2, z, z + h, w.N, row, 0, u, 0.2, 0.5); roof.quad(f, a2, c2, a, c, z + h, z + h, up, row, 0, u, 0.5, 0.8); }); };
  const parapet = small ? 0 : style.kind === 'glass' ? 0.6 : mansard ? 0.55 : 0.95, zr = eaves; // (the parapet stands over the roof)
  if (!small && !onRoof && style.old) { mould(eaves - 0.25, style.kind === 'georgian' ? 0.16 : 0.42, 0.22); if (rows.length > 1) mould(bot + rows[0][1] - 0.12, style.kind === 'georgian' ? 0.1 : 0.2, 0.16); } else if (!small && style.kind === 'modern') mould(eaves - 0.1, 0.12, 0.2);
  if (parapet) { const Q = offset(P, -0.3) || P; walls.forEach((w, i) => { if (party(w) && w.hide + ground > zr + parapet) return; const a2 = Q[i], c2 = Q[(i + 1) % n], u = w.L / 5.2, stone = style.old && style.kind !== 'georgian'; (stone ? roof : wall).quad(f, w.a, w.c, w.a, w.c, zr - 0.02, zr + parapet, w.N, stone ? RR.stone : R.blank, 0, u, 0, parapet / (stone ? 1.6 : R.blank.h)); if (Q !== P) { roof.quad(f, w.a, w.c, a2, c2, zr + parapet, zr + parapet, up, RR.stone, 0, u, 0, 0.2); wall.quad(f, c2, a2, c2, a2, zr, zr + parapet, f.dir(-w.nx, -w.ny, 0), R.blank, 0, u, 0, 0.4); } }); }
  // the roof
  let topP = P, topZ = zr + 0.02; const flat = (Q, z, row) => { const id = C.PolygonPipeline.triangulate(Q.map((q) => new C.Cartesian2(q[0], q[1]))); roof.tri(f, Q, id, z, up, row, row.h); };
  if (mansard) { const mh = Math.max(2.2, Math.min(3.4, eaves < top ? 2.4 : ridge - top)); const Q0 = offset(P, -0.55), Q1 = offset(P, -1.7); if (Q0 && Q1) { flat(P, zr + 0.02, RR.felt); walls.forEach((w, i) => { const a = Q0[i], c = Q0[(i + 1) % n], a2 = Q1[i], c2 = Q1[(i + 1) % n], bays = Math.round(w.L / 2.6), dorm = !party(w) && bays >= 1 && w.L > 2.4, row = dorm ? RR.mansard : RR.slate; roof.quad(f, a, c, a2, c2, zr, zr + mh, f.dir(w.nx * 0.93, w.ny * 0.93, 0.36), row, 0, dorm ? bays / 2 : w.L / 5.2, 0, dorm ? 1 : mh / 5.2); }); topP = Q1; topZ = zr + mh; flat(Q1, topZ, RR.slate); } else flat(P, topZ, RR.felt); }
  else flat(P, topZ, RR.felt);
  // chimney stacks along the party walls and flank walls of the old houses, with their pots
  const box = (x, y, ux, uy, l, w, z0, z1, row, m = roof) => { const vx = -uy, vy = ux, K = [[-l, -w], [l, -w], [l, w], [-l, w]].map(([p, q]) => [x + (ux * p + vx * q) / 2, y + (uy * p + vy * q) / 2]); for (let i = 0; i < 4; i++) { const a = K[i], c = K[(i + 1) % 4], L = Math.hypot(c[0] - a[0], c[1] - a[1]), N = f.dir((c[1] - a[1]) / L, -(c[0] - a[0]) / L, 0); m.quad(f, a, c, a, c, z0, z1, N, row, 0, L / 5.2, 0, (z1 - z0) / row.h); } m.quad(f, K[0], K[1], K[3], K[2], z1, z1, up, row, 0, 0.1, 0, 0.2); };
  if (style.old && !b.up && !small && style.kind !== 'portland' && area < 700) { let k = 0; for (const w of walls) { if (k >= 2 || w.L < 5 || (!party(w) && w.sc > 0)) continue; const t = 0.3 + hash(w.a[0], w.a[1], 3) * 0.3, x = w.a[0] + (w.c[0] - w.a[0]) * t - w.nx * 0.55, y = w.a[1] + (w.c[1] - w.a[1]) * t - w.ny * 0.55, ux = -w.ny, uy = w.nx, l = 1.5 + hash(x, y, 4) * 1.1, zt = topZ + 1.5 + hash(x, y, 5) * 0.7; box(x, y, ux, uy, l, 0.6, zr, zt, RR.brick); box(x, y, ux, uy, l + 0.14, 0.74, zt, zt + 0.14, RR.stone); const np = Math.floor(l / 0.42); for (let q = 0; q < np; q++) { const o = (q - (np - 1) / 2) * 0.42; box(x + ux * o, y + uy * o, ux, uy, 0.2, 0.2, zt + 0.14, zt + 0.62, RR.pot); } k++; } }
  // plant on the big flat roofs
  else if (area > 260 && !mansard) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of P) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } let e = walls.reduce((m, w) => (w.L > m.L ? w : m)); const ux = -e.ny, uy = e.nx; for (let q = 0, k = 0; q < 12 && k < Math.min(5, 1 + area / 400); q++) { const x = x0 + (x1 - x0) * hash(x0 + q, y0, 6), y = y0 + (y1 - y0) * hash(x0, y0 + q, 7), l = 2.5 + hash(x, y, 8) * 5, w = 2 + hash(x, y, 9) * 2.5; if (![[0, 0], [l, w], [-l, w], [l, -w], [-l, -w]].every(([p, r]) => inside(P, x + ux * p * 0.7 - uy * r * 0.7, y + uy * p * 0.7 + ux * r * 0.7))) continue; box(x, y, ux, uy, l, w, topZ, topZ + 1.4 + hash(x, y, 10) * 1.6, q % 3 ? RR.metal : RR.felt); k++; } }
  if (b.z0 && !b.up) { const id = C.PolygonPipeline.triangulate(P.map((q) => new C.Cartesian2(q[0], q[1]))); roof.tri(f, P, id, bot, down, RR.stone, 1.6); } // (over a road: its underside)
  const fw = front != null && fs > -5 ? walls[front] : null;
  return { parts: { [style.kind]: wall.geometry(), shop: shops.geometry(), roof: roof.geometry() }, topZ: topZ + 2, front: fw && { a: fw.a, b: fw.c, nx: fw.nx, ny: fw.ny, L: fw.L }, shopH: shopRow && rows[0] ? rows[0][1] : 0 };
}

// ---------- trees ----------
// A crown is a few dozen cards of leaves set over a lumpy shell, each lit as if part of one round crown (its normal points
// out from the middle), on a tapering trunk with three or four boughs. trees: [[x, y, ground, height, crown radius]]
// -> [{ look, geometry, tint }]: four shades of green a square, and one mesh of trunks.
const TINTS = [[1.0, 1.0, 1.0], [0.86, 0.96, 0.9], [1.1, 1.04, 0.86], [0.92, 0.9, 0.84]];
export function cityTrees(trees, ll) {
  if (!trees.length) return []; const f = frameAt(ll, trees[0][0], trees[0][1]), crowns = TINTS.map(() => new Mesh()), bark = new Mesh(), RB = ATLAS.bark.rows.bark;
  for (const [x, y, g, h, cr0] of trees) {
    let sd = Math.floor(hash(x, y, 1) * 1e6) + 7; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); const cr = Math.max(1.4, Math.min(8.5, cr0)), clear = Math.min(h * 0.32, 5.2), cz = clear + (h - clear) * 0.52, rz = (h - clear) * 0.5, m = crowns[(r() * TINTS.length) | 0];
    const leg = (x0, y0, z0, r0, x1, y1, z1, r1, n) => { const s = bark.pos.length / 3; for (let i = 0; i <= n; i++) { const a = (i / n) * 6.2832, cx = Math.cos(a), cy = Math.sin(a); for (const [X, Y, Z, R, v] of [[x0, y0, z0, r0, 0], [x1, y1, z1, r1, 1]]) { f.push(bark.pos, X + cx * R, Y + cy * R, Z); bark.nor.push(...f.dir(cx, cy, 0)); bark.st.push((i / n) * Math.max(1, Math.round(r0 * 3)), v * Math.max(1, Math.round((z1 - z0) / 4)) * 0.98); bark.band.push(RB.v0, RB.vh); } } for (let i = 0; i < n; i++) { const q = s + i * 2; bark.idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
    const tr = Math.max(0.09, Math.min(0.62, h * 0.021)), fork = clear + rz * 0.25; leg(x, y, g - 0.3, tr * 1.25, x, y, g + 0.7, tr, 7); leg(x, y, g + 0.7, tr, x, y, g + fork, tr * 0.72, 7); if (h > 7) for (let i = 0, a = r() * 6; i < 4; i++, a += 1.57) leg(x, y, g + fork - 0.3, tr * 0.5, x + Math.cos(a) * cr * 0.55, y + Math.sin(a) * cr * 0.55, g + cz + rz * (0.05 + r() * 0.35), tr * 0.12, 4);
    // the lumps: a middle and several round it; cards on their outsides
    const lumps = [[0, 0, 0.12, 0.72]]; const nl = h > 14 ? 7 : h > 8 ? 5 : 3; for (let i = 0, a = r() * 6; i < nl; i++, a += 6.283 / nl) lumps.push([Math.cos(a) * 0.52, Math.sin(a) * 0.52, (i % 2 ? 0.28 : -0.34) + r() * 0.2, 0.44 + r() * 0.12]); const per = h > 14 ? 6 : h > 8 ? 6 : 5;
    for (const [lx, ly, lz, lr] of lumps) for (let i = 0; i < per; i++) { const u = 1 - (2 * (i + 0.5)) / per, a = i * 2.4 + r() * 1.2, q = Math.sqrt(1 - u * u), dx = q * Math.cos(a), dy = q * Math.sin(a), dz = u; const px = (lx + dx * lr * 0.55) * cr, py = (ly + dy * lr * 0.55) * cr, pz = (lz + dz * lr * 0.55) * rz, sz = Math.max(1.0, lr * Math.min(cr, rz * 1.25) * (0.95 + r() * 0.35));
      // the card faces roughly outwards, turned a little at random, so crowns look full from every side
      let nx = dx + (r() - 0.5) * 0.9, ny = dy + (r() - 0.5) * 0.9, nz = dz * 0.6 + (r() - 0.5) * 0.5; const nn = Math.hypot(nx, ny, nz) || 1; nx /= nn; ny /= nn; nz /= nn; let tx = -ny, ty = nx, tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl; const bx = -nz * ty, by = nz * tx, bz = nx * ty - ny * tx; const ro = r() * 6.283, co = Math.cos(ro) * sz, si = Math.sin(ro) * sz, s = m.pos.length / 3, qu = r() < 0.5 ? 0 : 0.5, qv = r() < 0.5 ? 0 : 0.5;
      for (const [a1, b1, uu, vv] of [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]]) { const A = a1 * co - b1 * si, B = a1 * si + b1 * co, X = px + tx * A + bx * B, Y = py + ty * A + by * B, Z = pz + bz * B; f.push(m.pos, x + X, y + Y, g + cz + Z); const ox = X / cr, oy = Y / cr, oz = Z / rz + 0.12, ol = Math.hypot(ox, oy, oz) || 1; m.nor.push(...f.dir(ox / ol, oy / ol, oz / ol)); m.st.push(qu + 0.005 + uu * 0.49, qv + 0.005 + vv * 0.49); m.band.push(0, 1); } m.idx.push(s, s + 1, s + 2, s, s + 2, s + 3); }
  }
  const out = crowns.map((m, i) => ({ look: 'leaves', geometry: m.geometry(), tint: TINTS[i] })); out.push({ look: 'bark', geometry: bark.geometry(), tint: [1, 1, 1] });
  for (const q of out) if (q.look === 'leaves' && q.geometry) delete q.geometry.attributes.band; return out.filter((q) => q.geometry);
}

// ---------- walls and railings ----------
// barriers: [[x1, y1, x2, y2, type, ground1, ground2]] -> as cityTrees: fences as iron railings on a stone kerb, walls as
// brick or stone with a coping
export function cityBarriers(list, ll) {
  if (!list.length) return []; const f = frameAt(ll, list[0][0], list[0][1]), m = new Mesh(), rl = new Mesh(), RR = ATLAS.roof.rows, up = f.dir(0, 0, 1), F = { v0: 0, vh: 1 };
  for (const [x1, y1, x2, y2, t, g1, g2] of list) { const L = Math.hypot(x2 - x1, y2 - y1); if (L < 0.2) continue; const nx = (y2 - y1) / L, ny = -(x2 - x1) / L, w = t === 'fence' ? 0.12 : 0.17, h = t === 'fence' ? 0.22 : 1.15 + zone(x1, y1, 60, 3) * 0.8, row = t === 'fence' || zone(x1, y1, 60, 4) < 0.3 ? RR.stone : RR.brick, n = Math.max(1, Math.ceil(L / 8)); // (short pieces: the ground bends)
    for (let k = 0; k < n; k++) { const at = (q) => [x1 + (x2 - x1) * q, y1 + (y2 - y1) * q, g1 + (g2 - g1) * q], a = at(k / n), c = at((k + 1) / n), l = L / n; const face = (s) => { const p = m.pos.length / 3; for (const [q, z, u, v] of [[a, -0.4, 0, 0], [c, -0.4, l / 5.2, 0], [c, h, l / 5.2, 0.98], [a, h, 0, 0.98]]) { f.push(m.pos, q[0] + nx * w * s, q[1] + ny * w * s, q[2] + z); m.nor.push(...f.dir(nx * s, ny * s, 0)); m.st.push(u, v); m.band.push(row.v0, row.vh); } m.idx.push(p, p + 1, p + 2, p, p + 2, p + 3); }; face(1); face(-1);
      const cw = w + (t === 'fence' ? 0 : 0.05); { const p = m.pos.length / 3; for (const [q, s, u, v] of [[a, 1, 0, 0], [c, 1, l / 5.2, 0], [c, -1, l / 5.2, 0.2], [a, -1, 0, 0.2]]) { f.push(m.pos, q[0] + nx * cw * s, q[1] + ny * cw * s, q[2] + h); m.nor.push(...up); m.st.push(u, v); m.band.push(RR.stone.v0, RR.stone.vh); } m.idx.push(p, p + 1, p + 2, p, p + 2, p + 3); }
      if (t === 'fence') { const p = rl.pos.length / 3, u = Math.max(0.05, l / 2.6); for (const [q, z, U, v] of [[a, h, 0, 0.01], [c, h, u, 0.01], [c, h + 1.25, u, 0.99], [a, h + 1.25, 0, 0.99]]) { f.push(rl.pos, q[0], q[1], q[2] + z); rl.nor.push(...f.dir(nx * 0.7, ny * 0.7, 0.7)); rl.st.push(U, v); rl.band.push(0, 1); } rl.idx.push(p, p + 1, p + 2, p, p + 2, p + 3); } }
    for (const [q, g, s] of [[[x1, y1], g1, -1], [[x2, y2], g2, 1]]) { const p = m.pos.length / 3; for (const [o, z, u, v] of [[-1, -0.4, 0, 0], [1, -0.4, 0.07, 0], [1, h, 0.07, 0.9], [-1, h, 0, 0.9]]) { f.push(m.pos, q[0] + nx * w * o, q[1] + ny * w * o, g + z); m.nor.push(...f.dir(-ny * s, nx * s, 0)); m.st.push(u, v); m.band.push(row.v0, row.vh); } m.idx.push(p, p + 1, p + 2, p, p + 2, p + 3); } }
  const out = [{ look: 'roof', geometry: m.geometry(), tint: [0.95, 0.93, 0.9] }, { look: 'rails', geometry: rl.geometry(), tint: [1, 1, 1] }]; if (out[1].geometry) delete out[1].geometry.attributes.band; return out.filter((q) => q.geometry);
}
