// Stage 3C Phase 1 B (stage3-design/stage3c/ROADMAP.md, frozen 28 Nov 2026): the replay simulator (tests/stage3c/replay.js),
// a testing tool. SYNTHETIC DATA ONLY. Expected results are written out by hand here or recomputed with plain loops; the
// approved engine's forecasts are compared with the engine called directly on the same truncated history.
const fs = require('fs'), path = require('path'), vm = require('vm');
const XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
const RP = require('./stage3c/replay.js'), L = require('./stage3c/demand-library.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js')].join('\n;\n') + '\n;this.__fcast=fcast;', ctx);
const fcast = ctx.__fcast;
const months = n => Array.from({ length: n }, (_, i) => Date.UTC(2023, 10 + i, 1));

/* 1. the forecaster sees only the known months */
{
  const v = Array.from({ length: 24 }, (_, i) => 10 + i), seen = [];
  const r = RP.forecastReplay({ values: v, boundaries: [11, 17], horizon: 3, forecaster: view => { seen.push(view); return [1, 2, 3]; } });
  ok(seen[0].values.length === 12 && seen[1].values.length === 18 && seen[0].values[11] === 21 && seen[0].values[12] === undefined, 'the forecaster receives months 0..b only');
  ok(Object.isFrozen(seen[0].values) && Object.isFrozen(seen[0]), 'the known months are frozen (the forecaster cannot change them)');
  let threw = false; try { seen[0].values.push(1); } catch (e) { threw = true; } ok(threw, 'the forecaster cannot append to its view');
  ok(r.records.length === 6 && r.records[0].target === 12 && r.records[2].target === 14 && r.records[3].target === 18, 'forecast for boundary b covers b+1 .. b+horizon');
  /* mutation test: changing every month after the boundary cannot change the forecasts made at that boundary */
  const f = view => { const k = view.values.filter(x => x !== null); return [1, 2, 3].map(h => k.slice(-3).reduce((a, b) => a + b, 0) / 3 + h); };
  const a = RP.forecastReplay({ values: v, boundaries: [11], horizon: 3, forecaster: f }), w = v.map((x, i) => (i > 11 ? x * 1000 + 7 : x));
  const b = RP.forecastReplay({ values: w, boundaries: [11], horizon: 3, forecaster: f });
  ok(JSON.stringify(a.records.map(x => x.forecast)) === JSON.stringify(b.records.map(x => x.forecast)) && a.records[0].actual !== b.records[0].actual, 'mutation test: future months changed, forecasts identical, actuals differ');
  let e1 = 0; try { RP.forecastReplay({ values: v, boundaries: [24], horizon: 1, forecaster: f }); } catch (e) { e1++; } try { RP.forecastReplay({ values: v, boundaries: [3], horizon: 4, forecaster: () => [1] }); } catch (e) { e1++; }
  ok(e1 === 2, 'a boundary outside the series, or a short forecast, is refused');
}
/* 2. scoring by hand: blank months are never scored as zero; months past the end are not scored */
{
  const v = [10, 10, 10, 10, 20, null, 30, 40];
  const r = RP.forecastReplay({ values: v, boundaries: [3, 5], horizon: 3, lead: 2, forecaster: () => [10, 10, 10] });
  const st = r.records.map(x => x.status).join();
  ok(st === 'scored,missing,scored,scored,scored,beyond', 'statuses: b=3 -> months 4 (scored), 5 (blank: missing), 6; b=5 -> 6, 7, 8 (beyond the end); got ' + st);
  const h1 = r.summary.horizon.find(x => x.h === 1), h2 = r.summary.horizon.find(x => x.h === 2);
  // h1: b3 target 4 actual 20 err 10; b5 target 6 actual 30 err 20 -> MAE 15, WAPE 30/50 = 0.6, bias -30/50
  ok(h1.n === 2 && h1.mae === 15 && h1.wape === 0.6 && h1.bias === -0.6, 'horizon 1: MAE 15, WAPE 0.6, bias -0.6 (by hand)');
  // h2: b3 target 5 blank (not scored); b5 target 7 actual 40 err 30 -> n 1, WAPE 0.75
  ok(h2.n === 1 && h2.wape === 0.75, 'horizon 2: the blank month is not scored (n 1, WAPE 0.75)');
  // lead 2: b3 has a blank inside -> no lead-time record; b5: forecast 20, actual 70 -> rel error 50/70
  ok(r.summary.leadTime.n === 1 && Math.abs(r.summary.leadTime.relErr - 50 / 70) < 1e-12, 'lead-time error uses only boundaries whose lead-time months are all recorded (50/70)');
  ok(r.summary.scored === 4 && r.summary.missing === 1 && r.summary.beyond === 1, 'counts: 4 scored, 1 blank, 1 beyond the end');
}
/* 3. the approved engine through the replay equals the engine called directly on the truncated history */
{
  const lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && (s.variant === 'full' || s.variant === 'miss10'));
  const ms = months(36), F = RP.engineForecaster(fcast, ms, 12), bs = [23, 26, 29, 32];
  let same = 0, n = 0;
  lib.slice(0, 120).forEach(s => {
    const r = RP.forecastReplay({ values: s.values, boundaries: bs, horizon: 12, forecaster: F, months: ms });
    bs.forEach(b => { const hc = s.values.slice(0, b + 1), D = fcast({ hc, h: hc.filter(x => x !== null) }, ms[b]); const got = r.records.filter(x => x.boundary === b).map(x => x.forecast); n++; if (JSON.stringify(got) === JSON.stringify(D.ok ? D.f.slice(0, 12) : new Array(12).fill(null))) same++; });
  });
  ok(same === n, `engine replay equals direct engine forecasts at every boundary (${same}/${n})`);
  /* leakage through the adapter: future months set to huge values give the same engine forecasts */
  const s = lib[5], w = s.values.map((x, i) => (i > 23 && x !== null ? x * 50 : x));
  const a = RP.forecastReplay({ values: s.values, boundaries: [23], horizon: 12, forecaster: F, months: ms }), b = RP.forecastReplay({ values: w, boundaries: [23], horizon: 12, forecaster: F, months: ms });
  ok(JSON.stringify(a.records.map(x => x.forecast)) === JSON.stringify(b.records.map(x => x.forecast)), 'mutation test through the engine adapter: no future data reaches the engine');
  /* the forecast starts the month after the boundary even when the product's last months are blank (global boundary) */
  const t = s.values.slice(); t[22] = null; t[23] = null; const hc = t.slice(0, 24), D = fcast({ hc, h: hc.filter(x => x !== null) }, ms[23]);
  ok(D.ok && D.start === Date.UTC(2025, 10, 1) && D.trail === 2, 'calendar boundary: with the last 2 known months blank, the forecast still starts the month after the boundary');
  /* reproducible */
  const run = () => RP.digest(lib.slice(0, 40).map(s => RP.forecastReplay({ values: s.values, boundaries: bs, horizon: 12, forecaster: F, months: ms }).summary));
  ok(run() === run(), 'a replay is reproducible (identical digest)');
}
/* 4. basic inventory replay, by hand */
{
  // demand 10/month, lead 1 month, start 15, rop 10, q 20. month0: serve 10 -> 5; IP 5 <= 10 -> order 25 (arrives month1)
  // month1: +25 -> 30, serve 10 -> 20; IP 20 > 10. month2: 10; IP 10 -> order 20. month3: +20 -> 30 serve -> 20 ...
  const r = RP.inventoryReplay({ demand: [10, 10, 10, 10], leadMonths: 1, startStock: 15, unitCost: 2, policy: () => ({ rop: 10, q: 20 }) });
  ok(r.availability === 1 && r.stockoutMonths === 0 && r.averageStock === (5 + 20 + 10 + 20) / 4 && r.averageStockValue === r.averageStock * 2, 'inventory replay by hand: full availability, average stock 13.75');
  const s = RP.inventoryReplay({ demand: [10, null, 30, 10], leadMonths: 2, startStock: 20, policy: () => ({ rop: 0, q: 0 }) });
  // month0 serve 10 -> 10; month1 blank: nothing; month2 demand 30, serve 10 -> 0 (stockout); month3 serve 0 -> stockout; served 20 of 50
  ok(s.availability === 20 / 50 && s.stockoutMonths === 2, 'a blank demand month is skipped, not served as zero demand (availability 20/50)');
}
console.log(`test-stage3c-replay: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
