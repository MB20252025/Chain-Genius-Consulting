#!/usr/bin/env node
/* Stage 3C optional Products columns in the engine map (EM3) and engine-workbook cell writing (split out of test-import-engine-map.js,
 * which keeps only the changes its Tag-8 assertions need; owner decision 29 Nov 2026, item 2, reduced variant). Expectations are
 * written by hand. Run from tests/:  NODE_PATH=<pinned test node_modules> node test-import-optional-columns.js   (5 time zones + identity)
 */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const APP = path.resolve(__dirname, '..'), LIB = path.join(__dirname, 'fixtures', 'library');
const ZONES = ['UTC', 'Europe/London', 'America/New_York', 'Asia/Kolkata', 'Pacific/Auckland'];

if (!process.argv.includes('--once')) {
  let P = 0, Fl = 0;
  const outs = ZONES.map(z => {
    const r = cp.spawnSync(process.execPath, [__filename, '--once'], { env: Object.assign({}, process.env, { TZ: z }), encoding: 'utf8', maxBuffer: 256e6 });
    process.stdout.write(`\n===== TZ=${z} (exit ${r.status}) =====\n` + r.stdout + r.stderr);
    const m = /import-optional-columns: (\d+) passed, (\d+) failed\s*$/.exec(r.stdout.trim());
    if (m && r.status === (+m[2] ? 1 : 0)) { P += +m[1]; Fl += +m[2]; } else { Fl++; console.log(`FAIL: ${z}: no valid summary line or unexpected exit code ${r.status}`); }
    return r.stdout.split('\n').filter(l => !l.startsWith('time zone:')).join('\n');
  });
  const same = outs.every(o => o === outs[0]);
  same ? P++ : Fl++;
  console.log(`\n${same ? 'PASS' : 'FAIL'}: results identical in all ${ZONES.length} time zones`);
  console.log(`import-optional-columns all zones: ${P} passed, ${Fl} failed`);
  process.exit(Fl ? 1 : 0);
}

let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m); };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const read = f => fs.readFileSync(path.join(APP, f), 'utf8');
console.log('time zone: ' + (process.env.TZ || '(default)'));
const NEW = ['js/import/engine-map.js', 'js/import/engine-workbook.js'];
// ---- load everything into one context, as the browser page would
const ctx = vm.createContext({ TextDecoder, Uint8Array, Buffer, console });
vm.runInContext(read('assets/xlsx.mini.min.js'), ctx);
const before = new Set(vm.runInContext('Object.getOwnPropertyNames(globalThis)', ctx));
for (const f of ['canonical', 'read', 'clean', 'mapping', 'validate']) vm.runInContext(read('js/import/' + f + '.js'), ctx, { filename: f + '.js' });
const mid = new Set(vm.runInContext('Object.getOwnPropertyNames(globalThis)', ctx));
for (const f of NEW) vm.runInContext(read(f), ctx, { filename: f });
const added = vm.runInContext('Object.getOwnPropertyNames(globalThis)', ctx).filter(n => !mid.has(n));
vm.runInContext(read('js/excel-import.js'), ctx, { filename: 'excel-import.js' });   // the engine's own reader: rows(), sheetHeaders(), calDate()
const G = ctx.CGImport, EM = G.engineMap, EW = G.engineWorkbook, C = G.canonical, X = ctx.XLSX;
const engineHeaders = (wb, sheet) => { ctx.__wb = wb; ctx.__sheet = sheet; return vm.runInContext('WB = __wb; sheetHeaders(__sheet)', ctx); };
const calc = read('js/calculations.js');
const need = JSON.parse('[' + /const need=\[([^\]]+)\]/.exec(calc)[1].replace(/'/g, '"') + ']');
const engineSrc = calc + '\n' + read('js/forecasting.js');
const tokens = new Set([...engineSrc.matchAll(/\.([A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+|SKU)\b/g), ...engineSrc.matchAll(/['"]([A-Z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)+|SKU)['"]/g)].map(m => m[1]));
const shadowCols = EM.SHEETS.flatMap(s => s.columns.filter(c => c.read === 'shadow'));
// Stage 3C optional Products columns (EM3, owner approval 28 Nov 2026): exactly five, last on Products, read only by the shadow.
{
  const P = EM.SHEETS.find(s => s.sheet === 'Products'), sc = P.columns.slice(-5), shadowSrc = read('js/engine/engine-api.js');
  ok(shadowCols.length === 5 && eq(sc, shadowCols) && eq(sc.map(c => c.column), ['Minimum_Order_Qty', 'Pack_Size', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile']) &&
    eq(sc.map(c => c.field), ['Min_Order_Qty', 'Order_Multiple', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile']),
    'Stage 3C: exactly five optional "shadow" columns, last on Products, fed by items Min_Order_Qty, Order_Multiple and the three launch fields');
  ok(sc.every(c => (c.column === 'Minimum_Order_Qty' || !tokens.has(c.column)) && new RegExp('p\\.' + c.column + '\\b').test(shadowSrc)) && /m\.Minimum_Order_Qty|Minimum_Order_Qty/.test(calc),
    'Stage 3C: analyse() and forecasting.js never read them by name (Minimum_Order_Qty only on Materials, as before); engine-api.js shadowInputs reads each one from Products');
  ok(eq(sc.map(c => C.field('items', c.field).type), ['num', 'num', 'date', 'num', 'text']) && sc.every(c => C.field('items', c.field).onInvalid === 'blank-flag' && !C.field('items', c.field).req),
    'Stage 3C: optional, blank-and-flag on an invalid value (never a rejected item); types num, num, date, num, text');
}
const mapping = (tables) => ({ format: 'CG-IMPORT-MAPPING', version: 1, name: 'test', files: {}, tables: Object.fromEntries(Object.entries(tables).map(([t, fs_]) => [t, { sources: [{ file: t + '.csv', columns: Object.fromEntries(fs_.map(f => [f, { source: f }])) }] }])) });
const ITEM_F = ['Item_ID', 'Item_Name', 'Item_Group', 'Is_Sold', 'Replenishment', 'Unit_of_Measure', 'Standard_Cost', 'Selling_Price', 'Default_Supplier_ID', 'Purchase_Lead_Time_Days', 'Min_Order_Qty'];   // Active NOT mapped
const M1 = mapping({
  items: ITEM_F, stock: ['Item_ID', 'Location_ID', 'Snapshot_Date', 'On_Hand_Qty', 'Allocated_Qty', 'On_Order_Qty', 'Unit_Cost'],
  demand: ['Item_ID', 'Period_Start', 'Units', 'Forecast_Units'], suppliers: ['Supplier_ID', 'Supplier_Name'],
  po_lines: ['PO_ID', 'Line_No', 'Supplier_ID', 'Item_ID', 'Order_Date', 'Promised_Date', 'Ordered_Qty', 'Received_Qty', 'Last_Receipt_Date', 'Unit_Cost', 'Status'],
  bom: ['Parent_Item_ID', 'Component_Item_ID', 'Qty_Per', 'Scrap_Pct'],
  production_orders: ['Production_Order_ID', 'Item_ID', 'Planned_Start_Date', 'Planned_Finish_Date', 'Actual_Start_Date', 'Actual_Finish_Date', 'Planned_Qty', 'Completed_Qty', 'Status']
});
const it = (id, rep, sold, extra) => Object.assign({ Item_ID: id, Item_Name: 'Item ' + id, Item_Group: null, Is_Sold: sold, Replenishment: rep, Unit_of_Measure: 'each', Standard_Cost: null, Selling_Price: null,
  Default_Supplier_ID: null, Purchase_Lead_Time_Days: null, Production_Lead_Time_Days: null, Min_Order_Qty: null, Order_Multiple: null, Active: null, __source: { file: 'items.csv', row: 2 } }, extra || {});
const DS = {
  items: [it('P1', 'Make', 'Y', { Item_Group: 'Valves', Standard_Cost: 12.5, Selling_Price: 30 }), it('00123', 'Buy', 'N', { Standard_Cost: 0.75, Default_Supplier_ID: 'S01', Purchase_Lead_Time_Days: 21, Min_Order_Qty: 100 }),
    it('R1', 'Buy', 'Y'), it('SA1', 'Make', 'N')],
  stock: [{ Item_ID: 'P1', Location_ID: 'W1', Snapshot_Date: '2026-10-31', On_Hand_Qty: 60, Allocated_Qty: null, On_Order_Qty: 0, Reorder_Point_Qty: null, Safety_Stock_Qty: null, Unit_Cost: 12.5 },
    { Item_ID: 'P1', Location_ID: 'W2', Snapshot_Date: '2026-10-31', On_Hand_Qty: -15, Allocated_Qty: 0, On_Order_Qty: 0, Reorder_Point_Qty: null, Safety_Stock_Qty: null, Unit_Cost: null },
    { Item_ID: '00123', Location_ID: null, Snapshot_Date: '2026-10-31', On_Hand_Qty: 1500, Allocated_Qty: 0, On_Order_Qty: 200, Reorder_Point_Qty: null, Safety_Stock_Qty: null, Unit_Cost: 0.75 }],
  demand: ['2024-03-31', '2026-03-29', '2026-10-25', '2026-10-01'].map((d, i) => ({ Item_ID: 'P1', Period_Start: d, Units: [10, 0, 7.5, 3][i], Forecast_Units: null, Location_ID: null })),
  suppliers: [{ Supplier_ID: 'S01', Supplier_Name: 'Supplier one', Standard_Lead_Time_Days: null, Country: null, Payment_Terms: null, Active: null }],
  po_lines: [{ PO_ID: 'PO1', Line_No: '1', Supplier_ID: 'S01', Item_ID: '00123', Order_Date: '2026-09-01', Promised_Date: '2026-09-22', Ordered_Qty: 200, Received_Qty: null, Last_Receipt_Date: null, Unit_Cost: 0.75, Status: 'Open', Location_ID: null }],
  bom: [{ Parent_Item_ID: 'P1', Component_Item_ID: '00123', Qty_Per: 2, Scrap_Pct: 0.02 }],
  production_orders: [{ Production_Order_ID: 'WO1', Item_ID: 'P1', Planned_Start_Date: '2026-10-05', Planned_Finish_Date: '2026-10-12', Actual_Start_Date: '2026-10-05', Actual_Finish_Date: null, Planned_Qty: 40, Completed_Qty: null, Status: 'In progress' }]
};
const before2 = JSON.stringify(DS);
const B = EW.build(DS, M1);
const wb = B.workbook;
const hdr = s => engineHeaders(wb, s);
{ // Stage 3C optional columns: written only when mapped AND a product row has a value; values become cells of the canonical type
  const L3 = ['Order_Multiple', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile'];
  const M3 = mapping(Object.assign({}, ...Object.entries(M1.tables).map(([t, sp]) => ({ [t]: Object.keys(sp.sources[0].columns).concat(t === 'items' ? L3 : []) }))));
  const DS3 = Object.assign({}, DS, { items: DS.items.map((r, i) => Object.assign({}, r, { Order_Multiple: null, Launch_Month: null, Launch_Expected_Monthly_Demand: null, Launch_Ramp_Profile: null },
    r.Replenishment === 'Make' && i === DS.items.findIndex(x => x.Replenishment === 'Make') ? { Min_Order_Qty: 50, Order_Multiple: 6, Launch_Month: '2026-03-01', Launch_Expected_Monthly_Demand: 40, Launch_Ramp_Profile: '25,50,100' } : {})) });
  const DSnone = Object.assign({}, DS, { items: DS.items.map(r => Object.assign({}, r, { Order_Multiple: null, Launch_Month: null, Launch_Expected_Monthly_Demand: null, Launch_Ramp_Profile: null }, r.Replenishment === 'Make' ? { Min_Order_Qty: null } : {})) });
  const w3 = EW.build(DS3, M3).workbook, h3 = engineHeaders(w3, 'Products'), wN = EW.build(DSnone, M3);
  const cell = col => { const c = h3.indexOf(col); return w3.Sheets.Products[X.utils.encode_cell({ r: 1, c })]; };
  ok(eq(h3.slice(-5), ['Minimum_Order_Qty', 'Pack_Size', 'Launch_Month', 'Launch_Expected_Monthly_Demand', 'Launch_Ramp_Profile']) && cell('Minimum_Order_Qty').t === 'n' && cell('Minimum_Order_Qty').v === 50 &&
    cell('Pack_Size').v === 6 && cell('Launch_Month').t === 'd' && cell('Launch_Expected_Monthly_Demand').v === 40 && cell('Launch_Ramp_Profile').t === 's' && cell('Launch_Ramp_Profile').v === '25,50,100',
    'Stage 3C: with product values the five optional columns are written last on Products, as number, date and text cells');
  ok(eq(engineHeaders(wN.workbook, 'Products'), ['SKU', 'Product_Name', 'Product_Family', 'Unit_of_Measure', 'Standard_Cost_GBP', 'Selling_Price_GBP']) &&
    wN.report.sheets.find(x => x.sheet === 'Products').omitted.filter(o => /optional Stage 3C column/.test(o.why)).length === 5,
    'Stage 3C: mapped but with no product value, no optional column is written (Products as before) and each omission is reported');
}
console.log(`import-optional-columns: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
