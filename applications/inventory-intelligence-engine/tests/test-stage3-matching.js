// Stage 3, made or bought in (owner approval 12 Dec 2026). An optional Products column "Made_or_Bought": products marked
// "Bought" need no bill of materials, so they no longer count towards the bill-of-materials gap that qualifies or withholds
// material figures. Presentation only: the engine's calculations, quantities and baselines are unchanged.
//   MB1 no column, or a blank column: exactly as before
//   MB2 products without a bill of materials (5% or more of sales) marked Bought: nothing withheld, a note says why
//   MB3 only some of them marked Bought: the rest still count (warning or withholding stays where it applies)
//   MB4 "Made", other words and products that do have a bill of materials: no effect
//   MB5 material quantities identical in every case (the column changes wording, never figures)
//   MB6 the matching screen offers the column (optional) and recognises common export headings
//   EX1-EX3 export layouts: headings documented by Shopify, Xero, Sage 50 and Unleashed are suggested for the right SCIE column;
//      Shopify "Available" (stock after committed orders) is never suggested as quantity on hand
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-stage3-matching.js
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


const mark = (sk, val) => w => { const h = hds(w, 'Products'); if (!h.includes('Made_or_Bought')) h.push('Made_or_Bought');
  put(w, 'Products', rows(w, 'Products').map(r => Object.assign(r, { Made_or_Bought: sk === '*' || sk.includes(r.SKU) ? val : (r.Made_or_Bought ?? null) })), h); };
const both = (...fs) => w => fs.forEach(f => f(w));
const GAP = ['FG001', 'FG002', 'FG003', 'FG004', 'FG005'];
const qty = r => JSON.stringify(r.mr.map(x => [x.x.id, x.st, x.qty, x.val]));
const base = V(), blank = V(mark('*', null)), withheld = V(noBomFor(GAP)), boughtAll = V(both(noBomFor(GAP), mark(GAP, 'Bought'))), boughtSome = V(both(noBomFor(GAP), mark(['FG001'], 'Bought in')));
ok(() => sig(base) === sig(blank) && base.G.bom.boughtIn === 0 && blank.G.bom.level === base.G.bom.level, 'MB1: no column or a blank column: findings exactly as before');
ok(() => withheld.G.bom.level === 'withhold' && boughtAll.G.bom.level === 'ok' && boughtAll.G.bom.boughtIn === 5 && !boughtAll.f('DATA-BOM') && !boughtAll.F.rows.some(o => /quantities withheld/.test(o.title)) && boughtAll.G.notes.some(n => /5 products are marked as bought in/.test(n)), 'MB2: the same gap marked Bought: nothing withheld, and a note says why');
ok(() => !boughtAll.F.rows.some(o => o.id === 'DATA-HIGH' && /Products with no BOM/.test(o.affected)), 'MB2b: bought-in products are not reported as a serious data issue');
ok(() => boughtSome.G.bom.boughtIn === 1 && boughtSome.G.bom.noBom.length === 4 && ['warn', 'withhold'].includes(boughtSome.G.bom.level) && boughtSome.f('DATA-BOM') && boughtSome.G.bom.share < withheld.G.bom.share, 'MB3: only some marked Bought: the others still count');
const made = V(both(noBomFor(GAP), mark(GAP, 'Made'))), junk = V(both(noBomFor(GAP), mark(GAP, 'maybe'))), hasBom = V(mark(['FG010', 'FG011'], 'Bought'));
ok(() => made.G.bom.level === 'withhold' && junk.G.bom.level === 'withhold' && made.G.bom.boughtIn === 0 && sig(hasBom) === sig(base) && hasBom.G.bom.boughtIn === 0, 'MB4: "Made", other words, and bought-in products that have a bill of materials change nothing');
ok(() => qty(blank) === qty(base) && qty(boughtAll) === qty(withheld) && qty(boughtSome) === qty(withheld) && qty(made) === qty(withheld), 'MB5: material quantities identical whatever the column says');
const M = ctx.CGMap, col = M.SPEC.find(s => s.sheet === 'Products').cols.find(c => c.name === 'Made_or_Bought');
ok(() => col && col.need === 'optional' && ['Make/Buy', 'Made or bought', 'Bought in'].every(h => M.logic.suggestCol(col, [h, 'Description']).pick === h || M.logic.suggestCol(col, [h, 'Description']).suggest === h), 'MB6: matching offers the optional column and recognises common headings');
const sug = (sheet, hs) => { const sp = M.SPEC.find(s => s.sheet === sheet), out = {}; sp.cols.forEach(c => { const g = M.logic.suggestCol(c, hs); if (g.pick || g.suggest) out[c.name] = g.pick || g.suggest; }); return out; };
const shopProducts = sug('Products', ['Handle', 'Title', 'Option1 Name', 'Option1 Value', 'Variant SKU', 'Variant Inventory Qty', 'Variant Price', 'Cost per item', 'Status']);
const xero = sug('Products', ['*ItemCode', 'ItemName', 'PurchasesDescription', 'PurchasesUnitPrice', 'PurchasesAccount', 'SalesDescription', 'SalesUnitPrice', 'SalesAccount']);
const sage = sug('Products', ['Item ID', 'Item Description']), unl = sug('Products', ['*Product Code', '*Product Description', 'Default Purchase Price', 'Default Sell Price', 'Minimum Order Quantity']);
ok(() => shopProducts.SKU === 'Variant SKU' && shopProducts.Product_Name === 'Title' && shopProducts.Selling_Price_GBP === 'Variant Price' && shopProducts.Standard_Cost_GBP === 'Cost per item'
  && xero.SKU === '*ItemCode' && xero.Product_Name === 'ItemName' && xero.Standard_Cost_GBP === 'PurchasesUnitPrice' && xero.Selling_Price_GBP === 'SalesUnitPrice'
  && sage.SKU === 'Item ID' && sage.Product_Name === 'Item Description' && unl.SKU === '*Product Code' && unl.Standard_Cost_GBP === 'Default Purchase Price' && unl.Selling_Price_GBP === 'Default Sell Price' && unl.Minimum_Order_Qty === 'Minimum Order Quantity', 'EX1: product exports from Shopify, Xero, Sage 50 and Unleashed: code, name, cost and price suggested correctly');
const shopInv = sug('Inventory', ['Handle', 'Title', 'SKU', 'Location', 'Incoming (not editable)', 'Unavailable (not editable)', 'Committed (not editable)', 'Available (not editable)', 'On hand (current)', 'On hand (new)']);
ok(() => shopInv.Item_ID === 'SKU' && shopInv.On_Hand_Qty === 'On hand (current)' && !Object.values(shopInv).includes('Available (not editable)'), 'EX2: Shopify inventory export: on hand (current) suggested, never "Available"');
const shopOrders = sug('Demand History', ['Name', 'Created at', 'Lineitem quantity', 'Lineitem name', 'Lineitem price', 'Lineitem sku']);
ok(() => shopOrders.Month_Start === 'Created at' && shopOrders.Units_Sold === 'Lineitem quantity' && shopOrders.SKU === 'Lineitem sku', 'EX3: Shopify order export: date, quantity and product code suggested (summed by month with the order-lines option)');
console.log(`\nstage3-matching: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
