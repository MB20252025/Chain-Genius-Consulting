// Root cause and consequence investigator (owner brief 31 Dec 2026): js/analysis/investigate.js. Rule-based: it reads results SCIE has
// already made. These checks close the gaps the brief names: unsupported causal claims, money counted twice, restricted calculations
// (calculated safety stock and reorder points), and how confirmed causes, contributing factors and possible risks are told apart.
// Fictional demonstration businesses only; synthetic checks of the rules, not real-world validation.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-investigate.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') + ';globalThis.__E=CGEngine;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js', 'js/analysis/demand-signals.js', 'js/analysis/exposure.js', 'js/analysis/investigate.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel, E = ctx.__E, RS = ctx.CGResale, IV = ctx.CGInvestigate, GEN = require(path.join(APP, 'examples', 'generate.js'));
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
function combine(files) { const wb = X.utils.book_new(), multi = files.length > 1, used = new Set();
  for (const f of files) { const csv = /\.csv$/i.test(f.name), w = csv ? I.readCsv(f.buf.toString('utf8')) : X.read(f.buf, { cellDates: true }), names = w.SheetNames.filter(n => n !== 'Read me'), base = f.name.replace(/\.[^.]+$/, '');
    for (const sn of names) { let nm = (multi && names.length > 1 ? `${base.slice(0, 14)} - ${sn}` : multi ? base : sn).replace(/[\\/?*[\]:]/g, ' ').slice(0, 31); while (used.has(nm)) nm = nm.slice(0, 29) + '_2'; used.add(nm); X.utils.book_append_sheet(wb, w.Sheets[sn], nm); } }
  return rt(wb); }
// an example business prepared as the portal prepares it, then every analysis the report runs, then the investigator
function example(id) { const b = GEN.build().find(x => x.id === id), wb = combine(GEN.toBuffers(X, b)), plan = L.initialPlan(wb); I.propose(wb, plan);
  plan.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const o = Object.assign({ gbp: true }, b.matching), poP = plan.find(p => p.sheet === 'Purchase Orders'), engPlan = plan.map(p => p === poP ? Object.assign({}, p, { src: L.SKIP }) : p);
  const split = poP ? RS.split(L.prepare(wb, plan, o).sheets) : null, book0 = L.build(wb, engPlan, o);
  if (split) X.utils.book_append_sheet(book0, X.utils.json_to_sheet(split.rows, { header: split.header, cellDates: true }), RS.SHEET);
  const book = rt(book0), R = E.runEngine({ workbook: book }).result, sup = book.Sheets.Suppliers ? X.utils.sheet_to_json(book.Sheets.Suppliers, { defval: null }) : [], sl = {}, sn = {};
  sup.forEach(r => { sl[r.Supplier_ID] = r.Standard_Lead_Time_Days; sn[r.Supplier_ID] = r.Supplier_Name; });
  const A = split ? RS.analyse(R, X.utils.sheet_to_json(book.Sheets[RS.SHEET], { defval: null }), { supplierLead: sl, supplierNames: sn }) : null, oo = {};
  ((A && A.rows) || []).forEach(r => { if (r.onOrder != null) oo[r.id] = r.onOrder; });
  const D = ctx.CGDemand.analyse(R, { onOrder: oo }), S = ctx.CGExposure.summarise({ engine: R, resale: A, demand: D }); ctx.__setR(R);
  const feas = ctx.feas(); // read now: feas() reads the engine's current result, and the next example replaces it
  return { R, A, D, S, feas, run: (extra = {}) => IV.investigate(Object.assign({ engine: R, resale: A, demand: D, feasibility: feas }, extra)) }; }
const ex = {}; for (const id of ['pet-shop', 'builders-merchant', 'manufacturer', 'garden-centre']) ex[id] = example(id);
const all = v => v.problems.flatMap(p => p.factors), money = v => v.problems.filter(p => p.consequence.value != null);

// 1. restricted calculations: never read, never shown
ok(!/\.(ssR|ropR|ropGap|ssU|ropU|why)\b/.test(read('js/analysis/investigate.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'IV1 the investigator never reads the calculated safety stock or reorder points (ssR, ropR, ropGap, ssU, ropU) or the engine\'s "why" text that quotes them');
for (const [id, e] of Object.entries(ex)) { const R2 = Object.assign({}, e.R, { fg: e.R.fg.map(x => Object.assign({}, x, { ssR: 424242.42, ropR: 515151.51, ropGap: 6161.61, why: 'calculated ROP is 7171.71' })), rm: (e.R.rm || []).map(x => Object.assign({}, x, { ssR: 424242.42, ropR: 515151.51, ropGap: 6161.61, why: 'calculated ROP is 7171.71' })) });
  const out = JSON.stringify(IV.investigate({ engine: R2, resale: e.A, demand: e.D, feasibility: e.feas })) + IV.reportHtml(IV.investigate({ engine: R2, resale: e.A, demand: e.D, feasibility: e.feas }));
  ok(!/424242|515151|6161\.61|7171|calculated ROP|SCIE-calculated/i.test(out), `IV2 ${id}: with sentinel values in every restricted field, none reaches the investigation or its report section`); }
// 2. money: each product in one problem only, one amount per problem from a figure SCIE already shows, never a grand total
for (const [id, e] of Object.entries(ex)) { const v = e.run(), seen = v.problems.flatMap(p => p.products);
  ok(seen.length === new Set(seen).size, `IV3 ${id}: no product appears in two problems (${v.problems.length} problems)`, v.problems.map(p => p.products));
  ok(!/total|altogether|in all/i.test(IV.reportHtml(v)) && v.problems.every(p => !('total' in p)), `IV4 ${id}: no grand total of different kinds of money`); }
{ const b = ex['builders-merchant'], v = b.run(), sx = b.S.items.find(i => i.key === 'stockout'), sp = v.problems.filter(p => p.consequence.from === 'RS-STOCKOUT-GAP');
  ok(sx && Math.abs(sp.reduce((q, p) => q + p.consequence.value, 0) - sx.value) < 0.01 && sp.reduce((q, p) => q + p.products.length, 0) === sx.products, 'IV5 builders\' merchant: the stock-out problems carry exactly the exposure summary\'s sales at risk (no more, no less) over the same 14 products', { sx, sp: sp.map(p => [p.products.length, p.consequence.value]) });
  ok(v.problems.every(p => p.consequence.value == null || ['Estimate', 'Calculated', 'Recorded'].includes(p.consequence.basis) && p.consequence.measure), 'IV6 every amount says what it measures and whether it is recorded, calculated or an estimate'); }
// 3. causes only where the records show them
{ const v = ex['pet-shop'].run(), dog = v.problems.find(p => p.products.includes('PS-1003')), k = (t, re) => dog.factors.find(f => f.kind === t && re.test(f.text));
  ok(dog && k('cause', /6 days of sales against a 12-day lead time measured from your own orders/) && k('cause', /No purchase order is open/) && k('contributing', /Brightpaw Wholesale often delivers late: 39% of 36 orders/) && k('risk', /only from Brightpaw Wholesale/),
    'IV7 pet shop: grain-free dog food: confirmed causes (6 days of stock against the 12-day lead time measured from its orders; nothing on order), contributing (Brightpaw late on 39% of 36 orders), possible risk (single, often-late supplier)', dog); }
{ const e = ex['builders-merchant'], v = e.run(), lateIds = new Set((e.A.findings.find(f => f.id === 'RS-SUPPLIER-LATE') || { items: [] }).items.map(s => s.name || s.id));
  ok(all(v).filter(f => /often delivers late/.test(f.text)).every(f => [...lateIds].some(n => f.text.includes(n))), 'IV8 a supplier is called late only when SCIE\'s own supplier finding (RS-SUPPLIER-LATE) names it', [...lateIds]);
  const plaster = v.problems.find(p => /plaster/i.test(p.title));
  ok(plaster && !plaster.factors.some(f => /late|demand|sales over/i.test(f.text)) && /may not arrive before stock runs low/.test(plaster.consequence.text) && !/likely to run out/.test(plaster.consequence.text), 'IV9 NEGATIVE: a product due for reorder whose stock still covers its lead time is not said to be "likely to run out", and no supplier or demand cause is invented', plaster); }
{ const e = ex['pet-shop'], A2 = JSON.parse(JSON.stringify(e.A)); A2.findings = A2.findings.filter(f => !['RS-SUPPLIER-LATE', 'RS-DEPENDENCY-RISK'].includes(f.id)); A2.rows.forEach(r => { r.ltAssumed = true; r.ltSource = 'Assumed'; });
  const v = IV.investigate({ engine: e.R, resale: A2, demand: e.D, feasibility: e.feas }), dog = v.problems.find(p => p.products.includes('PS-1003'));
  ok(dog && !dog.factors.some(f => /late|only from/.test(f.text)) && dog.factors.find(f => /lead time/.test(f.text)).kind === 'risk' && /assumed/.test(dog.factors.find(f => /lead time/.test(f.text)).text), 'IV10 NEGATIVE: without the supplier findings no lateness is claimed; with an assumed lead time the shortfall is a possible risk, not a confirmed cause', dog); }
ok(() => { const v = IV.investigate({ engine: { fg: [{ id: 'Q', name: 'Quiet product', sev: 3, cover: 40, lt: 7, ltSrc: 'Supplied' }] }, resale: null, demand: null }); return v.problems.length === 0; }, 'IV11 NEGATIVE: a problem with nothing in the records to explain it is not given an invented explanation (left to SCIE\'s own finding)');
ok(() => { const v = ex['garden-centre'].run(); return Array.isArray(v.problems) && Array.isArray(v.connections); }, 'IV12 a business with no purchase orders: no reseller results, no error');
// 4. manufacturing: materials holding up production, from SCIE's feasibility check, and the products they go into
{ const v = ex.manufacturer.run(), m = v.problems.filter(p => p.area === 'make');
  ok(m.length >= 1 && m.every(p => p.factors[0].kind === 'cause' && /production orders? (is|are) held up/.test(p.factors[0].text)) && m.every(p => p.factors.length <= 6), 'IV13 manufacturer: each material problem starts from the production orders SCIE\'s feasibility check records as held up', m.map(p => p.title));
  ok(m.every(p => /have stock for now|could go unfilled/.test(p.consequence.text) && p.consequence.value == null), 'IV14 manufacturer: the consequence says whether the products it goes into are already low (no amount is invented for lost production)'); }
// 5. the report section
{ const h = IV.reportHtml(ex['pet-shop'].run());
  ok(/Why these problems are happening/.test(h) && /Confirmed cause/.test(h) && /Contributing factor/.test(h) && /Possible risk/.test(h) && /not added together/.test(h), 'IV15 the report section explains the three kinds of factor and that amounts are not added together');
  ok(IV.reportHtml({ problems: [], connections: [] }) === '', 'IV16 nothing to explain: no section'); }
console.log('-- Every factor traced back to the record it names (1 Jan 2027)');
for (const [id, e] of Object.entries(ex)) { const v = e.run(), rows = new Map(((e.A && e.A.rows) || []).map(r => [r.id, r])), fg = new Map((e.R.fg || []).concat(e.R.rm || []).map(x => [x.id, x]));
  const finds = ((e.A && e.A.findings) || []).concat((e.D && e.D.findings) || []), F = k => finds.find(f => f.id === k), sup = pid => { const r = rows.get(pid); return r && (r.onlySupplier || r.supplier); };
  const bad = [];
  for (const p of v.problems) for (const f of p.factors) for (const src of f.from) { const mat = p.area === 'make' ? p.key.replace(/^material-/, '') : null, ps = mat ? [mat] : p.products || [];
    let okk;
    if (/^(RS|DM)-/.test(src)) { const fi = F(src); okk = !!fi && ps.every(pid => (fi.items || []).some(i => i.id === pid || (sup(pid) && (i.id === sup(pid) || i.supplier === sup(pid))))); }
    else if (src === 'stock and lead time') okk = ps.every(pid => { const x = fg.get(pid), r = rows.get(pid) || {}, lt = r.lt != null ? r.lt : x && x.lt; return x && x.d > 0 && lt > 0 && x.av / x.d < lt + 0.5; });
    else if (src === 'open purchase orders') okk = ps.every(pid => { const r = rows.get(pid), x = fg.get(pid); return mat ? !!x && !(x.ooI > 0) : !!r && !(r.onOrder > 0) && !(r.openOrders > 0); });
    else if (src === 'reorder-point check') okk = ps.every(pid => (fg.get(pid) || {}).verdict === 'Existing ROP insufficient');
    else if (src === 'excess stock') okk = ps.every(pid => (fg.get(pid) || {}).exVal > 0);
    else if (src === 'production feasibility') okk = ps.every(mid => ((e.feas && e.feas.rows) || []).some(o => o.status === 'Material shortage' && (o.bl || []).some(b => b.id === mid)));
    else if (src === 'supplier performance') okk = ps.every(mid => { const m = fg.get(mid), s2 = m && (e.R.sup || []).find(q => q.id === m.sup); return !!s2 && s2.otd < 0.8 && s2.nOtd >= 5; });
    else okk = false;
    if (!okk) bad.push([p.key, f.kind, src, f.text.slice(0, 60)]); }
  ok(() => !bad.length, `IV17 ${id}: every confirmed cause, contributing factor and risk is backed by the record it names, for every product in its problem (${v.problems.reduce((n, p) => n + p.factors.length, 0)} factors)`, bad); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
