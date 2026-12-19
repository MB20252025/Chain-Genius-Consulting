// portal: none
// A representative business, end to end (19 Dec 2026): tests/fixtures/representative-wholesaler.mjs through the same steps as a
// report. Each finding must name exactly the products built for it, and none may name the steady or seasonal products.
import { loadScie, analyseWorkbook } from '../scripts/lib-analyse.mjs';
import { build } from './fixtures/representative-wholesaler.mjs';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 600))); };
const ctx = loadScie(), r = analyseWorkbook(ctx, build(ctx.XLSX).wb);
ok(r.resale && r.demand && !r.chk.errors.length && r.chk.toConfirm === 1 && r.chk.waiting.length === 1 && /1 old open order line .* needs your answer/.test(r.chk.waiting[0]), 'RP1 the workbook is matched and analysed without errors (receipts linked from their own sheet); the only thing waiting is the answer on the 625-day-old order', r.chk && [r.chk.errors, r.chk.waiting]);
const all = [...r.resale.findings, ...r.demand.findings], F = id => all.find(f => f.id === id), ids = f => (f ? (f.items || []).map(x => x.id || x.po || x.supplier || x).map(String) : []);
const named = f => JSON.stringify([f.title, f.impact, f.affected, f.evidence, f.items]);
ok(F('RS-STOCKOUT-GAP') && ids(F('RS-STOCKOUT-GAP')).join() === 'G01' && F('RS-STOCKOUT-GAP').items[0].nextArrivalDay != null, 'RP2 G01 runs out before its open order arrives, and only G01', ids(F('RS-STOCKOUT-GAP')));
ok(F('DM-RISING') && ids(F('DM-RISING')).sort().join() === 'G01,G02,G03,G04', 'RP3 the four growing products are reported as rising', ids(F('DM-RISING')));
ok(/G0[24]: [^;]*; classed as excess on the 12-month average, it holds about \d+ days at the recent rate/.test(F('DM-RISING').evidence), 'RP3b a rising product classed as excess on the 12-month average is shown with its cover at the recent rate (the class itself is unchanged)', F('DM-RISING') && F('DM-RISING').evidence);
ok(F('DM-FALLING') && ids(F('DM-FALLING')).join() === 'F01' && F('DM-FALLING').tier === 'Act this week' && F('DM-FALLING').items[0].onOrder === 120, 'RP4 F01 has fallen with 120 still on order (from the reseller analysis): Act this week; F02 is left to the excess finding, F03 holds too little to matter', F('DM-FALLING'));
ok(F('DM-SPIKE') && ids(F('DM-SPIKE')).join() === 'SP1', 'RP5 SP1\'s one-off month is found (it has stock on order)', ids(F('DM-SPIKE')));
ok(F('DM-FORECAST') && /35% above actual sales across 8 products/.test(F('DM-FORECAST').title) && ids(F('DM-FORECAST')).sort().join() === 'S05,S06,S07,S08,S09,S10,S11,S12', 'RP6 forecasts 35% above actual sales, for exactly the 8 forecast products', F('DM-FORECAST') && F('DM-FORECAST').title);
ok(F('RS-OVERDUE') && F('RS-OVERDUE').items.map(x => x.id).join() === 'G03' && F('RS-OVERDUE-OLD') && F('RS-OVERDUE-OLD').items.map(x => x.id).join() === 'S03', 'RP7 G03\'s order 10 days late is chased; S03\'s order 625 days late is to be checked', [ids(F('RS-OVERDUE')), F('RS-OVERDUE-OLD') && F('RS-OVERDUE-OLD').items.map(x => x.daysOverdue)]);
ok(F('RS-SUPPLIER-LATE') && F('RS-SUPPLIER-LATE').items.map(s => s.id).join() === 'SUP-B', 'RP8 only the usually-late supplier is reported as late');
const rn = F('RS-REORDER-NOW'); ok(rn && /F03/.test(rn.evidence) && /check first: sales have fallen/.test(rn.evidence) && /before ordering/.test(rn.limits), 'RP9 F03 is due to reorder on the 12-month plan, but the finding warns that its sales have fallen', rn && rn.evidence);
// must not appear
ok(!all.some(f => /\bSEA[12]\b/.test(named(f))), 'RP10 the seasonal products (high every autumn, both years) are not reported anywhere', all.filter(f => /\bSEA[12]\b/.test(named(f))).map(f => f.id));
ok(!all.some(f => f.id !== 'RS-OVERDUE-OLD' && f.id !== 'DM-FORECAST' && /\bS(0[1-9]|1[0-2])\b/.test(named(f))), 'RP11 no steady product is named, except S03\'s old order and the over-forecast products', all.filter(f => !['RS-OVERDUE-OLD', 'DM-FORECAST'].includes(f.id) && /\bS(0[1-9]|1[0-2])\b/.test(named(f))).map(f => f.id));
ok(!F('RS-LEADTIME-STATED') && !F('RS-LEADTIME-RISING') && !F('RS-SUPPLIER-SHORT') && !F('RS-LEADTIME-VARIABLE'), 'RP12 no supplier finding without evidence for it');
const rank = { 'Act now': 0, 'Act this week': 1, Monitor: 2 }; ok(r.resale.findings.every((f, i, a) => !i || rank[a[i - 1].tier] <= rank[f.tier]), 'RP13 the reseller findings are listed Act now, Act this week, Monitor');
// the customer answers the old-order question: the line is left out, the analysis recalculated
const r2 = analyseWorkbook(ctx, build(ctx.XLSX).wb, { oldLines: 'all' }), f2 = [...r2.resale.findings];
ok(r2.resale.confirmedNotComing === 1 && !f2.some(f => f.id === 'RS-OVERDUE-OLD') && /1 old line you confirmed as not coming is treated as cancelled/.test(ctx.CGResale.reportHtml(r2.resale, 6)), 'RP14 after the customer confirms the old order is not coming, it is left out and the report says so', [r2.resale.confirmedNotComing, f2.map(f => f.id)]);
console.log(`\nrepresentative: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
