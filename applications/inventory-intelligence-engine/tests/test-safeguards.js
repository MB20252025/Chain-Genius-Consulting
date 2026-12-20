// Financial safeguards (owner approval 12 Dec 2026; KNOWN-LIMITATIONS 32a-c): money figures that missing data would make
// misleading are qualified or withheld; the engine's calculations, ordering rules and baselines are unchanged.
// Targeted checks on Northstar variants (fictional data), the cases measured before approval:
//   F1 complete data: findings exactly as before (no safeguard finding, excess title unchanged)
//   F2-F4 unit costs: a blank cost on a non-excess item, on an excess item ("at least"), and no costs (quantity-only finding)
//   F5-F9 bill of materials: materials missing from it (usage not recorded), a gap under 5% (warning, confidence reduced), 5% or
//      more (quantities and values withheld), no bill of materials (material findings withheld), a constructed obsolete material
//   F10-F11 short sales history: 6 months (Monitor, Medium cap) and 3 months (Act this week, Low cap)
//   F12 a retailer (no materials) is unaffected by the bill-of-materials rule; F13 the report and Health Check use the safeguards
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-customer-resources.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.resolve(__dirname, '..'), FIX = path.join(__dirname, 'fixtures');
let pass = 0, fail = 0;
const ok = (c, m) => { let v = false, why = '';
  try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { why = ' [threw: ' + (e && e.message ? e.message : String(e)) + ']'; }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + why); };
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
vm.runInContext(['calculations', 'forecasting', 'app', 'excel-import', 'engine/engine-api'].map(n => read('js/' + n + '.js')).join('\n') +
  ';globalThis.__E=CGEngine;globalThis.__S=CGShared;globalThis.__setR=r=>{R=r};globalThis.__mrp=()=>mrp();globalThis.__R=()=>R;', ctx, { filename: 'engine' });
ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
vm.runInContext(read('js/import/customer-matching.js'), ctx, { filename: 'customer-matching.js' });
const X = ctx.XLSX, E = ctx.__E, SH = ctx.__S;
const NS = path.join(FIX, 'northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const load = () => X.read(fs.readFileSync(NS), { cellDates: true });
const rt = wb => X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true });
const rows = (wb, n) => X.utils.sheet_to_json(wb.Sheets[n], { defval: null, raw: true });
const heads = ws => (X.utils.sheet_to_json(ws, { header: 1, defval: null })[0] || []);
const put = (wb, n, rs, h) => { wb.Sheets[n] = rs.length ? X.utils.json_to_sheet(rs, { cellDates: true, header: h }) : X.utils.aoa_to_sheet([h]); };
const run = wb => { const e = E.runEngine({ workbook: rt(wb) }); ctx.__setR(e.result); const mr = ctx.__mrp(); return { e, mr, F: SH.findingsModel(), R: ctx.__R() }; };
const sig = r => JSON.stringify({ mrp: r.mr.map(x => [x.x.id, x.st, x.qty, x.val, x.by, x.act]), fg: r.e.result.fg.map(x => [x.id, x.sev, x.cat, x.oh]), t: r.F.totals, f: r.F.rows.map(x => x.id + ':' + x.title) });
const ids = r => r.F.rows.map(x => x.id);


const hds = (wb, n) => heads(wb.Sheets[n]);
const drop = (w, n, cols) => { const h = hds(w, n).filter(c => !cols.includes(c)); put(w, n, rows(w, n).map(r => { const o = {}; h.forEach(k => { o[k] = r[k]; }); return o; }), h); };
const V = mod => { const w = load(); if (mod) mod(w); const r = run(w); return Object.assign(r, { G: SH.safeguards(), f: id => r.F.rows.find(x => x.id === id), ids: r.F.rows.map(x => x.id) }); };
const CRk = { High: 0, Medium: 1, Low: 2 }, atMost = (c, lv) => CRk[c] >= CRk[lv];
const months = (w, k) => { const d = rows(w, 'Demand History'), ms = [...new Set(d.map(r => +new Date(r.Month_Start)))].sort((a, b) => a - b).slice(-k); put(w, 'Demand History', d.filter(r => ms.includes(+new Date(r.Month_Start))), hds(w, 'Demand History')); };
const noBomFor = skus => w => { const s = new Set(skus); put(w, 'BOM', rows(w, 'BOM').filter(x => !s.has(x.SKU)), hds(w, 'BOM')); };

const B = V();
ok(() => B.G.bom.level === 'ok' && B.G.history.level === 'ok' && !B.G.excess.changed && !B.ids.some(i => /^(DATA-BOM|DATA-HISTORY|MAT-)/.test(i)) && B.f('EXCESS').title === '£106,934 of stock is above 90 days of need', 'F1: complete data: no safeguard applies and the findings are as before');
const excessFG = (B.e.result.fg.find(x => x.exVal > 0) || {}).id;
{ const r = V(w => { const i = rows(w, 'Inventory'); const k = i.findIndex(x => !B.e.result.fg.concat(B.e.result.rm).some(y => y.id === x.Item_ID && y.exVal > 0)); i[k].Unit_Cost_GBP = null; put(w, 'Inventory', i, hds(w, 'Inventory')); });
  ok(() => r.f('EXCESS') && /^£106,934 of stock/.test(r.f('EXCESS').title), 'F2: a blank unit cost on an item with no excess no longer removes the excess finding'); }
{ const r = V(w => { const p = rows(w, 'Products'), i = rows(w, 'Inventory'); p.forEach(x => { if (x.SKU === excessFG) x.Standard_Cost_GBP = null; }); i.forEach(x => { if (x.Item_ID === excessFG) x.Unit_Cost_GBP = null; }); put(w, 'Products', p, hds(w, 'Products')); put(w, 'Inventory', i, hds(w, 'Inventory')); });
  ok(() => r.f('EXCESS') && /^At least £/.test(r.f('EXCESS').title) && /no unit cost and is not included/.test(r.f('EXCESS').impact) && r.G.excess.noCost.includes(excessFG), 'F3: an excess item without a cost gives an "at least" figure that names the item left out'); }
{ const r = V(w => { [['Products', 'Standard_Cost_GBP'], ['Materials', 'Standard_Cost_GBP'], ['Inventory', 'Unit_Cost_GBP'], ['Purchase Orders', 'Unit_Cost_GBP']].forEach(([n, c]) => drop(w, n, [c])); });
  ok(() => r.f('EXCESS') && /items? holds? more than 90 days of need$/.test(r.f('EXCESS').title) && r.f('EXCESS').stakeGBP === null && /Value not available/.test(r.f('EXCESS').impact), 'F4: no unit costs: a quantity-only excess finding, never a £ figure'); }
{ const r = V(w => { const b = rows(w, 'BOM'), m = [...new Set(b.map(x => x.Material_ID))], d = new Set(m.filter((x, i) => i % 3 === 0)); put(w, 'BOM', b.filter(x => !d.has(x.Material_ID)), hds(w, 'BOM')); });
  ok(() => r.f('MAT-USAGE-NOT-RECORDED') && r.G.bom.unrec.length === 34 && r.f('EXCESS').stakeGBP < 110000 && /Not assessed: usage not recorded/.test(r.f('MAT-USAGE-NOT-RECORDED').why), 'F5: materials missing from the bill of materials (bought recently) are "usage not recorded" and left out of excess (was £658,199)'); }
{ const r = V(noBomFor(['FG050']));
  ok(() => r.G.bom.level === 'warn' && r.f('DATA-BOM') && /less than 5%/.test(r.f('DATA-BOM').why) && /cannot be confirmed as covered/.test(r.f('DATA-BOM').why) && r.F.rows.filter(o => /^SUPPLY-/.test(o.id)).every(o => atMost(o.confidence, 'Medium') && /may be higher than shown/.test(o.limits)) && !r.f('DATA-HIGH'), 'F6: a gap under 5%: named products, reduced confidence and the understatement explained; no duplicate data issue'); }
{ const r = V(noBomFor(['FG001', 'FG002', 'FG003', 'FG004', 'FG005'])), sup = r.F.rows.filter(o => /^SUPPLY-/.test(o.id));
  ok(() => r.G.bom.level === 'withhold' && sup.length && sup.every(o => /quantities withheld/.test(o.title) && o.spendGBP === null && (o.items || []).every(i => i.qty === null && i.valGBP === null) && /Order quantities and values withheld/.test(o.impact)) && /^At least £/.test(r.f('EXCESS').title) && /withheld/.test(r.f('DATA-BOM').why), 'F7: 5% or more: material quantities, order values and material excess withheld'); }
{ const r = V(w => put(w, 'BOM', [], hds(w, 'BOM')));
  ok(() => r.G.bom.level === 'nobom' && !r.ids.some(i => /^SUPPLY-/.test(i)) && /cannot assess your materials/.test(r.f('DATA-BOM').title) && /products only|Materials are not included/.test(r.f('EXCESS').impact), 'F8: no bill of materials: material ordering findings withheld, with a data finding'); }
{ const r = V(w => { const m = rows(w, 'Materials'); m.push(Object.assign({}, m[0], { Material_ID: 'RM999', Material_Name: 'Constructed obsolete material' })); put(w, 'Materials', m, hds(w, 'Materials')); const i = rows(w, 'Inventory'); i.push(Object.assign({}, i.find(x => x.Item_ID === 'RM001'), { Item_ID: 'RM999', On_Hand_Qty: 400 })); put(w, 'Inventory', i, hds(w, 'Inventory')); });
  ok(() => r.f('MAT-NO-RECORDED-USE') && r.G.bom.noUse.map(x => x.id).join() === 'RM999' && /possibly obsolete/.test(r.f('MAT-NO-RECORDED-USE').impact) && !/RM999/.test(r.f('EXCESS').affected), 'F9: a material in no bill of materials and not bought for 12 months is "no recorded use", shown separately from excess'); }
{ const r = V(w => months(w, 6));
  ok(() => r.f('DATA-HISTORY') && r.f('DATA-HISTORY').tier === 'Monitor' && ['EXCESS', 'FG-CRITICAL'].every(id => !r.f(id) || atMost(r.f(id).confidence, 'Medium')), 'F10: 6 months of sales: a Monitor warning and demand-based confidence at most Medium'); }
{ const r = V(w => months(w, 3));
  ok(() => r.f('DATA-HISTORY').tier === 'Act this week' && atMost(r.f('EXCESS').confidence, 'Low') && /rough indications/.test(r.f('DATA-HISTORY').why), 'F11: 3 months of sales: an Act this week warning and demand-based confidence Low'); }
{ const r = V(w => { const fg = new Set(rows(w, 'Products').map(x => x.SKU)); ['Materials', 'BOM', 'Production Orders', 'Purchase Orders'].forEach(n => put(w, n, [], hds(w, n))); put(w, 'Inventory', rows(w, 'Inventory').filter(x => fg.has(x.Item_ID)), hds(w, 'Inventory')); });
  ok(() => r.G.bom.level === 'none' && !r.f('DATA-BOM') && !r.f('MAT-USAGE-NOT-RECORDED'), 'F12: a retailer (no materials) is unaffected by the bill-of-materials rule'); }
// F13 (behavioural since 20 Dec 2026; was a source-text check): the Health Check overview and the Diagnostic report are drawn by
// SCIE's own screen code; with no unit costs both show the safeguard note and give no excess value; with complete data, neither.
['views/contract', 'views/areas', 'ui/format', 'ui/components', 'ui/screens'].forEach(n => vm.runInContext(read('js/' + n + '.js'), ctx, { filename: n + '.js' }));
const screen = (key, filters) => { const S = ctx.CGVM.source(), [a, s] = key.split('/'), A = ctx.CGVM.primary(S).concat(ctx.CGVM.NAV.utility).find(x => x.id === a); return ctx.CGScreens.render({ S, area: A, sub: A.subs.find(x => x.id === s), filters: Object.assign({ records: [], actions: {} }, filters) }); };
const tileText = h => { const m = h.match(/data-vm="ov-excess"[^>]*>([\s\S]*?)<\/button>/); return m ? m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ') : ''; }; // the excess tile's own text
ok(() => { V(w => { [['Products', 'Standard_Cost_GBP'], ['Materials', 'Standard_Cost_GBP'], ['Inventory', 'Unit_Cost_GBP'], ['Purchase Orders', 'Unit_Cost_GBP']].forEach(([n, c]) => drop(w, n, [c])); });
  const ov = screen('overview/dashboard'), rep = screen('reports/report', { doc: 'diagnostic' }), full = (V(), [screen('overview/dashboard'), screen('reports/report', { doc: 'diagnostic' })]);
  return [ov, rep].every(h => /scie-safeguard-note/.test(h) && /Read these figures with care/.test(h) && /Potential excess value/.test(tileText(h)) && !/£/.test(tileText(h)) && /unavailable/i.test(tileText(h)))
    && full.every(h => !/scie-safeguard-note/.test(h) && /£\s?[\d,.]+/.test(tileText(h))); },
  'F13: the Health Check and the Diagnostic report, drawn by the screen code: with no unit costs both show the safeguard note and no excess value; with complete data, no note and the £ value');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
