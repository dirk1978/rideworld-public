// Replays and smooth videos (2026-11-28, the owner: "the photo and video export needs to improve to catch up with other
// platforms. The ones I get are low FPS and always with tearing up scenery or road not drawing ... the method of
// downloading is really awkward and I end up with loads of bad videos because I've picked the wrong part").
//
// The old clips were a live recording of the screen, so they had the frame rate the computer managed while riding
// (15-20 fps in photo-real on a mid-range card) and caught the scenery mid-stream. Now, like a racing game's replays:
//   - While riding, the ride is RECORDED (12 times a second: where the rider and the camera were, the bike's pose, the
//     other riders), cheaply, for the whole ride.
//   - Afterwards (Esc / pause, or the finish panel: 🎬 Make a video), the STUDIO shows the ride as a timeline. Drag to
//     choose any part (no more picking it in advance): the 3D view jumps there as you drag. Moments marked during the
//     ride (V, or ⏺ on the phone remote) are flagged on it.
//   - RENDER draws the chosen part again frame by frame at a fixed 30 or 60 fps, 1920 x 1080, at the finest detail,
//     and waits for every frame's scenery to finish loading before keeping it: smooth and complete whatever the
//     computer. Frames are encoded in the browser (WebCodecs, H.264) into an MP4 (mp4-muxer), offered to save at once
//     and kept in My rides → Ride clips (and the 4TB share) like the old clips.
//   - Any camera: as it was ridden, or Default, Chase, High chase, Drone, Orbit, Sweep, Fly-by, Rider; optional
//     slow motion and a stats strip.
//   - 📸 Photo here: one finished frame at the playhead (2560 x 1440), saved and kept with the ride's photos.
// Main.js's loop hands over to replayLoop() while the studio is open (no physics, no trainer; the scenery's own
// updaters still run so the clean road, tunnels and generated world follow the replayed position).
// Turning round or jumping (open worlds) swaps the route and rewrites the road survey in place, so each earlier stretch
// ("leg") keeps its own route and a copy of its survey (snapshotLeg), and the studio switches to it while replaying.
import { $, C, U, api, route, setRoute, state, store, toast } from './core.js';
import { viewer } from './scenery.js';
import { groundHeight } from './survey.js';
import { remotes } from './riders.js';
import { CAMS, placeCamera } from './camera.js';
import { cleanRoad } from './cleanroad.js';
import { world } from './world.js';
import { addPhoto } from './shots.js';

const HZ = 12, MAX_SECS = 3 * 3600, MAX_CLIP = 120;
export const replay = { samples: [], legs: [], leg: 0, clock: 0, last: -1, marks: [] };
const R = { open: false }; // the studio's state

// ---------- recording (every frame of a ride, from main.js) ----------
const baseAt = (d) => { const q = route.at(Math.max(0, Math.min(route.length, d))); return C.Cartesian3.fromDegrees(q.lon, q.lat, groundHeight(Math.max(0, Math.min(route.length, d)))); };
// a model's pose: its rotation (9) and where it stands relative to the road's centre at `base` (3)
function pose(m, base) {
  const e = m.modelMatrix;
  return [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10], e[12] - base.x, e[13] - base.y, e[14] - base.z];
}
export function recordReplay(dt, live, now = {}) {
  if (!viewer || !route || state.replay || state.camHold) return;
  if (!live) return; // (paused: the replay clock stands still)
  replay.clock += dt;
  if (replay.clock - replay.last < 1 / HZ) return;
  replay.last = replay.clock;
  const d = state.dist, base = baseAt(d), cam = viewer.camera;
  const off = C.Cartesian3.subtract(cam.positionWC, base, new C.Cartesian3());
  const s = {
    t: replay.clock, leg: replay.leg, d, cr: state.crank, h: groundHeight(d),
    co: [off.x, off.y, off.z], cd: [cam.directionWC.x, cam.directionWC.y, cam.directionWC.z], cu: [cam.upWC.x, cam.upWC.y, cam.upWC.z], fov: cam.frustum.fov,
    mo: state.model ? pose(state.model, base) : null, side: (state.mySide || 0) + (state.wanderOff || 0),
    v: now.v || 0, p: Math.round(now.p || 0), hr: Math.round(now.hr || 0), g: +(now.g || 0).toFixed(1),
    o: [],
  };
  for (const [id, r] of remotes) if (r.model && r.model.show !== false) s.o.push([id, pose(r.model, base), r.crank]);
  replay.samples.push(s);
  while (replay.samples.length && replay.clock - replay.samples[0].t > MAX_SECS) replay.samples.shift();
}
// a moment worth filming (V, or the remote's ⏺): flagged on the studio's timeline, chosen first
export function markMoment() {
  if (!replay.samples.length) { toast('Start riding first: then V marks a moment to make a video of.', 3500); return; }
  replay.marks.push(replay.clock);
  toast(`⏺ Moment marked (${replay.marks.length}). Make a smooth video of it from 🎬 when you stop.`, 3500);
}
export const momentStatus = () => ({ marks: replay.marks.length });
// before the route is swapped (turning round, an open world's jump or U-turn): keep this stretch's route and survey
export function snapshotLeg() {
  const sv = state.survey, copy = {};
  for (const [k, v] of Object.entries(sv)) if (Array.isArray(v)) copy[k] = v.slice();
  replay.legs[replay.leg] = { route, survey: copy, distBase: state.distBase, legs: state.legs };
  replay.leg++;
}
export function resetReplay() { replay.samples = []; replay.legs = []; replay.leg = 0; replay.clock = 0; replay.last = -1; replay.marks = []; }

// ---------- switching stretches ----------
let live = null; // the ride as it was when the studio opened
function useLeg(leg) {
  if (R.leg === leg) return;
  const L = leg === live.leg ? live : replay.legs[leg];
  if (!L) return;
  if (route !== L.route) setRoute(L.route);
  for (const [k, v] of Object.entries(L.survey)) state.survey[k] = v;
  state.survey.version = (state.survey.version || 0) + 1;
  state.distBase = L.distBase; state.legs = L.legs;
  cleanRoad.at = -1e9; state.lineAt = -1e9;
  R.leg = leg;
}

// ---------- placing everything at a moment ----------
const lerp = (a, b, f) => a + (b - a) * f;
const lerpA = (a, b, f) => a.map((x, i) => lerp(x, b[i], f));
function cr(p0, p1, p2, p3, f) { // Catmull-Rom (the camera's path, smooth through the 12 Hz samples)
  const f2 = f * f, f3 = f2 * f;
  return 0.5 * ((2 * p1) + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f2 + (-p0 + 3 * p1 - 3 * p2 + p3) * f3);
}
function at(t) {
  const S = replay.samples;
  let lo = 0, hi = S.length - 1;
  if (t <= S[0].t) return { i: 0, f: 0 };
  if (t >= S[hi].t) return { i: hi, f: 0 };
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m].t <= t) lo = m; else hi = m; }
  return { i: lo, f: (t - S[lo].t) / Math.max(1e-6, S[lo + 1].t - S[lo].t) };
}
function setMatrix(model, P, base) {
  const m = C.Matrix4.clone(model.modelMatrix);
  [m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]] = P.slice(0, 9);
  m[12] = base.x + P[9]; m[13] = base.y + P[10]; m[14] = base.z + P[11];
  model.modelMatrix = m;
}
export function sampleAt(t) { const S = replay.samples, { i, f } = at(t), a = S[i], b = S[Math.min(S.length - 1, i + 1)]; return b.leg === a.leg ? { ...a, v: lerp(a.v, b.v, f), p: lerp(a.p, b.p, f), hr: lerp(a.hr, b.hr, f), g: lerp(a.g, b.g, f) } : a; }
function applyPose(t, dt) {
  const S = replay.samples, { i, f: f0 } = at(t), a = S[i];
  let b = S[Math.min(S.length - 1, i + 1)], f = f0;
  if (b.leg !== a.leg) { b = a; f = 0; } // (a turn or a jump between them: no blending across it)
  useLeg(a.leg);
  state.dist = lerp(a.d, b.d, f);
  state.crank = lerp(a.cr, b.cr, f);
  const base = baseAt(state.dist);
  if (R.cam === 'ridden') {
    if (state.model && a.mo && b.mo) { setMatrix(state.model, lerpA(a.mo, b.mo, f), base); state.model.show = true; }
    // the camera: a hard cut between samples (a route's TV shots) is kept as a cut; otherwise a smooth path
    const jump = Math.hypot(a.co[0] - b.co[0], a.co[1] - b.co[1], a.co[2] - b.co[2]) > 15;
    const p = S[Math.max(0, i - 1)].leg === a.leg ? S[Math.max(0, i - 1)] : a, q = S[Math.min(S.length - 1, i + 2)]?.leg === a.leg ? S[Math.min(S.length - 1, i + 2)] : b;
    const co = jump ? (f < 0.5 ? a.co : b.co) : [0, 1, 2].map((k) => cr(p.co[k], a.co[k], b.co[k], q.co[k], f));
    const dir = jump ? (f < 0.5 ? a.cd : b.cd) : lerpA(a.cd, b.cd, f), up = jump ? (f < 0.5 ? a.cu : b.cu) : lerpA(a.cu, b.cu, f);
    const D = C.Cartesian3.normalize(new C.Cartesian3(...dir), new C.Cartesian3()), Up = C.Cartesian3.normalize(new C.Cartesian3(...up), new C.Cartesian3());
    viewer.camera.setView({ destination: new C.Cartesian3(base.x + co[0], base.y + co[1], base.z + co[2]), orientation: { direction: D, up: Up } });
    viewer.camera.frustum.fov = jump ? (f < 0.5 ? a.fov : b.fov) : lerp(a.fov, b.fov, f);
  } else {
    // a chosen view, worked out live from the replayed position (its own smoothing: dt per output frame). The Director
    // (2026-11-28, the owner: "not too fussed if it isn't exactly what the ride looked like. It just needs to look great")
    // cuts between views like race coverage: a shot every 5-8 s, never the same view twice running
    let name = R.cam;
    if (R.cam === 'director') {
      const shot = directorShot(t);
      name = shot.view;
      if (shot.k !== R.shotK) { R.shotK = shot.k; R.snap = true; state.flyby = null; }
    }
    const idx = CAMS.findIndex((c) => c.name === name);
    if (idx >= 0 && state.cam !== idx) { state.cam = idx; R.snap = true; state.flyby = null; }
    state.mySide = lerp(a.side, b.side, f); state.wanderOff = 0;
    placeCamera(dt, !!R.snap); R.snap = false;
  }
  // the other riders as they were (those still here: pacers, ghosts, riders who haven't left)
  const bo = new Map(b.o.map((x) => [x[0], x]));
  const seen = new Set();
  for (const [id, P, crk] of a.o) {
    const r = remotes.get(id), Q = bo.get(id);
    if (!r?.model) continue;
    seen.add(id);
    setMatrix(r.model, Q ? lerpA(P, Q[1], f) : P, base);
    r.crank = Q ? lerp(crk, Q[2], f) : crk; r.model.show = true;
    if (r.label) r.label.show = false;
  }
  for (const [id, r] of remotes) if (!seen.has(id)) { if (r.model) r.model.show = false; if (r.label) r.label.show = false; }
}

// Highlights (2026-11-28, the owner: "Zwift selects a section automatically"): every sample scored for what makes good
// footage, each feature against this ride's own 90th percentile: speed, descending fast, power (sprints, attacks), cornering
// (sideways g from the road's curvature x speed²), riders close by (bunch, overtakes), and moments marked with V (counted
// most). The best 8 s windows, at least 20 s apart and within one stretch, with the reason that scored most.
const FEATS = [['speed', 'Top speed', 1], ['descent', 'Fast descent', 1.2], ['power', 'Big effort', 1], ['corner', 'Flowing corners', 1.2], ['pack', 'Riding with others', 1.5]];
export function highlights(n = 5, win = 8) {
  const S = replay.samples;
  if (S.length < 10 || S[S.length - 1].t - S[0].t < win * 3) return [];
  const routeOf = (leg) => (leg === live?.leg ? live.route : replay.legs[leg]?.route) || route;
  const F = S.map((s) => {
    const R0 = routeOf(s.leg);
    let k = 0; try { k = Math.abs(R0.curvature?.(s.d) || 0); } catch {}
    let pack = 0;
    if (s.mo) for (const [, P] of s.o) if (Math.hypot(P[9] - s.mo[9], P[10] - s.mo[10], P[11] - s.mo[11]) < 8) pack++;
    return { speed: s.v, descent: Math.max(0, -s.g) * s.v, power: s.p, corner: Math.min(6, k * s.v * s.v), pack };
  });
  const p90 = {};
  for (const [f] of FEATS) { const v = F.map((x) => x[f]).sort((a, b) => a - b); p90[f] = Math.max(1e-6, v[Math.floor(v.length * 0.9)] || 0); }
  const marks = replay.marks;
  const score = F.map((x, i) => {
    const parts = FEATS.map(([f, , w]) => w * Math.min(2, x[f] / p90[f]) * (f === 'pack' && !x.pack ? 0 : 1));
    const mark = marks.some((m) => Math.abs(m - S[i].t) < 10) ? 4 : 0;
    return { total: parts.reduce((a, b) => a + b, 0) + mark, parts, mark };
  });
  // windows: the sum over win seconds from each sample, within one leg
  const cand = [];
  for (let i = 0, j = 0; i < S.length; i++) {
    while (j < S.length && S[j].t - S[i].t < win) j++;
    if (j >= S.length || S[j - 1].leg !== S[i].leg || S[j - 1].t - S[i].t < win * 0.8) continue;
    let tot = 0; const parts = FEATS.map(() => 0); let mark = 0;
    for (let q = i; q < j; q++) { tot += score[q].total; score[q].parts.forEach((v, z) => { parts[z] += v; }); mark += score[q].mark; }
    cand.push({ a: S[i].t, b: S[i].t + win, score: tot / (j - i), why: mark ? 'Your moment' : FEATS[parts.indexOf(Math.max(...parts))][1] });
  }
  // (only windows clearly better than an ordinary stretch of this ride: no filler)
  const med = cand.map((c) => c.score).sort((x, y) => x - y)[cand.length >> 1] || 0;
  cand.sort((x, y) => y.score - x.score);
  while (cand.length && cand[cand.length - 1].score < med * 1.25) cand.pop();
  const out = [];
  for (const c of cand) { if (out.every((o) => Math.abs(o.a - c.a) > win + 20)) out.push(c); if (out.length >= n) break; }
  return out;
}

// the Director's shot list for the chosen part: from its start, shots of 5-8 s, views in a good order (a wide opener, then
// close and roadside shots in turn, the cinematic ones for variety), the same every time for the same part
const SHOTS = ['Default', 'Fly-by', 'High chase', 'Orbit', 'Chase', 'Drone', 'Fly-by', 'Rear 45°', 'Sweep', 'Default'];
function directorShot(t) {
  const start = R.spanStart ?? R.a ?? replay.samples[0].t, base = (R.spanNo || 0) * 3; // (reel pieces start on different views)
  let at0 = start, k = 0;
  const len = (n) => 5 + ((n * 7919) % 31) / 10; // 5.0 .. 8.0 s, varied but fixed
  while (t >= at0 + len(k) && k < 10000) { at0 += len(k); k++; }
  if (t < start) k = 0;
  return { k: k + base * 100, view: SHOTS[(k + base) % SHOTS.length] };
}

// ---------- the studio ----------
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function el(html) { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; }
function ui() {
  if ($('studio')) return $('studio');
  const camOpts = ['director', 'ridden', ...CAMS.filter((c) => c.name !== 'Free').map((c) => c.name)].map((n) => `<option value="${n}">${n === 'director' ? 'Director (cuts between the best views)' : n === 'ridden' ? 'As you rode it' : n}</option>`).join('');
  const box = el(`<div id="studio" class="studio hidden" role="dialog" aria-label="Make a video">
    <div class="st-head"><b>🎬 Make a video</b><span class="note" id="st-hint">Drag along your ride to choose a part: the view above jumps there. Flags are moments you marked (V).</span><button id="st-close" class="small">✕ Close</button></div>
    <canvas id="st-tl" height="86"></canvas>
    <div class="st-row" id="st-moments"></div>
    <div class="st-row" id="st-hl"></div>
    <div class="st-row">
      <span id="st-sel" class="st-sel"></span>
      <label>Camera <select id="st-cam">${camOpts}</select></label>
      <label>Frame rate <select id="st-fps"><option value="60">60 fps</option><option value="30">30 fps</option></select></label>
      <label>Speed <select id="st-speed"><option value="1">Normal</option><option value="0.5">Slow motion (½)</option><option value="0.25">Slow motion (¼)</option></select></label>
      <label class="check"><input type="checkbox" id="st-stats"> Stats strip</label>
    </div>
    <div class="st-row">
      <button id="st-play" class="small">▶ Preview</button>
      <button id="st-photo" class="small">📸 Photo here</button>
      <button id="st-render" class="primary">🎬 Make the video</button>
      <span class="note" id="st-note"></span>
    </div>
    <div class="st-prog hidden" id="st-prog"><div class="st-bar"><i id="st-bar"></i></div><span id="st-progt"></span><button id="st-cancel" class="small">Cancel</button></div>
    <div class="st-out" id="st-out"></div>
  </div>`);
  document.body.appendChild(box);
  $('st-close').onclick = () => closeStudio();
  $('st-play').onclick = () => { if (R.mode !== 'preview') return; R.playing = !R.playing; if (R.playing && R.reel?.length) { R.a = R.reel[0].a; R.b = R.reel[0].b; R.t = R.a; } if (R.playing && (R.t < R.a || R.t >= R.b - 0.05)) R.t = R.a; $('st-play').textContent = R.playing ? '⏸ Stop' : '▶ Preview'; };
  $('st-render').onclick = () => render().catch((e) => { console.warn('render', e); fail(e.message || String(e)); });
  $('st-photo').onclick = () => photo().catch((e) => { console.warn('photo', e); fail(e.message || String(e)); });
  $('st-cancel').onclick = () => { if (R.job) R.job.cancel = true; };
  for (const id of ['st-cam', 'st-fps', 'st-speed', 'st-stats']) {
    const k = 'studio.' + id, e = $(id);
    const v = store.get(k, null); if (v !== null) { if (e.type === 'checkbox') e.checked = v === '1'; else e.value = v; }
    e.addEventListener('change', () => { store.set(k, e.type === 'checkbox' ? (e.checked ? '1' : '0') : e.value); R.cam = $('st-cam').value; R.snap = true; R.dirty = true; showSel(); });
  }
  timeline($('st-tl'));
  // keys while the studio is open: Esc closes, Space previews; nothing else reaches the ride (C, V, arrows...)
  window.addEventListener('keydown', (e) => {
    if (!R.open || e.target.closest?.('input, textarea, select')) return;
    if (e.key === 'Escape') { e.preventDefault(); if (R.mode === 'render' && R.job) R.job.cancel = true; else closeStudio(); }
    else if (e.key === ' ') { e.preventDefault(); $('st-play').click(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); R.t = Math.max(R.lo, Math.min(R.hi, R.t + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.1 : 1))); R.dirty = true; drawTl(); }
    e.stopImmediatePropagation();
  }, true);
  return box;
}
function fail(msg) { R.mode = 'preview'; endRenderMode(); $('st-prog').classList.add('hidden'); $('st-note').textContent = '⚠ ' + msg; }

export function initStudio() {
  const go = () => openStudio();
  for (const id of ['btn-studio', 'btn-studio2']) $(id)?.addEventListener('click', () => { $('dock-menu')?.classList.add('hidden'); go(); });
  $('finish-video')?.addEventListener('click', () => { $('finish-panel')?.classList.add('hidden'); go(); });
  $('finish-highlights')?.addEventListener('click', () => { $('finish-panel')?.classList.add('hidden'); openStudio({ reel: true, go: true }); });
  window.addEventListener('keydown', (e) => { if ((e.key === 'b' || e.key === 'B') && viewer && !R.open && !e.target.closest?.('input, textarea, select, dialog[open]')) go(); });
}
export function canOpenStudio() { return replay.samples.length > HZ * 3; }
export function openStudio(opts = {}) {
  if (!viewer) return;
  if (!canOpenStudio()) { toast('Nothing to make a video of yet: ride a little first.', 3500); return; }
  if (state.riding) $('btn-ride')?.click(); // (pause)
  ui();
  live = { leg: replay.leg, route, survey: Object.fromEntries(Object.entries(state.survey).filter(([, v]) => Array.isArray(v))), distBase: state.distBase, legs: state.legs,
    dist: state.dist, cam: state.cam, film: state.film, slideshow: state.slideshow, crank: state.crank };
  R.leg = live.leg;
  Object.assign(R, { open: true, mode: 'preview', playing: false, cam: $('st-cam').value, snap: true, dirty: true,
    lo: replay.samples[0].t, hi: replay.samples[replay.samples.length - 1].t });
  const m = replay.marks.filter((x) => x >= R.lo).at(-1);
  setSel(m != null ? m - 20 : R.hi - 30, m != null ? m + 10 : R.hi);
  R.t = R.a;
  state.film = true; state.slideshow = false;
  viewer.targetFrameRate = undefined; state.renderIdle = false; if (state.quality) state.quality.idle = true; // (full speed: the paused-settings cap is 10 fps)
  state.replay = R;
  document.body.classList.add('studio');
  $('studio').classList.remove('hidden');
  moments();
  R.reel = null; R.hl = highlights(); showHighlights();
  if (opts.reel && R.hl.length) chooseReel();
  requestAnimationFrame(() => { sizeTl(); drawTl(); if (opts.go && R.hl.length) $('st-render').click(); });
}
export function closeStudio() {
  if (!R.open) return;
  if (R.job) R.job.cancel = true;
  endRenderMode();
  R.open = false; R.playing = false;
  useLeg(live.leg);
  state.dist = live.dist; state.crank = live.crank; state.cam = live.cam; state.film = live.film; state.slideshow = live.slideshow;
  state.replay = null;
  if (state.quality) state.quality.idle = false;
  document.body.classList.remove('studio');
  $('studio').classList.add('hidden');
  cleanRoad.at = -1e9; state.lineAt = -1e9;
  placeCamera(0, true);
}
function setSel(a, b) {
  a = Math.max(R.lo, a); b = Math.min(R.hi, b);
  if (b - a > MAX_CLIP) b = a + MAX_CLIP;
  if (b - a < 1) b = Math.min(R.hi, a + 1);
  R.a = a; R.b = b; showSel();
}
function showSel() {
  const sp = +$('st-speed')?.value || 1;
  if (R.reel?.length) { const len = R.reel.reduce((x, h) => x + h.b - h.a, 0) / sp; $('st-sel').textContent = `✨ Highlight reel: ${R.reel.length} pieces · ${len.toFixed(0)} s video`; return; }
  const len = (R.b - R.a) / sp;
  $('st-sel').textContent = `${fmtT(R.a - R.lo)} → ${fmtT(R.b - R.lo)} · ${len.toFixed(0)} s video`;
}
function showHighlights() {
  const box = $('st-hl'), H = R.hl || [];
  if (!H.length) { box.innerHTML = ''; return; }
  box.innerHTML = `<span class="note">✨ Best bits:</span> ${H.map((h, k) => `<button class="small chip" data-h="${k}" title="Choose this part">${h.why} ${fmtT(h.a - R.lo)}</button>`).join('')}
    <button class="small chip st-reel" id="st-reel" title="The best bits strung together, the Director's camera cutting between them">✨ Highlight reel (${H.length} × 8 s)</button>`;
  box.querySelectorAll('[data-h]').forEach((b) => { b.onclick = () => { const h = H[+b.dataset.h]; R.reel = null; setSel(h.a - 2, h.b + 2); R.t = R.a; R.dirty = true; drawTl(); }; });
  $('st-reel').onclick = () => chooseReel();
}
function chooseReel() {
  R.reel = (R.hl || []).slice().sort((x, y) => x.a - y.a);
  if (!R.reel.length) return;
  $('st-cam').value = 'director'; R.cam = 'director';
  R.a = R.reel[0].a; R.b = R.reel[0].b; R.t = R.a; R.dirty = true; showSel(); drawTl();
}
function moments() {
  const box = $('st-moments'), M = replay.marks.filter((x) => x >= R.lo && x <= R.hi);
  box.innerHTML = M.length ? '<span class="note">Your moments:</span> ' + M.map((x, k) => `<button class="small chip" data-m="${x}">⏺ ${fmtT(x - R.lo)}</button>`).join('') : '<span class="note">Tip: press V while riding (or ⏺ on the phone remote) to flag a moment: it shows here.</span>';
  box.querySelectorAll('[data-m]').forEach((b) => { b.onclick = () => { const x = +b.dataset.m; setSel(x - 20, x + 10); R.t = R.a; R.dirty = true; drawTl(); }; });
}

// the timeline: the height profile over ride time, legs, moments, the selection and the playhead
let tl = null;
function sizeTl() { const c = $('st-tl'); c.width = Math.max(300, c.clientWidth * devicePixelRatio); c.height = 86 * devicePixelRatio; }
const xOf = (t) => ((t - R.lo) / Math.max(1, R.hi - R.lo)) * tl.width;
const tOf = (x) => R.lo + (x / tl.width) * (R.hi - R.lo);
function drawTl() {
  if (!tl) return;
  const g = tl.getContext('2d'), W = tl.width, H = tl.height, S = replay.samples, k = devicePixelRatio;
  g.clearRect(0, 0, W, H);
  let mn = Infinity, mx = -Infinity; for (const s of S) { mn = Math.min(mn, s.h); mx = Math.max(mx, s.h); }
  const span = Math.max(30, mx - mn), y = (h) => H - 10 * k - ((h - mn) / span) * (H - 28 * k);
  g.beginPath(); g.moveTo(0, H);
  for (let i = 0; i < S.length; i += Math.max(1, Math.floor(S.length / W))) g.lineTo(xOf(S[i].t), y(S[i].h));
  g.lineTo(W, H); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fill();
  // legs (turned round / jumped)
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let i = 1; i < S.length; i++) if (S[i].leg !== S[i - 1].leg) g.fillRect(xOf(S[i].t), 0, k, H);
  // minutes
  g.fillStyle = 'rgba(255,255,255,0.5)'; g.font = `${10 * k}px system-ui`;
  const step = (R.hi - R.lo) > 3600 ? 600 : (R.hi - R.lo) > 900 ? 300 : 60;
  for (let s = 0; s <= R.hi - R.lo; s += step) { const x = xOf(R.lo + s); g.fillRect(x, H - 6 * k, k, 6 * k); g.fillText(fmtT(s), x + 2 * k, H - 2 * k); }
  // the best bits (faint), then the selection (or the reel's pieces)
  g.fillStyle = 'rgba(140,200,255,0.18)';
  for (const h of R.hl || []) g.fillRect(xOf(h.a), 0, Math.max(2 * k, xOf(h.b) - xOf(h.a)), H);
  if (R.reel?.length) {
    for (const h of R.reel) { const x0 = xOf(h.a), x1 = xOf(h.b); g.fillStyle = 'rgba(255,170,60,0.45)'; g.fillRect(x0, 0, Math.max(3 * k, x1 - x0), H); }
  } else {
    const xa = xOf(R.a), xb = xOf(R.b);
    g.fillStyle = 'rgba(255,170,60,0.30)'; g.fillRect(xa, 0, xb - xa, H);
    g.fillStyle = '#ffb347'; g.fillRect(xa - k, 0, 3 * k, H); g.fillRect(xb - 2 * k, 0, 3 * k, H);
  }
  // moments
  g.fillStyle = '#ffd400';
  for (const m of replay.marks) if (m >= R.lo) { const x = xOf(m); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 7 * k, 5 * k); g.lineTo(x, 10 * k); g.fill(); g.fillRect(x, 0, k, H); }
  // playhead
  g.fillStyle = '#fff'; g.fillRect(xOf(R.t) - k, 0, 2 * k, H);
}
function timeline(c) {
  tl = c;
  let drag = null;
  const xAt = (e) => (e.clientX - c.getBoundingClientRect().left) * devicePixelRatio;
  c.addEventListener('pointerdown', (e) => {
    if (R.mode !== 'preview') return;
    c.setPointerCapture(e.pointerId);
    const x = xAt(e), near = 9 * devicePixelRatio, xa = xOf(R.a), xb = xOf(R.b);
    drag = Math.abs(x - xa) < near ? { kind: 'a' } : Math.abs(x - xb) < near ? { kind: 'b' } : x > xa && x < xb ? { kind: 'move', off: tOf(x) - R.a, len: R.b - R.a } : { kind: 'new', t0: tOf(x) };
    if (drag.kind === 'new') { setSel(drag.t0, drag.t0 + 1); R.t = drag.t0; }
    R.playing = false; $('st-play').textContent = '▶ Preview';
    if (R.reel) { R.reel = null; showSel(); }
    move(e);
  });
  const move = (e) => {
    if (!drag) return;
    const t = Math.max(R.lo, Math.min(R.hi, tOf(xAt(e))));
    if (drag.kind === 'a') { setSel(Math.min(t, R.b - 1), R.b); R.t = R.a; }
    else if (drag.kind === 'b') { setSel(R.a, Math.max(t, R.a + 1)); R.t = R.b; }
    else if (drag.kind === 'move') { const a = Math.max(R.lo, Math.min(R.hi - drag.len, t - drag.off)); setSel(a, a + drag.len); R.t = R.a; }
    else { setSel(Math.min(drag.t0, t), Math.max(drag.t0, t)); R.t = t; }
    R.dirty = true; drawTl();
  };
  c.addEventListener('pointermove', move);
  c.addEventListener('pointerup', (e) => {
    if (drag?.kind === 'new' && R.b - R.a < 2) { const mid = drag.t0; setSel(mid - 15, mid + 15); R.t = mid; } // a click: 30 s around it
    drag = null; R.dirty = true; drawTl();
  });
  window.addEventListener('resize', () => { if (R.open) { sizeTl(); drawTl(); } });
}

// ---------- the loop while the studio is open (from main.js) ----------
export function replayLoop(now, dt, sceneryUpdate) {
  if (R.mode === 'preview') {
    if (R.playing) {
      R.t += dt * (+$('st-speed').value || 1);
      if (R.reel?.length && R.t >= R.b) { const nx = R.reel.find((h) => h.a > R.b - 0.01); if (nx) { R.a = nx.a; R.b = nx.b; R.t = nx.a; R.snap = true; } }
      if (R.t >= R.b) { R.t = R.b; R.playing = false; $('st-play').textContent = '▶ Preview'; if (R.reel?.length) { R.a = R.reel[0].a; R.b = R.reel[0].b; } }
      R.dirty = true; drawTl();
    }
    if (R.dirty) { applyPose(R.t, dt); R.dirty = false; }
  } else if (R.needPose) {
    applyPose(R.t, R.job ? R.job.step : dt);
    R.needPose = false; R.renders = 0;
  }
  sceneryUpdate();
}

// ---------- rendering ----------
const settled = () => (!state.tileset || state.tileset.tilesLoaded) && !world.building;
// tiles still on their way: the globe's queue (Lite, open worlds: its load-progress event) or the 3D tileset's requests
let globeQ = 0, globeHooked = false;
function pending() {
  if (!globeHooked && viewer?.scene?.globe) { viewer.scene.globe.tileLoadProgressEvent.addEventListener((n) => { globeQ = n; }); globeHooked = true; }
  const st = state.tileset?._statistics;
  return (st ? (st.numberOfPendingRequests || 0) + (st.numberOfTilesProcessing || 0) : 0) + (viewer?.scene?.globe?.show !== false ? globeQ : 0);
}
let saved = null;
function beginRenderMode(w, h) {
  saved = { res: viewer.resolutionScale, sse: state.tileset?.maximumScreenSpaceError, msaa: viewer.scene.msaaSamples };
  document.documentElement.style.setProperty('--render-w', w + 'px');
  document.documentElement.style.setProperty('--render-h', h + 'px');
  document.body.classList.add('rendering');
  viewer.resolutionScale = 1 / (window.devicePixelRatio || 1);
  if (state.tileset && 'maximumScreenSpaceError' in state.tileset) state.tileset.maximumScreenSpaceError = state.lite ? 2 : 4; // the finest detail (Ultra)
  try { viewer.scene.msaaSamples = 4; } catch {}
}
function endRenderMode() {
  if (!saved) return;
  document.body.classList.remove('rendering');
  viewer.resolutionScale = saved.res;
  if (state.tileset && saved.sse != null) state.tileset.maximumScreenSpaceError = saved.sse;
  try { viewer.scene.msaaSamples = saved.msaa; } catch {}
  saved = null;
}
let muxerLoaded = null;
const loadMuxer = () => (muxerLoaded ||= new Promise((ok, no) => {
  if (window.Mp4Muxer) return ok();
  const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/mp4-muxer@5.1.3/build/mp4-muxer.min.js';
  s.onload = () => ok(); s.onerror = () => { muxerLoaded = null; no(new Error('could not load the MP4 writer (no internet?)')); };
  document.head.appendChild(s);
}));
async function pickCodec(w, h, fps) {
  const bitrate = Math.round(w * h * fps * 0.11); // ~14 Mbit/s at 1080p60
  for (const [codec, mux] of [['avc1.640033', 'avc'], ['avc1.4d0033', 'avc'], ['avc1.42e033', 'avc'], ['vp09.00.41.08', 'vp9']]) {
    const cfg = { codec, width: w, height: h, bitrate, framerate: fps, latencyMode: 'quality', ...(mux === 'avc' ? { avc: { format: 'avc' } } : {}) };
    try { if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { cfg, mux }; } catch {}
  }
  return null;
}
const frames = (n) => new Promise((ok) => { let k = 0; const f = () => (++k >= n ? ok() : requestAnimationFrame(f)); requestAnimationFrame(f); });

// draws the 3D view (and the stats strip) into the output canvas at exactly w x h
function compose(out, s) {
  const g = out.getContext('2d'), W = out.width, H = out.height;
  g.drawImage(viewer.canvas, 0, 0, W, H);
  if (!$('st-stats').checked || !s) return;
  const u = U(), k = H / 1080;
  g.fillStyle = 'rgba(10,14,22,0.55)'; g.fillRect(0, H - 92 * k, W, 92 * k);
  g.fillStyle = '#fff'; g.font = `600 ${30 * k}px system-ui, sans-serif`; g.textBaseline = 'middle';
  const items = [route?.name ? `🚲 ${route.name}`.slice(0, 60) : '', `${(s.v * u.speed).toFixed(1)} ${u.speedUnit}`, s.p ? `${Math.round(s.p)} W` : '', s.hr ? `♥ ${Math.round(s.hr)}` : '', `${s.g >= 0 ? '' : '−'}${Math.abs(s.g).toFixed(1)}%`].filter(Boolean);
  let x = 36 * k;
  for (const t of items) { g.fillText(t, x, H - 46 * k); x += g.measureText(t).width + 56 * k; }
  g.font = `700 ${22 * k}px system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fillText('RideWorld', W - 150 * k, H - 46 * k);
}

async function render() {
  if (R.mode !== 'preview') return;
  if (!window.VideoEncoder || !window.VideoFrame) throw new Error('this browser can\'t make videos (needs Chrome or Edge)');
  await loadMuxer();
  const fps = +$('st-fps').value || 60, speed = +$('st-speed').value || 1, W = 1920, H = 1080;
  const codec = await pickCodec(W, H, fps);
  if (!codec) throw new Error('no video encoder available in this browser');
  R.playing = false; $('st-note').textContent = '';
  // one part, or the highlight reel's pieces one after another (a cut between them)
  const spans = R.reel?.length ? R.reel.map((x) => [x.a, x.b]) : [[R.a, R.b]];
  R.mode = 'render';
  beginRenderMode(W, H);
  await frames(3);
  const target = new Mp4Muxer.ArrayBufferTarget();
  const muxer = new Mp4Muxer.Muxer({ target, video: { codec: codec.mux, width: W, height: H, frameRate: fps }, fastStart: 'in-memory' });
  let encErr = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => { encErr = e; } });
  enc.configure(codec.cfg);
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const step = speed / fps, N = spans.reduce((n, [a, b]) => n + Math.max(1, Math.round(((b - a) / speed) * fps)), 0);
  const job = R.job = { n: 0, N, step, cancel: false, t0: performance.now(), first: true };
  $('st-prog').classList.remove('hidden'); $('st-out').innerHTML = '';
  // each frame: pose it (main loop), then in postRender keep it once its scenery has loaded: nothing (or only a couple of
  // distant tiles) still coming for two renders running. A piece's first frame may wait up to 10 s (the whole place
  // loading); the rest are a step on from the last, so what's near is already there: at most 1.2 s for far detail
  let pend = null;
  const onRender = () => {
    if (!pend || R.needPose) return;
    if (job.cancel || encErr) { const d = pend; pend = null; d(false); return; }
    R.renders = (R.renders || 0) + 1;
    if (!R.poseAt) R.poseAt = performance.now();
    R.calm = (settled() || pending() <= 2) && !world.building && R.renders >= 2 ? (R.calm || 0) + 1 : 0;
    if (R.calm < 2 && performance.now() - R.poseAt < (job.first ? 10000 : 1200)) return;
    if (enc.encodeQueueSize > 6) return;
    compose(out, sampleAt(R.t));
    const vf = new VideoFrame(out, { timestamp: Math.round((job.n * 1e6) / fps), duration: Math.round(1e6 / fps) });
    enc.encode(vf, { keyFrame: job.n % (fps * 2) === 0 || job.first }); vf.close();
    job.n++; job.first = false; R.calm = 0; R.poseAt = 0;
    const el2 = (performance.now() - job.t0) / 1000, left = (el2 / job.n) * (N - job.n);
    $('st-bar').style.width = `${(100 * job.n) / N}%`;
    $('st-progt').textContent = `Frame ${job.n} of ${N}${spans.length > 1 ? ` (piece ${job.piece + 1} of ${spans.length})` : ''} · about ${left > 90 ? Math.round(left / 60) + ' min' : Math.round(left) + ' s'} left`;
    const d = pend; pend = null; d(true);
  };
  const capture = (t) => new Promise((done) => { R.t = t; R.needPose = true; R.renders = 0; R.calm = 0; R.poseAt = 0; pend = done; });
  viewer.scene.postRender.addEventListener(onRender);
  try {
    for (let k = 0; k < spans.length && !job.cancel && !encErr; k++) {
      const [a, b] = spans[k], n = Math.max(1, Math.round(((b - a) / speed) * fps));
      job.piece = k; job.first = true; R.spanStart = a; R.spanNo = k;
      // a live view needs a few seconds to settle into its framing: run it in from 3 s before, not kept
      if (R.cam !== 'ridden') {
        R.snap = true; R.shotK = null;
        for (let t = Math.max(R.lo, a - 3); t < a; t += step * 2) { R.t = t; R.needPose = true; await frames(1); }
      }
      for (let i = 0; i < n && !job.cancel && !encErr; i++) if (!(await capture(a + i * step))) break;
    }
  } finally { viewer.scene.postRender.removeEventListener(onRender); R.spanStart = null; R.spanNo = 0; }
  const cancelled = job.cancel;
  R.job = null;
  endRenderMode();
  $('st-prog').classList.add('hidden');
  R.mode = 'preview'; R.dirty = true;
  if (encErr) throw new Error('the encoder stopped: ' + (encErr.message || encErr));
  if (cancelled) { try { enc.close(); } catch {} $('st-note').textContent = 'Cancelled.'; return; }
  await enc.flush(); enc.close(); muxer.finalize();
  const blob = new Blob([target.buffer], { type: 'video/mp4' }), url = URL.createObjectURL(blob);
  const name = `RideWorld ${R.reel?.length ? 'highlights ' : ''}${(route?.name || 'ride').replace(/[^\w\- ']+/g, '').trim().slice(0, 40)} ${new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')}.mp4`;
  const card = el(`<div class="st-clip"><video src="${url}" controls playsinline loop></video><div><a class="button primary small" href="${url}" download="${name}">⬇ Save MP4</a> <span class="note">${(blob.size / 1e6).toFixed(0)} MB · ${fps} fps · 1920 × 1080 · <span class="st-up">saving to My rides…</span></span></div></div>`);
  $('st-out').prepend(card);
  upload(blob).then((ok) => { card.querySelector('.st-up').textContent = ok ? 'also kept in My rides → Ride clips' : 'not kept on the server: save it now'; });
}
async function upload(blob) {
  try {
    const { id } = await api('api/clips', { method: 'POST', body: JSON.stringify({ route: route?.name, mp4: true }) });
    const PART = 2 * 1024 * 1024;
    for (let o = 0; o < blob.size; o += PART) {
      const buf = new Uint8Array(await blob.slice(o, o + PART).arrayBuffer());
      let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      await api(`api/clips/${id}/part`, { method: 'POST', body: JSON.stringify({ data: btoa(bin), last: o + PART >= blob.size }) });
    }
    return true;
  } catch (e) { console.warn('clip upload', e); return false; }
}

// one finished frame at the playhead, 2560 x 1440
async function photo() {
  if (R.mode !== 'preview') return;
  R.playing = false; R.mode = 'photo';
  beginRenderMode(2560, 1440);
  await frames(3);
  R.needPose = true;
  const c = await new Promise((done) => {
    let calm = 0, renders = 0; const t0 = performance.now();
    const onRender = () => {
      if (R.needPose) return;
      renders++;
      calm = (settled() || pending() <= 1) && !world.building && renders >= 2 ? calm + 1 : 0;
      if (calm < 3 && performance.now() - t0 < 12000) return;
      const out = document.createElement('canvas'); out.width = 2560; out.height = 1440;
      compose(out, sampleAt(R.t));
      viewer.scene.postRender.removeEventListener(onRender); done(out);
    };
    viewer.scene.postRender.addEventListener(onRender);
  });
  endRenderMode(); R.mode = 'preview'; R.dirty = true;
  const blob = await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.92)), url = URL.createObjectURL(blob);
  const name = `RideWorld photo ${new Date().toISOString().slice(0, 16).replace('T', ' ').replace(':', '.')}.jpg`;
  $('st-out').prepend(el(`<div class="st-clip"><img src="${url}" alt=""><div><a class="button primary small" href="${url}" download="${name}">⬇ Save photo</a> <span class="note">2560 × 1440 · kept with this ride's photos</span></div></div>`));
  addPhoto(blob);
}
