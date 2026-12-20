/* SCIE Customer Resources, Stage 1 (owner approval 12 Dec 2026): the customer template with instructions and the data
 * requirements guide.
 *
 * One source of truth. Every sheet and column comes from the column-matching field list (CGMap.SPEC in
 * js/import/customer-matching.js): its names, labels and required / recommended / optional flags. This file adds only what the
 * field list does not hold: what each sheet is for, fictional example rows, and the guide to what each analysis needs. A test
 * (tests/test-customer-resources.js) fails if this file names a sheet or column the field list does not have, or misses one.
 *
 * The guide's statements come from running the engine on the fictional Northstar data with each kind of data removed
 * (12 Dec 2026), not from assumptions. If the engine changes what it does with missing data, update ANALYSES here.
 *
 * Plain script, no build step, no network, no browser storage. Loaded by js/ui/shell.js after customer-matching.js.
 * Adds CGResources: { SHEETS, ANALYSES, buildTemplate(XLSX, SPEC), guideHTML(SPEC), check(SPEC) }.
 */
(function (G) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  /* Per sheet: who needs it, one row per, and two fictional example rows (shown on the Examples sheet only, never on the data
     sheets, so they cannot be analysed by mistake). Values are written as a customer would type them. */
  const SHEETS = {
    'Products': { who: 'Everyone', per: 'product you sell', examples: [
      { SKU: 'EX-1001', Product_Name: 'Example dog bed, large', Product_Family: 'Beds', Unit_of_Measure: 'Each', Standard_Cost_GBP: 18.5, Selling_Price_GBP: 39.99, Active_YN: 'Y', Minimum_Order_Qty: 6, Pack_Size: 1, Made_or_Bought: 'Bought' },
      { SKU: 'EX-1002', Product_Name: 'Example cat food 2kg', Product_Family: 'Food', Unit_of_Measure: 'Bag', Standard_Cost_GBP: 4.2, Selling_Price_GBP: 8.49, Active_YN: 'Y', Minimum_Order_Qty: 24, Pack_Size: 12, Made_or_Bought: 'Bought' }] },
    'Materials': { who: 'Only if you make products', per: 'raw material or component you buy', examples: [
      { Material_ID: 'EX-M01', Material_Name: 'Example steel bracket', Unit_of_Measure: 'Each', Standard_Cost_GBP: 0.85, Default_Supplier_ID: 'EX-S01', Lead_Time_Days: 21, Minimum_Order_Qty: 500, Active_YN: 'Y' },
      { Material_ID: 'EX-M02', Material_Name: 'Example M6 bolt', Unit_of_Measure: 'Each', Standard_Cost_GBP: 0.04, Default_Supplier_ID: 'EX-S02', Lead_Time_Days: 7, Minimum_Order_Qty: 1000, Active_YN: 'Y' }] },
    'BOM': { who: 'Only if you make products', per: 'material used in a product', examples: [
      { SKU: 'EX-1001', Material_ID: 'EX-M01', Qty_Per_Finished_Unit: 2, Scrap_Factor_Pct: 0.02 },
      { SKU: 'EX-1001', Material_ID: 'EX-M02', Qty_Per_Finished_Unit: 4, Scrap_Factor_Pct: 0 }] },
    'Demand History': { who: 'Everyone', per: 'product per month', examples: [
      { Month_Start: '01/10/2026', SKU: 'EX-1001', Units_Sold: 42, Customer_Orders: 30, Forecast_Units: 40 },
      { Month_Start: '01/11/2026', SKU: 'EX-1001', Units_Sold: 55, Customer_Orders: 37, Forecast_Units: 45 }] },
    'Inventory': { who: 'Everyone', per: 'item you hold in stock, on one date', examples: [
      { Snapshot_Date: '30/11/2026', Item_Type: 'Finished_Good', Item_ID: 'EX-1001', On_Hand_Qty: 120, Allocated_Qty: 10, On_Order_Qty: 60, Reorder_Point_Qty: 80, Safety_Stock_Qty: 40, Unit_Cost_GBP: 18.5, Location: 'Main warehouse' },
      { Snapshot_Date: '30/11/2026', Item_Type: 'Raw_Material', Item_ID: 'EX-M01', On_Hand_Qty: 2500, Allocated_Qty: 0, On_Order_Qty: 0, Reorder_Point_Qty: 1500, Safety_Stock_Qty: 800, Unit_Cost_GBP: 0.85, Location: 'Main warehouse' }] },
    'Suppliers': { who: 'Recommended', per: 'supplier', examples: [
      { Supplier_ID: 'EX-S01', Supplier_Name: 'Example Metals Ltd', Country: 'United Kingdom', Standard_Lead_Time_Days: 21, Payment_Terms: '30 days', Active_YN: 'Y' },
      { Supplier_ID: 'EX-S02', Supplier_Name: 'Example Fixings BV', Country: 'Netherlands', Standard_Lead_Time_Days: 7, Payment_Terms: '60 days', Active_YN: 'Y' }] },
    'Purchase Orders': { who: 'Recommended', per: 'purchase-order line, open or received (last 12 months)', examples: [
      { PO_ID: 'EX-PO-501', Supplier_ID: 'EX-S01', Material_ID: 'EX-M01', Order_Date: '01/09/2026', Promised_Date: '22/09/2026', Received_Date: '29/09/2026', Ordered_Qty: 3000, Received_Qty: 3000, Unit_Cost_GBP: 0.85, PO_Status: 'Received' },
      { PO_ID: 'EX-PO-512', Supplier_ID: 'EX-S02', Material_ID: 'EX-M02', Order_Date: '20/11/2026', Promised_Date: '27/11/2026', Received_Date: '', Ordered_Qty: 5000, Received_Qty: 0, Unit_Cost_GBP: 0.04, PO_Status: 'Open' }] },
    'Production Orders': { who: 'Only if you make products', per: 'production or works order', examples: [
      { Production_Order_ID: 'EX-WO-77', SKU: 'EX-1001', Planned_Start_Date: '02/11/2026', Planned_Finish_Date: '06/11/2026', Actual_Start_Date: '03/11/2026', Actual_Finish_Date: '09/11/2026', Planned_Qty: 200, Completed_Qty: 196, Production_Line_ID: 'Line 1', Order_Status: 'Complete' },
      { Production_Order_ID: 'EX-WO-81', SKU: 'EX-1001', Planned_Start_Date: '07/12/2026', Planned_Finish_Date: '11/12/2026', Actual_Start_Date: '', Actual_Finish_Date: '', Planned_Qty: 250, Completed_Qty: 0, Production_Line_ID: 'Line 1', Order_Status: 'Planned' }] }
  };

  /* What each analysis needs (sheet:column references are checked against the field list by the test). `without` says what
     SCIE does when the information is missing; each statement was observed on the fictional Northstar data (12 Dec 2026). */
  const ANALYSES = [
    { name: 'Stock position and value', min: ['Inventory:Item_ID', 'Inventory:On_Hand_Qty', 'Inventory:Allocated_Qty'], rec: ['Inventory:Unit_Cost_GBP', 'Inventory:Snapshot_Date', 'Inventory:Location'], opt: [],
      without: 'Without unit costs, quantities are shown but money totals say "Value not available" (never £0).' },
    { name: 'Excess and slow-moving stock', min: ['Inventory:On_Hand_Qty', 'Demand History:Units_Sold', 'Inventory:Unit_Cost_GBP'], rec: ['BOM:Qty_Per_Finished_Unit'], opt: [],
      without: 'Without sales history, excess cannot be judged. Without unit costs, excess is reported as a number of items, not in pounds; if only some costs are missing, the value is shown as an "at least" figure. If you make products, the bill of materials is essential: when it is missing or incomplete, SCIE withholds or qualifies material figures rather than show misleading ones, and names the products to fix. Products you buy ready-made need no bill of materials: mark them "Bought" in the Made or bought in column so they are not counted as missing one.' },
    { name: 'Demand and forecasts', min: ['Demand History:Month_Start', 'Demand History:SKU', 'Demand History:Units_Sold'], rec: [], opt: ['Demand History:Forecast_Units', 'Demand History:Customer_Orders'],
      without: 'At least 3 months are needed for any forecast, 6 for a trend, and 24 to test for seasonality. With under 12 months SCIE still runs, but shows a warning and limits the confidence of findings based on demand. Your own forecast column lets SCIE compare your forecasts with what actually sold.' },
    { name: 'Product stock risk (shortages, critical products)', min: ['Products:SKU', 'Inventory:On_Hand_Qty', 'Demand History:Units_Sold'], rec: ['Products:Selling_Price_GBP', 'Inventory:Safety_Stock_Qty'], opt: ['Products:Active_YN'],
      without: 'Without selling prices, sales at risk cannot be valued in £. Discontinued products (Active = N) are reported separately and not counted as risks.' },
    { name: 'Ordering advice for materials (what to order and when)', min: ['Materials:Material_ID', 'BOM:Qty_Per_Finished_Unit', 'Demand History:Units_Sold', 'Inventory:On_Hand_Qty', 'Inventory:Safety_Stock_Qty'], rec: ['Purchase Orders:Promised_Date', 'Materials:Lead_Time_Days', 'Inventory:On_Order_Qty'], opt: ['Materials:Minimum_Order_Qty', 'Products:Made_or_Bought'],
      without: 'Safety stock is essential: without it, no ordering advice is given for that item (SCIE never assumes zero). Lead times come from purchase orders, then your lead-time columns, then an assumed default that is labelled "Assumed". Businesses that buy and sell finished products do not yet get order dates for products.' },
    { name: 'Reorder point comparison', min: ['Inventory:Reorder_Point_Qty'], rec: [], opt: [],
      without: 'Without your reorder points, SCIE skips the comparison of your reorder points with its own calculation. Ordering advice is not affected.' },
    { name: 'Supplier reliability', min: ['Purchase Orders:Supplier_ID', 'Purchase Orders:Promised_Date', 'Purchase Orders:Received_Date', 'Purchase Orders:Ordered_Qty'], rec: ['Purchase Orders:Received_Qty', 'Suppliers:Supplier_Name'], opt: ['Suppliers:Country'],
      without: 'Without purchase orders, suppliers are shown as Not assessed. Purchase orders for products work as well as for materials: put the product code in the item code column.' },
    { name: 'On-order check', min: ['Inventory:On_Order_Qty', 'Purchase Orders:PO_Status'], rec: [], opt: [],
      without: 'SCIE compares the on-order figure in your stock records with your open purchase orders. With only one of the two, the check cannot be made and SCIE says so.' },
    { name: 'Production', min: ['Production Orders:SKU', 'Production Orders:Planned_Start_Date', 'Production Orders:Planned_Qty'], rec: ['Production Orders:Actual_Finish_Date', 'Production Orders:Completed_Qty'], opt: ['Production Orders:Production_Line_ID'],
      without: 'Without production orders, the Production area is hidden and production times cannot be measured. Not needed by retailers or wholesalers.' }
  ];

  const sheetOf = (SPEC, n) => SPEC.find(s => s.sheet === n);
  const colOf = (SPEC, ref) => { const [s, c] = ref.split(':'), sh = sheetOf(SPEC, s); return sh ? sh.cols.find(x => x.name === c) : null; };
  const NEED = { required: 'Required', recommended: 'Recommended', optional: 'Optional' };
  const HOW = { id: 'A code, typed exactly the same on every sheet', text: 'Text', number: 'A number: no units or currency symbols needed', date: 'A date, e.g. 30/11/2026', yn: 'Y or N', fraction: 'A fraction: 0.02 means 2%' };

  /* Consistency check used by the test and, defensively, before building anything. Returns a list of problems (empty = fine). */
  function check(SPEC) {
    const out = [];
    if (!Array.isArray(SPEC) || !SPEC.length) return ['the field list is not available'];
    SPEC.forEach(s => { if (!SHEETS[s.sheet]) out.push(`sheet ${s.sheet} has no description here`); });
    Object.keys(SHEETS).forEach(n => { const s = sheetOf(SPEC, n); if (!s) { out.push(`sheet ${n} is not in the field list`); return; }
      SHEETS[n].examples.forEach((r, i) => { Object.keys(r).forEach(k => { if (!s.cols.some(c => c.name === k)) out.push(`${n} example ${i + 1}: column ${k} is not in the field list`); });
        s.cols.forEach(c => { if (!(c.name in r)) out.push(`${n} example ${i + 1}: column ${c.name} has no example value`); }); }); });
    ANALYSES.forEach(a => [...a.min, ...a.rec, ...a.opt].forEach(ref => { if (!colOf(SPEC, ref)) out.push(`${a.name}: ${ref} is not in the field list`); }));
    return out;
  }

  /* Optional extra columns (20 Dec 2026): not on the data sheets (they keep SCIE's exact headings), but recognised by name when a
     customer adds them to their own product or supplier list. They inform the reseller analysis only; nothing else changes. */
  const EXTRAS = [
    { sheet: 'Products', column: 'Supplier', what: 'Your main supplier code for a product you buy in', how: 'The supplier code as in your supplier list' },
    { sheet: 'Products', column: 'Alternative supplier', what: 'Other suppliers you can buy the product from (also "Secondary supplier" or "Supplier 2")', how: 'One or more supplier codes or names, separated by ; (semicolons)' },
    { sheet: 'Suppliers', column: 'Approved', what: 'Whether the supplier is on your approved supplier list (also "Approval status")', how: 'Y or N. Leave blank if you do not keep an approved list' }];
  const EXTRAS_NOTE = 'SCIE relies on an alternative supplier only if your supplier list marks it approved, or it has supplied that product before; otherwise it reports it as not confirmed. A supplier marked inactive or not approved is never relied on.';

  /* The customer template: Read me first, Examples, then one empty data sheet per area with SCIE's exact names, so a completed
     template goes straight into the analysis without the matching screen. Examples never sit on the data sheets. */
  function buildTemplate(X, SPEC) {
    const problems = check(SPEC); if (problems.length) throw new Error('Template not built: ' + problems.join('; '));
    const wb = X.utils.book_new(), A = [];
    A.push(['SCIE data template: read me first']);
    A.push(['Chain Genius Consulting · Supply Chain Intelligence Engine']);
    A.push([]);
    A.push(['How to use this template']);
    [ '1. Fill in the sheets that apply to your business. You do not need every sheet: see "Who needs it" below.',
      '2. Keep the sheet names and the column headings in row 1 exactly as they are. Leave a column blank if you do not have it.',
      '3. Start your data in row 2. One row per item, as described below. Do not add totals, titles or blank rows.',
      '4. Use the same item code everywhere (products, stock, sales and purchase orders must agree).',
      '5. Money in pounds sterling (GBP), without the £ sign. Dates as day/month/year.',
      '6. Leave unknown values blank. Do not type 0 unless the value really is zero: SCIE treats a blank as unknown, never as zero.',
      '7. The Examples sheet shows two made-up rows for every sheet. They are fictional: do not copy them into your data.',
      '8. If you prefer, send your own spreadsheets instead. SCIE can match your own sheet and column names.' ].forEach(t => A.push([t]));
    A.push([]);
    A.push(['Which sheets you need']);
    A.push(['Sheet', 'Who needs it', 'One row per']);
    SPEC.forEach(s => A.push([s.sheet, SHEETS[s.sheet].who, SHEETS[s.sheet].per]));
    A.push([]);
    A.push(['Columns on each sheet']);
    A.push(['Sheet', 'Column heading', 'What it is', 'Needed?', 'How to write it']);
    SPEC.forEach(s => s.cols.forEach(c => A.push([s.sheet, c.name, c.label, NEED[c.need] || c.need, HOW[c.type] || ''])));
    A.push([]);
    A.push(['Optional extra columns: add them at the end of the sheet if you have them']);
    A.push(['Sheet', 'Column heading', 'What it is', 'Needed?', 'How to write it']);
    EXTRAS.forEach(e => A.push([e.sheet, e.column, e.what, 'Optional', e.how]));
    A.push([EXTRAS_NOTE]);
    A.push([]);
    A.push(['What each analysis needs']);
    A.push(['Analysis', 'Minimum', 'Recommended', 'If it is missing']);
    const names = refs => refs.map(r => r.replace(':', ' › ')).join(', ');
    ANALYSES.forEach(a => A.push([a.name, names(a.min), names(a.rec), a.without]));
    A.push([]);
    A.push(['Your data stays on your device when you use SCIE yourself. If you email it to Chain Genius Consulting, it is handled as described in our data-handling statement.']);
    const rm = X.utils.aoa_to_sheet(A); rm['!cols'] = [{ wch: 28 }, { wch: 30 }, { wch: 46 }, { wch: 60 }, { wch: 46 }];
    X.utils.book_append_sheet(wb, rm, 'Read me first');
    const E = [['Examples: fictional rows to show the format. Do not copy them into your data.'], []];
    SPEC.forEach(s => { E.push([s.sheet]); E.push(s.cols.map(c => c.name)); SHEETS[s.sheet].examples.forEach(r => E.push(s.cols.map(c => r[c.name]))); E.push([]); });
    const ex = X.utils.aoa_to_sheet(E); ex['!cols'] = Array.from({ length: 10 }, () => ({ wch: 20 }));
    X.utils.book_append_sheet(wb, ex, 'Examples');
    SPEC.forEach(s => { const ws = X.utils.aoa_to_sheet([s.cols.map(c => c.name)]); ws['!cols'] = s.cols.map(c => ({ wch: Math.max(14, c.name.length + 2) })); X.utils.book_append_sheet(wb, ws, s.sheet); });
    return wb;
  }

  /* the guide's optional-columns table (every value escaped) */
  function extrasHTML() {
    const cell = t => '<td>' + esc(t) + '</td>';
    return '<h3 class="scie-req-h">Optional extra columns</h3><div class="scie-req-tbl"><table><thead><tr><th scope="col">Sheet</th><th scope="col">Column</th><th scope="col">What it is</th><th scope="col">How to write it</th></tr></thead><tbody>'
      + EXTRAS.map(e => '<tr>' + cell(e.sheet) + cell(e.column) + cell(e.what) + cell(e.how) + '</tr>').join('') + '</tbody></table></div>\n<p class="note">' + esc(EXTRAS_NOTE) + '</p>\n';
  }

  /* The requirements guide as HTML (all text escaped). */
  function guideHTML(SPEC) {
    if (check(SPEC).length) return '';
    const lab = ref => { const c = colOf(SPEC, ref); return esc(ref.split(':')[0] + ' › ' + (c ? c.label : ref)); };
    const list = refs => refs.length ? refs.map(lab).join('; ') : '—';
    const an = ANALYSES.map(a => `<div class="scie-req"><h4>${esc(a.name)}</h4><dl><dt>Minimum</dt><dd>${list(a.min)}</dd><dt>Recommended</dt><dd>${list(a.rec)}</dd>${a.opt.length ? `<dt>Optional</dt><dd>${list(a.opt)}</dd>` : ''}<dt>If it is missing</dt><dd>${esc(a.without)}</dd></dl></div>`).join('');
    const sh = SPEC.map(s => `<tr><td>${esc(s.sheet)}</td><td>${esc(SHEETS[s.sheet].who)}</td><td>${esc(SHEETS[s.sheet].per)}</td><td>${s.cols.map(c => `${esc(c.label)}${c.need === 'required' ? ' <b>(required)</b>' : c.need === 'optional' ? ' <span class="note">(optional)</span>' : ''}`).join(', ')}</td></tr>`).join('');
    return `<p>The minimum for any analysis is a <b>stock list</b> and <b>sales history</b>. Everything else adds analyses. Missing information is reported, never guessed or filled with zero: SCIE runs what the data supports and says what it could not do.</p>
<h3 class="scie-req-h">What each analysis needs</h3><div class="scie-reqs">${an}</div>
<h3 class="scie-req-h">Sheets and columns</h3><div class="scie-req-tbl"><table><thead><tr><th scope="col">Sheet</th><th scope="col">Who needs it</th><th scope="col">One row per</th><th scope="col">Columns</th></tr></thead><tbody>${sh}</tbody></table></div>
` + extrasHTML() + `<p class="note">Your own sheet and column names are fine: SCIE shows a matching screen when they differ. Retailers and wholesalers do not need Materials, BOM or Production Orders.</p>`;
  }

  G.CGResources = Object.freeze({ SHEETS, ANALYSES, EXTRAS, check, buildTemplate, guideHTML });
})(typeof window !== 'undefined' ? window : globalThis);
