// Stage 3C test helper (owner decision 29 Nov 2026, item 2, reduced variant): adds optional Products columns to a workbook built by
// make-library-workbook.js, so that make-library-workbook.js stays byte-identical to Tag-8. SYNTHETIC DATA ONLY.
// addProductColumns(wb, extra): extra = { SKU: { Column: value, ... } }; returns a new workbook whose Products sheet carries the extra
// values (the other sheets are shared, not copied). The result equals make-library-workbook's former productExtra option: the same
// rows, the same column order (product columns first, then the extra columns in order of first appearance), written with cellDates.
'use strict';
const XLSX = require('xlsx');
function addProductColumns(wb, extra) {
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Products, { raw: true }).map(r => Object.assign({}, r, (extra || {})[r.SKU] || {}));
  return Object.assign({}, wb, { SheetNames: wb.SheetNames.slice(), Sheets: Object.assign({}, wb.Sheets, { Products: XLSX.utils.json_to_sheet(rows, { cellDates: true }) }) });
}
module.exports = { addProductColumns };
