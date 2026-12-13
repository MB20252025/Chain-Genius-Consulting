// The four fictional example businesses (examples/generate.js; owner brief 12 Dec 2026, section 6) through the same steps as a
// customer's files: CSV reading, combining files, profiling, matching (a person accepts what is not Certain), SCIE's checks,
// relationships, readiness, preparation and the real engine (runEngine, findings, safeguards). Every "SCIE should find"
// statement shown to customers is checked here against the engine's actual output. Demonstration data only: not evidence of
// real-world results.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-examples.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel, E = ctx.__E, SH = ctx.__S, GEN = require(path.join(APP, 'examples', 'generate.js'));
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };

function combine(files) { // as the portal does (platform/public/js/intake.js): one sheet per file, CSV read without guessing
  const wb = X.utils.book_new(), multi = files.length > 1, used = new Set();
  for (const f of files) { const csv = /\.csv$/i.test(f.name), w = csv ? I.readCsv(f.buf.toString('utf8')) : X.read(f.buf, { cellDates: true }), names = w.SheetNames.filter(n => n !== 'Read me'), base = f.name.replace(/\.[a-z0-9]+$/i, '');
    for (const sn of names) { let nm = (multi && names.length > 1 ? `${base.slice(0, 14)} - ${sn}` : multi ? base : sn).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (used.has(nm)) nm = nm.slice(0, 29) + '_2'; used.add(nm); X.utils.book_append_sheet(wb, w.Sheets[sn], nm); } }
  return X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
}
// the person: accepts what SCIE proposed, says which sheets were not sent, chooses none (0) for allocated where it is not
// recorded. A reseller's purchase orders are kept: the portal passes them to the separate reseller analysis (13 Dec 2026)
function person(plan, b) {
  plan.forEach(p => { const sp = ctx.CGMap.SPEC.find(q => q.sheet === p.sheet);
    if (!p.src && (sp.skippable || b.matching.productOnly)) p.src = L.SKIP;
    p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
}
// as the portal builds it (platform/public/js/intake.js build()): a reseller's purchase orders go to their own sheet, never to the engine
function engineBook(wb, plan, o) {
  const po = plan.find(p => p.sheet === 'Purchase Orders'); if (!(o.productOnly && po && po.src && po.src !== L.SKIP)) return L.build(wb, plan, o);
  const rs = ctx.CGResale.split(L.prepare(wb, plan, o).sheets), out = L.build(wb, plan.map(p => p === po ? Object.assign({}, p, { src: L.SKIP }) : p), o);
  if (rs) X.utils.book_append_sheet(out, X.utils.json_to_sheet(rs.rows, { header: rs.header, cellDates: true }), ctx.CGResale.SHEET); return out;
}
// and, as the portal does since 13 Dec 2026, a blank stock cost takes the product or material list's recorded cost
const COST = {};
function portalBook(id, wb, plan, o) { const out = engineBook(wb, plan, o); COST[id] = I.fillStockCost(out); return out; }
const list = GEN.build(), again = GEN.build();
ok(() => JSON.stringify(list.map(b => b.files)) === JSON.stringify(again.map(b => b.files)), 'EXG1 the generator is deterministic (same seed, same data)');
ok(() => list.length === 6 && list.every(b => b.quality && ['green', 'amber', 'red'].includes(b.quality.expected) && b.quality.why) && list.every(b => b.label === GEN.LABEL && /Fictional/.test(b.label) && b.expect.length && b.contains.length && b.missing.length && b.description && b.size), 'EXG2 six businesses (13 Dec 2026: a GREEN garden centre and a RED new gift shop added), each with its expected quality outcome, labelled fictional, with description, size, contents, what is missing and what SCIE should find');
const out = {};
for (const b of list) {
  const files = GEN.toBuffers(X, b), wb = combine(files), prof = I.profile(wb), plan = L.initialPlan(wb), sum = I.propose(wb, plan);
  person(plan, b); const o = Object.assign({ gbp: true }, b.matching), v = L.validate(wb, plan, o);
  let e = null, F = null, G = null, ms = 0; if (v.ok) { const t0 = Date.now(); e = E.runEngine({ workbook: X.read(X.write(portalBook(b.id, wb, plan, o), { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }) }); ctx.__setR(e.result); F = SH.findingsModel(); G = SH.safeguards(); ms = Date.now() - t0; }
  out[b.id] = { b, files, wb, prof, plan, sum, o, v, e, F, G, ms, rel: I.relationships(wb, plan, o), chk: I.checks(wb, plan, o), rd: I.readiness(wb, plan, o) };
  ok(() => files.filter(f => /\.xlsx$/.test(f.name)).every(f => { const w = X.read(f.buf); return w.SheetNames.includes('Read me') && /Fictional demonstration data/.test(JSON.stringify(X.utils.sheet_to_json(w.Sheets['Read me'], { header: 1 }))); }), `${b.name}: every Excel file carries the fictional label`);
  ok(() => prof.sheets.every(s => s.guess && s.guess.type), `${b.name}: SCIE recognises what every sheet holds`, prof.sheets.map(s => s.name + '→' + s.guess.type));
  ok(() => v.ok, `${b.name}: passes SCIE's checks once the person has answered`, v.errors.slice(0, 3));
  ok(() => e && e.result.fg.length > 0, `${b.name}: the real engine analyses it (${e ? e.result.fg.length + ' products, ' + e.result.rm.length + ' materials, ' + ms + ' ms' : 'not run'})`);
}
const f = (id, fid) => out[id].F.rows.find(r => r.id === fid), cls = (id, code) => (out[id].e.result.fg.find(x => x.id === code) || {}).cls, col = (id, sheet, field) => (out[id].plan.find(p => p.sheet === sheet).cols.find(c => c.name === field) || {}).src;

// 1. pet shop
ok(() => out['pet-shop'].sum.toConfirm === 0 && col('pet-shop', 'Products', 'SKU') === 'Code' && col('pet-shop', 'Products', 'Selling_Price_GBP') === 'Retail price' && col('pet-shop', 'Inventory', 'Safety_Stock_Qty') === 'Safety stock', 'EX1a pet shop: clean files match without anything to confirm, each column to the right field');
ok(() => /PS-1003/.test(f('pet-shop', 'FG-CRITICAL').affected) && f('pet-shop', 'FG-CRITICAL').tier === 'Act now', 'EX1b pet shop: grain-free dog food 12kg at critical risk of running out (Act now)');
ok(() => cls('pet-shop', 'PS-1019') === 'Excess stock' && cls('pet-shop', 'PS-1023') === 'Potentially obsolete', 'EX1c pet shop: dog raincoats are excess stock; the hamster wheel (no sales since February) potentially obsolete');
ok(() => out['pet-shop'].rd.items.find(i => i.id === 'supplier').status === 'ready' && /buy in/.test(out['pet-shop'].rd.items.find(i => i.id === 'supplier').says) && out['pet-shop'].rd.items.find(i => i.id === 'leadtime').status === 'ready', 'EX1d pet shop: supplier delivery and lead times are measured from its purchase orders for products bought in (reseller analysis, 13 Dec 2026)');
// 2. builders merchant
const bm = out['builders-merchant'], inv = L.prepare(bm.wb, bm.plan, bm.o).sheets.Inventory.rows;
ok(() => inv.length === 250 && bm.wb.Sheets['Branch stock'] && X.utils.sheet_to_json(bm.wb.Sheets['Branch stock']).length === 500, 'EX2a merchant: 500 branch stock rows added up into 250 items (one per product)');
{ const raw = X.utils.sheet_to_json(bm.wb.Sheets['Branch stock']), byCode = {}; raw.forEach(r => { byCode[r['Product code']] = (byCode[r['Product code']] || 0) + r['Qty on hand']; });
  const sameSS = raw.filter(r => r['Product code'] === 'RBS00066').map(r => r['Safety stock']);
  ok(() => inv.every(r => r.On_Hand_Qty === byCode[r.Item_ID]) && inv.find(r => r.Item_ID === 'RBS00066').Safety_Stock_Qty === sameSS[0], 'EX2b merchant: quantities summed exactly; the same safety stock on both branch rows is used once, not doubled'); }
ok(() => /RBS00066/.test(f('builders-merchant', 'FG-CRITICAL').affected), 'EX2c merchant: general purpose cement at critical risk of running out');
ok(() => ['RBS00206', 'RBS00207', 'RBS00208', 'RBS00209', 'RBS00210', 'RBS00211'].every(c => cls('builders-merchant', c) === 'Excess stock') && ['RBS00239', 'RBS00240', 'RBS00241'].every(c => cls('builders-merchant', c) === 'Potentially obsolete'), 'EX2d merchant: the six overstocked imported tools are excess; the three paint lines that stopped selling are potentially obsolete');
{ const d = L.prepare(bm.wb, bm.plan, bm.o).sheets['Demand History'].rows, sk = new Set(d.map(r => r.SKU)), mo = new Set(d.map(r => r.Month_Start.getTime())), inv2 = X.utils.sheet_to_json(bm.wb.Sheets['Sales invoice lines']);
  const t = c => inv2.filter(r => r['Product code'] === c).reduce((a, r) => a + r.Qty, 0), u = c => d.filter(r => r.SKU === c).reduce((a, r) => a + r.Units_Sold, 0);
  ok(() => bm.o.salesLines && mo.size === 24 && d.length === sk.size * 24 && sk.size >= 240 && ['RBS00066', 'RBS00239', 'RBS00001'].every(c => t(c) === u(c)), 'EX2e merchant: invoice lines added up into 24 months for every product sold, with no units lost or added', { months: mo.size, products: sk.size }); }
// 3. manufacturer
const mf = out.manufacturer;
ok(() => mf.e.result.fg.length + mf.e.result.rm.length === 2500 && mf.sum.toConfirm > 0 && mf.sum.toConfirm <= 10, 'EX3a manufacturer: about 2,500 items analysed; only a few matches needed a person (ERP headings)', mf.sum);
ok(() => col('manufacturer', 'Products', 'Made_or_Bought') === 'Replenishment' && mf.G.bom.boughtIn === 24 && mf.G.bom.level === 'ok' && !mf.F.rows.some(r => /quantities withheld/.test(r.title)), 'EX3b manufacturer: "Replenishment" read as made or bought in; the 24 bought-in kits need no bill of materials, so nothing is withheld');
ok(() => { const s = f('manufacturer', 'SUPPLY-ACTNOW'); return s && s.tier === 'Act now' && /PCB assembly/.test(s.affected) && /Kestrel Electronics/.test(s.affected); }, 'EX3c manufacturer: a long-lead PCB assembly from Kestrel Electronics needs ordering now');
ok(() => ['FG05006', 'FG05014', 'FG05022', 'FG05030', 'FG05038', 'FG05046', 'FG05054', 'FG05062'].every(c => cls('manufacturer', c) === 'Excess stock') && f('manufacturer', 'MAT-NO-RECORDED-USE'), 'EX3d manufacturer: the eight slowing coupling lines are excess; components no product uses have no recorded use');
ok(() => mf.rd.overall === 'ready' && mf.rel.every(r => r.status === 'ok'), 'EX3e manufacturer: every analysis ready and every file joins (items, bills of materials, stock, sales, orders)');
// 4. messy pet shop
const ms = out['messy-pet-shop'], rel = ms.rel.map(r => r.message).join(' | '), chk = ms.chk.map(c => c.text).join(' | ');
ok(() => /WC007/.test(rel) && /match only if spaces, capitals, dashes or leading zeros are ignored/.test(rel), 'EX4a messy shop: a code written differently in the sales file (WC007 for WC-007) is found and explained', rel);
ok(() => /SUP2/.test(rel) && ms.prof.sheets.find(s => s.name === 'stock').dupRows === 1, 'EX4b messy shop: the repeated stock row and the duplicated supplier are found');
ok(() => /4 of 26 items in stock have no cost/.test(chk) && /negative stock/.test(chk) && /Sales cover 9 months/.test(chk), 'EX4c messy shop: missing costs, negative stock and the short sales history are explained', chk);
ok(() => ms.prof.sheets.find(s => s.name === 'sales').cols.find(c => c.name === 'date').issues.some(x => /more than one way/.test(x)) && ms.prof.sheets.find(s => s.name === 'stock').issues.length + ms.prof.sheets.find(s => s.name === 'stock').cols.reduce((a, c) => a + c.issues.length, 0) > 0, 'EX4d messy shop: dates written three ways and the untidy stock sheet are flagged in the profile');
ok(() => ms.G.history.level === 'short12' && f('messy-pet-shop', 'DATA-HISTORY') && f('messy-pet-shop', 'DATA-HIGH') && ms.rd.overall === 'limited', 'EX4e messy shop: the engine still runs, with the short-history warning, the data issues and readiness "Ready with limitations"');
ok(() => { const p = L.prepare(ms.wb, ms.plan, ms.o).sheets.Inventory.rows; return !p.some(r => /^TOTAL$/i.test(String(r.Item_ID))); }, 'EX4f messy shop: the TOTAL row is left out');
// missing stock cost (13 Dec 2026): taken from the product list, never zero, never estimated
ok(() => COST['pet-shop'].filled === 25 && out['pet-shop'].e.result.fg.every(x => typeof x.cost === 'number' && x.cost > 0) && out['pet-shop'].e.result.fg.find(x => x.id === 'PS-1003').cost === 31.5, 'EXC1 pet shop: its stock count has no cost, so all 25 stock lines take the product list\'s cost price (grain-free dog food £31.50)', COST['pet-shop']);
ok(() => COST['messy-pet-shop'].stillMissing >= 1 && out['messy-pet-shop'].e.result.fg.some(x => x.cost == null), 'EXC2 messy shop: products with no cost anywhere stay unknown (blank, never £0)', COST['messy-pet-shop']);
ok(() => COST.manufacturer.filled === 0, 'EXC3 manufacturer: its stock already carries costs, so nothing is filled', COST.manufacturer);
// 5-6. the GREEN and RED examples (13 Dec 2026). The quality decision itself is made on the built report and is checked
// end to end in platform/tests/automation.test.mjs; here: the data is what each claims to be
ok(() => out['garden-centre'].rd.overall === 'ready' && out['garden-centre'].rel.every(r => r.status === 'ok') && out['garden-centre'].sum.toConfirm === 0 && COST['garden-centre'].stillMissing === 0, 'EX5a garden centre: every analysis ready, every file joins, no match needs a person, every stock line costed');
ok(() => out['garden-centre'].e.result.fg.length === 40 && (out['garden-centre'].e.result.months || []).length === 24, 'EX5b garden centre: 40 products and 24 months of sales analysed');
ok(() => out['new-gift-shop'].rd.overall === 'more-info' && out['new-gift-shop'].rd.items.find(i => i.id === 'forecast').status === 'more-info', 'EX6 new gift shop: 3 months of sales; SCIE says forecasts need more history (the platform does not release a report)');
const man = GEN.manifest(list); ok(() => man.length === 6 && man.every(m => m.files.length && m.expect.length && m.label && m.quality), 'EXG3 the manifest the portal shows lists files, contents, gaps and expected findings for each business');
console.log(`\nexamples: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
