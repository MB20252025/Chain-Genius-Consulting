// Decision-sensitivity checker (owner brief 31 Dec 2026): js/analysis/sensitivity.js. It reports only data gaps that could change an
// ordering decision (order now or not yet), at most five per report. These checks close the gaps the brief names: a claimed change
// that the reseller analysis itself would not make, restricted calculations read or shown, unsupported ranges, and an uncapped list.
// Fictional demonstration businesses only; synthetic checks of the rules, not real-world validation.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-sensitivity.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') + ';globalThis.__E=CGEngine;globalThis.__setR=r=>{R=r};', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js', 'js/resale/resale-ordering.js', 'js/analysis/demand-signals.js', 'js/analysis/exposure.js', 'js/analysis/sensitivity.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel, E = ctx.__E, RS = ctx.CGResale, SN = ctx.CGSensitivity, GEN = require(path.join(APP, 'examples', 'generate.js'));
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
  const poRows = split ? X.utils.sheet_to_json(book.Sheets[RS.SHEET], { defval: null }) : null, opts = { supplierLead: sl, supplierNames: sn }, A = split ? RS.analyse(R, poRows, opts) : null;
  return { R, A, poRows, opts, run: (extra = {}) => SN.check(Object.assign({ engine: R, resale: A, poRows, opts, analyse: RS.analyse }, extra)) }; }
const ex = {}; for (const id of ['pet-shop', 'builders-merchant', 'manufacturer', 'garden-centre']) ex[id] = example(id);
const ORDER = s => s === 'Act now' || s === 'Act this week', res = {}; for (const [id, e] of Object.entries(ex)) res[id] = e.run();
const statusOf = (e, fg, rows) => new Map(RS.analyse(Object.assign({}, e.R, { fg }), rows || e.poRows, e.opts).rows.map(r => [r.id, r.status]));

console.log('-- 1. Restricted calculations: never read, never shown');
ok(!/\.(ssR|ropR|ropGap|ssU|ropU|why)\b/.test(read('js/analysis/sensitivity.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')), 'SN1 the checker never reads the calculated safety stock or reorder points, or the engine\'s "why" text');
ok(() => Object.values(res).every(v => !v || !/safety stock|reorder point|ROP\b|SafetyRecalc|ROPRecalc/i.test(JSON.stringify(v) + SN.reportHtml(v))), 'SN2 nothing it shows mentions safety stock or reorder points');

console.log('-- 2. Every reported change is one the reseller analysis itself would make');
ok(() => Object.values(res).every(v => !v || v.items.every(i => ORDER(i.now) !== (i.could === 'order now'))), 'SN3 each item changes the decision (order now against not yet)', res);
{ const e = ex['builders-merchant'], v = res['builders-merchant'], dm = v.items.filter(i => i.kind === 'demand');
  ok(() => dm.length > 0, 'SN4 the builders merchant has decisions that its own sales variation could change', v.items);
  ok(() => dm.every(i => { const x = e.R.fg.find(f => f.id === i.id), k = ORDER(i.now) ? -1 : 1, f = 1 + k * Math.min(0.6, x.cv);
    return ORDER(statusOf(e, [Object.assign({}, x, { d: x.d * f, m: x.m * f })]).get(i.id)) === (i.could === 'order now'); }), 'SN5 each demand change is reproduced by running the reseller analysis with that sales rate', dm);
  ok(() => dm.every(i => /usually vary by about \d+%/.test(i.text)), 'SN6 the range is the product\'s own recorded month-to-month variation, stated'); }
{ const e = ex.manufacturer, v = res.manufacturer, as = v.items.filter(i => i.kind === 'assumed lead time');
  ok(() => as.length > 0, 'SN7 assumed lead times near a decision are flagged', v.items);
  ok(() => as.every(i => { const x = e.R.fg.find(f => f.id === i.id), n = +i.text.match(/really (\d+) days/)[1], other = ORDER(i.now) ? n + 1 : n - 1;
    const at = statusOf(e, [Object.assign({}, x, { lt: n })]).get(i.id), next = statusOf(e, [Object.assign({}, x, { lt: other })]).get(i.id);
    return ORDER(at) === (i.could === 'order now') && ORDER(next) === ORDER(i.now); }), 'SN8 the lead time it names is exactly where the decision changes (checked one day either side with the reseller analysis)', as);
  ok(() => as.every(i => /Confirm the lead time/.test(i.check) && !/1 in 10|deliveries/.test(i.text)), 'SN9 an assumed lead time gets no invented range: only the point where the decision would change'); }
{ const v = res['pet-shop'], lt = v.items.filter(i => i.kind === 'lead time');
  ok(() => lt.length > 0 && lt.every(i => /1 in 10 deliveries from .* took \d+ days or more|last \d+ deliveries took/.test(i.text)), 'SN10 lead-time alternatives come only from recorded deliveries (recent median, or the slowest 1 in 10)', lt); }

console.log('-- 3. Late orders');
{ // the pet shop's products covered by an open order, with that order made late and the stock lowered step by step (and the order also cut to one unit), so that some
  // decisions change without the order and some do not; each is compared with the reseller analysis run without the order
  const e = ex['pet-shop'], snap = +e.R.snap, seen = { yes: 0, no: 0, wrong: [] };
  const open = (sku, p) => { const l = RS.lines([p])[0]; return l && l.sku === sku && l.rec == null && !/^(cancel.*|rejected|void|deleted|received|closed|complete|completed)$/i.test(l.status); };
  for (const r of e.A.rows.filter(q => q.onOrder > 0 && q.status !== 'Not assessed')) for (const k of [1, 0.8, 0.7, 0.6, 0.55, 0.5, 0.45, 0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05]) for (const small of [false, true]) {
    const rows = e.poRows.map(p => open(r.id, p) ? Object.assign({}, p, { Promised_Date: new Date(snap - 5 * 864e5) }, small ? { Ordered_Qty: 1, Received_Qty: 0 } : {}) : p);
    const R2 = Object.assign({}, e.R, { fg: e.R.fg.map(x => x.id === r.id ? Object.assign({}, x, { av: Math.floor(x.av * k), oh: Math.floor(x.oh * k) }) : x) }), x2 = R2.fg.find(x => x.id === r.id);
    const A2 = RS.analyse(R2, rows, e.opts), r2 = A2.rows.find(q => q.id === r.id); if (!r2 || ORDER(r2.status) || r2.status === 'Not assessed' || !(r2.overdueOrders > 0) || r2.actByDays > 28) continue;
    const v = SN.check({ engine: R2, resale: { rows: [r2], suppliers: A2.suppliers }, poRows: rows, opts: e.opts, analyse: RS.analyse }), it = v.items.find(i => i.kind === 'overdue order');
    const without = new Map(RS.analyse(Object.assign({}, R2, { fg: [x2] }), rows.filter(p => !open(r.id, p)), e.opts).rows.map(q => [q.id, q.status])).get(r.id);
    if (ORDER(without)) { seen.yes++; if (!(it && /does not arrive, it would need ordering now/.test(it.text))) seen.wrong.push([r.id, k, without, v.items]); }
    else { seen.no++; if (it) seen.wrong.push([r.id, k, without, it]); } }
  ok(() => seen.yes > 0 && seen.no > 0 && seen.wrong.length === 0, `SN11 an order past its due date is reported exactly when the decision changes without it (${seen.yes} cases would change, ${seen.no} would not)`, seen); }

console.log('-- 4. Only what matters, capped');
ok(() => Object.values(res).every(v => !v || v.items.length <= 5), 'SN13 never more than five per report');
ok(() => { const v = ex['builders-merchant'].run({ cap: 3 }); return v.items.length === 3 && v.more === v.changed - 3; }, 'SN14 the cap can be lowered to three, and the rest are counted, not listed');
ok(() => { const v = res['builders-merchant']; return v.items.every((i, k, a) => k === 0 || !(i.now === 'Act now' && a[k - 1].now !== 'Act now')); }, 'SN15 decisions to act now come first');
ok(() => res['garden-centre'].items.length === 0 && /None of them would change/.test(SN.reportHtml(res['garden-centre'])), 'SN16 when no decision could change, it says so (the garden centre)', res['garden-centre']);
ok(() => res['builders-merchant'].checked <= 40, 'SN17 at most 40 decisions are checked');
ok(() => SN.check({ engine: ex.manufacturer.R, resale: null, analyse: RS.analyse }) === null, 'SN18 no reseller analysis, no check');
{ const t = Date.now(); for (let k = 0; k < 5; k++) ex['builders-merchant'].run(); ok(() => (Date.now() - t) / 5 < 300, 'SN19 a 250-product business is checked in under 300 ms', (Date.now() - t) / 5); }

console.log('-- 4b. Materials (Manufacturing): SCIE\'s own MRP results, checked against the MRP recalculated with the other lead time');
{ const e = ex.manufacturer, R0 = e.R; ctx.__setR(R0); const rows0 = ctx.mrp(), MO = s => s === 'ORDER NOW' || s === 'Order soon';
  const stFor = (ltOf) => { const R2 = Object.assign({}, R0, { rm: R0.rm.map(x => ltOf(x) != null ? Object.assign({}, x, { lt: ltOf(x) }) : x) }); delete R2.memo; ctx.__setR(R2); const m = new Map(ctx.mrp().map(r => [r.x.id, r.st])); ctx.__setR(R0); return m; };
  const v0 = SN.check({ engine: R0, mrpRows: rows0 });
  ok(() => v0 && v0.checked > 0 && v0.checked <= 40 && v0.items.length === 0, `SN21 the manufacturer's material lead times are all supplied by its suppliers, with no measured deliveries: ${v0 && v0.checked} material decisions checked, none reported (nothing in the records to test them against)`, v0);
  // measured deliveries for every material supplier: 40% faster than the supplier's average lead time SCIE used
  const sup = R0.sup.map(q => Object.assign({}, q, { ltA: null, nLt: 8 })), avgLt = new Map(); R0.rm.forEach(x => { if (x.sup) avgLt.set(x.sup, (avgLt.get(x.sup) || []).concat(x.lt)); });
  sup.forEach(q => { const l = avgLt.get(q.id); if (l) q.ltA = Math.max(1, Math.round(l.reduce((t, n) => t + n, 0) / l.length * 0.6)); });
  const R1 = Object.assign({}, R0, { sup }), v1 = SN.check({ engine: R1, mrpRows: rows0 }), ltA = new Map(sup.map(q => [q.id, q.ltA]));
  const after = stFor(x => (ltA.get(x.sup) != null && Math.abs(ltA.get(x.sup) - x.lt) >= Math.max(3, 0.2 * x.lt) ? ltA.get(x.sup) : null)), cands = rows0.filter(r => r.x && typeof r.obDays === 'number' && r.obDays <= 28 && r.st && r.st !== 'Covered' && !r.nc)
    .map(r => ({ r, v: (MO(r.st) ? r.val || 0 : 0) + (r.x.exposed || 0) / 52 })).sort((a, b) => b.v - a.v).slice(0, 40).map(c => c.r);
  ok(() => v1.items.length > 0 && v1.items.length <= 5 && v1.items.every(i => i.area === 'make' && MO(after.get(i.id)) === (i.could === 'order now')), `SN22 with measured material lead times, each reported change is the one SCIE's MRP makes when recalculated with that lead time (${v1.changed} of ${v1.checked})`, v1.items);
  { const big = r => Math.abs(ltA.get(r.x.sup) - r.x.lt) >= Math.max(3, 0.2 * r.x.lt), expect = new Set(cands.filter(r => big(r) && MO(after.get(r.x.id)) !== MO(r.st)).map(r => r.x.id));
    ok(() => v1.changed === expect.size && v1.items.every(i => expect.has(i.id)) && v1.more === v1.changed - v1.items.length, `SN23 every checked material decision that the recalculated MRP changes is found: ${expect.size} expected, ${v1.changed} found (${v1.items.length} shown, the rest counted)`, { expect: [...expect], found: v1.changed }); }
  { const R3 = Object.assign({}, R0, { rm: R0.rm.map(x => Object.assign({}, x, { ltInfo: Object.assign({}, x.ltInfo, { source: 'Assumed' }) })) }), v3 = SN.check({ engine: R3, mrpRows: rows0.map(r => Object.assign({}, r, { x: R3.rm.find(q => q.id === r.x.id) || r.x })) });
    const as = v3.items.filter(i => i.kind === 'assumed lead time');
    ok(() => as.length > 0 && as.every(i => { const n = +i.text.match(/really (\d+) days/)[1], other = MO(i.now) ? n + 1 : n - 1, at = stFor(x => x.id === i.id ? n : null).get(i.id), nx = stFor(x => x.id === i.id ? other : null).get(i.id);
      return MO(at) === (i.could === 'order now') && MO(nx) === MO(i.now); }), 'SN24 an assumed material lead time names exactly the lead time where SCIE\'s MRP changes the decision (recalculated one day either side)', as); }
  { const R4 = Object.assign({}, R0, { sup: R0.sup.map(q => Object.assign({}, q, { ltA: null, nLt: 8 })) }); avgLt.forEach((l, id) => { const q = R4.sup.find(z => z.id === id); if (q) q.ltA = Math.round(l.reduce((t, n) => t + n, 0) / l.length) - 1; });
    ok(() => SN.check({ engine: R4, mrpRows: rows0 }).items.length === 0, 'SN26 a measured lead time a day away from the one SCIE used is not a decision change (3+ days and 20%+ needed)'); }
  { const R5 = Object.assign({}, R1, { rm: R0.rm.map(x => Object.assign({}, x, { ltInfo: Object.assign({}, x.ltInfo, { source: 'Measured' }) })) }), v5 = SN.check({ engine: R5, mrpRows: rows0.map(r => Object.assign({}, r, { x: R5.rm.find(q => q.id === r.x.id) || r.x })) });
    ok(() => v5.items.length === 0, 'SN27 a material whose own lead time is measured is not second-guessed with its supplier\'s average'); }
  ok(() => !/safety stock|reorder point|ssU|ropR|ssR/i.test(JSON.stringify(v1) + SN.reportHtml(v1)), 'SN25 the material results show no safety stock or reorder point'); }

console.log('-- 5. Report section');
{ const v = JSON.parse(JSON.stringify(res['pet-shop'])); v.items[0].name = '<img src=x onerror=alert(1)>'; const h = SN.reportHtml(v);
  ok(() => !/<img/.test(h) && /How sure are the ordering decisions\?/.test(h), 'SN20 the section is headed and its text escaped'); }

console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
