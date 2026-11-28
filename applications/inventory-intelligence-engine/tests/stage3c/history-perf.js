// Stage 3C Phase 2: forecast history file size and performance (FORECAST_HISTORY_SPEC.md rule 13). SYNTHETIC DATA ONLY.
// Builds histories of 50, 200 and 5,000 products with 1 and 12 snapshots (12 monthly uploads, boundaries months 24..35 of the
// held-out library), then measures: size (raw JSON and gzip), export (JSON text) and import (parse + validate + verify every hash)
// in Node, and, with --chrome, gzip decompression + import in headless Chrome at normal speed and with the CPU slowed 4 times
// (the phone proxy; an emulation, not a device). Files go to the system temporary folder. Usage:
//   node tests/stage3c/history-perf.js [--chrome] [--sizes=50,200,5000]
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), zlib = require('zlib'), XLSX = require('xlsx');
const L = require('./demand-library.js'), W = require('./make-library-workbook.js'), APP = path.join(__dirname, '..', '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const sizes = ((process.argv.find(a => a.startsWith('--sizes=')) || '--sizes=50,200,5000').split('=')[1]).split(',').map(Number);
const ms = () => Number(process.hrtime.bigint()) / 1e6, lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && (s.variant === 'full' || s.variant === 'miss10'));
(async () => {
  const out = { device: { cpu: (os.cpus()[0] || {}).model, cores: os.cpus().length, node: process.version }, runs: [] };
  for (const N of sizes) {
    const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
    vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__H=CGEngine.history;', ctx);
    const list = Array.from({ length: N }, (_, k) => Object.assign({}, lib[k % lib.length], { sku: 'P' + String(k + 1).padStart(5, '0') }));
    let file = null, t = ms();
    for (let k = 25; k <= 36; k++) { ctx.__go(W.workbook(list.map(s => Object.assign({}, s, { values: s.values.slice(0, k) })), { months: k })); file = ctx.__H.capture(file).file; ctx.__H.evaluate(file);
      if (k === 25) { const one = JSON.stringify(file); out.runs.push(measure(ctx, N, 1, one)); } }
    const build = ms() - t, txt = ctx.__H.exportText(file); const r = measure(ctx, N, 12, txt); r.buildMs = Math.round(build); out.runs.push(r);
    fs.writeFileSync(path.join(os.tmpdir(), `scie-history-${N}x12.json.gz`), zlib.gzipSync(txt));
  }
  if (process.argv.includes('--chrome')) {
    const { chromium } = require('playwright'), b = await chromium.launch({ args: ['--js-flags=--max-old-space-size=4096'] });
    for (const thr of [1, 4]) for (const N of sizes) {
      const p = await (await b.newContext()).newPage(); await p.goto('file://' + APP + '/index.html'); const c = await p.context().newCDPSession(p); if (thr > 1) await c.send('Emulation.setCPUThrottlingRate', { rate: thr });
      const b64 = fs.readFileSync(path.join(os.tmpdir(), `scie-history-${N}x12.json.gz`)).toString('base64');
      const r = await p.evaluate(async s => { const bin = Uint8Array.from(atob(s), ch => ch.charCodeAt(0)), a = performance.now(); const text = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).text(), m = performance.now(); const im = CGEngine.history.importText(text);
        const e = performance.now(), g = await new Response(new Blob([CGEngine.history.exportText(im.file)]).stream().pipeThrough(new CompressionStream('gzip'))).blob(); return { decompressMs: Math.round(m - a), importMs: Math.round(e - m), exportGzipMs: Math.round(performance.now() - e), unverified: im.verify.unverified.length, gzKB: Math.round(g.size / 1024), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; }, b64);
      out.runs.push(Object.assign({ where: `chrome x${thr}`, products: N, snapshots: 12 }, r)); await p.close();
    }
    await b.close();
  }
  out.limits = 'rule 13: 50-200 products, import and export <= 2 s each; 5,000 x 12 import <= 15 s with no crash or out-of-memory on the phone';
  console.log(JSON.stringify(out, null, 1));
})().catch(e => { console.error(e); process.exit(1); });
function measure(ctx, N, snaps, text) {
  const H = ctx.__H; let t = ms(); const im = H.importText(text); const imp = ms() - t; t = ms(); H.exportText(im.file); const exp = ms() - t; t = ms(); const gz = zlib.gzipSync(text); const gzt = ms() - t;
  return { where: 'node', products: N, snapshots: snaps, rawMB: +(text.length / 1048576).toFixed(2), gzipMB: +(gz.length / 1048576).toFixed(2), importMs: Math.round(imp), exportMs: Math.round(exp), gzipMs: Math.round(gzt), unverified: im.verify.unverified.length, heapMB: Math.round(process.memoryUsage().heapUsed / 1048576) };
}
