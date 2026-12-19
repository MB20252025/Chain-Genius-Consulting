// Heading recognition (19 Dec 2026), on the matching engine the portal uses. Fictional headings modelled on the owner's own
// test upload of 17 Dec 2026, whose "_Units" headings and "Unit_Cost_GBP" were not recognised and stopped the report build.
// Runs SCIE's matching files directly (no portal needed).
import fs from 'node:fs'; import vm from 'node:vm'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const APP = new URL('../../applications/inventory-intelligence-engine/', import.meta.url).pathname;
let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); };
const fresh = () => { const ctx = vm.createContext({ TextDecoder, Uint8Array, console, Date }); ctx.globalThis = ctx; ctx.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  for (const f of ['assets/xlsx.mini.min.js', 'js/import/customer-matching.js', 'js/import/data-intel.js']) vm.runInContext(fs.readFileSync(APP + f, 'utf8'), ctx, { filename: f }); return ctx; };
const run = (ctx, sheets) => { const X = ctx.XLSX, L = ctx.CGMap.logic, I = ctx.CGIntel, wb = X.utils.book_new();
  for (const [n, rows] of Object.entries(sheets)) X.utils.book_append_sheet(wb, X.utils.json_to_sheet(rows), n);
  const plan = L.initialPlan(wb); I.propose(wb, plan); I.assess(wb, plan);
  const f = (sheet, field) => { const p = plan.find(q => q.sheet === sheet); return (p && p.cols.find(c => c.name === field)) || {}; };
  return { plan, f, L }; };
const R = n => Array.from({ length: 12 }, (_, i) => n(i));
const live = { Products: R(i => ({ Product_ID: 'FP' + i, Product_Name: 'Fictional ' + i, Unit_Cost_GBP: 2 + i, Selling_Price_GBP: 5 + i, Supplier_ID: 'S' + (i % 3), Active_Status: 'Active', ABC_Reference: 'A' })),
  Inventory: R(i => ({ Product_ID: 'FP' + i, Warehouse_ID: 'W1', On_Hand_Units: 10 + i, Allocated_Units: i % 3, Available_Units: 10, Stock_Value_GBP: 20, Reorder_Point_Units: 5, Safety_Stock_Units: 2 })),
  Suppliers: R(i => ({ Supplier_ID: 'S' + i, Supplier_Name: 'Supplier ' + i, Payment_Terms_Days: 30, Risk_Notes: 'none' })) };
{ const { f } = run(fresh(), live);
  const certain = ['On_Hand_Qty', 'Allocated_Qty', 'Reorder_Point_Qty', 'Safety_Stock_Qty'].map(x => [x, f('Inventory', x).src, f('Inventory', x).conf, f('Inventory', x).accepted]);
  ok(certain.every(([n, s, c, a]) => s && s.replace(/_Units$/, '_Qty') === n && c === 'Certain' && a), 'HR1 "_Units" headings are recognised as SCIE\'s quantities (On hand, Allocated, Reorder point, Safety stock): Certain, as their values are numbers', certain);
  ok(f('Products', 'Standard_Cost_GBP').src === 'Unit_Cost_GBP' && f('Inventory', 'Location').src === 'Warehouse_ID' && f('Suppliers', 'Payment_Terms').src === 'Payment_Terms_Days' && f('Products', 'Active_YN').src === 'Active_Status',
    'HR2 "Unit_Cost_GBP", "Warehouse_ID", "Payment_Terms_Days" and "Active_Status" are recognised (currency words and unit words read alike)');
  ok(f('Inventory', 'On_Hand_Qty').src !== 'Available_Units', 'HR3 safeguard kept: "Available" is never taken as stock on hand'); }
{ const ctx = fresh(), L = ctx.CGMap.logic;
  ok(L.canon('Unit_of_Measure') === 'unit of measure' && L.canon('Unit Cost') === 'unit cost' && L.canon('Allocated Units') === 'allocated qty', 'HR4 "unit" is a quantity word only at the end of a heading ("Unit cost" and "Unit of measure" keep their meaning)');
  const why = ['Available_Units', 'Stock_Value_GBP', 'Last_Movement_Date', 'Risk_Notes', 'ABC_Reference', 'Supplier_ID'].map(h => [h, !!L.whyNotNeeded(h)]), un = L.whyNotNeeded('Zorbo_Flux');
  ok(why.every(x => x[1]) && un === null, 'HR5 headings SCIE does not need are explained ("not needed, kept in your file"); an unknown heading stays "not recognised"', why); }
{ const ctx = fresh(), L = ctx.CGMap.logic, sheets = { Inventory: R(i => ({ Item_ID: 'FP' + i, On_Hand_Qty: 5, Allocated_Qty: 0, Zorbo_Count: 3 + i })) };
  let { f } = run(ctx, sheets); const before = f('Inventory', 'On_Order_Qty').src;
  L.setRules([{ heading: 'Zorbo Count', sheet: 'Inventory', field: 'On_Order_Qty' }]); ({ f } = run(ctx, sheets)); const c = f('Inventory', 'On_Order_Qty');
  ok(!before && c.src === 'Zorbo_Count' && c.conf === 'Likely' && c.accepted === false && /heading rule/.test(c.reason), 'HR6 a heading rule set by the owner only SUGGESTS (Likely, waiting for the customer), never accepts by itself', c);
}
console.log(`heading-recognition: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
