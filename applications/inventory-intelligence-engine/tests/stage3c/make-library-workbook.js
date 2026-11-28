// Stage 3C Phase 1 A: engine workbooks built from the synthetic demand library. SYNTHETIC DATA ONLY.
// Master data (products' family and cost, BOM, materials, suppliers, purchase orders, raw-material inventory) is copied from the
// Northstar demonstration workbook; finished good k is a copy of Northstar FG((k-1) mod 50 + 1) under a new identifier, with its
// demand replaced by library series k. A blank month is a missing row (never a 0 row). Production orders are left out (they name
// Northstar products). Months: Nov 2023 - Oct 2026, so the boundary matches the Northstar inventory snapshot (31 Oct 2026).
//
//   node tests/stage3c/make-library-workbook.js            writes tests/fixtures/stage3c/stage3c-library-480x36.xlsx (seed B,
//                                                          variant "full") and prints its SHA-256
//   require(...).workbook(seriesList, {title})            -> an XLSX workbook object (used by the tests and the 5,000 x 36 run)
'use strict';
const path = require('path'), fs = require('fs'), crypto = require('crypto'), XLSX = require('xlsx');
const APP = path.join(__dirname, '..', '..'), NS = path.join(APP, 'tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx');
const START = Date.UTC(2023, 10, 1);
const month = i => new Date(Date.UTC(2023, 10 + i, 1));

function workbook(list, opt) {
  opt = opt || {};
  const src = XLSX.readFile(NS, { cellDates: true }), rows = n => XLSX.utils.sheet_to_json(src.Sheets[n], { defval: null, raw: true });
  const P = rows('Products'), B = rows('BOM'), I = rows('Inventory'), fgs = P.map(p => p.SKU), off = (opt.months || 36) - 36;
  const prod = [], bom = [], inv = I.filter(r => r.Item_Type !== 'Finished_Good'), dem = [];
  list.forEach((s, k) => {
    const base = fgs[k % fgs.length], id = s.sku || s.id, p = P.find(x => x.SKU === base);
    prod.push(Object.assign({}, p, { SKU: id, Product_Name: 'Synthetic ' + s.pattern + ' ' + id }, (opt.productExtra || {})[id] || {})); // productExtra: optional Stage 3C columns (launch plan, minimum order, pack size)
    B.filter(b => b.SKU === base).forEach(b => bom.push(Object.assign({}, b, { SKU: id })));
    const ir = I.find(r => r.Item_ID === base); inv.push(Object.assign({}, ir, { Item_ID: id }));
    const n = s.values.length, first = 36 - n; // a cut series occupies the most recent months
    s.values.forEach((v, i) => { if (v === null || v === undefined) return; dem.push({ Month_Start: month(first + i + off), SKU: id, Units_Sold: v, Customer_Orders: Math.ceil(v / 4), Forecast_Units: null }); });
  });
  const wb = XLSX.utils.book_new(), put = (name, data) => XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data, { cellDates: true }), name);
  put('START HERE', [{ 'CHAIN GENIUS CONSULTING': 'SYNTHETIC Stage 3C demand-library workbook: ' + (opt.title || '') + '. Fictional data, no real company.' }]);
  put('Products', prod); put('Materials', rows('Materials')); put('BOM', bom); put('Demand History', dem); put('Inventory', inv);
  put('Suppliers', rows('Suppliers')); put('Purchase Orders', rows('Purchase Orders')); put('Production Orders', []);
  return wb;
}
module.exports = { workbook, START };

if (require.main === module) {
  const L = require('./demand-library.js'), lib = L.build(L.SEEDS.evaluate).series.filter(s => s.set === 'library' && s.variant === 'full');
  const out = path.join(APP, 'tests/fixtures/stage3c/stage3c-library-480x36.xlsx');
  /* fixed workbook properties and no compression timestamp variation: the file is reproducible byte for byte */
  const wb = workbook(lib, { title: '480 products x 36 months, seed ' + L.SEEDS.evaluate + ', variant full' }); wb.Props = { Title: 'Stage 3C library', CreatedDate: new Date(START) };
  XLSX.writeFile(wb, out, { compression: true });
  console.log(path.relative(APP, out), crypto.createHash('sha256').update(fs.readFileSync(out)).digest('hex'));
}
