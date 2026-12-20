// portal: none
// Exposure summary (20 Dec 2026): js/analysis/exposure.js on the representative business, figures checked by hand, plus the rules:
// ordered by urgency then value, each item linked to its findings, a basis on every item, no product counted twice in an item,
// overlaps stated, no grand total, and nothing when there is nothing to report.
import { loadScie, analyseWorkbook } from '../scripts/lib-analyse.mjs';
import { build } from './fixtures/representative-wholesaler.mjs';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 600))); };
const ctx = loadScie(), r = analyseWorkbook(ctx, build(ctx.XLSX).wb), S = r.exposure, it = k => S.items.find(i => i.key === k), X = ctx.CGExposure;
const fg = id => r.engine.fg.find(x => x.id === id);
// hand checks
const g01 = r.resale.rows.find(x => x.id === 'G01');
ok(it('stockout') && it('stockout').basis === 'Estimate' && it('stockout').products === 1 && it('stockout').value === g01.gapSalesGBP && /12 units over 7 product-days/.test(it('stockout').detail), 'EX1 sales at risk: G01\'s lost sales at selling price, an estimate', it('stockout'));
const g03 = fg('G03'); ok(it('dependency') && it('dependency').value === Math.round(g03.m * 12 * g03.price) && it('dependency').products === 1 && it('dependency').basis === 'Calculated', 'EX2 dependency: G03\'s yearly sales (12 x monthly sales x price), only from the often-late supplier', it('dependency'));
const exIds = r.engine.fg.filter(x => x.exVal > 0); ok(it('excess') && Math.round(it('excess').value) === Math.round(exIds.reduce((q, x) => q + x.exVal, 0)) && /2 of these products are selling faster now/.test(it('excess').detail) && it('excess').refs.length === 1, 'EX3 excess: the engine\'s stock above 90 days at cost, summed once per product; the 2 growing products in it are pointed out and linked', it('excess'));
const ov = r.resale.findings.find(f => f.id === 'RS-OVERDUE'); ok(it('overdue') && it('overdue').basis === 'Recorded' && it('overdue').value === ov.items[0].valueGBP, 'EX4 overdue orders: the outstanding value recorded in the business\'s system');
ok(it('falling') && it('falling').products === 1 && Math.round(it('falling').value) === Math.round((fg('F01').av + 120) * fg('F01').cost), 'EX5 falling sales: F01\'s stock plus its 120 on order, at cost', it('falling'));
ok(it('purchases') && /check one product first: sales have fallen/.test(it('purchases').detail), 'EX6 the purchases item carries the warning about a product whose sales have fallen');
// rules
const rank = { 'Act now': 0, 'Act this week': 1, Monitor: 2 };
const ORD = ['stockout', 'critical', 'overdue', 'purchases', 'old-orders', 'dependency', 'orders-into-excess', 'falling', 'excess', 'forecast'];
ok(S.items.every((x, i, a) => !i || rank[a[i - 1].tier] < rank[x.tier] || (rank[a[i - 1].tier] === rank[x.tier] && ORD.indexOf(a[i - 1].key) < ORD.indexOf(x.key))) && S.items[0].key === 'stockout', 'EX7 ordered by urgency, then by a fixed order of significance (losing sales first), never by comparing different kinds of money', S.items.map(x => x.tier + ' ' + x.key));
ok(S.items.every(x => ['Recorded', 'Calculated', 'Estimate'].includes(x.basis) && (x.value == null || x.measure)), 'EX8 every item says whether it is recorded, calculated or an estimate, and what its money measures');
ok(S.items.filter(x => x.key !== 'excess').every(x => x.refs.length >= 1), 'EX9 every item links to the findings that support it (excess also names its section)', S.items.map(x => x.key + ':' + x.refs));
const html = X.reportHtml(S); ok(/At a glance: where the business is exposed/.test(html) && /not added together/.test(html) && !/[Tt]otal/.test(html.replace(/not added together/, '')), 'EX10 the report section explains the bases and gives no grand total');
// no double counting: the same product in two items is stated
{ const fake = { engine: { fg: [{ id: 'P', sev: 0, exVal: 0, cost: 1 }] }, resale: { findings: [{ id: 'RS-STOCKOUT-GAP', items: [{ id: 'P', salesGBP: 100, units: 10, days: 3 }] }], rows: [{ id: 'P', tier: 'Act now', qty: 5, valueGBP: 20, gapDays: 3 }], suppliers: [] }, demand: { findings: [] } };
  const s2 = X.summarise(fake); ok(/1 of these products is also in the stock-out item above \(different money: purchase cost, not lost sales\)/.test(s2.items.find(i => i.key === 'purchases').detail), 'EX11 a product in two items (stock-out and the purchase that fixes it) is stated as an overlap, not added');
  ok(X.reportHtml(X.summarise({ engine: { fg: [] }, resale: { findings: [], rows: [], suppliers: [] }, demand: { findings: [] } })) === '', 'EX12 nothing to report: no section'); }
// critical products already counted as stock-outs are not counted again
{ const s3 = X.summarise({ engine: { fg: [{ id: 'P', sev: 3, short: 50 }, { id: 'Q', sev: 3, short: 30 }] }, resale: { findings: [{ id: 'RS-STOCKOUT-GAP', items: [{ id: 'P', salesGBP: 100, units: 10, days: 3 }] }], rows: [], suppliers: [] }, demand: { findings: [] } });
  ok(s3.items.find(i => i.key === 'critical').products === 1 && s3.items.find(i => i.key === 'critical').value === 30, 'EX13 a critical product already in the stock-out item is not counted again under critical stock'); }
// the Free Health Check's short version: areas, priority, products, what it could mean; no money, references, evidence or advice
{ const s4 = X.summarise({ engine: { fg: [{ id: 'P', sev: 3, short: 50 }, { id: 'E', exVal: 900, cls: 'Excess' }] }, resale: { findings: [{ id: 'RS-STOCKOUT-GAP', items: [{ id: 'P', salesGBP: 1234, units: 10 }] }], rows: [], suppliers: [] }, demand: { findings: [{ id: 'DM-FORECAST', tier: 'Monitor', title: 'Forecasts were 23% above actual sales (£4,500)', impact: 'x', items: [{ id: 'E' }] }] } });
  const h = X.freeHtml(s4), full = X.reportHtml(s4);
  ok(/Where the business is exposed/.test(h) && (h.match(/<tr>/g) || []).length === s4.items.length + 1 && /What it could mean/.test(h), 'EX14 the short version has one row per area, with priority, products and what it could mean');
  ok(!/£/.test(h) && /£1,234/.test(full) && !/\bR\d+\b/.test(h) && !/Estimate|Recorded/.test(h), 'EX15 the short version shows no amounts, references or basis (the full one does)');
  ok(/Forecasts that differ from actual sales/.test(h) && !/23%|4,500/.test(h), 'EX16 a finding title holding figures is replaced by fixed wording');
  ok(/lost sales/.test(h) && /cash and space tied up/.test(h) && !/Ask whether|order now|reduce/i.test(h), 'EX17 each area says what it could mean for the business, without recommendations');
  ok(X.freeHtml(null) === '' && X.freeHtml({ items: [] }) === '', 'EX18 nothing found: no section'); }
console.log(`\nexposure: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
