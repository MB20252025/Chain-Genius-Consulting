// Data intelligence for customer files (js/import/data-intel.js; owner brief 12 Dec 2026, section 4): profiling, what each sheet
// probably is, Certain / Likely / Unsure matches with reasons, relationships between files, validation, readiness by analysis,
// and remembered matchings. Reads data only: no calculation is involved.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-data-intel.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx); ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, I = ctx.CGIntel, L = ctx.CGMap.logic;
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 300))); };
const wbOf = sheets => { const w = X.utils.book_new(); for (const [n, a] of Object.entries(sheets)) X.utils.book_append_sheet(w, X.utils.aoa_to_sheet(a), n); return X.read(X.write(w, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); };
const NS = X.read(fs.readFileSync(path.join(APP, 'tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx')), { cellDates: true });
const d = (y, m, dd) => new Date(y, m - 1, dd);

// DI1 Northstar: every SCIE sheet recognised as Certain; the instructions sheet is not taken for data
const pNS = I.profile(NS, 'northstar.xlsx'), g = Object.fromEntries(pNS.sheets.map(s => [s.name, s.guess]));
ok(() => ['Products', 'Materials', 'BOM', 'Demand History', 'Inventory', 'Suppliers', 'Purchase Orders', 'Production Orders'].every(n => g[n].type === n && g[n].confidence === 'Certain') && !g['START HERE'].type, 'DI1 Northstar: every sheet recognised as Certain; the instructions sheet is not taken for data', g);
const planNS = L.initialPlan(NS), sNS = I.propose(NS, planNS);
ok(() => sNS.toConfirm === 0 && sNS.certain > 40 && !sNS.likely && !sNS.unsure, 'DI1b Northstar (SCIE layout): every match Certain, nothing to confirm', sNS);

// a customer-style export: three files' worth of sheets with their own headings
const C = wbOf({
  'Product list': [['Product Ident', 'Description', 'Cost Price', 'Sell Price', 'UOM'], ['P001', 'Dog food 2kg', 4.1, 7.99, 'each'], ['P002', 'Cat litter', 2.5, 4.99, 'each'], ['P003', 'Lead', 3, 9.5, 'box'], ['P003', 'Lead', 3, 9.5, 'box']],
  'Stock': [['Item Ref', 'Qty Available', 'On hand (current)', 'Unit Price', 'UOM'], ['p001 ', 10, 12, 4.1, 'each'], ['P002', 5, -2, '', 'each'], ['P009', 3, 3, '', 'each'], ['P003', 1, 1, 3, 'each']],
  'Sales': [['Transaction Date', 'Item Ref', 'Qty'], [d(2026, 9, 3), 'P001', 2], [d(2026, 10, 15), 'P002', 1], [d(2026, 10, 2), 'P003', 4]],
  'GRN log': [['GRN', 'Date', 'Qty received'], ['G1', d(2026, 10, 1), 5]] });
const pC = I.profile(C, 'export.xlsx'), gc = Object.fromEntries(pC.sheets.map(s => [s.name, s.guess]));
ok(() => gc['Product list'].type === 'Products' && gc.Stock.type === 'Inventory' && gc.Sales.type === 'Demand History' && gc['GRN log'].type === 'Goods received' && gc['GRN log'].note, 'DI2 what each sheet probably is, from names, headings and contents (including goods received, which SCIE does not read)', gc);
ok(() => pC.sheets.find(s => s.name === 'Product list').dupRows === 1 && pC.sheets.find(s => s.name === 'Stock').cols.find(c => c.name === 'Item Ref').issues.some(x => /extra spaces/.test(x)), 'DI2b profile reports repeated rows and codes with extra spaces');
const plan = L.initialPlan(C), sum = I.propose(C, plan), P = n => plan.find(q => q.sheet === n), col = (n, f) => P(n).cols.find(c => c.name === f);
ok(() => col('Inventory', 'On_Hand_Qty').src === 'On hand (current)' && !plan.some(q => q.cols.some(c => c.src === 'Qty Available' && c.name === 'On_Hand_Qty')), 'DI3 "Qty Available" is never taken as stock on hand; "On hand (current)" is');
ok(() => col('Products', 'SKU').src === 'Product Ident' && col('Products', 'SKU').conf === 'Likely' && col('Products', 'SKU').accepted === false && /product/i.test(col('Products', 'SKU').reason) && col('Products', 'SKU').preview.length === 3, 'DI3b an unfamiliar heading ("Product Ident") → product code is Likely, with a reason and a preview, and waits for a person', col('Products', 'SKU'));
ok(() => col('Inventory', 'Item_ID').src === 'Item Ref' && col('Inventory', 'Item_ID').conf === 'Certain' && col('Demand History', 'SKU').src === 'Item Ref', 'DI3e "Item Ref" is recognised as the product code (owner brief example)');
ok(() => col('Products', 'Standard_Cost_GBP').conf === 'Certain' && col('Products', 'Standard_Cost_GBP').accepted === true, 'DI3c a known heading with the right contents is Certain and accepted');
ok(() => col('Inventory', 'Unit_Cost_GBP').src === 'Unit Price' && col('Inventory', 'Unit_Cost_GBP').conf === 'Likely' && /confirm it is your cost/.test(col('Inventory', 'Unit_Cost_GBP').reason), 'DI3d "Unit Price" → unit cost is suggested but only Likely (it could be a selling price)', col('Inventory', 'Unit_Cost_GBP'));
ok(() => plan.every(q => q.cols.every(c => !c.src || c.accepted === (c.conf === 'Certain') || c.src === L.ZERO)) && plan.every(q => !q.src || q.srcAccepted === (q.srcConf === 'Certain')), 'DI4 nothing Likely or Unsure is accepted without a person');
ok(() => sum.toConfirm > 0 && I.confirmations(plan).length === sum.toConfirm + plan.filter(q => q.srcAccepted === false).length, 'DI4b every match waiting for a person is listed in plain words');
const bad = wbOf({ Products: [['SKU', 'Standard_Cost_GBP'], ['A', 'n/a'], ['B', 'tbc'], ['C', 1]] }), pb = L.initialPlan(bad); I.assess(bad, pb);
ok(() => pb.find(q => q.sheet === 'Products').cols.find(c => c.name === 'Standard_Cost_GBP').conf !== 'Certain', 'DI4c the right heading with the wrong contents is not Certain');

// accept everything, then relationships, checks and readiness
plan.forEach(q => { q.srcAccepted = true; q.cols.forEach(c => { if (c.src) c.accepted = true; }); }); ['Materials', 'BOM', 'Suppliers', 'Purchase Orders', 'Production Orders'].forEach(n => { P(n).src = L.SKIP; });
col('Inventory', 'Allocated_Qty').src = L.ZERO; col('Inventory', 'Item_Type').src = null; col('Inventory', 'Item_Type').unavailable = true;
const o = { productOnly: true }, rel = I.relationships(C, plan, o), rl = n => rel.find(r => r.link.startsWith(n));
ok(() => rl('Demand History').status === 'ok' && rl('Inventory').tidyOnly === 1 && rl('Inventory').unmatched === 1 && /P009/.test(rl('Inventory').message) && /no product or material record/.test(rl('Inventory').message), 'DI5 relationships: codes that match only once tidied, and codes with no match, are explained with their impact', rel);
ok(() => rel.some(r => /duplicate codes/.test(r.link) && /P003/.test(r.message)), 'DI5b duplicate product codes are found');
const chk = I.checks(C, plan, o), has = re => chk.some(c => re.test(c.text));
ok(() => has(/negative stock/) && has(/have no cost.*"P009"/) && has(/Sales cover 2 months/), 'DI6 validation: negative stock, missing costs, short sales history', chk.map(c => c.text));
const U = wbOf({ Products: [['SKU', 'Unit_of_Measure'], ['X1', 'kg']], Materials: [['Material_ID', 'Unit_of_Measure', 'Lead_Time_Days'], ['X1', 'g', null], ['M2', 'each', 5]], BOM: [['SKU', 'Material_ID', 'Qty_Per_Finished_Unit'], ['X1', 'M2', 1500]],
  Inventory: [['Item_ID', 'On_Hand_Qty', 'Allocated_Qty'], ['X1', 5, 0], ['X1', 7, 0]] }), pu = L.initialPlan(U); I.assess(U, pu);
const cu = I.checks(U, pu, {}).map(c => c.text);
ok(() => cu.some(t => /different units of measure.*"X1"/.test(t)) && cu.some(t => /very large or very small/.test(t)) && cu.some(t => /different stock figures on different rows/.test(t)) && cu.some(t => /no lead time/.test(t)), 'DI6b validation: mixed units of measure, implausible bill-of-materials quantities, conflicting stock rows, missing lead times', cu);
const rd = I.readiness(C, plan, o), st = id => rd.items.find(i => i.id === id).status;
ok(() => st('bom') === 'not-supported' && st('mrp') === 'not-supported' && st('supplier') === 'more-info' && /No purchase orders/.test(rd.items.find(i => i.id === 'supplier').says) && st('forecast') === 'more-info' && rd.overall === 'more-info' && /2 do not apply/.test(rd.summary), 'DI7 readiness: bills of materials and production do not apply to a reseller (stated, not hidden); supplier delivery needs its purchase orders (reseller analysis, 13 Dec 2026, replaces "not supported"); two months of sales is not enough to forecast', rd.items.map(i => i.id + ':' + i.status));
ok(() => rd.items.every(i => i.label && i.says) && Object.keys(I.STATUS_LABEL).length === 4, 'DI7b every analysis gets one of the four plain-language statuses with an explanation');
const rdNS = I.readiness(NS, planNS, {}); ok(() => rdNS.items.every(i => i.status === 'ready') && rdNS.overall === 'ready', 'DI7c Northstar: every analysis ready', rdNS.items.filter(i => i.status !== 'ready').map(i => i.id + ':' + i.says));
ok(() => I.relationships(NS, planNS, {}).every(r => r.status === 'ok'), 'DI7d Northstar: every relationship between sheets joins');

// remembered matching
const sig = I.signatures(C, plan), same = I.reuse(C, { plan, signatures: sig }, L.initialPlan(C));
ok(() => !same.changes.length && same.plan.find(q => q.sheet === 'Products').cols.find(c => c.name === 'SKU').accepted === true, 'DI8 the same export next time: the remembered matching is used as accepted');
const C2 = wbOf({ 'Product list': [['Item Ref', 'Item Description', 'Cost Price', 'Sell Price'], ['P001', 'x', 1, 2]], Stock: [['Item Ref', 'Qty Available', 'On hand (current)', 'Unit Price', 'UOM'], ['P001', 1, 1, 1, 'each']], Sales: [['Transaction Date', 'Item Ref', 'Qty'], [d(2026, 9, 3), 'P001', 2]] });
const ch = I.reuse(C2, { plan, signatures: sig }, L.initialPlan(C2)), pp = ch.plan.find(q => q.sheet === 'Products');
ok(() => ch.changes.some(x => /Products.*columns have changed.*Item Description.*Description/.test(x)) && pp.cols.find(c => c.name === 'SKU').accepted === false && !pp.cols.find(c => c.name === 'Product_Name').src, 'DI8b changed headings: the change is explained and the matching must be confirmed again', ch.changes);
ok(() => ch.plan.find(q => q.sheet === 'Inventory').cols.find(c => c.name === 'On_Hand_Qty').accepted === true, 'DI8c unchanged sheets keep their accepted matching');

// profile details
const odd = wbOf({ Odd: [['Code', 'Amount', 'When', 'Loose'], ['A1', '$1,200.00', '03/04/2026', 'x'], ['A2', '£5', '2026-04-05', null], ['A3', '7', '05/04/2026', null], ['A3', '7', '05/04/2026', null]] });
const po = I.profile(odd).sheets[0], pc = n => po.cols.find(c => c.name === n);
ok(() => pc('Amount').issues.some(x => /stored as text/.test(x)) && pc('Amount').issues.some(x => /\$/.test(x)) && pc('When').issues.some(x => /more than one way/.test(x)) && pc('When').issues.some(x => /day-first or month-first/.test(x)) && po.dupRows === 1, 'DI9 profile: numbers stored as text, foreign currency, mixed and ambiguous date formats, repeated rows', po.cols.map(c => c.name + ':' + c.issues.join('|')));
ok(() => ['stock-health', 'excess', 'forecast', 'shortage', 'replenishment', 'supplier', 'leadtime', 'bom', 'mrp', 'financial', 'abc', 'scenarios'].every(id => I.ANALYSES.some(a => a.id === id && a.minimum && a.gives)), 'DI10 the twelve analyses each state minimum data and what SCIE gives (one source for readiness and the data guide)');
console.log(`\ndata-intel: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
