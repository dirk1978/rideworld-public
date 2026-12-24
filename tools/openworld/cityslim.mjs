// Last step for a city world (2026-12-22): what only the tools need goes out of the file every rider downloads. The laser's
// own tree list is kept beside it (<id>.keep.json; build.mjs --keep-trees reads that), the untouched outlines are dropped
// (a rebuild starts from the map again; massing.mjs and citytrees.mjs refuse a slimmed file).   node cityslim.mjs <world file>
import fs from 'fs'; import path from 'path';
const file = process.argv[2], W = JSON.parse(fs.readFileSync(file, 'utf8')); if (!W.build?.massing || W.build.slim) { console.log('cityslim: nothing to do'); process.exit(0); }
const save = (f, d) => { fs.writeFileSync(f + '.tmp', JSON.stringify(d), { mode: 0o600 }); fs.renameSync(f + '.tmp', f); }, before = fs.statSync(file).size;
if (W.lidarTreesRaw) save(path.join(path.dirname(file), path.basename(file, '.json').replace(/-next$/, '') + '.keep.json'), { trees: W.lidarTreesRaw });
delete W.lidarTreesRaw; for (const b of W.buildings) { delete b.src; if (b.roof == null) delete b.roof; if (b.h == null) delete b.h; if (b.up === false) delete b.up; }
W.build.slim = true; save(file, W); console.log(`cityslim: ${(before / 1e6).toFixed(1)} -> ${(fs.statSync(file).size / 1e6).toFixed(1)} MB`);
