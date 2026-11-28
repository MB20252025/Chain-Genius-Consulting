// Stage 3C Phase 1 evidence (report only): the APPROVED engine's forecasts replayed on the held-out library (480 x 36, variant
// full), boundaries months 24..33, horizon 12; lead-time error over 3 months by pattern. Baseline for Phase 3 comparisons.
// Synthetic data: results are relative, never a prediction of real-world accuracy. Usage: node replay-baseline.js
const fs = require('fs'), path = require('path'), vm = require('vm'), XLSX = require('xlsx');
const APP = path.resolve(__dirname, '../../..'), T = path.join(APP, 'tests/stage3c'), RP = require(T + '/replay.js'), L = require(T + '/demand-library.js');
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext(['calculations.js', 'forecasting.js'].map(n => fs.readFileSync(path.join(APP, 'js', n), 'utf8')).join('\n;\n') + '\n;this.__f=fcast;', ctx);
const ms = Array.from({ length: 36 }, (_, i) => Date.UTC(2023, 10 + i, 1)), F = RP.engineForecaster(ctx.__f, ms, 12), bs = [23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
const by = {}; L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full').forEach(s => {
  const r = RP.forecastReplay({ values: s.values, boundaries: bs, horizon: 12, lead: 3, forecaster: F, months: ms }), q = by[s.pattern] || (by[s.pattern] = { e: 0, a: 0, n: 0, h1e: 0, h1a: 0 });
  r.summary.leadTime.items.forEach(x => { q.e += x.absErr; q.a += x.actual; q.n++; }); r.records.filter(x => x.h === 1 && x.status === 'scored' && x.forecast !== null).forEach(x => { q.h1e += Math.abs(x.forecast - x.actual); q.h1a += x.actual; });
});
console.log('pattern        lead-time(3m) relative error   1-month WAPE   boundaries scored');
Object.entries(by).forEach(([p, q]) => console.log(p.padEnd(14), (q.a ? (100 * q.e / q.a).toFixed(1) + '%' : 'n/a').padStart(12), (q.h1a ? (100 * q.h1e / q.h1a).toFixed(1) + '%' : 'n/a').padStart(22), String(q.n).padStart(14)));
