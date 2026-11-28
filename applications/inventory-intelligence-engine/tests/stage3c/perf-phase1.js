// Stage 3C Phase 1 G and C, Phase 2: import, analysis, profiling and shadow-recommendation time at 5,000 finished goods x 36 months. SYNTHETIC DATA ONLY.
// Not part of a test tier (timings depend on the machine). Usage: node tests/stage3c/perf-phase1.js [--chrome] [--products=N]
// [--throttle=K] (Chrome CPU slowed K times: 4 approximates a mid-range Android phone, as Lighthouse's mobile setting; an
// emulation, not a physical device)
// The 5,000 x 36 workbook is written to the system temporary folder, never to the repository (about 12 MB). Products are the
// held-out library series (variants full and miss10) cycled; master data from Northstar (see make-library-workbook.js).
// Reports: workbook build, file read and parse, analysis, profiles (median of 7 fresh calculations), device; with --chrome,
// desktop Chrome import-to-ready through the page (file read + parse + analyse + first render) and profiles in the page.
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), crypto = require('crypto'), XLSX = require('xlsx');
const L = require('./demand-library.js'), W = require('./make-library-workbook.js'), APP = path.join(__dirname, '..', '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const ms = () => Number(process.hrtime.bigint()) / 1e6, med = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
(async () => {
  const N = +((process.argv.find(a => a.startsWith('--products=')) || '').split('=')[1] || 5000), THR = +((process.argv.find(a => a.startsWith('--throttle=')) || '').split('=')[1] || 1), lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && (s.variant === 'full' || s.variant === 'miss10'));
  const list = Array.from({ length: N }, (_, k) => Object.assign({}, lib[k % lib.length], { sku: 'P' + String(k + 1).padStart(5, '0') }));
  let t = ms(); const wb = W.workbook(list, { title: '5,000 x 36 performance' }), file = path.join(os.tmpdir(), `scie-stage3c-${N}x36.xlsx`);
  XLSX.writeFile(wb, file, { compression: true }); const build = ms() - t, size = fs.statSync(file).size;
  const out = { device: { cpu: (os.cpus()[0] || {}).model, cores: os.cpus().length, memoryGB: +(os.totalmem() / 2 ** 30).toFixed(1), platform: os.platform() + ' ' + os.release(), node: process.version },
    workbook: { file, products: N, months: 36, demandRows: XLSX.utils.sheet_to_json(wb.Sheets['Demand History']).length, sizeMB: +(size / 2 ** 20).toFixed(2), sha256: crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 16), buildMs: Math.round(build) } };
  /* Node: read + parse, analyse, profiles */
  const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, localStorage: undefined, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
  delete ctx.localStorage;
  vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__P=CGProfile;this.__S=CGShadow;this.__fc=()=>fcAll();', ctx);
  const rd = [], an = [], pr = []; let R;
  for (let i = 0; i < 3; i++) { t = ms(); const w = XLSX.read(fs.readFileSync(file), { cellDates: true }); rd.push(ms() - t); t = ms(); R = ctx.__go(w); an.push(ms() - t); }
  for (let i = 0; i < 7; i++) { t = ms(); ctx.__P.forResult(R, null, 'run' + i); pr.push(ms() - t); }
  const sw = []; const FC = ctx.__fc(); for (let i = 0; i < 5; i++) { const pf = ctx.__P.forResult(R, null, 'sw' + i); t = ms(); ctx.__S.forResult(R, FC, pf, { service: 0.95 }); sw.push(ms() - t); }
  out.node = { shadowMs: sw.map(Math.round), shadowMedianMs: Math.round(med(sw)), readParseMs: rd.map(Math.round), analyseMs: an.map(Math.round), profilesMs: pr.map(Math.round), profilesMedianMs: Math.round(med(pr)), importMedianMs: Math.round(med(rd) + med(an)) };
  if (process.argv.includes('--chrome')) {
    const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--js-flags=--max-old-space-size=4096', '--disable-dev-shm-usage'] });
    const runs = [];
    for (let i = 0; i < 3; i++) {
      const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), errs = []; p.on('pageerror', e => errs.push(String(e).slice(0, 120)));
      await p.goto('file://' + APP + '/index.html'); if (THR > 1) { const c = await p.context().newCDPSession(p); await c.send('Emulation.setCPUThrottlingRate', { rate: THR }); } const a = Date.now(); await p.setInputFiles('#f', file);
      await p.waitForFunction(() => /Analysed|Error|could not/i.test(document.querySelector('#st').textContent), null, { timeout: 600000 });
      const imp = Date.now() - a, an = await p.evaluate(() => { const t = []; for (let i = 0; i < 3; i++) { const a = performance.now(); R = analyse(); t.push(performance.now() - a); } const s = performance.now(); CGEngine.shadow(); return { analyse: t.map(Math.round), shadowWithProfiles: Math.round(performance.now() - s) }; }), prof = await p.evaluate(() => { const r = CGEngine.currentResult(), t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); CGProfile.forResult(r, null, 'c' + i); t.push(performance.now() - a); } return t; });
      runs.push({ importToReadyMs: imp, analyseMs: an.analyse, shadowWithProfilesMs: an.shadowWithProfiles, profilesMs: prof.map(Math.round), status: await p.$eval('#st', e => e.textContent.slice(0, 80)), errors: errs }); await p.close();
    }
    out.chrome = { cpuThrottle: THR, version: b.version(), runs, importMedianMs: med(runs.map(r => r.importToReadyMs)), profilesMedianMs: Math.round(med(runs.flatMap(r => r.profilesMs))) };
    await b.close();
  }
  out.limitations = 'Measured in a cloud sandbox (shared virtual CPUs), not on the owner\'s Windows laptop or Android phone. Node and desktop (headless) Chrome only. Timings vary between runs; medians are reported.';
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
