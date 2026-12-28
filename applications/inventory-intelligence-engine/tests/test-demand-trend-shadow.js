// SHADOW demand-trend tests (28 Dec 2026): js/shadow/demand-trend-shadow.js. Fictional products with known answers: growth, decline,
// steady noise, spikes, irregular sales, short history, seasonality, a part month at the stock date, small products, a healthy business,
// and comparisons between two reports. Synthetic checks of the rules, not real-world validation.
// Run: node test-demand-trend-shadow.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..');
let pass = 0, fail = 0;
const ok = (c, m, d) => { let v = false, why = ''; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message || e) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
ok(!/demand-trend-shadow/.test(read('index.html')) && !fs.readdirSync(path.join(APP, 'js')).filter(f => f.endsWith('.js')).some(f => /demand-trend-shadow/.test(read('js/' + f))), 'DT1 the shadow is not loaded by index.html or any engine file');
const ctx = vm.createContext({ console }); ctx.globalThis = ctx; vm.runInContext(read('js/shadow/demand-trend-shadow.js'), ctx);
const S = ctx.SCIE_SHADOW;
// n months ending Nov 2026; stock date 30 Nov 2026 unless given
const months = n => Array.from({ length: n }, (_, i) => Date.UTC(2026, 10 - n + 1 + i, 1)), SNAP = Date.UTC(2026, 10, 30);
const run = (fg, n, snap) => S.demandTrendShadow(fg, months(n), { snapshot: snap === undefined ? SNAP : snap });
const P = (id, h, o) => Object.assign({ id, name: 'Product ' + id, h, price: 10, cost: 6 }, o);
const one = (h, o, snap) => { const r = run([P('X', h, o)], h.length, snap); return { it: r.items[0], r }; };
const flat = (n, v) => Array(n).fill(v);

{ const { it } = one([...flat(15, 20), 30, 32, 34]); ok(it && it.trend === 'increasing' && it.confidence === 'High' && it.changePct === 60 && it.monthlyValueChange === 120 && /higher in each of the 3 months/.test(it.why), 'DT2 sustained growth (20 a month to 30-34): increasing, High, +60%, about £120 a month more at the selling price', it); }
{ const { it } = one([...flat(9, 40), 40, 40, 40, 25, 24, 22]); ok(it && it.trend === 'declining' && it.confidence === 'Medium' && it.changePct === -41, 'DT3 sustained decline with 15 months of history: declining, Medium', it); }
{ const { it, r } = one([20, 22, 19, 21, 18, 23, 20, 19, 22, 21, 18, 22, 20, 19, 21, 23, 18, 20]); ok(!it && r.counts.steady === 1, 'DT4 NEGATIVE: ordinary month-to-month noise is steady and not listed', r.counts); }
{ const { it } = one([...flat(15, 20), 20, 75, 21]); ok(it && it.trend === 'one-off spike' && /one-off/.test(it.why), 'DT5 NEGATIVE: one month of 75 among months of 20 is a one-off spike, not growth', it); }
{ const { it } = one([0, 30, 0, 0, 25, 0, 0, 28, 0, 0, 40, 0, 0, 35, 0]); ok(it && it.trend === 'irregular' && it.confidence === null && /no trend is claimed/.test(it.why), 'DT6 NEGATIVE: sales that come and go are irregular: no trend claimed', it); }
{ const a = one([20, 20, 20, 20, 20, 30, 35, 40]).it, b = one([0, 0, 0, 0, 0, 0, 0, 0, 10, 20, 30, 40]).it; ok(a && a.trend === 'not enough history' && b && b.trend === 'not enough history', 'DT7 NEGATIVE: 8 months of history, or a product that only started selling recently, is too early to judge', [a, b]); }
{ const h = [20, 20, 20, 30, 32, 34, 20, 20, 20, 20, 20, 20, 20, 20, 20, 30, 32, 34], { it } = one(h); ok(it && it.trend === 'seasonal' && it.direction === 'up' && it.possiblySeasonal && it.confidence === 'Low' && /seasonal rise, not a trend/.test(it.why), 'DT8 the same rise in the same months a year earlier: counted as seasonal, never as increasing', it); }
{ const h = [...flat(15, 30), 30, 30, 4], part = one(h, {}, Date.UTC(2026, 10, 9)), full = one(h, {}, SNAP);
  ok(!part.it && /Nov 2026 is left out/.test(part.r.notes[0]) && part.r.monthsUsed.to === 'Oct 2026' && full.r.monthsUsed.to === 'Nov 2026' && !full.r.notes.length, 'DT9 a stock date on 9 Nov: November is a part month and is left out, so its 4 sales cannot look like a fall; with a stock date of 30 Nov it is used', part.r); }
{ const { it, r } = one([...flat(15, 1), 1, 0, 1]); ok(!it && r.counts['too small to judge'] === 1, 'DT10 NEGATIVE: a product selling about 1 a month is too small to message about', r.counts); }
{ const fg = []; for (let i = 0; i < 60; i++) { const base = 5 + (i % 12) * 4; fg.push(P('H' + i, Array.from({ length: 18 }, (_, k) => Math.round(base * (1 + 0.15 * Math.sin(i * 1.3 + k * 2.1)))))); }
  const r = run(fg, 18), firm = r.items.filter(x => /increasing|declining/.test(x.trend));
  ok(firm.length === 0, `DT11 NEGATIVE: a healthy 60-product business with ±15% noise gets no increasing or declining messages (false positives ${firm.length})`, firm.slice(0, 3)); }
{ const a = run([P('U', [...flat(15, 20), 30, 32, 34]), P('D', [...flat(15, 40), 25, 24, 22]), P('E', [...flat(15, 20), 30, 32, 34])], 18);
  const b = S.demandTrendShadow([P('U', [...flat(14, 20), 30, 32, 34, 36]), P('D', [...flat(18, 40)]), P('N', [...flat(14, 50), 30, 28, 27, 26])], months(18).map(t => t + 31 * 864e5 * 1), { snapshot: Date.UTC(2026, 11, 31) });
  b.monthsUsed.to = 'Dec 2026'; const c = S.compareTrends(a, b), row = id => c.rows.find(x => x.id === id);
  ok(c.comparable && row('U').change === 'continuing' && row('N').change === 'new' && row('D').change === 'ended' && row('E').change === 'ended' && row('E').now === 'steady or not listed', 'DT12 between two reports: a trend that continues, a new decline, and trends that ended are told apart', c.rows);
  ok(!S.compareTrends(a, a).comparable && /same months/.test(S.compareTrends(a, a).reason) && !S.compareTrends(a, Object.assign({}, b, { monthsUsed: { to: 'Dec 2026', n: 12 } })).comparable && !S.compareTrends(null, a).comparable, 'DT13 NEGATIVE: no comparison when the months are the same, the history length differs, or there is no earlier report'); }
{ const a = one([...flat(15, 20), 30, 32, 34], { price: null }).it, b = one([...flat(15, 20), 30, 32, 34], { price: null, cost: null }).it;
  ok(a.monthlyValueChange === 72 && a.valueBasis === 'cost' && b.monthlyValueChange === null && b.valueBasis === null, 'DT14 money change uses the selling price, else the cost; with neither, no money figure is given', [a, b]); }
{ const { it } = one([...flat(15, 20), 22, 24, 25]); ok(!it, 'DT15 NEGATIVE: a 18% rise is under the 30% threshold: steady, not listed'); }
{ const { it } = one([...flat(15, 20), 30, 19, 40]); ok(!it || it.trend !== 'increasing', 'DT16 NEGATIVE: a higher average that is not higher in every recent month is not called a trend', it); }

{ const gc = [[23,23,35,40,59,50,39,38,34,29,21,16,26,25,31,41,58,49,48,49,36,20,24,23],[22,31,28,39,42,54,53,53,44,33,24,19,21,25,44,42,56,65,51,47,37,26,18,24],[19,20,33,33,50,38,49,44,35,21,18,16,22,27,31,42,47,34,43,44,29,19,14,15]];
  const r = run(gc.map((h, i) => P('G' + i, h)), 24); ok(!r.items.some(x => /declining|increasing/.test(x.trend)) && r.counts.seasonal === 3 && !r.counts.declining, 'DT17 NEGATIVE (found on staging): a garden centre\'s autumn dip, also seen a year earlier, is seasonal, not declining', r.counts); }
console.log(`\ndemand-trend-shadow: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
