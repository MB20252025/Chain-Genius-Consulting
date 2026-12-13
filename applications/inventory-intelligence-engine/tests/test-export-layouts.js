// Export layouts of common systems (owner brief 12 Dec 2026, section 7). Each fixture is built from the column headings the
// publisher documents (sources in tests/public-data/LIBRARY.md, "Export layouts"); none is a real customer export. What is
// checked: SCIE proposes the right field for each heading, never combines inventory states so that stock is counted twice,
// and Shopify's one-column-per-location "Available" export is converted to one row per location and added up exactly.
// Run: NODE_PATH=<node_modules with the pinned test packages> node test-export-layouts.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const APP = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(APP, f), 'utf8');
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console, Date }); ctx.globalThis = ctx;
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx); ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of ['js/import/customer-matching.js', 'js/import/data-intel.js']) vm.runInContext(read(f), ctx, { filename: f });
const X = ctx.XLSX, I = ctx.CGIntel, L = ctx.CGMap.logic;
let pass = 0, fail = 0; const ok = (c, m, d) => { let v = false; try { v = !!(typeof c === 'function' ? c() : c); } catch (e) { d = String(e && e.stack || e).slice(0, 300); }
  v ? pass++ : fail++; console.log((v ? 'PASS: ' : 'FAIL: ') + m + (v || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const wbOf = sheets => { const w = X.utils.book_new(); for (const [n, a] of Object.entries(sheets)) X.utils.book_append_sheet(w, X.utils.aoa_to_sheet(a), n); return X.read(X.write(w, { type: 'buffer', bookType: 'xlsx' }), { cellDates: true }); };
const proposed = (wb, sheet) => { const plan = L.initialPlan(wb); I.propose(wb, plan); const p = plan.find(q => q.sheet === sheet); return { plan, p, f: Object.fromEntries(p.cols.filter(c => c.src).map(c => [c.name, c.src])), c: n => p.cols.find(c => c.name === n) }; };

// Shopify "All states" inventory export: one row per location, columns for every inventory state
const sAll = wbOf({ Inventory: [['Handle', 'Title', 'Option1 Name', 'Option1 Value', 'SKU', 'HS Code', 'COO', 'Location', 'Bin name', 'Incoming (not editable)', 'Unavailable (not editable)', 'Committed (not editable)', 'Available (not editable)', 'On hand (current)', 'On hand (new)'],
  ['strbry-jam', 'Strawberry Jam', 'Title', 'Default Title', 'JAM-S', '', '', 'Ottawa', 'A-2-3', 2, 0, 3, 5, 10, 18], ['strbry-jam', 'Strawberry Jam', 'Title', 'Default Title', 'JAM-S', '', '', 'New York', 'A-1', 0, 1, 2, 7, 10, 10]] });
{ const r = proposed(sAll, 'Inventory');
  ok(() => r.f.Item_ID === 'SKU' && r.f.On_Hand_Qty === 'On hand (current)' && r.f.Allocated_Qty === 'Committed (not editable)' && r.f.On_Order_Qty === 'Incoming (not editable)' && r.f.Location === 'Location', 'SH1 Shopify "All states": on hand (current), committed as allocated, incoming as on order, location', r.f);
  ok(() => !Object.values(r.f).includes('Available (not editable)') && !Object.values(r.f).includes('On hand (new)'), 'SH2 Shopify "All states": "Available" and "On hand (new)" are never used (no double counting)');
  r.p.cols.forEach(c => { if (c.src) c.accepted = true; }); r.p.srcAccepted = true;
  const P = L.prepare(sAll, r.plan, { sumLocations: true }).sheets.Inventory.rows;
  ok(() => P.length === 1 && P[0].On_Hand_Qty === 20 && P[0].Allocated_Qty === 5, 'SH3 Shopify "All states": two locations added up to 20 on hand and 5 committed, each counted once', P); }
// Shopify "Available" export: location names as column headers, available quantities
const sAv = wbOf({ Inventory: [['Handle', 'Title', 'SKU', 'Ottawa', 'New York'], ['strbry-jam', 'Strawberry Jam', 'JAM-S', 10, 50], ['rspbry-jam', 'Raspberry Jam', 'JAM-R', 25, 35], ['blue-jam', 'Blueberry Jam', 'JAM-B', 'not stocked', 4]] });
{ const w = I.wideLocations(sAv, 'Inventory');
  ok(() => w && w.locations.join('|') === 'Ottawa|New York' && w.ids.join('|') === 'Handle|Title|SKU', 'SH4 Shopify "Available": recognised as one column per location (Ottawa, New York)', w);
  const n = I.meltLocations(sAv, w), rows = X.utils.sheet_to_json(sAv.Sheets.Inventory);
  ok(() => n === 5 && rows.filter(r => r.SKU === 'JAM-S').reduce((a, r) => a + r['Available (all locations sheet)'], 0) === 60 && !rows.some(r => r.SKU === 'JAM-B' && r.Location === 'Ottawa'), 'SH5 converted to one row per item and location; "not stocked" is no row, not zero', rows);
  const r = proposed(sAv, 'Inventory');
  ok(() => r.c('On_Hand_Qty').src === 'Available (all locations sheet)' ? r.c('On_Hand_Qty').conf === 'Unsure' && /counted twice|stock after orders/.test(r.c('On_Hand_Qty').reason) : !r.c('On_Hand_Qty').src, 'SH6 available stock is never taken as stock on hand without a person confirming it, with the reason', r.c('On_Hand_Qty'));
  ok(() => !r.c('Allocated_Qty').src, 'SH7 nothing is matched to "allocated" from an "Available" export (available already excludes committed orders)'); }
const sProd = wbOf({ Products: [['Handle', 'Title', 'Variant SKU', 'Variant Inventory Qty', 'Variant Price', 'Cost per item', 'Status'], ['strbry-jam', 'Strawberry Jam', 'JAM-S', 20, 4.5, 2.1, 'active']] });
{ const r = proposed(sProd, 'Products'); ok(() => r.f.SKU === 'Variant SKU' && r.f.Product_Name === 'Title' && r.f.Selling_Price_GBP === 'Variant Price' && r.f.Standard_Cost_GBP === 'Cost per item', 'SH8 Shopify product export: variant SKU, title, price and cost per item', r.f); }

// QuickBooks Online products and services
const qb = wbOf({ 'Products and Services': [['Product/Service Name', 'Sales Description', 'SKU', 'Type', 'Sales Price / Rate', 'Purchase Description', 'Purchase Cost', 'Quantity On Hand', 'Reorder Point'], ['Garden hose 15m', 'Hose', 'GH-15', 'Inventory', 19.99, 'Hose', 8.5, 40, 10]] });
{ const r = proposed(qb, 'Products'); ok(() => r.f.SKU === 'SKU' && r.f.Product_Name === 'Product/Service Name' && r.f.Selling_Price_GBP === 'Sales Price / Rate' && r.f.Standard_Cost_GBP === 'Purchase Cost', 'QB1 QuickBooks Online product list: SKU, name, sales price and purchase cost', r.f);
  const iq = wbOf({ Stock: [['SKU', 'Product/Service Name', 'Quantity On Hand', 'Reorder Point', 'Purchase Cost'], ['GH-15', 'Garden hose 15m', 40, 10, 8.5]] }), ri = proposed(iq, 'Inventory');
  ok(() => ri.f.Item_ID === 'SKU' && ri.f.On_Hand_Qty === 'Quantity On Hand' && ri.f.Reorder_Point_Qty === 'Reorder Point', 'QB2 QuickBooks quantities: on hand and reorder point', ri.f); }

// Odoo: Inventory > Reporting > Stock, and Stock by location
const od = wbOf({ Stock: [['Product', 'On Hand', 'Free to Use', 'Unit Cost', 'Total Value', 'Incoming', 'Outgoing', 'Unit'], ['[DESK01] Desk Combination', 20, 8, 15, 300, 0, 12, 'Units']] });
{ const r = proposed(od, 'Inventory'); ok(() => r.f.Item_ID === 'Product' && r.f.On_Hand_Qty === 'On Hand' && r.f.On_Order_Qty === 'Incoming' && r.f.Unit_Cost_GBP === 'Unit Cost' && !Object.values(r.f).includes('Free to Use'), 'OD1 Odoo stock report: on hand, incoming, unit cost; "Free to Use" (stock after reservations) never used as stock', r.f); }
const odl = wbOf({ 'Stock by location': [['Location', 'Product', 'Package', 'Lot/Serial Number', 'Owner', 'Inventoried Quantity', 'Reserved Quantity', 'Unit'], ['WH/Stock', '[DESK01] Desk Combination', '', '', '', 12, 4, 'Units'], ['WH/Stock/Shelf 2', '[DESK01] Desk Combination', '', '', '', 8, 8, 'Units']] });
{ const r = proposed(odl, 'Inventory'); ok(() => r.f.On_Hand_Qty === 'Inventoried Quantity' && r.f.Allocated_Qty === 'Reserved Quantity' && r.f.Location === 'Location' && r.f.Item_ID === 'Product', 'OD2 Odoo stock by location: inventoried and reserved quantities per location', r.f); }
const odp = wbOf({ Products: [['Internal Reference', 'Name', 'Sales Price', 'Cost'], ['DESK01', 'Desk Combination', 450, 300]] });
{ const r = proposed(odp, 'Products'); ok(() => r.f.SKU === 'Internal Reference' && r.f.Product_Name === 'Name' && r.f.Selling_Price_GBP === 'Sales Price' && r.f.Standard_Cost_GBP === 'Cost', 'OD3 Odoo product export: internal reference, name, sales price and cost', r.f); }

// Microsoft Dynamics 365 Business Central: item list
const bc = wbOf({ Items: [['No.', 'Description', 'Base Unit of Measure', 'Unit Cost', 'Unit Price', 'Replenishment System', 'Vendor No.'], ['1000', 'Bicycle', 'PCS', 350, 4000, 'Prod. Order', ''], ['1100', 'Front wheel', 'PCS', 120, 0, 'Purchase', '30000']] });
{ const r = proposed(bc, 'Products'); ok(() => r.f.SKU === 'No.' && r.f.Product_Name === 'Description' && r.f.Unit_of_Measure === 'Base Unit of Measure' && r.f.Standard_Cost_GBP === 'Unit Cost' && r.f.Selling_Price_GBP === 'Unit Price' && r.f.Made_or_Bought === 'Replenishment System', 'BC1 Business Central item list: No., description, unit of measure, cost, price, Replenishment System as made or bought in', r.f); }
const bcs = wbOf({ Stock: [['No.', 'Description', 'Inventory', 'Qty. on Purch. Order', 'Qty. on Sales Order', 'Reorder Point', 'Safety Stock Quantity', 'Unit Cost'], ['1100', 'Front wheel', 30, 20, 5, 15, 10, 120]] });
{ const r = proposed(bcs, 'Inventory'); ok(() => r.f.Item_ID === 'No.' && r.f.On_Hand_Qty === 'Inventory' && r.f.On_Order_Qty === 'Qty. on Purch. Order' && r.f.Allocated_Qty === 'Qty. on Sales Order' && r.f.Reorder_Point_Qty === 'Reorder Point' && r.f.Safety_Stock_Qty === 'Safety Stock Quantity', 'BC2 Business Central stock: inventory, on purchase order, on sales order (allocated), reorder point, safety stock quantity', r.f); }
const bct = wbOf({ Items: [['No.', 'Lead Time Calculation'], ['1100', '2W'], ['1200', '14D']] }), plt = L.initialPlan(bct); I.propose(bct, plt);
ok(() => { const c = plt.find(q => q.sheet === 'Materials').cols.find(c => c.name === 'Lead_Time_Days'); return !c.src || c.conf !== 'Certain'; }, 'BC3 Business Central "Lead Time Calculation" (date formulas such as 2W) is never taken as days without a person');

// ---- 13 Dec 2026, "first live customers": sales history, stock values and purchase orders from Business Central, Sage 50,
// Unleashed and Odoo. Fixtures built from the publishers' documented fields (Microsoft: Item Ledger Entry and Purchase Line
// tables, sale entries carry negative quantities; Sage: product transaction types GO, GI, AI, AO...; Unleashed: Stock On Hand
// Enquiry columns; Odoo: "[internal reference] name" display names). Not real customer exports.
const day = (y, m, dd) => new Date(Date.UTC(y, m - 1, dd)), monthly = (wb, plan, opts) => { const dh = plan.find(q => q.sheet === 'Demand History'); dh.srcAccepted = true; dh.cols.forEach(c => { if (c.src) c.accepted = true; });
  return L.prepare(wb, [dh], Object.assign({ salesLines: true }, opts)).sheets['Demand History'].rows.map(r => [r.Month_Start.getFullYear() + '-' + String(r.Month_Start.getMonth() + 1).padStart(2, '0'), String(r.SKU), r.Units_Sold]); };
{ const ile = () => wbOf({ 'Item Ledger Entries': [['Entry No.', 'Posting Date', 'Entry Type', 'Document Type', 'Document No.', 'Item No.', 'Description', 'Location Code', 'Quantity', 'Sales Amount (Actual)', 'Cost Amount (Actual)'],
    [1, day(2026, 1, 5), 'Purchase', 'Purchase Receipt', '107001', '1000', 'Bicycle', 'BLUE', 20, 0, 7000], [2, day(2026, 1, 9), 'Sale', 'Sales Shipment', '102001', '1000', 'Bicycle', 'BLUE', -3, 1200, -1050],
    [3, day(2026, 2, 2), 'Sale', 'Sales Shipment', '102002', '1000', 'Bicycle', 'BLUE', -5, 2000, -1750], [4, day(2026, 2, 9), 'Sale', 'Sales Return Receipt', '104001', '1000', 'Bicycle', 'BLUE', 1, -400, 350],
    [5, day(2026, 2, 20), 'Negative Adjmt.', '', 'ADJ01', '1000', 'Bicycle', 'BLUE', -1, 0, -350], [6, day(2026, 2, 21), 'Sale', 'Sales Shipment', '102003', '1100', 'Front Wheel', 'BLUE', -12, 480, -300]] });
  const raw = ile(), pr = L.initialPlan(raw); I.propose(raw, pr); const m = I.movementLedger(raw, 'Item Ledger Entries');
  ok(() => m && m.system === 'Business Central' && m.negative && m.saleRows === 4 && m.otherTypes.join('|') === 'Purchase|Negative Adjmt.', 'LG1 Business Central item ledger entries: recognised as a list of every stock movement, with sales recorded as negative', m);
  ok(() => { const c = pr.find(q => q.sheet === 'Demand History').cols.find(c => c.name === 'Units_Sold'); return c.src === 'Quantity' && c.conf === 'Unsure' && !c.accepted; }, 'LG2 until the person keeps the sales rows only, the quantity is never accepted as units sold (purchases and adjustments would count as sales)');
  const wb = ile(); I.keepSales(wb, I.movementLedger(wb, 'Item Ledger Entries')); const pl = L.initialPlan(wb); I.propose(wb, pl); const dh = pl.find(q => q.sheet === 'Demand History'), f = n => (dh.cols.find(c => c.name === n) || {}).src;
  ok(() => f('Month_Start') === 'Posting Date' && f('SKU') === 'Item No.' && f('Units_Sold') === 'Quantity' && dh.cols.find(c => c.name === 'Units_Sold').conf === 'Certain', 'LG3 sales rows only: Posting Date, Item No. and Quantity matched as sale date, product and units sold');
  ok(() => JSON.stringify(monthly(wb, pl)) === JSON.stringify([['2026-01', '1000', 3], ['2026-02', '1000', 4], ['2026-01', '1100', 0], ['2026-02', '1100', 12]].sort((a, b) => a[1].localeCompare(b[1]) || a[0].localeCompare(b[0]))), 'LG4 monthly sales: 3 then 4 bicycles (5 sold less 1 returned); the purchase and the adjustment are not sales', monthly(wb, pl));
  ok(() => !I.movementLedger(wb, 'Item Ledger Entries'), 'LG5 once converted, the sheet is not offered for conversion again (a single return stays negative)'); }
{ const rows = [['Type', 'Product Code', 'Date', 'Reference', 'Details', 'Quantity', 'Cost Price', 'Sales Price']];
  ['CHAIR-OAK', 'TABLE-ASH', 'STOOL-PINE'].forEach((p, i) => { for (let mo = 1; mo <= 6; mo++) { rows.push(['GO', p, day(2026, mo, 3 + i), 'INV' + mo + i, 'Goods out', 4 + mo + i, 55, 120]); if (mo % 3 === 0) rows.push(['GI', p, day(2026, mo, 20), 'PO' + mo, 'Goods in', 30, 55, 0]); if (mo === 5) rows.push(['AO', p, day(2026, mo, 28), 'ST', 'Stock take', 1, 55, 0]); } });
  const wb = wbOf({ 'Product Transactions': rows }), m = I.movementLedger(wb, 'Product Transactions');
  ok(() => m && m.system === 'Sage 50' && !m.negative && m.saleTypes.join() === 'GO' && m.otherTypes.join('|') === 'GI|AO' && m.saleRows === 18, 'LG6 Sage 50 product transactions: GO (goods out) are the sales; GI and AO are left out', m);
  I.keepSales(wb, m); const pl = L.initialPlan(wb); I.propose(wb, pl); const mo = monthly(wb, pl);
  ok(() => mo.length === 18 && mo.find(r => r[1] === 'CHAIR-OAK' && r[0] === '2026-03')[2] === 7 && mo.reduce((a, r) => a + r[2], 0) === rows.filter(r => r[0] === 'GO').reduce((a, r) => a + r[5], 0), 'LG7 Sage: monthly sales are exactly the goods-out quantities (goods in and stock-take adjustments excluded)', mo.slice(0, 4)); }
{ const r = proposed(wbOf({ 'Stock On Hand': [['Product Code', 'Product Description', 'Warehouse', 'Qty On Hand', 'Allocated Qty', 'Available Qty', 'Avg Cost', 'Total Cost'], ['TAP-01', 'Mixer tap', 'Main', 12, 2, 10, 24.5, 294], ['TAP-01', 'Mixer tap', 'Leeds', 3, 0, 3, 24.5, 73.5]] }), 'Inventory');
  ok(() => r.f.Item_ID === 'Product Code' && r.f.On_Hand_Qty === 'Qty On Hand' && r.f.Allocated_Qty === 'Allocated Qty' && r.f.Unit_Cost_GBP === 'Avg Cost' && r.f.Location === 'Warehouse', 'UL1 Unleashed Stock On Hand Enquiry: on hand, allocated, average cost and warehouse matched', r.f);
  ok(() => !Object.values(r.f).includes('Available Qty') && !Object.values(r.f).includes('Total Cost'), 'UL2 Unleashed: "Available Qty" (after allocations) and "Total Cost" (a stock value, not a unit cost) are never used'); }
{ const wb = wbOf({ 'Purchase Lines': [['Document Type', 'Document No.', 'Buy-from Vendor No.', 'Type', 'No.', 'Description', 'Location Code', 'Quantity', 'Outstanding Quantity', 'Quantity Received', 'Direct Unit Cost Excl. VAT', 'Order Date', 'Expected Receipt Date'],
    ['Order', '106001', '10000', 'Item', '1000', 'Bicycle', 'BLUE', 20, 20, 0, 350, day(2026, 3, 1), day(2026, 3, 15)], ['Order', '106002', '20000', 'Item', '1100', 'Front Wheel', 'BLUE', 50, 10, 40, 40, day(2026, 2, 20), day(2026, 3, 5)]] });
  const prof = I.profile(wb), r = proposed(wb, 'Purchase Orders');
  ok(() => prof.sheets[0].guess.type === 'Purchase Orders' && r.f.PO_ID === 'Document No.' && r.f.Supplier_ID === 'Buy-from Vendor No.' && r.f.Order_Date === 'Order Date' && r.f.Promised_Date === 'Expected Receipt Date' && r.f.Ordered_Qty === 'Quantity' && r.f.Received_Qty === 'Quantity Received' && r.f.Unit_Cost_GBP === 'Direct Unit Cost Excl. VAT', 'BCP1 Business Central purchase lines: read as purchase orders (never as sales), with supplier, dates, quantities and cost', { g: prof.sheets[0].guess, f: r.f });
  ok(() => !r.f.Material_ID, 'BCP2 the item code heading "No." is too general to claim: the person chooses it (known gap, LIBRARY.md)'); }
{ const wb = wbOf({ 'Stock count': [['product', 'inventoried quantity'], ['[CP-900] Corten panel 900mm', 6], ['[M8-50] M8 nut, bolt, washer (qty 50)', 109], ['[CP-450] Corten panel 450mm', 22]] }), d = I.displayCodes(wb, 'Stock count');
  ok(() => d && d.column === 'product' && d.withCode === 3, 'OD1 Odoo "[internal reference] name" in one column: found and offered as a split', d);
  I.addDisplayCodes(wb, d); const r = proposed(wb, 'Inventory'), rows = X.utils.sheet_to_json(wb.Sheets['Stock count']);
  ok(() => r.f.Item_ID === 'Internal Reference' && r.f.On_Hand_Qty === 'inventoried quantity' && rows[1]['Internal Reference'] === 'M8-50' && rows[1].Name === 'M8 nut, bolt, washer (qty 50)' && rows[1]['Display name (as exported)'] === '[M8-50] M8 nut, bolt, washer (qty 50)', 'OD2 split: the internal reference becomes the item code (the comma in the name is kept), the original is kept beside it', rows[1]); }
{ const r = proposed(wbOf({ Products: [['Activity Exception Decoration', 'Cost', 'Favorite', 'Forecasted Quantity', 'Internal Reference', 'Name', 'Quantity On Hand', 'Sales Price', 'Tags'], ['', 2, '', 14, 'DESK-01', 'Desk', 10, 120, ''], ['', 1, '', 0, 'LAMP-01', 'Lamp', 4, 30, '']] }), 'Inventory');
  ok(() => r.f.On_Hand_Qty === 'Quantity On Hand' && !Object.values(r.f).includes('Forecasted Quantity'), 'OD3 Odoo product export: "Quantity On Hand" is stock; "Forecasted Quantity" (after expected moves) is never used', r.f); }
console.log(`\nexport-layouts: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
