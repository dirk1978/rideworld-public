// Rides an open world's pre-plotted rides from end to end and flags what looks wrong (2026-12-24): the rider is moved along in
// steps (the ride itself, planned as in the game), and at each step, once the scenery is in, it checks
//   poke / drop   the drawn ground over or under the road surface (> TOL m, 2 m either side of the middle)
//   bump          the road's own height off the straight line 12 m either side by > 0.45 m
//   steep         > 20% over 10 m
//   block         something solid across the road within 45 m ahead at the rider's head height
//   under         the camera below the ground
//   black         holes: more than 1.5% of the picture pure black
// and takes a picture every PICS metres and at every fault. One line of JSON a step in <out>/<ride>.jsonl.
//   RW_PASS=.. node rideaudit.js <base url> <world> <out dir> [ride id regex]
//   env: STEP=60 (m), PICS=300 (m), FROM / TO (km), VW / VH, MAXS (seconds, then stop and say where), ANGLE (gl-egl; Windows: d3d11)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'), fs = require('fs');
const [BASE, WORLD, OUT, ONLY = '.'] = process.argv.slice(2), N = (k, d) => +(process.env[k] || d);
const STEP = N('STEP', 60), PICS = N('PICS', 300), FROM = N('FROM', 0) * 1000, TO = N('TO', 1e6) * 1000, MAXS = N('MAXS', 1e9), T0 = Date.now();
const WIN = process.platform === 'win32';
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ headless: process.env.HEADED !== '1', args: [`--use-angle=${process.env.ANGLE || (WIN ? 'd3d11' : 'gl-egl')}`, '--ignore-gpu-blocklist', '--ignore-certificate-errors', ...(WIN ? [] : ['--disable-gpu-sandbox', '--no-sandbox'])] }), errs = new Set();
  const p = await (await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: N('VW', 960), height: N('VH', 540) } })).newPage();
  p.on('pageerror', (e) => errs.add(e.message.slice(0, 200))); p.on('console', (m) => { if (m.type() === 'error') errs.add(m.text().slice(0, 200)); });
  await p.addInitScript((w) => { for (const [k, v] of Object.entries({ suggested: w, 'suggested.open': w, mode: 'open', routeTab: 'suggest', dropin: '0', startcam: 'default', rcTip: 'off', autoShots: '0', detail: 'ultra', traffic: '0' })) localStorage.setItem('rw.' + k, v); }, WORLD);
  await p.goto(BASE + '/login.html?next=%2F%3Fdebug#login'); await p.click('#tab-login').catch(() => {}); await p.fill('#username', 'look-check'); await p.fill('#password', process.env.RW_PASS); await p.click('#login button[type=submit]');
  await p.waitForURL((u) => !String(u).includes('login')); await p.waitForSelector('#btn-go-sim:not([disabled])', { timeout: 60000 }); await p.waitForTimeout(2000); await p.click('#btn-go-sim'); await p.waitForSelector('#hud:not(.hidden)', { timeout: 240000 });
  await p.addStyleTag({ content: 'body > *:not(#globe){visibility:hidden!important} .cesium-viewer-bottom{display:none!important}' });
  console.log('graphics', await p.evaluate(() => window.__rw.state.gpu?.name + ' / ' + window.__rw.state.gpu?.tier + ' / ' + window.__rw.state.gpu?.renderer), 'loaded in', ((Date.now() - T0) / 1000).toFixed(0) + ' s');
  const rides = await p.evaluate(async () => (await import('/js/app/setup.js')).currentInfo().rides.map((r) => ({ id: r.id, name: r.name, km: r.km })));
  for (const r of rides.filter((x) => new RegExp(ONLY).test(x.id))) {
    const log = fs.createWriteStream(`${OUT}/${r.id}.jsonl`, { flags: FROM ? 'a' : 'w' }); let faults = 0, steps = 0, skipped = 0, lastPic = -1e9, d = FROM; const t1 = Date.now(), end = Math.min(TO, r.km * 1000 - 10);
    await p.evaluate(async ([id, from]) => { const O = await import('/js/app/openworld.js'), S = await import('/js/app/setup.js'), q = S.currentInfo().rides.find((x) => x.id === id), st = window.__rw.state; O.startOpenWorld({ name: q.name, lat: q.via[0].lat, lon: q.via[0].lon, ride: q }); st.film = true; st.introYaw = 0; st.dist = 5; void from; }, [r.id, FROM]);
    // (the plan grows as the rider nears its end: a long skip goes in hops)
    for (; d < end; d += STEP) {
      if ((Date.now() - T0) / 1000 > MAXS) { console.log('STOPPED', r.id, 'at km', (d / 1000).toFixed(2)); break; }
      const s = await p.evaluate(async (d) => {
        const C = window.Cesium, R = window.__rw, st = R.state, W = (await import('/js/app/world.js')).world, { ownObjects } = await import('/js/app/survey.js'), sleep = (ms) => new Promise((k) => setTimeout(k, ms)), g = R.viewer.scene.globe;
        for (let k = 0; k < 40 && R.route.length < d + 80; k++) { st.dist = Math.max(st.dist, R.route.length - 300); await sleep(300); }
        if (R.route.length < d + 20) return { end: R.route.length };
        // (a stretch another ride has already been checked along, the same way round, is passed over)
        const qv = R.route.at(d), cell = [Math.round(qv.lat * 3000), Math.round(qv.lon * 1850), Math.round(R.route.tangent(d) / 0.8)].join(), seen = (window.__seen ||= new Set()); if (seen.has(cell)) { st.dist = d; return { skip: true }; } seen.add(cell);
        st.dist = d; st.introYaw = 0; let calm = 0, t = performance.now();
        while (calm < 3 && performance.now() - t < 12000) { await sleep(70); calm = g.tilesLoaded && !W.building ? calm + 1 : 0; }
        const out = { d, late: calm < 3 || undefined, f: [] }, H = (x) => R.groundHeight(x), K = Math.PI / 180;
        const at = (x, side) => { const q = R.route.at(x), h = R.route.tangent(x), k = 111320 * Math.cos(q.lat * K); return C.Cartographic.fromDegrees(q.lon + (Math.cos(h) * side) / k, q.lat - (Math.sin(h) * side) / 110540); };
        // (over a bridge the ground below is meant to be far down, and a humpback is a hump)
        const { ow } = await import('/js/app/openworld.js'), onBr = (x) => { const raw = x / (R.route.fileScale || 1) + ow.base; for (let k = 0; k < ow.path.length; k++) if (raw < (ow.cum[k + 1] ?? 1e12) + 14 && raw > ow.cum[k] - 14 && (ow.g.edges[ow.path[k].i]?.bridge || ow.g.edges[ow.path[k].i]?.tunnel)) return true; return false; };
        const q0 = R.route.at(d); out.br = onBr(d) || undefined; out.at = [+q0.lat.toFixed(6), +q0.lon.toFixed(6)]; let hi = [0], lo = [0], bump = [0], steep = [0];
        for (let x = d; x < d + 60 && x < R.route.length - 15; x += 3) {
          const h = H(x), br = onBr(x); if (x > 14 && !br) { const v = h - (H(x - 12) + H(x + 12)) / 2; if (Math.abs(v) > Math.abs(bump[0])) bump = [v, x]; const s2 = ((H(x + 5) - H(x - 5)) / 10) * 100; if (Math.abs(s2) > Math.abs(steep[0])) steep = [s2, x]; }
          if (x > d + 45 || br) continue;
          for (const o of [-2, 0, 2]) { const gh = g.getHeight(at(x, o)); if (gh === undefined) continue; const v = gh - h; if (v > hi[0]) hi = [v, x, o]; if (v < lo[0]) lo = [v, x, o]; }
        }
        const rd = (a) => a.map((v) => +v.toFixed(2)), add = (k, a) => out.f.push([k, ...rd(a)]);
        if (hi[0] > 0.2) add('poke', hi); if (lo[0] < -0.5) add('drop', lo); if (Math.abs(bump[0]) > 0.45) add('bump', bump); if (Math.abs(steep[0]) > 20) add('steep', steep);
        const c = R.viewer.camera.positionCartographic, cg = g.getHeight(c); if (cg !== undefined && c.height < cg + 0.3) add('under', [c.height - cg]);
        try { const a = at(d + 3, 0), e = at(Math.min(d + 48, R.route.length - 5), 0), A = C.Cartesian3.fromRadians(a.longitude, a.latitude, H(d + 3) + 1.5), B = C.Cartesian3.fromRadians(e.longitude, e.latitude, H(Math.min(d + 48, R.route.length - 5)) + 1.5), dir = C.Cartesian3.normalize(C.Cartesian3.subtract(B, A, new C.Cartesian3()), new C.Cartesian3());
          const bend = Math.abs(C.Math.negativePiToPi(R.route.tangent(d + 3) - R.route.tangent(Math.min(d + 48, R.route.length - 5)))); if (bend < 0.06) { const hit = R.viewer.scene.pickFromRay(new C.Ray(A, dir), ownObjects()); if (hit?.position && hit.object) { const far = C.Cartesian3.distance(A, hit.position); if (far < 45) out.f.push(['block', +far.toFixed(1), String(hit.object.id?.name || hit.object.id || hit.object.primitive?.constructor?.name || '?').slice(0, 40)]); } } } catch (e) { out.ray = e.message.slice(0, 80); }
        await new Promise((ok) => { const off = R.viewer.scene.postRender.addEventListener(() => { off(); const cv = (window.__cv ||= Object.assign(document.createElement('canvas'), { width: 160, height: 90 })), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(R.viewer.canvas, 0, 0, 160, 90); const px = x.getImageData(0, 0, 160, 90).data; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 6 && px[i + 1] < 6 && px[i + 2] < 6) n++; const s3 = (n / 14400) * 100; if (s3 > 1.5) add('black', [s3]); ok(); }); });
        out.g = +(((H(d + 10) - H(Math.max(0, d - 10))) / 20) * 100).toFixed(1); return out;
      }, d);
      if (s.end) { console.log('PLAN ENDS', r.id, (s.end / 1000).toFixed(2), 'of', r.km); break; }
      if (s.skip) { skipped++; continue; }
      steps++; if (s.f.length) faults++;
      if (s.f.length || d - lastPic >= PICS) { s.pic = `${r.id}-${String(Math.round(d)).padStart(6, '0')}.jpg`; await p.screenshot({ path: `${OUT}/${s.pic}`, type: 'jpeg', quality: 78 }); if (!s.f.length) lastPic = d; }
      log.write(JSON.stringify(s) + '\n');
      if (await p.evaluate(() => !!document.querySelector('.cesium-widget-errorPanel'))) { console.log('DRAWING STOPPED', r.id, d); break; }
    }
    log.end(); console.log(r.id, `${steps} steps, ${faults} with faults, ${skipped} already seen,`, ((Date.now() - t1) / 1000).toFixed(0) + ' s');
  }
  if (errs.size) console.log('errors', JSON.stringify([...errs].slice(0, 6))); await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
