/* SCIE customer upload and column matching (first customer release, 8 Dec 2026). Loaded by js/ui/shell.js after the page.
 *
 * What it does: when a chosen workbook does not already use SCIE's exact sheet and column names, this screen lets the customer
 * match their own sheets and columns to the fields SCIE needs, checks the data, explains what is missing, and then passes a
 * workbook with SCIE's names to the SAME import and analysis as before. A workbook that already matches goes straight through,
 * exactly as it always has.
 *
 * Rules: nothing is matched silently unless the names are the same (ignoring case, spaces and punctuation). Likely matches from
 * common alternative names are SUGGESTED, never selected, until the customer accepts them. Missing values stay missing: nothing is
 * filled with zero, except where the customer explicitly chooses "None (0)" for allocated stock. Everything runs in the browser;
 * the workbook never leaves the device. The saved matches (optional) stay in this browser only.
 */
(function (G) {
  'use strict';
  const d = G.document;
  if (!d || !G.XLSX) return;
  const X = G.XLSX;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const norm = s => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]/g, '');

  /* need: 'required' = SCIE cannot analyse without it; 'recommended' = results are reduced and flagged without it; 'optional'.
     type: id | text | number | date | yn | fraction. alt: common alternative names (suggestions only). */
  const SPEC = [
    { sheet: 'Products', skippable: true, what: 'Your finished products: one row per product.', alt: ['finished goods', 'items', 'skus', 'product list', 'product master'], cols: [
      ['SKU', 'Product code', 'required', 'id', ['product code', 'product id', 'item code', 'item number', 'part number', 'sku code', 'code', 'product no', 'variant sku', 'item id', 'item no', 'item ref', 'item reference', 'product ref', 'product reference', 'stock code', 'ref', 'internal reference', 'no']],
      ['Product_Name', 'Product name', 'recommended', 'text', ['name', 'description', 'product description', 'item name', 'item description', 'title', 'product/service name', 'product/service', 'sales description']],
      ['Product_Family', 'Product family or group', 'optional', 'text', ['family', 'category', 'group', 'product group', 'product category', 'range']],
      ['Unit_of_Measure', 'Unit of measure', 'optional', 'text', ['uom', 'unit', 'units', 'base unit of measure']],
      ['Standard_Cost_GBP', 'Standard cost (£ per unit)', 'recommended', 'number', ['cost', 'unit cost', 'standard cost', 'cost price', 'std cost', 'cost per item', 'purchases unit price', 'default purchase price', 'purchase price', 'purchase cost']],
      ['Selling_Price_GBP', 'Selling price (£ per unit)', 'recommended', 'number', ['price', 'selling price', 'sale price', 'list price', 'unit price', 'rrp', 'variant price', 'sales unit price', 'default sell price', 'sell price', 'retail price', 'trade price', 'sales price / rate', 'sales price/rate', 'sales price']],
      ['Active_YN', 'Active (Y/N)', 'optional', 'yn', ['active', 'status', 'is active', 'active status', 'active flag']],
      ['Minimum_Order_Qty', 'Minimum order quantity', 'optional', 'number', ['moq', 'min order qty', 'minimum order', 'minimum order quantity']],
      ['Pack_Size', 'Pack size', 'optional', 'number', ['pack', 'pack qty', 'case size', 'pack quantity']],
      // Stage 3 (owner approval 12 Dec 2026): "Made" or "Bought" in; bought-in products need no bill of materials
      ['Made_or_Bought', 'Made or bought in', 'optional', 'text', ['made or bought', 'make or buy', 'make/buy', 'made/bought', 'bought in', 'procurement type', 'supply type', 'replenishment', 'replenishment system']]] },
    { sheet: 'Materials', what: 'Raw materials and components you buy: one row per material.', alt: ['raw materials', 'components', 'parts', 'material list', 'material master'], cols: [
      ['Material_ID', 'Material code', 'required', 'id', ['material code', 'material', 'component code', 'part number', 'part code', 'item code', 'code', 'item no', 'component no']],
      ['Material_Name', 'Material name', 'recommended', 'text', ['name', 'description', 'material description', 'component name']],
      ['Unit_of_Measure', 'Unit of measure', 'optional', 'text', ['uom', 'unit', 'units', 'base unit of measure']],
      ['Standard_Cost_GBP', 'Standard cost (£ per unit)', 'recommended', 'number', ['cost', 'unit cost', 'standard cost', 'cost price', 'price']],
      ['Default_Supplier_ID', 'Main supplier code', 'recommended', 'id', ['supplier', 'supplier id', 'supplier code', 'vendor', 'vendor id', 'main supplier']],
      ['Lead_Time_Days', 'Lead time (days)', 'recommended', 'number', ['lead time', 'leadtime', 'lt days', 'lead days']],
      ['Minimum_Order_Qty', 'Minimum order quantity', 'optional', 'number', ['moq', 'min order qty', 'minimum order', 'minimum order quantity']],
      ['Active_YN', 'Active (Y/N)', 'optional', 'yn', ['active', 'status', 'is active', 'active status', 'active flag']]] },
    { sheet: 'BOM', what: 'Bill of materials: one row for each material used in each product.', alt: ['bill of materials', 'bom lines', 'recipes', 'structure', 'components used'], cols: [
      ['SKU', 'Product code', 'required', 'id', ['product code', 'product', 'parent', 'parent code', 'finished good', 'item code']],
      ['Material_ID', 'Material code', 'required', 'id', ['material code', 'material', 'component', 'component code', 'child', 'child code', 'component no']],
      ['Qty_Per_Finished_Unit', 'Quantity of material per product unit', 'required', 'number', ['quantity', 'qty', 'qty per', 'quantity per', 'usage', 'qty per unit']],
      ['Scrap_Factor_Pct', 'Scrap allowance (as a fraction, e.g. 0.02 for 2%)', 'optional', 'fraction', ['scrap', 'scrap factor', 'waste', 'scrap %', 'scrap pct']]] },
    { sheet: 'Demand History', what: 'Units sold per product per month (at least 12 months is best).', alt: ['sales history', 'sales', 'demand', 'monthly sales', 'sales by month'], cols: [
      ['Month_Start', 'Month (any date in the month)', 'required', 'date', ['month', 'period', 'date', 'month start', 'sale date', 'sales date', 'date sold', 'order date', 'invoice date', 'transaction date', 'created at', 'posting date', 'shipment date', 'despatch date', 'dispatch date', 'sales month', 'month of sale', 'period month']],
      ['SKU', 'Product code', 'required', 'id', ['product code', 'product', 'item code', 'item', 'lineitem sku', 'variant sku', 'code', 'item no', 'item ref', 'product ref', 'stock code']],
      ['Units_Sold', 'Units sold', 'required', 'number', ['qty sold', 'quantity sold', 'sales units', 'units', 'quantity', 'sales qty', 'demand', 'lineitem quantity', 'qty', 'qty sold units']],
      ['Customer_Orders', 'Number of customer orders', 'optional', 'number', ['orders', 'order count', 'number of orders']],
      ['Forecast_Units', 'Your forecast (units)', 'optional', 'number', ['forecast', 'forecast qty', 'forecast units']]] },
    { sheet: 'Inventory', what: 'Stock on hand at one date: one row per product and per material.', alt: ['stock', 'stock levels', 'stock on hand', 'inventory levels', 'soh'], cols: [
      ['Snapshot_Date', 'Stock date', 'recommended', 'date', ['date', 'stock date', 'as at', 'as of', 'snapshot', 'quantity as-of date', 'quantity as of date', 'count date', 'stock count date', 'stocktake date']],
      ['Item_Type', 'Item type (Finished_Good or Raw_Material)', 'recommended', 'text', ['type', 'item type', 'category']],
      ['Item_ID', 'Product or material code', 'required', 'id', ['item code', 'code', 'sku', 'item', 'part number', 'product code', 'material code', 'variant sku', 'item id', 'item no', 'item ref', 'product ref', 'stock code', 'internal reference', 'product', 'no']],
      ['On_Hand_Qty', 'Quantity on hand', 'required', 'number', ['on hand', 'stock', 'qty on hand', 'soh', 'quantity', 'stock qty', 'free stock', 'on hand (current)', 'quantity on hand', 'qty in stock', 'in stock', 'variant inventory qty', 'inventory', 'qty', 'inventoried quantity', 'stock on hand', 'stock on hand qty']],
      ['Allocated_Qty', 'Quantity allocated or reserved', 'required', 'number', ['allocated', 'reserved', 'committed', 'qty allocated', 'qty on sales order', 'on sales order', 'reserved quantity', 'committed (not editable)'], true],
      ['On_Order_Qty', 'Quantity on order', 'recommended', 'number', ['on order', 'qty on order', 'incoming', 'qty on purch order', 'qty on purchase order', 'on purchase order', 'incoming (not editable)']],
      ['Reorder_Point_Qty', 'Your reorder point', 'recommended', 'number', ['reorder point', 'rop', 'reorder level', 'min stock', 'minimum stock']],
      ['Safety_Stock_Qty', 'Your safety stock', 'recommended', 'number', ['safety stock', 'buffer', 'buffer stock', 'ss', 'safety stock quantity']],
      ['Unit_Cost_GBP', 'Unit cost (£)', 'recommended', 'number', ['cost', 'unit cost', 'cost price', 'value per unit', 'unit price', 'avg cost', 'average cost']],
      ['Location', 'Location or warehouse', 'optional', 'text', ['warehouse', 'site', 'store', 'bin', 'location', 'warehouse id', 'warehouse code', 'location id', 'location code', 'site id', 'store id', 'branch']]] },
    { sheet: 'Suppliers', skippable: true, what: 'Your suppliers: one row per supplier.', alt: ['vendors', 'supplier list', 'vendor list'], cols: [
      ['Supplier_ID', 'Supplier code', 'recommended', 'id', ['supplier', 'supplier code', 'vendor', 'vendor id', 'vendor code', 'code']],
      ['Supplier_Name', 'Supplier name', 'recommended', 'text', ['name', 'vendor name', 'supplier']],
      ['Country', 'Country', 'optional', 'text', ['location', 'origin']],
      ['Standard_Lead_Time_Days', 'Standard lead time (days)', 'optional', 'number', ['lead time', 'leadtime', 'lead time days']],
      ['Payment_Terms', 'Payment terms', 'optional', 'text', ['terms', 'payment terms days', 'terms days', 'credit terms']],
      ['Active_YN', 'Active (Y/N)', 'optional', 'yn', ['active', 'status']]] },
    { sheet: 'Purchase Orders', skippable: true, what: 'Purchase-order lines, open and received (gives real lead times and supplier reliability).', alt: ['pos', 'po lines', 'purchases', 'purchase order lines', 'orders', 'purchase lines', 'purchase order line'], cols: [
      ['PO_ID', 'Purchase order number', 'recommended', 'id', ['po', 'po number', 'order number', 'po no', 'order no', 'document no', 'purchase order', 'purchase order id', 'purchase order number', 'purchase order no']],
      ['Supplier_ID', 'Supplier code', 'recommended', 'id', ['supplier', 'vendor', 'supplier code', 'vendor code', 'buy-from vendor no', 'buy from vendor no', 'vendor no']],
      ['Material_ID', 'Material code', 'recommended', 'id', ['material', 'material code', 'item code', 'part number', 'item', 'item no', 'product code', 'code', 'sku']],
      ['Order_Date', 'Order date', 'recommended', 'date', ['ordered', 'date ordered', 'po date', 'order placed', 'order date']],
      ['Promised_Date', 'Promised or due date', 'recommended', 'date', ['due date', 'promised', 'expected date', 'delivery date', 'eta', 'expected receipt date', 'promised receipt date', 'requested receipt date', 'expected arrival', 'required date', 'promised delivery date', 'expected delivery date']],
      ['Received_Date', 'Received date (blank if still open)', 'recommended', 'date', ['received', 'date received', 'receipt date', 'grn date']],
      ['Ordered_Qty', 'Quantity ordered', 'recommended', 'number', ['qty ordered', 'quantity', 'order qty', 'qty']],
      ['Received_Qty', 'Quantity received', 'recommended', 'number', ['qty received', 'received quantity', 'receipt qty', 'quantity received', 'qty. received']],
      ['Unit_Cost_GBP', 'Unit cost (£)', 'recommended', 'number', ['cost', 'price', 'unit price', 'unit cost', 'direct unit cost', 'direct unit cost excl. vat', 'direct unit cost excl vat']],
      ['PO_Status', 'Status (e.g. Open, Received)', 'recommended', 'text', ['status', 'order status', 'line status']]] },
    { sheet: 'Production Orders', skippable: true, what: 'Production or works orders (only if you make products).', alt: ['works orders', 'jobs', 'manufacturing orders', 'production'], cols: [
      ['Production_Order_ID', 'Production order number', 'recommended', 'id', ['works order', 'job', 'job number', 'wo', 'order number', 'mo', 'order no', 'works order no']],
      ['SKU', 'Product code', 'recommended', 'id', ['product code', 'product', 'item code', 'item', 'item no']],
      ['Planned_Start_Date', 'Planned start date', 'recommended', 'date', ['start date', 'planned start', 'start']],
      ['Planned_Finish_Date', 'Planned finish date', 'recommended', 'date', ['finish date', 'planned finish', 'due date', 'end date']],
      ['Actual_Start_Date', 'Actual start date', 'recommended', 'date', ['actual start', 'started']],
      ['Actual_Finish_Date', 'Actual finish date', 'recommended', 'date', ['actual finish', 'completed date', 'finished']],
      ['Planned_Qty', 'Planned quantity', 'recommended', 'number', ['qty', 'quantity', 'planned quantity', 'order qty']],
      ['Completed_Qty', 'Completed quantity', 'recommended', 'number', ['completed', 'qty completed', 'produced', 'qty made', 'finished quantity', 'finished qty', 'quantity finished']],
      ['Production_Line_ID', 'Production line', 'optional', 'text', ['line', 'work centre', 'work center', 'resource']],
      ['Order_Status', 'Status', 'recommended', 'text', ['status', 'job status']]] }
  /* Stage 3 (owner approval 12 Dec 2026): alternatives also cover the column headings in the publishers' documentation for
     Shopify (product, inventory and order exports), Xero Items, Sage 50 inventory items and Unleashed products. Suggestions only:
     the customer confirms each one. Shopify "Available" is not offered for quantity on hand (it is stock after committed orders). */
  ].map(s => Object.assign(s, { cols: s.cols.map(([name, label, need, type, alt, zeroOK]) => ({ name, label, need, type, alt, zeroOK: !!zeroOK })) }));

  const ZERO = '__none0__', SKIP = '__skip__';

  /* ---------- pure logic (tested in Node through CGMap.logic) ---------- */
  /* Customer-simulation fix (11 Dec 2026): report-style exports often have a title, a "printed on" line and blank rows above
     the column headings. The heading row is the row, among the first 15, with the most text cells (2 or more); on a tie the
     earliest. A plain sheet keeps row 1, as before. */
  function headRow(ws) {
    if (!ws || !ws['!ref']) return 0;
    const top = X.utils.sheet_to_json(ws, { header: 1, blankrows: true, defval: null }).slice(0, 15);
    let best = 0, bestN = 0;
    top.forEach((r, i) => { const n = (r || []).filter(v => typeof v === 'string' && v.trim() !== '').length; if (n >= 2 && n > bestN) { best = i; bestN = n; } });
    return best;
  }
  function headersOf(ws) {
    if (!ws || !ws['!ref']) return [];
    const all = X.utils.sheet_to_json(ws, { header: 1, blankrows: true, defval: null }), row = all[headRow(ws)] || [];
    return row.map(h => (h == null ? '' : String(h).trim())).filter(Boolean);
  }
  function rowsOf(ws) { // data rows keyed by trimmed heading, read from the heading row found above
    const all = X.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: null }), h = headRow(ws), raw = X.utils.sheet_to_json(ws, { header: 1, blankrows: true, defval: null });
    const head = (raw[h] || []).map(v => (v == null ? '' : String(v).trim())), out = [];
    for (const r of raw.slice(h + 1)) { if (!r || r.every(v => v == null || (typeof v === 'string' && v.trim() === ''))) continue; const o = {}; head.forEach((k, i) => { if (k) o[k] = r[i] === undefined ? null : r[i]; }); out.push(o); }
    return all.length ? out : [];
  }
  /* A workbook that already has SCIE's eight sheet names takes the original route unchanged: missing or blank columns in it are
     handled and reported by the established import checks (X1 integrity), exactly as before this screen existed. */
  function exactMatch(wb) { return SPEC.every(s => !!wb.Sheets[s.sheet]); }
  /* Only real Excel files are offered the matching screen (.xlsx is a zip: "PK"; .xls is OLE2: D0 CF 11 E0). Anything else goes to
     the original import, which gives its established messages for wrong or corrupted files. */
  function isExcel(buf) { const b = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)); return (b[0] === 0x50 && b[1] === 0x4b) || (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0); }
  function suggestSheet(spec, names) {
    const ex = names.find(n => norm(n) === norm(spec.sheet));
    if (ex) return { pick: ex, how: 'exact' };
    const alt = names.find(n => spec.alt.some(a => norm(a) === norm(n))) || names.find(n => (WORDS[spec.sheet] || /$^/).test(String(n).toLowerCase()));
    return alt ? { pick: null, suggest: alt, how: 'suggested' } : { pick: null, how: 'none' };
  }
  /* common words in export sheet names (customer simulation, 11 Dec 2026); always a suggestion for the consultant to confirm */
  const WORDS = { Products: /product|item list|items|catalog|article|material master/, Materials: /raw material|component|ingredient/, BOM: /\bbom\b|bill of material|recipe/,
    'Demand History': /sales|demand|invoice|shipment|despatch|dispatch/, Inventory: /stock|inventory|on.?hand|valuation/, Suppliers: /supplier|vendor/, 'Purchase Orders': /purchase|\bpos?\b|goods.?in|receipt/, 'Production Orders': /production|works.?order|manufactur/ };
  /* Same-meaning headings (19 Dec 2026, live uploads): "Allocated_Units", "Reorder_Point_Units" and "Unit_Cost_GBP" mean SCIE's
     "Allocated_Qty", "Reorder_Point_Qty" and "Unit cost", but were not recognised. canon() reads a heading as words, treats
     units/quantity/qty/pcs as the same word, and drops currency words (GBP) and punctuation. Two headings with the same words
     in the same order mean the same thing. Still only a suggestion: SCIE checks the column's values before it is accepted. */
  const QTY = new Set(['units', 'unit', 'qty', 'quantity', 'quantities', 'qnty', 'pcs', 'pieces']), CUR = new Set(['gbp', 'gbr', 'pounds', 'sterling']);
  function canon(s) {
    const ws = String(s == null ? '' : s).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/£/g, ' ').toLowerCase().split(/[^a-z0-9%]+/).filter(Boolean);
    // "unit" is only a quantity word at the end ("Allocated Unit(s)"), never in "unit cost" or "unit of measure"
    return ws.map((w, i) => (QTY.has(w) && (w !== 'unit' || i === ws.length - 1)) ? 'qty' : w === '%' || w === 'percent' || w === 'pct' ? 'pct' : w).filter(w => !CUR.has(w)).join(' ');
  }
  /* Reusable heading rules the owner adds in the admin area (19 Dec 2026): heading -> SCIE sheet and field. They only ever
     SUGGEST (never more than Likely: the customer still accepts), and they never change a mapping already saved. */
  let RULES = [];
  function setRules(list) { RULES = (Array.isArray(list) ? list : []).filter(r => r && r.heading && r.sheet && r.field).map(r => ({ key: canon(r.heading), sheet: r.sheet, field: r.field })); }
  const ruleFor = (sheet, field, h) => RULES.some(r => r.sheet === sheet && r.field === field && r.key === canon(h));
  function suggestCol(col, headers, sheet) {
    const ex = headers.find(h => norm(h) === norm(col.name) || norm(h) === norm(col.label));
    if (ex) return { pick: ex, how: 'exact' };
    const alt = headers.find(h => col.alt.some(a => norm(a) === norm(h)));
    if (alt) return { pick: null, suggest: alt, how: 'suggested' };
    const keys = [col.name, col.label, ...col.alt].map(canon), eq = headers.find(h => canon(h) && keys.includes(canon(h)));
    if (eq) return { pick: null, suggest: eq, how: 'suggested' };
    const rl = sheet && headers.find(h => ruleFor(sheet, col.name, h));
    return rl ? { pick: null, suggest: rl, how: 'suggested' } : { pick: null, how: 'none' };
  }
  /* Headings SCIE does not need (19 Dec 2026): shown as "not needed, kept in your file" instead of as a problem. */
  const NOT_NEEDED = [
    [/available|free.?to.?use|free.?stock/i, 'SCIE works out available stock itself (on hand minus allocated).'],
    [/value|revenue|turnover|amount|total|margin/i, 'SCIE works out values from quantities, costs and prices.'],
    [/last.?(movement|moved|sold|sale|received|receipt|count|activity)|days.?since/i, 'SCIE works out movement from your sales history.'],
    [/note|comment|remark|risk|memo|description of issue/i, 'Notes are kept with your file for the consultant, not analysed.'],
    [/data.?source|source.?system|exported|extract|created.?by|modified|updated/i, 'A record of where the data came from: not analysed.'],
    [/customer.?count|customers|no.? of customers/i, 'SCIE uses units sold, not customer counts.'],
    [/preferred|rating|score|grade|abc|xyz|class(ification)?/i, 'SCIE makes its own priorities from your sales and stock.'],
    [/barcode|ean|upc|gtin|image|url|weight|dimension|colour|color|size|vat|tax/i, 'Product details SCIE does not need for stock analysis.'],
    [/supplier|vendor/i, 'On a product list this links each product to its supplier: tick "We buy and sell finished products only" and SCIE uses it for supplier lead times.'],
    [/warehouse|site|branch|depot|store/i, 'SCIE analyses stock per item; a separate location is only used on the stock sheet.']];
  function whyNotNeeded(h) { const m = NOT_NEEDED.find(([re]) => re.test(String(h))); return m ? m[1] : null; }
  function initialPlan(wb) {
    const names = wb.SheetNames.slice();
    return SPEC.map(s => {
      const sg = suggestSheet(s, names);
      const sheet = sg.pick;
      const hs = sheet ? headersOf(wb.Sheets[sheet]) : [];
      return { sheet: s.sheet, src: sheet, srcHow: sg.how, srcSuggest: sg.suggest || null, cols: s.cols.map(c => { const g = suggestCol(c, hs, s.sheet); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }) };
    });
  }
  const isBlank = v => v == null || (typeof v === 'string' && v.trim() === '');
  const asNum = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && isFinite(+v.replace(/[£,\s]/g, '')) ? +v.replace(/[£,\s]/g, '') : NaN);
  /* ---------- preparation options (11 Dec 2026): each is chosen by the customer, never assumed ----------
     opts.gbp          the customer confirms money values are in pounds sterling (without it, the check reminds them)
     opts.dates        '' (Excel dates only) | 'dmy' (text dates written day-first, 31/12/2026) | 'ymd' (2026-12-31)
     opts.productOnly  the business buys and sells finished products only: Materials and BOM may be "not supplied"
     opts.salesLines   the sales sheet has one row per sale or order line: SCIE adds the quantities up by product and month
     opts.sumLocations stock for the same item listed at several locations is added up into one row per item
     opts.itemPolicy   with sumLocations: a reorder point or safety stock that is the same on every location row of an item is an
                       item-level figure repeated by the customer's system, so it is used once, not added up (public datasets, 12 Dec 2026)
     plan[i].extra     further customer sheets with the same columns, appended to the first (e.g. one stock sheet per site) */
  function textDate(v, mode) {
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v !== 'string' || !mode) return null;
    let y, m, dd, t = v.trim(), r;
    if (mode === 'dmy' && (r = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(t))) { dd = +r[1]; m = +r[2]; y = +r[3]; if (y < 100) y += 2000; }
    else if (mode === 'ymd' && (r = /^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})(?:[T ].*)?$/.exec(t))) { y = +r[1]; m = +r[2]; dd = +r[3]; }
    else return null;
    const out = new Date(y, m - 1, dd);
    return out.getFullYear() === y && out.getMonth() === m - 1 && out.getDate() === dd ? out : null; // rejects 31/02 and month 13
  }
  // A plain text date written 2025-11-01 (4-digit year first, no time) can be read only one way, so it is read whatever the date
  // setting (19 Dec 2026: the owner's own upload stopped on "Sales_Month" written so). Day-first or month-first text, and any date
  // with a time or time zone (Shopify: "2026-03-14 10:02:11 +0000", where the zone can move the day), still need the person's choice.
  const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/, isoDay = v => typeof v === 'string' && ISO_DAY.test(v.trim()) ? textDate(v, 'ymd') : null;
  const anyDate = (v, mode) => textDate(v, mode) || isoDay(v);
  /* Stock date (owner approval 28 Dec 2026): a stock date is readable when it is a real date from 2000 onwards (1 Jan 1970 is what a blank
     becomes in many systems). With none on the stock report the customer may state the date the figures were taken (opts.stockDate,
     YYYY-MM-DD); that is a genuine stock date and is reported as theirs. Nothing else is substituted: order or sales dates are not stock dates. */
  const readableStock = (v, mode) => { const d = Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v) ? v : typeof v === 'string' && v.trim() ? anyDate(v.trim(), mode) : null; return d && d.getFullYear() >= 2000 ? d : null; };
  const statedDate = v => typeof v === 'string' && ISO_DAY.test(v) && textDate(v, 'ymd') && +v.slice(0, 4) >= 2000 ? v : null;
  /* Stock held at several locations (19 Dec 2026). Read with "one row per product", a warehouse-by-warehouse stock list makes each
     location a separate product with the full sales of that product, so demand is counted once per location. When the stock list
     itself shows it is held at several locations (a matched location column, products at 2 or more locations, and never two rows
     for the same product at the same location), adding up is the only sensible reading: the caller ticks the option and says so. */
  function multiLocation(wb, plan) {
    const inv = (plan || []).find(q => q.sheet === 'Inventory'); if (!inv || !inv.src || inv.src === SKIP) return null;
    const idc = inv.cols.find(c => c.name === 'Item_ID'), lc = inv.cols.find(c => c.name === 'Location'); if (!idc || !idc.src || !lc || !lc.src || lc.src === ZERO) return null;
    const rows = gather(wb, inv).rows, at = new Map(); let pairs = 0, repeat = 0;
    for (const r of rows) { const i = r[idc.src], l = r[lc.src]; if (isBlank(i) || isBlank(l)) continue; const k = String(i).trim().toUpperCase(), set = at.get(k) || new Set(), lk = String(l).trim().toUpperCase();
      if (set.has(lk)) repeat++; else { set.add(lk); pairs++; } at.set(k, set); }
    const multi = [...at.values()].filter(x => x.size > 1).length, locs = new Set([...at.values()].flatMap(x => [...x])).size;
    return multi ? { sheet: inv.src, items: at.size, multi, locations: locs, rows: pairs + repeat, pure: repeat === 0 } : null;
  }
  const sheetsOf = p => [p.src, ...(p.extra || [])].filter(n => n && n !== SKIP);
  function gather(wb, p) { // rows of the chosen sheet and any extra sheets, and the matched headings an extra sheet lacks
    const need = p.cols.filter(c => c.src && c.src !== ZERO).map(c => c.src), rows = [], lacking = [];
    /* rows without a code, and "Total" rows from report exports, are left out here, so every later check counts only the rows
       that are analysed (customer simulation, 11 Dec 2026) */
    const key = (p.cols.find(c => /(^SKU$|_ID$)/.test(c.name) && c.src && c.src !== ZERO) || {}).src; let dropped = 0;
    for (const n of sheetsOf(p)) { if (!wb.Sheets[n]) continue; const hs = headersOf(wb.Sheets[n]); if (n !== p.src) need.filter(h => !hs.includes(h)).forEach(h => lacking.push(`"${n}" has no column "${h}"`));
      rowsOf(wb.Sheets[n]).forEach(r => { if (key) { const k = r[key]; if (isBlank(k) || /^(grand\s+)?(sub\s*)?totals?:?$/i.test(String(k).trim())) { dropped++; return; } } rows.push(r); }); }
    return { rows, lacking, dropped };
  }
  // spreadsheet dates can arrive a fraction of a second before midnight (31 Oct 23:59:59.999 for 1 Nov): round to the minute first
  const monthKey = d0 => { const d = new Date(Math.round(d0.getTime() / 6e4) * 6e4); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
  /* Old open purchase orders (19 Dec 2026). An open line far past its due date is usually an order that will not come, or one
     received or cancelled without being closed. SCIE counts open lines as stock arriving now, so the customer is asked, line by
     line or all at once, whether they are still coming. Nothing changes until they answer; their answer is saved with the matching
     (opts.oldLines: which lines, when) and applied in prepare() above to the analysed copy only. */
  const OLD_DAYS = 60, NOT_COMING = 'Cancelled (customer confirmed not coming)', UNSURE = '(customer unsure: investigate)', COMING = '(customer confirmed still coming)', DONE_ST = /^(received|closed|complete|completed|fully received|delivered|invoiced)$/i, VOID_ST = /^(cancel.*|rejected|void|deleted)$/i;
  const isoOf = v => v instanceof Date && !isNaN(v) ? new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())).toISOString().slice(0, 10) : (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : null);
  const lineKey = r => [r.PO_ID, r.Material_ID, isoOf(r.Promised_Date)].map(v => v == null ? '' : String(v).trim()).join('|');
  function oldOpenLines(wb, plan, opts) {
    const o = Object.assign({}, opts || {}, { oldLines: null }), po = (plan || []).find(q => q.sheet === 'Purchase Orders'); if (!po || !po.src || po.src === SKIP) return null;
    const has = n => po.cols.some(c => c.name === n && c.src && c.src !== ZERO); if (!has('PO_ID') || !has('Promised_Date')) return null;
    const P = prepare(wb, plan, o).sheets, rows = (P['Purchase Orders'] || {}).rows || [], inv = (P.Inventory || {}).rows || [];
    const t = v => { const k = isoOf(v); return k ? Date.parse(k) : null; };
    const snaps = inv.map(r => t(r.Snapshot_Date)).filter(x => x != null), dates = rows.flatMap(r => [t(r.Order_Date), t(r.Received_Date)]).filter(x => x != null);
    const asOf = snaps.length ? Math.max(...snaps) : dates.length ? Math.max(...dates) : null; if (asOf == null) return null;
    const lines = rows.filter(r => { const st = isBlank(r.PO_Status) ? '' : String(r.PO_Status).trim(); if (DONE_ST.test(st) || VOID_ST.test(st)) return false;
        if (!isBlank(r.Received_Date) && (isBlank(r.Ordered_Qty) || (+r.Received_Qty || 0) >= +r.Ordered_Qty)) return false; const d = t(r.Promised_Date); return d != null && (asOf - d) / 864e5 > OLD_DAYS; })
      .map(r => { const q = isBlank(r.Ordered_Qty) ? null : Math.max(0, +r.Ordered_Qty - (+r.Received_Qty || 0)); return { key: lineKey(r), po: r.PO_ID, item: r.Material_ID == null ? null : r.Material_ID, due: isoOf(r.Promised_Date), daysOverdue: Math.round((asOf - t(r.Promised_Date)) / 864e5), outstanding: q, status: r.PO_Status == null ? null : String(r.PO_Status) }; })
      .sort((a, b) => b.daysOverdue - a.daysOverdue);
    return { asOf: new Date(asOf).toISOString().slice(0, 10), asOfFrom: snaps.length ? 'stock date' : 'latest order or receipt date', days: OLD_DAYS, lines, canRecord: has('PO_Status') };
  }
  function prepare(wb, plan, opts) { // SCIE-named rows per sheet, after the customer's chosen preparation; notes say what was done
    const o = opts || {}, out = {}, notes = [];
    for (const p of plan) {
      const s = SPEC.find(q => q.sheet === p.sheet), mapped = p.cols.filter(c => c.src);
      if (p.src === SKIP || !p.src) { out[s.sheet] = { header: s.cols.map(c => c.name), rows: [] }; continue; }
      const { rows, dropped: left } = gather(wb, p);
      if (left) notes.push(`${s.sheet}: ${left} row${left === 1 ? '' : 's'} without a code or labelled Total left out.`);
      let data = rows.map(r => { const x = {}; for (const c of mapped) { const col = s.cols.find(q => q.name === c.name), v = r[c.src];
        x[c.name] = c.src === ZERO ? 0 : v === undefined ? null : (col.type === 'number' || col.type === 'fraction') && typeof v === 'string' && !isNaN(asNum(v)) ? asNum(v) : col.type === 'date' && typeof v === 'string' && anyDate(v, o.dates) ? anyDate(v, o.dates) : v; } return x; });
      let header = mapped.map(c => c.name);
      /* code columns: spaces trimmed; capitals ignored if the consultant ticks it (customer simulation, 11 Dec 2026) */
      const codes = mapped.filter(c => /(^SKU$|_ID$)/.test(c.name)).map(c => c.name);
      if (codes.length) data.forEach(r => { for (const k of codes) if (typeof r[k] === 'string') { r[k] = r[k].trim(); if (o.caseFold) r[k] = r[k].toUpperCase(); } });
      if (s.sheet === 'Inventory') { const st = statedDate(o.stockDate), dc = mapped.find(c => c.name === 'Snapshot_Date' && c.src !== ZERO), has = !!dc && data.some(r => readableStock(r.Snapshot_Date, o.dates));
        if (st && !has) { const d = new Date(+st.slice(0, 4), +st.slice(5, 7) - 1, +st.slice(8, 10)); data.forEach(r => { r.Snapshot_Date = d; }); if (!header.includes('Snapshot_Date')) header = [...header, 'Snapshot_Date'];
          notes.push(`Inventory: stock date ${st}, as entered by the customer (the stock report has no stock date).`); } }
      /* old open orders the customer confirmed are not coming (19 Dec 2026): treated as cancelled in the copy SCIE analyses only */
      // three answers (20 Dec 2026): not coming = cancelled; still coming and unsure stay open, marked so the report can tell them apart
      if (s.sheet === 'Purchase Orders' && o.oldLines && header.includes('PO_Status')) {
        const no = new Set(o.oldLines.notComing || []), un = new Set(o.oldLines.unsure || []), yes = new Set(o.oldLines.coming || []); let n = 0, u = 0, y = 0;
        data.forEach(r => { const k = lineKey(r), was = isBlank(r.PO_Status) ? 'Open' : String(r.PO_Status).trim();
          if (no.has(k)) { r.PO_Status = NOT_COMING; n++; } else if (un.has(k)) { r.PO_Status = `${was} ${UNSURE}`; u++; } else if (yes.has(k)) { r.PO_Status = `${was} ${COMING}`; y++; } });
        if (n || u || y) notes.push(`Purchase Orders: your answers on old open orders are applied to this analysis (${[n && `${n} not coming, treated as cancelled`, y && `${y} still coming`, u && `${u} unsure, kept as on order and marked to investigate`].filter(Boolean).join('; ')}). Your file is not changed.`); }
      if (s.sheet === 'Demand History' && o.salesLines && data.length) {
        const g = new Map(), skus = new Set(), months = new Set(); let used = 0;
        for (const r of data) { const dt = r.Month_Start instanceof Date && !isNaN(r.Month_Start) ? r.Month_Start : null, q = typeof r.Units_Sold === 'number' ? r.Units_Sold : NaN;
          if (!dt || isBlank(r.SKU) || isNaN(q)) continue; used++; const k = String(r.SKU) + '\u0000' + monthKey(dt); skus.add(String(r.SKU)); months.add(monthKey(dt));
          const e = g.get(k) || { u: 0, o: 0 }; e.u += q; if (typeof r.Customer_Orders === 'number') e.o += r.Customer_Orders; g.set(k, e); }
        const ms = [...months].sort(), all = []; if (ms.length) { let [y, m] = ms[0].split('-').map(Number); const [y2, m2] = ms[ms.length - 1].split('-').map(Number); while (y < y2 || (y === y2 && m <= m2)) { all.push([y, m]); m++; if (m > 12) { m = 1; y++; } } }
        const hasOrders = header.includes('Customer_Orders');
        data = [...skus].sort().flatMap(sku => all.map(([y, m]) => { const e = g.get(sku + '\u0000' + `${y}-${String(m).padStart(2, '0')}`); const x = { Month_Start: new Date(y, m - 1, 1), SKU: sku, Units_Sold: e ? e.u : 0 }; if (hasOrders) x.Customer_Orders = e ? e.o : 0; return x; }));
        header = ['Month_Start', 'SKU', 'Units_Sold', ...(hasOrders ? ['Customer_Orders'] : [])];
        notes.push(`Demand History: ${used} sales lines added up into ${data.length} product-months (${skus.size} products, ${all.length} months); a month with no sales lines for a product counts as zero sales.`);
      }
      if (s.sheet === 'Inventory' && o.sumLocations && data.length) {
        const g = new Map(), order = []; for (const r of data) { const k = isBlank(r.Item_ID) ? null : String(r.Item_ID); if (k === null) continue; if (!g.has(k)) { g.set(k, []); order.push(k); } g.get(k).push(r); }
        const Q = ['On_Hand_Qty', 'Allocated_Qty', 'On_Order_Qty', 'Reorder_Point_Qty', 'Safety_Stock_Qty'].filter(f => header.includes(f)); let combined = 0;
        data = order.map(k => { const rs = g.get(k); if (rs.length === 1) return rs[0]; combined++; const x = Object.assign({}, rs[0]);
          for (const f of Q) x[f] = rs.every(r => typeof r[f] === 'number') ? (o.itemPolicy && (f === 'Reorder_Point_Qty' || f === 'Safety_Stock_Qty') && rs.every(r => r[f] === rs[0][f]) ? rs[0][f] : rs.reduce((a, r) => a + r[f], 0)) : null; // a blank at any location leaves the total blank; an item-level figure repeated on every row is used once when the customer says so
          if (header.includes('Unit_Cost_GBP')) { const cs = rs.map(r => r.Unit_Cost_GBP); if (cs.every(c => typeof c === 'number')) { const same = cs.every(c => c === cs[0]), w = rs.reduce((a, r) => a + (typeof r.On_Hand_Qty === 'number' ? Math.max(0, r.On_Hand_Qty) : 0), 0); x.Unit_Cost_GBP = same ? cs[0] : w > 0 ? rs.reduce((a, r) => a + r.Unit_Cost_GBP * Math.max(0, typeof r.On_Hand_Qty === 'number' ? r.On_Hand_Qty : 0), 0) / w : cs[0]; } else x.Unit_Cost_GBP = null; }
          if (header.includes('Location')) x.Location = `All locations (${rs.length})`; return x; });
        notes.push(`Inventory: ${combined} item${combined === 1 ? '' : 's'} held at several locations added up into one row each (quantities summed; where unit costs differ, the stock-weighted average is used${o.itemPolicy ? '; a reorder point or safety stock that is the same at every location is used once' : ''}).`);
      }
      /* a business that buys and sells finished products only: every stock row is a finished product, so an unmatched item
         type is filled in as Finished_Good (the customer ticked that option; nothing else is assumed) */
      if (s.sheet === 'Inventory' && o.productOnly && !header.includes('Item_Type')) { data.forEach(r => { r.Item_Type = 'Finished_Good'; }); header = [...header, 'Item_Type']; notes.push('Inventory: every item recorded as a finished product.'); }
      out[s.sheet] = { header, rows: data };
    }
    /* no product list supplied (customer simulation, 11 Dec 2026): the products are the codes in the sales and the stock (finished
       products only when item types say so). Codes only: names, costs and prices stay missing and are reported as such. */
    const pp = plan.find(q => q.sheet === 'Products');
    if (pp && pp.src === SKIP && out.Products && !out.Products.rows.length) {
      const seen = new Set(); const add = c => { if (!isBlank(c)) seen.add(String(c)); };
      ((out['Demand History'] || {}).rows || []).forEach(r => add(r.SKU));
      ((out.Inventory || {}).rows || []).forEach(r => { if (o.productOnly || r.Item_Type == null || /finished/i.test(String(r.Item_Type))) add(r.Item_ID); });
      out.Products = { header: ['SKU'], rows: [...seen].sort().map(c => ({ SKU: c })) };
      notes.push(`Products: no product list supplied; ${seen.size} product code${seen.size === 1 ? '' : 's'} taken from the sales and stock (names, costs and prices missing).`);
    }
    return { sheets: out, notes };
  }
  function validate(wb, plan, opts) { // returns {errors:[], warnings:[], ok, rowsBySheet}
    const errors = [], warnings = [], info = [], rowsBySheet = {}, o = opts || {}, skippable = s => s.skippable || (o.productOnly && (s.sheet === 'Materials' || s.sheet === 'BOM'));
    const NS = { 'Purchase Orders': 'Lead times will come from the Materials sheet, and supplier reliability cannot be measured.', 'Production Orders': 'Production timing and attainment will not be analysed.', Materials: 'Material shortages, ordering act-by dates and supplier-linked material findings are not available; product stock health, shortage risk, excess stock and forecasts are.', BOM: 'Material requirements cannot be worked out from products.', Products: 'The products are taken from the codes in your sales and stock; names, costs and selling prices will be missing, so stock and sales at risk cannot be valued in £.', Suppliers: 'Supplier names will not be shown; supplier codes, where your other sheets have them, still are.' };
    if (opts && !o.gbp) warnings.push('Money values are treated as pounds sterling (GBP): SCIE shows all money in £ and does not convert currencies. Tick the GBP confirmation above, or convert other currencies to GBP first.');
    for (const p of plan) {
      const s = SPEC.find(q => q.sheet === p.sheet);
      if (p.src === SKIP) { if (!skippable(s)) { errors.push(`${s.sheet}: SCIE needs this sheet${s.sheet === 'Materials' || s.sheet === 'BOM' ? ' unless you tick "We buy and sell finished products only"' : ''}.`); continue; } info.push(`${s.sheet}: not supplied. ${NS[s.sheet]}`); continue; }
      if (!p.src || !wb.Sheets[p.src]) { errors.push(`${s.sheet}: choose which of your sheets holds this information${skippable(s) ? ', or choose "I don\'t have this"' : ''}.`); continue; }
      const gathered = gather(wb, p), rows = gathered.rows;
      gathered.lacking.forEach(x => errors.push(`${s.sheet}: the extra sheet ${x}. Extra sheets must have the same columns as "${p.src}".`));
      if ((p.extra || []).length) info.push(`${s.sheet}: ${sheetsOf(p).length} of your sheets combined (${sheetsOf(p).join(', ')}), ${rows.length} rows in all.`);
      rowsBySheet[p.sheet] = rows.length;
      if (!rows.length) { errors.push(`${s.sheet} (your sheet "${p.src}"): the sheet has no rows of data.`); continue; }
      const used = {};
      for (const c of p.cols) {
        const col = s.cols.find(q => q.name === c.name);
        if (!c.src) { if (col.need === 'required') errors.push(`${s.sheet}: "${col.label}" is required. Choose the column that holds it.`); else if (col.need === 'recommended' && !(o.productOnly && s.sheet === 'Inventory' && col.name === 'Item_Type')) warnings.push(`${s.sheet}: "${col.label}" is not matched. ${consequence(s.sheet, col.name)}`); continue; }
        if (c.src === ZERO) { info.push(`${s.sheet}: "${col.label}" set to none (0) for every row, as you chose.`); continue; }
        if (used[c.src]) warnings.push(`${s.sheet}: your column "${c.src}" is matched to both "${used[c.src]}" and "${col.label}". Check this is intended.`);
        used[c.src] = col.label;
        const vals = rows.map(r => r[c.src]), blank = vals.filter(isBlank).length, filled = vals.length - blank;
        if (filled === 0) { (col.need === 'required' ? errors : warnings).push(`${s.sheet}: your column "${c.src}" (${col.label}) is empty in every row.${col.need === 'required' ? '' : ' ' + consequence(s.sheet, col.name)}`); continue; }
        if (blank) { const msg = blankNote(s.sheet, col, blank, vals.length); if (msg) (col.need === 'required' && col.type === 'id' ? errors : warnings).push(msg); }
        if (col.type === 'number' || col.type === 'fraction') {
          const bad = vals.filter(v => !isBlank(v) && isNaN(asNum(v))), neg = vals.filter(v => asNum(v) < 0);
          if (bad.length) (col.need === 'required' ? errors : warnings).push(`${s.sheet}: ${bad.length} value${bad.length > 1 ? 's' : ''} in "${c.src}" ${bad.length > 1 ? 'are' : 'is'} not a number (for example "${esc(String(bad[0]).slice(0, 30))}"). ${col.need === 'required' ? 'Correct these and load the file again.' : 'They will be treated as missing, not as zero.'}`);
          if (neg.length) warnings.push(`${s.sheet}: ${neg.length} negative value${neg.length > 1 ? 's' : ''} in "${c.src}". SCIE reports these under Data quality.`);
          if (col.type === 'fraction') { const big = vals.filter(v => asNum(v) >= 1); if (big.length) errors.push(`${s.sheet}: "${c.src}" should be a fraction (0.02 for 2%), but ${big.length} value${big.length > 1 ? 's are' : ' is'} 1 or more. Convert percentages to fractions, or leave this column unmatched.`); }
        }
        /* 11 Dec 2026 fix: only real Excel dates are accepted, as the analysis itself requires. Text such as "01/11/2025" used to pass
           this check (read month-first by the browser) and was then rejected by the analysis, leaving demand empty. */
        if (col.type === 'date' && o.dates) { const bad = vals.filter(v => !isBlank(v) && !anyDate(v, o.dates)); if (bad.length) (col.need === 'required' ? errors : warnings).push(`${s.sheet}: ${bad.length} value${bad.length > 1 ? 's' : ''} in "${c.src}" could not be read as ${o.dates === 'dmy' ? 'day-first dates (31/12/2026)' : 'year-first dates (2026-12-31)'} or Excel dates (for example "${esc(String(bad[0]).slice(0, 30))}").${col.need === 'required' ? ' Correct these and load the file again.' : ' They will be treated as missing.'}`); }
        else if (col.type === 'date') { const bad = vals.filter(v => !isBlank(v) && !(v instanceof Date && !isNaN(v)) && !isoDay(v)); if (bad.length) (col.need === 'required' ? errors : warnings).push(`${s.sheet}: ${bad.length} value${bad.length > 1 ? 's' : ''} in "${c.src}" ${bad.length > 1 ? 'are' : 'is'} text, not an Excel date (for example "${esc(String(bad[0]).slice(0, 30))}"). Text dates cannot be read safely (01/11/2025 could be 1 November or 11 January). Choose how text dates are written under "About your data" above, or convert the column to dates in Excel (Data > Text to Columns > Date: DMY).${col.need === 'required' ? '' : ' Until then these dates are treated as missing.'}`); }
      }
    }
    // options that work on the whole sheet
    const dh = plan.find(p => p.sheet === 'Demand History');
    if (o.salesLines && dh && dh.src && dh.src !== SKIP) {
      if (dh.cols.some(c => c.name === 'Forecast_Units' && c.src)) errors.push('Demand History: a forecast column cannot be used with sales lines (forecasts cannot be added up from individual sales). Leave "Your forecast" unmatched.');
      const pr = prepare(wb, [dh], o).sheets['Demand History'].rows; if (pr.length) { const last = pr.reduce((a, r) => (r.Month_Start > a ? r.Month_Start : a), pr[0].Month_Start), lines = gather(wb, dh).rows.map(r => { const c = dh.cols.find(q => q.name === 'Month_Start'); return c && c.src ? textDate(r[c.src], o.dates || 'none') || (r[c.src] instanceof Date ? r[c.src] : null) : null; }).filter(Boolean), lastDay = lines.reduce((a, d) => (d > a ? d : a), lines[0]);
        info.push(`Demand History: sales lines will be added up into monthly sales (${pr.length} product-months). A month with no sales lines for a product counts as zero sales, so the sheet must hold every sale.`);
        if (lastDay && lastDay.getDate() < 25) warnings.push(`Demand History: the latest sale is on ${lastDay.toLocaleDateString('en-GB')}, so ${last.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })} may be incomplete and would look like a quiet month. Export whole months if you can.`); }
    }
    const inv = plan.find(p => p.sheet === 'Inventory');
    if (inv && inv.src && inv.src !== SKIP) { const idc = inv.cols.find(c => c.name === 'Item_ID'); if (idc && idc.src) { const ids = gather(wb, inv).rows.map(r => r[idc.src]).filter(v => !isBlank(v)).map(String), seen = new Set(), dup = new Set(); ids.forEach(i => (seen.has(i) ? dup.add(i) : seen.add(i)));
      if (dup.size && !o.sumLocations) warnings.push(`Inventory: ${dup.size} item code${dup.size > 1 ? 's appear' : ' appears'} more than once (for example ${[...dup].slice(0, 3).join(', ')}). If this is stock held at several locations, tick "Add up stock held at several locations"; otherwise SCIE reports them as duplicates under Data quality.`);
      if (dup.size && o.sumLocations) { const dc = inv.cols.find(c => c.name === 'Snapshot_Date'); if (dc && dc.src) { const rows = gather(wb, inv).rows, by = {}; rows.forEach(r => { const k = isBlank(r[idc.src]) ? null : String(r[idc.src]); if (k === null || !dup.has(k)) return; const v = r[dc.src], t = v instanceof Date ? v.getTime() : String(v); (by[k] = by[k] || new Set()).add(t); }); const mixed = Object.keys(by).filter(k => by[k].size > 1); if (mixed.length) errors.push(`Inventory: stock for ${mixed.length} item${mixed.length > 1 ? 's' : ''} (for example ${mixed.slice(0, 3).join(', ')}) is dated differently at different locations. Stock can only be added up when it is counted on the same date.`); }
        info.push(`Inventory: ${dup.size} item${dup.size > 1 ? 's' : ''} held at several locations will be added up into one row each.`); } } }
    /* public dataset library (12 Dec 2026), import checks only: nothing here changes a figure.
       (1) Systems often repeat an item-level reorder point or safety stock on every location row. Adding those up multiplies them. */
    if (inv && inv.src && inv.src !== SKIP && o.sumLocations) { const idc = inv.cols.find(c => c.name === 'Item_ID'), pc = inv.cols.filter(c => (c.name === 'Reorder_Point_Qty' || c.name === 'Safety_Stock_Qty') && c.src && c.src !== ZERO);
      if (idc && idc.src && pc.length) { const by = new Map(); gather(wb, inv).rows.forEach(r => { const k = r[idc.src]; if (isBlank(k)) return; const a = by.get(String(k)) || []; a.push(r); by.set(String(k), a); });
        const multi = [...by.values()].filter(a => a.length > 1), same = multi.filter(a => pc.every(c => a.every(r => !isBlank(r[c.src]) && String(r[c.src]) === String(a[0][c.src])))), labels = pc.map(c => c.name === 'Safety_Stock_Qty' ? 'safety stock' : 'reorder point').join(' and ');
        if (same.length && !o.itemPolicy) warnings.push(`Inventory: ${same.length} of the ${multi.length} items held at several locations have exactly the same ${labels} on every location row (for example ${same[0][0][idc.src]}). If your system repeats an item-level figure on each row, tick "The reorder point and safety stock are per item"; otherwise they are added up across locations like stock.`);
        if (o.itemPolicy && multi.length > same.length) info.push(`Inventory: ${multi.length - same.length} item${multi.length - same.length === 1 ? ' has' : 's have'} a different ${labels} at different locations; these are added up across locations.`); } }
    /* (2) Status words the analysis does not recognise are treated as still open: an order "Deleted" or "Withdrawn" would count as supply.
       Rejected and Void are cancelled (owner approval 12 Dec 2026). */
    const statusWords = (sheet, col, known) => { const q = plan.find(p => p.sheet === sheet); if (!q || !q.src || q.src === SKIP) return; const c = q.cols.find(x => x.name === col); if (!c || !c.src || c.src === ZERO) return;
      const n = new Map(); gather(wb, q).rows.forEach(r => { const v = r[c.src]; if (isBlank(v)) return; const t = String(v).trim(); if (!known.test(t)) n.set(t, (n.get(t) || 0) + 1); });
      if (n.size) warnings.push(`${sheet}: the status ${[...n.keys()].slice(0, 6).map(t => `"${esc(t.slice(0, 30))}"`).join(', ')}${n.size > 6 ? ' and others' : ''} (${[...n.values()].reduce((a, b) => a + b, 0)} rows) ${n.size === 1 ? 'is' : 'are'} read as still open${sheet === 'Purchase Orders' ? ', so those orders count as stock on order' : ''}. SCIE recognises Received, Closed, Complete and Completed as finished${sheet === 'Purchase Orders' ? ', and Cancelled, Rejected and Void as cancelled' : ', and Cancelled as cancelled'}. If any of these mean the order was cancelled, change them to Cancelled in your file before loading it.`); };
    statusWords('Purchase Orders', 'PO_Status', /^(received|closed|complete|completed|cancel.*|rejected|void|open|pending|approved|ordered|placed|sent|confirmed|released|new|in progress|part(ially)? received|awaiting.*|outstanding)$/i);
    statusWords('Production Orders', 'Order_Status', /^(complete|completed|closed|cancelled|open|planned|released|firm|firmed|scheduled|in progress|started|new|pending|on hold)$/i);
    /* (3) An "active" column: on Products, N or No leaves a product out of the critical-risk findings (owner approval 12 Dec 2026);
       elsewhere it is recorded only. A column named like "Discontinued" means the opposite. */
    plan.filter(p => p.src && p.src !== SKIP).forEach(p => { const c = p.cols.find(x => x.name === 'Active_YN' && x.src && x.src !== ZERO); if (!c) return;
      if (/discontinu|obsolete|inactive|blocked|deleted|withdrawn|dead/i.test(c.src)) warnings.push(`${p.sheet}: your column "${c.src}" is matched to "Active (Y/N)", but its name suggests the opposite meaning (Y would mean discontinued). Leave it unmatched, or convert it so that Y means the item is still sold.`);
      info.push(p.sheet === 'Products' ? 'Products: products marked N (or No) in "Active (Y/N)" are treated as discontinued: they are left out of the critical-risk findings and listed separately. A blank or any other value counts as still sold.' : `${p.sheet}: "Active (Y/N)" is recorded but not used in the findings.`); });
    { const inv = plan.find(p => p.sheet === 'Inventory');
      if (inv && inv.src && inv.src !== SKIP && wb.Sheets[inv.src]) { const dc = inv.cols.find(c => c.name === 'Snapshot_Date' && c.src && c.src !== ZERO), st = statedDate(o.stockDate);
        const has = !!dc && gather(wb, inv).rows.some(r => readableStock(r[dc.src], o.dates));
        if (has) { if (st) info.push(`Stock date: taken from your column "${dc.src}"; the date you entered is not used.`); }
        else if (st) info.push(`Stock date: ${st}, as you entered it. ${dc ? `Your column "${dc.src}" has no readable date` : 'Your stock report has no stock date column'}, so act-by dates and outstanding orders are counted from the date you entered.`);
        else if (dc && !o.dates && gather(wb, inv).rows.some(r => typeof r[dc.src] === 'string' && anyDate(r[dc.src].trim(), 'dmy') || typeof r[dc.src] === 'string' && anyDate(r[dc.src].trim(), 'ymd'))) errors.push(`Inventory: your column "${dc.src}" holds stock dates written as text (for example "${esc(String(gather(wb, inv).rows.map(r => r[dc.src]).find(v => typeof v === 'string' && v.trim())).slice(0, 20))}"). Choose how your dates are written in "Dates written as text" above, so the stock date can be read. SCIE counts act-by dates, outstanding orders and supplier performance from it, and does not guess it.`);
        else errors.push(`Inventory: a stock date is required, the date your stock figures were taken. ${dc ? `Your column "${dc.src}" has no readable date (from 2000 onwards).` : 'Your stock report has no stock date column.'} Enter it in "Stock figures dated" above. SCIE counts act-by dates, outstanding orders and supplier performance from it, and does not guess it.`); } }
    /* customer simulation (11 Dec 2026): what the preparation will do, and codes that only match when capitals are ignored */
    if (!errors.length) { try { const pr = prepare(wb, plan, o), sh = pr.sheets; pr.notes.filter(n => /left out|taken from the sales/.test(n)).forEach(n => info.push(n));
      if (!o.caseFold) { const known = new Set(((sh.Products || {}).rows || []).map(r => String(r.SKU))), up = new Map([...known].map(c => [c.toUpperCase(), c])), odd = new Set();
        [...((sh['Demand History'] || {}).rows || []).map(r => r.SKU), ...((sh.Inventory || {}).rows || []).map(r => r.Item_ID)].forEach(c => { if (!isBlank(c) && !known.has(String(c)) && up.has(String(c).toUpperCase())) odd.add(String(c)); });
        if (odd.size) warnings.push(`${odd.size} code${odd.size === 1 ? '' : 's'} in your sales or stock match a product only if capitals are ignored (for example ${[...odd][0]} and ${up.get([...odd][0].toUpperCase())}). Tick "Treat codes as the same whatever the capitals" if they are the same product; otherwise SCIE treats them as different codes.`); } } catch (e) { /* the build reports any problem */ } }
    return { errors, warnings, info, rowsBySheet, ok: errors.length === 0 };
  }
  function consequence(sheet, name) {
    const C = { Safety_Stock_Qty: 'Without it, ordering advice cannot be given: items are shown as Not Assessed (SCIE never assumes zero safety stock).', Selling_Price_GBP: 'Sales at risk cannot be valued in £.', Unit_Cost_GBP: 'Stock values and excess stock cannot be valued in £.', Standard_Cost_GBP: 'Costs fall back to other figures where available; some values may be missing.', Lead_Time_Days: 'Lead times will come from purchase-order history where available.', Default_Supplier_ID: 'Materials cannot be linked to suppliers.', On_Order_Qty: 'Open orders will come from the Purchase Orders sheet only.', Reorder_Point_Qty: 'Your own reorder points cannot be compared.' };
    return C[name] || 'SCIE will report it as missing under Data quality and the related results will be limited.';
  }
  function blankNote(sheet, col, blank, n) {
    const share = `${blank} of ${n} rows`;
    if (col.name === 'Safety_Stock_Qty') return `${sheet}: safety stock is blank in ${share}. Those items will be shown as Not Assessed for ordering; blanks are not treated as zero (enter 0 where you really hold no safety stock).`;
    if (col.type === 'id' && col.need === 'required') return `${sheet}: "${col.label}" is blank in ${share}. Every row needs a code.`;
    if (col.need === 'optional') return null;
    return `${sheet}: "${col.label}" is blank in ${share}. Blanks stay blank (never zero) and are listed under Data quality.`;
  }
  function build(wb, plan, opts) { // a workbook with SCIE's sheet and column names, containing only what the customer matched
    const out = X.utils.book_new(), pr = prepare(wb, plan, opts).sheets;
    for (const s of SPEC) { const sh = pr[s.sheet] || { header: s.cols.map(c => c.name), rows: [] };
      X.utils.book_append_sheet(out, sh.rows.length ? X.utils.json_to_sheet(sh.rows, { header: sh.header, cellDates: true }) : X.utils.aoa_to_sheet([sh.header]), s.sheet); }
    return out;
  }
  const signature = wb => wb.SheetNames.map(n => n + ':' + headersOf(wb.Sheets[n]).join('|')).join('||');

  /* ---------- screen ---------- */
  let overlay = null;
  function close() { if (overlay) { overlay.remove(); overlay = null; } d.body.classList.remove('scie-mapping-open'); }
  function open(wb, fileName, proceed) {
    close();
    const plan = initialPlan(wb), names = wb.SheetNames.slice(), opts = { gbp: false, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: false };
    const canSkip = s => s.skippable || (opts.productOnly && (s.sheet === 'Materials' || s.sheet === 'BOM'));
    let saved = null; try { const all = JSON.parse(G.localStorage.getItem('scie.mapping.v1') || '{}'); saved = all[signature(wb)] || null; } catch (e) { saved = null; }
    overlay = d.createElement('div'); overlay.id = 'scie-map'; overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-labelledby', 'scie-map-h');
    d.body.appendChild(overlay); d.body.classList.add('scie-mapping-open');
    const anySuggest = () => plan.some(p => (!p.src && p.srcSuggest) || p.cols.some(c => !c.src && c.suggest));
    const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
    function draw(result) {
      const body = plan.map((p, i) => {
        const s = SPEC[i], hs = p.src && p.src !== SKIP ? headersOf(wb.Sheets[p.src]) : [];
        const sheetSel = `<select data-sheet="${i}" aria-label="Your sheet for ${esc(s.sheet)}">${opt('', '— choose your sheet —', !p.src)}${names.map(n => opt(n, n + (p.srcSuggest === n && !p.src ? '  (suggested)' : ''), p.src === n)).join('')}${canSkip(s) ? opt(SKIP, "I don't have this", p.src === SKIP) : ''}</select>`;
        const used = new Set(plan.flatMap(q => sheetsOf(q))), extra = p.src && p.src !== SKIP ? `<div class="scie-mrow"><label><span class="scie-mlabel">More sheets with the same columns</span></label><select data-extra="${i}" aria-label="Add another of your sheets to ${esc(s.sheet)}">${opt('', '+ Add another sheet (e.g. one per site)', true)}${names.filter(n => !used.has(n)).map(n => opt(n, n, false)).join('')}</select><span>${(p.extra || []).map(n => `<span class="scie-mtag">${esc(n)} <button type="button" class="scie-mx" data-m="rmx" data-i="${i}" data-n="${esc(n)}" aria-label="Remove ${esc(n)}">×</button></span>`).join(' ')}</span></div>` : '';
        const special = s.sheet === 'Demand History' && p.src && p.src !== SKIP ? `<label class="scie-mopt"><input type="checkbox" data-o="salesLines"${opts.salesLines ? ' checked' : ''}> This sheet has one row per sale or order line: add the quantities up by product and month (a month with no sales lines counts as zero sales, so the sheet must hold every sale; match the sale date and quantity below)</label>` : s.sheet === 'Inventory' && p.src && p.src !== SKIP ? `<label class="scie-mopt"><input type="checkbox" data-o="sumLocations"${opts.sumLocations ? ' checked' : ''}> Add up stock held at several locations (one row per item and location): quantities are summed; where unit costs differ the stock-weighted average is used</label><label class="scie-mopt"><input type="checkbox" data-o="itemPolicy"${opts.itemPolicy ? ' checked' : ''}> The reorder point and safety stock are per item (the same figure repeated on each location row): use it once, not added up</label>` : '';
        const tag = p.src && p.src !== SKIP ? (p.srcHow === 'exact' ? '<span class="scie-mtag ok">same name</span>' : '<span class="scie-mtag">your choice</span>') : (p.srcSuggest ? `<span class="scie-mtag sug">suggested: ${esc(p.srcSuggest)}</span>` : '');
        const cols = p.src && p.src !== SKIP ? `<div class="scie-mcols">${p.cols.map((c, j) => {
          const col = s.cols[j];
          const sel = `<select data-col="${i}:${j}" aria-label="Your column for ${esc(col.label)}">${opt('', col.need === 'required' ? '— choose (required) —' : '— not in my data —', !c.src)}${col.zeroOK ? opt(ZERO, 'None allocated (use 0 for every row)', c.src === ZERO) : ''}${hs.map(h => opt(h, h + (c.suggest === h && !c.src ? '  (suggested)' : ''), c.src === h)).join('')}</select>`;
          const t = c.src ? (c.how === 'exact' ? '<span class="scie-mtag ok">same name</span>' : '<span class="scie-mtag">your choice</span>') : (c.suggest ? `<span class="scie-mtag sug">suggested: ${esc(c.suggest)}</span>` : '');
          return `<div class="scie-mrow${!c.src && col.need === 'required' ? ' need' : ''}"><label><span class="scie-mlabel">${esc(col.label)}</span> <span class="scie-mneed ${col.need}">${col.need}</span></label>${sel}${t}</div>`;
        }).join('')}</div>` : '';
        return `<section class="scie-msheet"><h3>${esc(s.sheet)}</h3><p class="scie-note">${esc(s.what)}</p><div class="scie-mrow"><label><span class="scie-mlabel">Your sheet</span></label>${sheetSel}${tag}</div>${extra}${special}${cols}</section>`;
      }).join('');
      const res = result ? `<div class="scie-mresult" role="status">${result.errors.length ? `<h3>Please fix before continuing (${result.errors.length})</h3><ul class="err">${result.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<h3>Ready to analyse</h3>'}${result.warnings.length ? `<h4>Worth knowing (${result.warnings.length})</h4><ul class="warn">${result.warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${result.info.length ? `<ul class="info">${result.info.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : '';
      overlay.innerHTML = `<div class="scie-mbox"><div class="scie-mhead"><h2 id="scie-map-h">Match your workbook to SCIE</h2><button type="button" class="scie-btn scie-ghost" data-m="cancel">Cancel</button></div>
        <p>Your file <b>${esc(fileName)}</b> does not use SCIE's own sheet and column names, so tell SCIE where each piece of information is. Columns with the <b>same name</b> are matched for you. Likely matches are only <b>suggested</b>: nothing else is matched until you choose it. Nothing leaves your device.</p>
        <p class="scie-note"><b>Required</b>: SCIE cannot analyse without it. <b>Recommended</b>: results are reduced without it, and SCIE says which. <b>Optional</b>: extra detail. Blank cells are never treated as zero.</p>
        <div class="scie-mbar">${anySuggest() ? '<button type="button" class="scie-btn scie-ghost" data-m="suggest">Use all suggestions</button>' : ''}${saved ? '<button type="button" class="scie-btn scie-ghost" data-m="saved">Use the matches saved for this layout</button>' : ''}</div>
        <section class="scie-msheet scie-mabout"><h3>About your data</h3>
          <label class="scie-mopt"><input type="checkbox" data-o="gbp"${opts.gbp ? ' checked' : ''}> Money values in this workbook are in pounds sterling (GBP) <span class="scie-mneed recommended">please confirm</span></label>
          <label class="scie-mopt">Stock figures dated <input type="date" data-o="stockDate" value="${esc(opts.stockDate || '')}"> (only needed if your stock report has no date)</label>
          <label class="scie-mopt"><input type="checkbox" data-o="productOnly"${opts.productOnly ? ' checked' : ''}> We buy and sell finished products only: no raw materials or bill of materials (retail, wholesale, distribution)</label>
          <label class="scie-mopt"><input type="checkbox" data-o="caseFold"${opts.caseFold ? ' checked' : ''}> Treat codes as the same whatever the capitals (for example fg001 and FG001)</label>
          <div class="scie-mrow"><label><span class="scie-mlabel">Dates typed as text are written</span></label><select data-o="dates" aria-label="How text dates are written">${opt('', 'Not applicable: dates are Excel dates', !opts.dates)}${opt('dmy', 'Day first, as in the UK (31/12/2026)', opts.dates === 'dmy')}${opt('ymd', 'Year first (2026-12-31)', opts.dates === 'ymd')}</select></div></section>
        ${body}${res}
        <div class="scie-mbar sticky"><button type="button" class="scie-btn scie-ghost" data-m="check">Check my data</button><button type="button" class="scie-btn" data-m="go"${result && result.ok ? '' : ' disabled'}>Analyse my data</button><label class="scie-msave"><input type="checkbox" data-m="remember" checked> Remember these matches in this browser</label></div></div>`;
    }
    draw(null);
    overlay.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.sheet !== undefined) { const p = plan[+t.dataset.sheet], s = SPEC[+t.dataset.sheet]; p.src = t.value || null; p.srcHow = t.value && norm(t.value) === norm(s.sheet) ? 'exact' : 'chosen'; const hs = p.src && p.src !== SKIP ? headersOf(wb.Sheets[p.src]) : []; p.cols = s.cols.map(c => { const g = suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }); draw(null); }
      else if (t.dataset.o) { const k = t.dataset.o; opts[k] = t.type === 'checkbox' ? t.checked : t.value;
        if (k === 'productOnly') plan.forEach(p => { if (p.sheet === 'Materials' || p.sheet === 'BOM') { if (opts.productOnly) { if (!p.src) { p.src = SKIP; p.extra = []; } } else if (p.src === SKIP) p.src = null; } });
        draw(null); }
      else if (t.dataset.extra !== undefined) { const p = plan[+t.dataset.extra]; if (t.value) { p.extra = (p.extra || []).concat(t.value); } draw(null); }
      else if (t.dataset.col) { const [i, j] = t.dataset.col.split(':').map(Number), c = plan[i].cols[j]; c.src = t.value || null; c.how = t.value && (norm(t.value) === norm(c.name)) ? 'exact' : 'chosen'; draw(null); }
    });
    overlay.addEventListener('click', e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const m = b.dataset.m;
      if (m === 'rmx') { const p = plan[+b.dataset.i]; p.extra = (p.extra || []).filter(n => n !== b.dataset.n); draw(null); return; }
      if (m === 'cancel') { close(); const st = d.getElementById('st'); if (st) st.textContent = 'Loading cancelled.'; }
      if (m === 'suggest') { plan.forEach((p, i) => { if (!p.src && p.srcSuggest) { p.src = p.srcSuggest; p.srcHow = 'chosen'; const hs = headersOf(wb.Sheets[p.src]); p.cols = SPEC[i].cols.map(c => { const g = suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }); } p.cols.forEach(c => { if (!c.src && c.suggest) { c.src = c.suggest; c.how = 'chosen'; } }); }); draw(null); }
      if (m === 'saved' && saved) { (saved.plan || saved).forEach((sp, i) => { if (!plan[i]) return; plan[i].src = sp.src; plan[i].srcHow = 'chosen'; plan[i].extra = (sp.extra || []).filter(n => !!wb.Sheets[n]); plan[i].cols.forEach((c, j) => { const v = sp.cols[j]; const hs = sp.src && sp.src !== SKIP && wb.Sheets[sp.src] ? headersOf(wb.Sheets[sp.src]) : []; if (v && (v === ZERO || hs.includes(v))) { c.src = v; c.how = 'chosen'; } }); }); if (saved.opts) Object.assign(opts, saved.opts, { gbp: false }); draw(null); }
      if (m === 'check') { const r = validate(wb, plan, opts); draw(r); const box = overlay.querySelector('.scie-mresult'); if (box && box.scrollIntoView) box.scrollIntoView({ block: 'start' }); }
      if (m === 'go') {
        const r = validate(wb, plan, opts); if (!r.ok) { draw(r); return; }
        const remember = overlay.querySelector('[data-m="remember"]');
        if (remember && remember.checked) { try { const all = JSON.parse(G.localStorage.getItem('scie.mapping.v1') || '{}'); all[signature(wb)] = { plan: plan.map(p => ({ src: p.src, extra: p.extra || [], cols: p.cols.map(c => c.src) })), opts: Object.assign({}, opts, { gbp: false }) }; G.localStorage.setItem('scie.mapping.v1', JSON.stringify(all)); } catch (e2) { /* storage unavailable: nothing saved */ } }
        const out = build(wb, plan, opts); close(); proceed(out);
      }
    });
  }

  /* ---------- hook into the existing file input: matching workbooks go straight through, unchanged ---------- */
  function hook() {
    const inp = d.getElementById('f');
    if (!inp || typeof inp.onchange !== 'function' || inp.onchange.__scieMap) return;
    const orig = inp.onchange;
    const wrapped = async function (e) {
      const fl = e && e.target && e.target.files && e.target.files[0];
      if (!fl || !/\.xlsx?$/i.test(fl.name)) return orig.call(this, e);
      let wb = null;
      try { const buf = await fl.arrayBuffer(); wb = isExcel(buf) ? X.read(buf, { cellDates: true }) : null; } catch (err) { wb = null; }
      if (!wb || exactMatch(wb)) return orig.call(this, e); // unreadable files keep the original error messages
      const st = d.getElementById('st'), miss = SPEC.filter(q => !wb.Sheets[q.sheet]).map(q => q.sheet), prev = typeof G.WBNAME === 'string' && G.WBNAME ? G.WBNAME : (typeof WBNAME !== 'undefined' && WBNAME ? WBNAME : '');
      if (st) st.textContent = `Missing sheet(s) under SCIE's names: ${miss.join(', ')}. Match your sheets and columns to continue.${prev ? ` Your previous analysis (${prev}) is unchanged.` : ''}`;
      open(wb, fl.name, out => {
        const bytes = X.write(out, { type: 'array', bookType: 'xlsx' });
        const file = new G.File([bytes], fl.name.replace(/\.xlsx?$/i, '') + ' (matched).xlsx');
        orig.call(inp, { target: { files: [file], value: '' } });
      });
    };
    wrapped.__scieMap = true;
    inp.onchange = wrapped;
  }
  G.CGMap = Object.freeze({ SPEC, logic: Object.freeze({ oldOpenLines, NOT_COMING, OLD_UNSURE: UNSURE, OLD_COMING: COMING, multiLocation, norm, canon, setRules, ruleFor, whyNotNeeded, headersOf, exactMatch, isExcel, textDate, prepare, suggestSheet, suggestCol, initialPlan, validate, build, ZERO, SKIP }), open, hook });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', hook); else hook();
})(typeof globalThis !== 'undefined' ? globalThis : this);
