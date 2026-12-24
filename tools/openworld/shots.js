// Fixed pictures of an open world, for before / after (2026-12-22): the rider is put at each spot (so the world builds
// round it) and the camera held there. spots.json: [{ name, lat, lon, hd (looking, deg), back, up (over the road), p }]
//   RW_PASS=.. node shots.js <port> <world> <spots.json> <out dir> [name filter]   (env: SW=1 software drawing; BLOCK=1 hold)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const fs = require('fs');
const [PORT, WORLD, SPOTS, OUT, ONLY] = process.argv.slice(2), W = +(process.env.VW || 1280), H = +(process.env.VH || 720);
const spots = JSON.parse(fs.readFileSync(SPOTS, 'utf8')).filter((s) => !ONLY || new RegExp(ONLY).test(s.name));
fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const b = await chromium.launch({ args: [...(process.env.SW ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : ['--use-angle=gl-egl', '--disable-gpu-sandbox', '--ignore-gpu-blocklist']), '--no-sandbox', '--ignore-certificate-errors'] });
  const base = `https://localhost:${PORT}/`, p = await (await b.newContext({ ignoreHTTPSErrors: true, ...(process.env.UA ? { userAgent: process.env.UA } : {}), viewport: { width: W, height: H }, extraHTTPHeaders: { Referer: 'https://localhost:8443/' } })).newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /world (chunk|square)/.test(m.text())) errs.push(m.text().slice(0, +(process.env.ERRLEN || 160))); });
  await p.addInitScript((w) => { for (const [k, v] of Object.entries({ suggested: w, 'suggested.open': w, mode: 'open', routeTab: 'suggest', dropin: '0', startcam: 'default', rcTip: 'off', autoShots: '0', detail: 'ultra' })) localStorage.setItem('rw.' + k, v); }, WORLD);
  // PERF=1: geometry held on the graphics card, draws and triangles a frame, milliseconds a frame (drawn to the end: readPixels)
  if (process.env.PERF) await p.addInitScript(() => { const G = WebGL2RenderingContext.prototype, sz = new WeakMap(), q = (window.__gl = { buf: 0, tex: 0, draws: 0, tris: 0 }), bd = G.bufferData, db = G.deleteBuffer, bb = G.bindBuffer, cur = {}; let vaoB = {}; void vaoB; G.bindBuffer = function (t, b) { cur[t] = b; return bb.call(this, t, b); }; G.bufferData = function (t, d, ...r) { const n = typeof d === 'number' ? d : d.byteLength, b = cur[t]; if (b) { q.buf += n - (sz.get(b) || 0); sz.set(b, n); } return bd.call(this, t, d, ...r); }; G.deleteBuffer = function (b) { if (b) { q.buf -= sz.get(b) || 0; sz.delete(b); } return db.call(this, b); }; for (const f of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = G[f]; G[f] = function (...a) { q.draws++; q.tris += (/Arrays/.test(f) ? a[2] : a[1]) / 3; return o.apply(this, a); }; } });
  await p.goto(base + 'login.html?next=%2F%3Fdebug#login'); await p.click('#tab-login').catch(() => {});
  await p.fill('#username', 'look-check'); await p.fill('#password', process.env.RW_PASS); await p.click('#login button[type=submit]');
  await p.waitForURL((u) => !String(u).includes('login')); await p.waitForSelector('#btn-go-sim:not([disabled])', { timeout: 60000 }); await p.waitForTimeout(2500);
  await p.click('#btn-go-sim'); await p.waitForSelector('#hud:not(.hidden)', { timeout: 240000 });
  await p.addStyleTag({ content: 'body > *:not(#globe){visibility:hidden!important} .cesium-viewer-bottom{display:none!important}' });
  for (const s of spots) {
    await p.evaluate(async (s) => { const ow = await import('/js/app/openworld.js'); ow.jumpTo(s.lat, s.lon, s.edge ?? null); const st = window.__rw.state; st.camHold = !s.view; st.film = true; if (s.view) { const { CAMS, placeCamera } = await import('/js/app/camera.js'); st.cam = CAMS.findIndex((c) => c.name === s.view); st.introYaw = 0; st.dist = s.on || 25; placeCamera(0, true); } }, s);
    const place = () => p.evaluate((s) => { if (s.view) return [0, window.__rw.state.tileset?.tilesLoaded]; const C = window.Cesium, r = window.__rw, v = r.viewer, hd = (s.hd * Math.PI) / 180, k = 111320 * Math.cos((s.lat * Math.PI) / 180);
      const la = s.lat - (Math.cos(hd) * (s.back || 0)) / 110540, lo = s.lon - (Math.sin(hd) * (s.back || 0)) / k;
      v.camera.setView({ destination: C.Cartesian3.fromDegrees(lo, la, r.groundHeight(r.state.dist) + (s.up || 3)), orientation: { heading: hd, pitch: ((s.p || -8) * Math.PI) / 180, roll: 0 } }); return [r.groundHeight(r.state.dist), r.state.tileset?.tilesLoaded]; }, s);
    let calm = 0; const t0 = Date.now(); while (calm < 5 && Date.now() - t0 < 45000) { await p.waitForTimeout(900); const [, ok] = await place(); const bld = await p.evaluate(async () => (await import('/js/app/world.js')).world.building); calm = ok && !bld ? calm + 1 : 0; }
    const err = await p.evaluate(() => document.querySelector('.cesium-widget-errorPanel')?.innerText?.slice(0, 700)); if (err) { console.log('RENDER ERROR', err); break; }
    if (process.env.PERF) console.log('PERF', s.name, JSON.stringify(await p.evaluate(async () => { const v = window.__rw.viewer, sc = v.scene, gl = sc.context._gl, px = new Uint8Array(4), q = window.__gl; v.useDefaultRenderLoop = false; const one = () => { sc.render(v.clock.currentTime); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }; for (let i = 0; i < 5; i++) one(); q.draws = q.tris = 0; const t = performance.now(); for (let i = 0; i < 25; i++) one(); const ms = (performance.now() - t) / 25; const o = { ms: +ms.toFixed(1), draws: Math.round(q.draws / 25), ktris: Math.round(q.tris / 25000), bufMB: Math.round(q.buf / 1e6), heapMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6), res: v.resolutionScale, chunks: (await import('/js/app/world.js')).world.chunks.size }; v.useDefaultRenderLoop = true; return o; })));
    await p.screenshot({ path: `${OUT}/${s.name}.jpg`, type: 'jpeg', quality: 82 }); console.log(s.name, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  const we = await p.evaluate(async () => { const w = (await import('/js/app/world.js')).world; return [w.cityErr, w.chunks.size, [...w.chunks.values()].flatMap((c) => c.prims || []).filter((q) => q._error || q._state === 7).map((q) => String(q._error)).slice(0, 3)]; }).catch(() => null); if (we && (we[0] || we[2].length)) console.log('WORLD', JSON.stringify(we));
  if (errs.length) console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 8))); await b.close();
})().catch((e) => { console.log('FAILED', e.message.split('\n')[0]); process.exit(1); });
