// Builds the 25th comparison workbook used in the equivalence evidence: the protected library fixture with the five optional
// Products columns filled for every product (deterministic values). SYNTHETIC. Written outside the repository.
// Usage: node make-optional-columns-workbook.js <app dir> <output .xlsx>
const X = require('xlsx'), path = require('path');
const w = X.readFile(path.join(process.argv[2], 'tests/fixtures/stage3c/stage3c-library-480x36.xlsx'), { cellDates: true });
const rows = X.utils.sheet_to_json(w.Sheets.Products, { raw: true, defval: null });
rows.forEach((r, i) => { r.Minimum_Order_Qty = 10 * (1 + i % 7); r.Pack_Size = [1, 6, 12, 24][i % 4]; r.Launch_Month = new Date(Date.UTC(2024 + (i % 3), i % 12, 1));
  r.Launch_Expected_Monthly_Demand = 5 + i % 40; r.Launch_Ramp_Profile = ['25,50,100', '100', '50;75;100', '0.3,0.6,1'][i % 4]; });
w.Sheets.Products = X.utils.json_to_sheet(rows, { cellDates: true }); X.writeFile(w, process.argv[3], { cellDates: true }); console.log(rows.length + ' products written to ' + process.argv[3]);
