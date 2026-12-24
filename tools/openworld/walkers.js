// Close-ups of the walking people through a stride (2026-12-22):
//   RW_PASS=.. GPU=1 VW=640 VH=480 node tools/openworld/walkers.js 8444 london-central "<lat,lon>" [unused]   (OUT=dir)
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'), fs = require('fs');
const [PORT, WORLD, AT, MINS = '10'] = process.argv.slice(2), spots = AT.split(';').map((q) => q.split(',').map(Number)), [LAT, LON] = spots[0]; void fs;
(async () => {
  const b = await chromium.launch({ args: [...(process.env.GPU ? ['--use-angle=gl-egl', '--disable-gpu-sandbox', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']), '--no-sandbox', '--ignore-certificate-errors'] }), errs = [];
  const p = await (await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: +(process.env.VW || 160), height: +(process.env.VH || 90) }, extraHTTPHeaders: { Referer: 'https://localhost:8443/' } })).newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' || /traffic|world square/.test(m.text())) errs.push(m.text().slice(0, 500)); });
  await p.addInitScript((w) => { for (const [k, v] of Object.entries({ suggested: w[0], 'suggested.open': w[0], mode: 'open', routeTab: 'suggest', dropin: '0', startcam: 'default', rcTip: 'off', autoShots: '0', detail: 'ultra', traffic: w[1] })) localStorage.setItem('rw.' + k, v); }, [WORLD, process.env.TRAFFIC || '1']);
  await p.goto(`https://localhost:${PORT}/login.html?next=%2F%3Fdebug#login`); await p.click('#tab-login').catch(() => {}); await p.fill('#username', 'look-check'); await p.fill('#password', process.env.RW_PASS); await p.click('#login button[type=submit]');
  await p.waitForURL((u) => !String(u).includes('login')); await p.waitForSelector('#btn-go-sim:not([disabled])', { timeout: 60000 }); await p.waitForTimeout(2500); await p.click('#btn-go-sim'); await p.waitForSelector('#hud:not(.hidden)', { timeout: 240000 });
  await p.addStyleTag({ content: 'body > *:not(#globe){visibility:hidden!important} .cesium-viewer-bottom{display:none!important}' });
  const OUT = process.env.OUT; fs.mkdirSync(OUT, { recursive: true }); const [la, lo] = spots[0];
  await p.evaluate(async ([la, lo]) => { const ow = await import('/js/app/openworld.js'); ow.jumpTo(la, lo, null); }, [la, lo]); await p.waitForTimeout(4000);
  let calm = 0; for (const t0 = Date.now(); calm < 4 && Date.now() - t0 < 90000;) { await p.waitForTimeout(1500); calm = await p.evaluate(async () => { const st = window.__rw.state; st.film = true; st.introYaw = 0; return !(await import('/js/app/world.js')).world.building && st.tileset?.tilesLoaded !== false; }) ? calm + 1 : 0; }
  const views = [[-90, 6, 4.2], [-90, 6, 4.2], [-90, 6, 4.2], [-90, 6, 4.2], [0, 8, 4.2], [180, 10, 5], [-130, 12, 14]];
  for (let n = 0; n < views.length; n++) { const got = await p.evaluate(async ([n, [yaw, pit, r]]) => {
      const { updateWalkers, walkers: S } = await import('/js/app/citywalk.js'), w = (await import('/js/app/world.js')).world, v = window.__rw.viewer, st = window.__rw.state, C = window.Cesium; st.camHold = true; st.riding = false; v.useDefaultRenderLoop = false;
      const real = performance.now.bind(performance); window.__t ??= real(); performance.now = () => window.__t; const step = (ms) => { window.__t += ms; updateWalkers(w.data, w.idx, w.terrainOff); };
      if (!window.__c) { for (let k = 0; k < 400; k++) step(100); const q = (await import('/js/app/core.js')).route.at(st.dist), [x, y] = w.idx.xy(q.lat, q.lon); window.__c = S.all.filter((c) => c.on && !c.turning && c.s > c.line.a + 8 && c.s < c.line.b - 8).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0]; }
      const c = window.__c; if (!c) { performance.now = real; return 'nobody ' + S.all.filter((q) => q.on).length; } for (let k = 0; k < 5; k++) step(50);
      const [la, lo] = w.idx.ll(c.x, c.y), T = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(lo, la, c.z + 0.95)); v.camera.lookAtTransform(T, new C.HeadingPitchRange(Math.PI / 2 - c.h + (yaw * Math.PI) / 180, (-pit * Math.PI) / 180, r)); v.camera.lookAtTransform(C.Matrix4.IDENTITY);
      v.scene.render(v.clock.currentTime); v.scene.render(v.clock.currentTime); performance.now = real; return { walkT: +S.look.uniforms.walkT.toFixed(2), at: [la.toFixed(6), lo.toFixed(6)], ground: +(c.z - c.g).toFixed(3) }; }, [n, views[n]]);
    await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 }); console.log(n, JSON.stringify(got)); }
  console.log('errors', JSON.stringify([...new Set(errs)].slice(0, 5)).slice(0, 1200)); await b.close();
})().catch((e) => { console.log('FAILED', e.message.slice(0, 300)); process.exit(1); });
