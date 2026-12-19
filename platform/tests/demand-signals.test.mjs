// portal: none
// Changes in demand (19 Dec 2026): js/analysis/demand-signals.js reads the engine's results and reports only changes that affect
// what to order, without repeating the engine's own findings. Fictional products worked by hand.
import fs from 'node:fs'; import vm from 'node:vm';
const APP = new URL('../../applications/inventory-intelligence-engine/', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const ctx = vm.createContext({ console, Date }); ctx.globalThis = ctx; vm.runInContext(fs.readFileSync(APP + 'js/analysis/demand-signals.js', 'utf8'), ctx); const DM = ctx.CGDemand;
const mean = a => a.reduce((s, x) => s + x, 0) / a.length;
const P = (id, h, o) => Object.assign({ id, name: 'Product ' + id, h, m: mean(h.slice(-12)), av: 100, ssU: 10, lt: 14, oo: 0, sev: 0, cls: 'Active', conf: 'High', cost: 2 }, o);
const f = (r, id) => r.findings.find(x => x.id === id);
const flat = n => Array(n).fill(10);

// 1. rising: 9 months of 10, then 20, 22, 24 (12-month plan = (90 + 66) / 12 = 13); last 3 average 22 = +69%, each month above plan.
// Available 100 + 0 on order - safety 10 = 90 units at 22/30.4 a day = 124 days: not within lead time + 7 -> Monitor.
{ const r = DM.analyse({ fg: [P('A', [...flat(9), 20, 22, 24])] }), x = f(r, 'DM-RISING'), it = x && x.items[0];
  ok(x && x.tier === 'Monitor' && it.planned === 13 && it.recent === 22 && Math.round(it.up * 100) === 69 && it.daysToSafety === 124, 'DM1 by hand: rising sales found (22 a month against 13 planned, +69%, 124 days to safety stock at that rate); not urgent, so Monitor', it);
  const r2 = DM.analyse({ fg: [P('A', [...flat(9), 20, 22, 24], { av: 20 })] }), x2 = f(r2, 'DM-RISING');
  ok(x2 && x2.tier === 'Act this week' && x2.items[0].daysToSafety === 14 && x2.items[0].short, 'DM2 by hand: 20 available, 10 above safety stock, last 14 days at 22 a month: within lead time 14 + 7 days, so Act this week', x2 && x2.items);
  ok(f(DM.analyse({ fg: [P('A', [...flat(9), 20, 22, 24], { av: 30 })] }), 'DM-RISING').tier === 'Monitor', 'DM2b with 30 available: 28 days, beyond lead time + 7, so Monitor');
}
// 2. seasonal: the same months rose the same way last year -> not reported; 24 months
{ const yr = [10, 10, 10, 10, 10, 10, 10, 10, 10, 20, 22, 24];
  ok(!f(DM.analyse({ fg: [P('S', [...yr, ...yr])] }), 'DM-RISING'), 'DM3 a rise that happened in the same months last year is the season, not a change: not reported');
  const r = DM.analyse({ fg: [P('S', [...flat(12), ...yr])] });
  ok(f(r, 'DM-RISING') && f(r, 'DM-RISING').items[0].seasonChecked, 'DM4 the same rise without it last year is reported, and marked as checked against the season'); }
// 3. one high month only, or one month below plan: not a sustained rise
ok(!f(DM.analyse({ fg: [P('B', [...flat(9), 10, 11, 40])] }), 'DM-RISING'), 'DM5 one high month is not a rise (each of the last 3 months must be above plan)');
// 4. not repeated: already critical (engine FG-CRITICAL)
ok(!f(DM.analyse({ fg: [P('C', [...flat(9), 20, 22, 24], { sev: 3 })] }), 'DM-RISING'), 'DM6 a product the engine already reports as at critical risk is not repeated');
// 5. falling: 9 months of 20, then 6, 5, 4 (plan = 195/12 = 16.25 -> 16.3); -69%; open order 50 -> Act this week
{ const r = DM.analyse({ fg: [P('D', [...Array(9).fill(20), 6, 5, 4], { oo: 50 })] }), x = f(r, 'DM-FALLING'), it = x && x.items[0];
  ok(x && x.tier === 'Act this week' && it.planned === 16.3 && it.recent === 5 && it.onOrder === 50 && it.coverRecent === 608 && it.coverPlanned === 187, 'DM7 by hand: falling sales with stock on order (5 a month against 16.3; 100 units last 608 days at the recent rate, 187 at the plan): Act this week', it);
  ok(!f(DM.analyse({ fg: [P('D', [...Array(9).fill(20), 6, 5, 4], { oo: 50, cls: 'Excess stock' })] }), 'DM-FALLING'), 'DM8 a product the engine already classes as excess is not repeated');
  ok(!f(DM.analyse({ fg: [P('D', [...Array(9).fill(20), 6, 5, 4], { av: 15 })] }), 'DM-FALLING'), 'DM9 silent when nothing depends on the old rate (no open order; 15 units last 91 days at the recent rate, under 120)'); }
// 6. one-off month inflating the plan, with stock on order
{ const r = DM.analyse({ fg: [P('E', [10, 10, 10, 12, 10, 60, 10, 11, 10, 10, 9, 10], { oo: 30 })] }), x = f(r, 'DM-SPIKE');
  ok(x && x.items[0].peak === 60 && x.items[0].typical === 10 && x.items[0].withoutPeak === 10.2 && x.items[0].planned === 14.3, 'DM10 by hand: one month of 60 against a typical 10 lifts the plan from 10.2 to 14.3 a month', x && x.items);
  ok(!f(DM.analyse({ fg: [P('E', [10, 10, 10, 12, 10, 60, 10, 11, 10, 10, 9, 10])] }), 'DM-SPIKE'), 'DM11 silent when nothing is on order and the product is not at risk'); }
// 7. the business's own forecasts: 6 products each forecast 30% above actual
{ const fg = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6'].map(id => P(id, flat(12), { bias: 0.3, fcu: 30 })), x = f(DM.analyse({ fg }), 'DM-FORECAST');
  ok(x && /30% above actual sales across 6 products/.test(x.title) && /600 against 600/.test(x.why) === false && /780 against 600/.test(x.why), 'DM12 by hand: forecasts 780 against 600 sold (each product actual 100, forecast 130): 30% above', x && [x.title, x.why]);
  ok(!f(DM.analyse({ fg: fg.map((p, i) => Object.assign({}, p, i % 2 ? { bias: -0.3, fcu: -30 } : {})) }), 'DM-FORECAST'), 'DM13 silent when over- and under-forecasts cancel out'); }
// 8. nothing to say: no section
{ const r = DM.analyse({ fg: [P('Z', flat(12))] }); ok(!r.findings.length && DM.reportHtml(r, 5) === '', 'DM14 steady demand: no findings and no report section'); }
{ const r = DM.analyse({ fg: [P('A', [...flat(9), 20, 22, 24], { av: 20 })] }), h = DM.reportHtml(r, 7);
  ok(/^<section class="scie-report-sec scie-demand"><h2 class="scie-report-h">7\. Changes in demand<\/h2>/.test(h) && /data-tier="orange"/.test(h) && /D1/.test(h) && /Act this week/.test(h), 'DM15 the report section is numbered, uses SCIE\'s report markup and shows the tier'); }
console.log(`\ndemand-signals: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
