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
    { sheet: 'Products', what: 'Your finished products: one row per product.', alt: ['finished goods', 'items', 'skus', 'product list', 'product master'], cols: [
      ['SKU', 'Product code', 'required', 'id', ['product code', 'product id', 'item code', 'item number', 'part number', 'sku code', 'code', 'product no']],
      ['Product_Name', 'Product name', 'recommended', 'text', ['name', 'description', 'product description', 'item name', 'item description']],
      ['Product_Family', 'Product family or group', 'optional', 'text', ['family', 'category', 'group', 'product group', 'product category', 'range']],
      ['Unit_of_Measure', 'Unit of measure', 'optional', 'text', ['uom', 'unit', 'units']],
      ['Standard_Cost_GBP', 'Standard cost (£ per unit)', 'recommended', 'number', ['cost', 'unit cost', 'standard cost', 'cost price', 'std cost']],
      ['Selling_Price_GBP', 'Selling price (£ per unit)', 'recommended', 'number', ['price', 'selling price', 'sale price', 'list price', 'unit price', 'rrp']],
      ['Active_YN', 'Active (Y/N)', 'optional', 'yn', ['active', 'status', 'is active']],
      ['Minimum_Order_Qty', 'Minimum order quantity', 'optional', 'number', ['moq', 'min order qty', 'minimum order']],
      ['Pack_Size', 'Pack size', 'optional', 'number', ['pack', 'pack qty', 'case size', 'pack quantity']]] },
    { sheet: 'Materials', what: 'Raw materials and components you buy: one row per material.', alt: ['raw materials', 'components', 'parts', 'material list', 'material master'], cols: [
      ['Material_ID', 'Material code', 'required', 'id', ['material code', 'material', 'component code', 'part number', 'part code', 'item code', 'code']],
      ['Material_Name', 'Material name', 'recommended', 'text', ['name', 'description', 'material description', 'component name']],
      ['Unit_of_Measure', 'Unit of measure', 'optional', 'text', ['uom', 'unit', 'units']],
      ['Standard_Cost_GBP', 'Standard cost (£ per unit)', 'recommended', 'number', ['cost', 'unit cost', 'standard cost', 'cost price', 'price']],
      ['Default_Supplier_ID', 'Main supplier code', 'recommended', 'id', ['supplier', 'supplier id', 'supplier code', 'vendor', 'vendor id', 'main supplier']],
      ['Lead_Time_Days', 'Lead time (days)', 'recommended', 'number', ['lead time', 'leadtime', 'lt days', 'lead days']],
      ['Minimum_Order_Qty', 'Minimum order quantity', 'optional', 'number', ['moq', 'min order qty', 'minimum order']],
      ['Active_YN', 'Active (Y/N)', 'optional', 'yn', ['active', 'status', 'is active']]] },
    { sheet: 'BOM', what: 'Bill of materials: one row for each material used in each product.', alt: ['bill of materials', 'bom lines', 'recipes', 'structure', 'components used'], cols: [
      ['SKU', 'Product code', 'required', 'id', ['product code', 'product', 'parent', 'parent code', 'finished good', 'item code']],
      ['Material_ID', 'Material code', 'required', 'id', ['material code', 'material', 'component', 'component code', 'child', 'child code']],
      ['Qty_Per_Finished_Unit', 'Quantity of material per product unit', 'required', 'number', ['quantity', 'qty', 'qty per', 'quantity per', 'usage', 'qty per unit']],
      ['Scrap_Factor_Pct', 'Scrap allowance (as a fraction, e.g. 0.02 for 2%)', 'optional', 'fraction', ['scrap', 'scrap factor', 'waste', 'scrap %', 'scrap pct']]] },
    { sheet: 'Demand History', what: 'Units sold per product per month (at least 12 months is best).', alt: ['sales history', 'sales', 'demand', 'monthly sales', 'sales by month'], cols: [
      ['Month_Start', 'Month (any date in the month)', 'required', 'date', ['month', 'period', 'date', 'month start']],
      ['SKU', 'Product code', 'required', 'id', ['product code', 'product', 'item code', 'item']],
      ['Units_Sold', 'Units sold', 'required', 'number', ['qty sold', 'quantity sold', 'sales units', 'units', 'quantity', 'sales qty', 'demand']],
      ['Customer_Orders', 'Number of customer orders', 'optional', 'number', ['orders', 'order count', 'number of orders']],
      ['Forecast_Units', 'Your forecast (units)', 'optional', 'number', ['forecast', 'forecast qty', 'forecast units']]] },
    { sheet: 'Inventory', what: 'Stock on hand at one date: one row per product and per material.', alt: ['stock', 'stock levels', 'stock on hand', 'inventory levels', 'soh'], cols: [
      ['Snapshot_Date', 'Stock date', 'recommended', 'date', ['date', 'stock date', 'as at', 'as of', 'snapshot']],
      ['Item_Type', 'Item type (Finished_Good or Raw_Material)', 'recommended', 'text', ['type', 'item type', 'category']],
      ['Item_ID', 'Product or material code', 'required', 'id', ['item code', 'code', 'sku', 'item', 'part number', 'product code', 'material code']],
      ['On_Hand_Qty', 'Quantity on hand', 'required', 'number', ['on hand', 'stock', 'qty on hand', 'soh', 'quantity', 'stock qty', 'free stock']],
      ['Allocated_Qty', 'Quantity allocated or reserved', 'required', 'number', ['allocated', 'reserved', 'committed', 'qty allocated'], true],
      ['On_Order_Qty', 'Quantity on order', 'recommended', 'number', ['on order', 'qty on order', 'incoming']],
      ['Reorder_Point_Qty', 'Your reorder point', 'recommended', 'number', ['reorder point', 'rop', 'reorder level', 'min stock', 'minimum stock']],
      ['Safety_Stock_Qty', 'Your safety stock', 'recommended', 'number', ['safety stock', 'buffer', 'buffer stock', 'ss']],
      ['Unit_Cost_GBP', 'Unit cost (£)', 'recommended', 'number', ['cost', 'unit cost', 'cost price', 'value per unit']],
      ['Location', 'Location or warehouse', 'optional', 'text', ['warehouse', 'site', 'store', 'bin']]] },
    { sheet: 'Suppliers', what: 'Your suppliers: one row per supplier.', alt: ['vendors', 'supplier list', 'vendor list'], cols: [
      ['Supplier_ID', 'Supplier code', 'recommended', 'id', ['supplier', 'supplier code', 'vendor', 'vendor id', 'vendor code', 'code']],
      ['Supplier_Name', 'Supplier name', 'recommended', 'text', ['name', 'vendor name', 'supplier']],
      ['Country', 'Country', 'optional', 'text', ['location', 'origin']],
      ['Standard_Lead_Time_Days', 'Standard lead time (days)', 'optional', 'number', ['lead time', 'leadtime', 'lead time days']],
      ['Payment_Terms', 'Payment terms', 'optional', 'text', ['terms']],
      ['Active_YN', 'Active (Y/N)', 'optional', 'yn', ['active', 'status']]] },
    { sheet: 'Purchase Orders', skippable: true, what: 'Purchase-order lines, open and received (gives real lead times and supplier reliability).', alt: ['pos', 'po lines', 'purchases', 'purchase order lines', 'orders'], cols: [
      ['PO_ID', 'Purchase order number', 'recommended', 'id', ['po', 'po number', 'order number', 'po no', 'order no']],
      ['Supplier_ID', 'Supplier code', 'recommended', 'id', ['supplier', 'vendor', 'supplier code', 'vendor code']],
      ['Material_ID', 'Material code', 'recommended', 'id', ['material', 'material code', 'item code', 'part number', 'item']],
      ['Order_Date', 'Order date', 'recommended', 'date', ['ordered', 'date ordered', 'po date', 'order placed']],
      ['Promised_Date', 'Promised or due date', 'recommended', 'date', ['due date', 'promised', 'expected date', 'delivery date', 'eta']],
      ['Received_Date', 'Received date (blank if still open)', 'recommended', 'date', ['received', 'date received', 'receipt date', 'grn date']],
      ['Ordered_Qty', 'Quantity ordered', 'recommended', 'number', ['qty ordered', 'quantity', 'order qty', 'qty']],
      ['Received_Qty', 'Quantity received', 'recommended', 'number', ['qty received', 'received quantity', 'receipt qty']],
      ['Unit_Cost_GBP', 'Unit cost (£)', 'recommended', 'number', ['cost', 'price', 'unit price', 'unit cost']],
      ['PO_Status', 'Status (e.g. Open, Received)', 'recommended', 'text', ['status', 'order status', 'line status']]] },
    { sheet: 'Production Orders', skippable: true, what: 'Production or works orders (only if you make products).', alt: ['works orders', 'jobs', 'manufacturing orders', 'production'], cols: [
      ['Production_Order_ID', 'Production order number', 'recommended', 'id', ['works order', 'job', 'job number', 'wo', 'order number', 'mo']],
      ['SKU', 'Product code', 'recommended', 'id', ['product code', 'product', 'item code', 'item']],
      ['Planned_Start_Date', 'Planned start date', 'recommended', 'date', ['start date', 'planned start', 'start']],
      ['Planned_Finish_Date', 'Planned finish date', 'recommended', 'date', ['finish date', 'planned finish', 'due date', 'end date']],
      ['Actual_Start_Date', 'Actual start date', 'recommended', 'date', ['actual start', 'started']],
      ['Actual_Finish_Date', 'Actual finish date', 'recommended', 'date', ['actual finish', 'completed date', 'finished']],
      ['Planned_Qty', 'Planned quantity', 'recommended', 'number', ['qty', 'quantity', 'planned quantity', 'order qty']],
      ['Completed_Qty', 'Completed quantity', 'recommended', 'number', ['completed', 'qty completed', 'produced', 'qty made']],
      ['Production_Line_ID', 'Production line', 'optional', 'text', ['line', 'work centre', 'work center', 'resource']],
      ['Order_Status', 'Status', 'recommended', 'text', ['status', 'job status']]] }
  ].map(s => Object.assign(s, { cols: s.cols.map(([name, label, need, type, alt, zeroOK]) => ({ name, label, need, type, alt, zeroOK: !!zeroOK })) }));

  const ZERO = '__none0__', SKIP = '__skip__';

  /* ---------- pure logic (tested in Node through CGMap.logic) ---------- */
  function headersOf(ws) {
    if (!ws || !ws['!ref']) return [];
    const row = X.utils.sheet_to_json(ws, { header: 1, range: 0, blankrows: false, defval: null })[0] || [];
    return row.map(h => (h == null ? '' : String(h).trim())).filter(Boolean);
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
    const alt = names.find(n => spec.alt.some(a => norm(a) === norm(n)));
    return alt ? { pick: null, suggest: alt, how: 'suggested' } : { pick: null, how: 'none' };
  }
  function suggestCol(col, headers) {
    const ex = headers.find(h => norm(h) === norm(col.name) || norm(h) === norm(col.label));
    if (ex) return { pick: ex, how: 'exact' };
    const alt = headers.find(h => col.alt.some(a => norm(a) === norm(h)));
    return alt ? { pick: null, suggest: alt, how: 'suggested' } : { pick: null, how: 'none' };
  }
  function initialPlan(wb) {
    const names = wb.SheetNames.slice();
    return SPEC.map(s => {
      const sg = suggestSheet(s, names);
      const sheet = sg.pick;
      const hs = sheet ? headersOf(wb.Sheets[sheet]) : [];
      return { sheet: s.sheet, src: sheet, srcHow: sg.how, srcSuggest: sg.suggest || null, cols: s.cols.map(c => { const g = suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }) };
    });
  }
  const isBlank = v => v == null || (typeof v === 'string' && v.trim() === '');
  const asNum = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && isFinite(+v.replace(/[£,\s]/g, '')) ? +v.replace(/[£,\s]/g, '') : NaN);
  function validate(wb, plan) { // returns {errors:[], warnings:[], ok, rowsBySheet}
    const errors = [], warnings = [], info = [], rowsBySheet = {};
    for (const p of plan) {
      const s = SPEC.find(q => q.sheet === p.sheet);
      if (p.src === SKIP) { info.push(`${s.sheet}: not supplied. ${s.sheet === 'Purchase Orders' ? 'Lead times will come from the Materials sheet, and supplier reliability cannot be measured.' : 'Production timing and attainment will not be analysed.'}`); continue; }
      if (!p.src || !wb.Sheets[p.src]) { errors.push(`${s.sheet}: choose which of your sheets holds this information${s.skippable ? ', or choose "I don\'t have this"' : ''}.`); continue; }
      const rows = X.utils.sheet_to_json(wb.Sheets[p.src], { defval: null, raw: true });
      rowsBySheet[p.sheet] = rows.length;
      if (!rows.length) { errors.push(`${s.sheet} (your sheet "${p.src}"): the sheet has no rows of data.`); continue; }
      const used = {};
      for (const c of p.cols) {
        const col = s.cols.find(q => q.name === c.name);
        if (!c.src) { if (col.need === 'required') errors.push(`${s.sheet}: "${col.label}" is required. Choose the column that holds it.`); else if (col.need === 'recommended') warnings.push(`${s.sheet}: "${col.label}" is not matched. ${consequence(s.sheet, col.name)}`); continue; }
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
        if (col.type === 'date') { const bad = vals.filter(v => !isBlank(v) && !(v instanceof Date && !isNaN(v))); if (bad.length) (col.need === 'required' ? errors : warnings).push(`${s.sheet}: ${bad.length} value${bad.length > 1 ? 's' : ''} in "${c.src}" ${bad.length > 1 ? 'are' : 'is'} text, not an Excel date (for example "${esc(String(bad[0]).slice(0, 30))}"). Text dates cannot be read safely (01/11/2025 could be 1 November or 11 January). In Excel, convert the column to dates (Data > Text to Columns > Date: DMY) and load the file again.${col.need === 'required' ? '' : ' Until then these dates are treated as missing.'}`); }
      }
    }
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
  function build(wb, plan) { // a workbook with SCIE's sheet and column names, containing only what the customer matched
    const out = X.utils.book_new();
    for (const p of plan) {
      const s = SPEC.find(q => q.sheet === p.sheet);
      const mapped = p.cols.filter(c => c.src);
      if (p.src === SKIP || !p.src) { X.utils.book_append_sheet(out, X.utils.aoa_to_sheet([s.cols.map(c => c.name)]), s.sheet); continue; }
      const rows = X.utils.sheet_to_json(wb.Sheets[p.src], { defval: null, raw: true });
      const data = rows.map(r => { const o = {}; for (const c of mapped) { const col = s.cols.find(q => q.name === c.name), v = r[c.src]; o[c.name] = c.src === ZERO ? 0 : v === undefined ? null : (col.type === 'number' || col.type === 'fraction') && typeof v === 'string' && !isNaN(asNum(v)) ? asNum(v) : v; } return o; });
      const ws = data.length ? X.utils.json_to_sheet(data, { header: mapped.map(c => c.name), cellDates: true }) : X.utils.aoa_to_sheet([mapped.map(c => c.name)]);
      X.utils.book_append_sheet(out, ws, s.sheet);
    }
    return out;
  }
  const signature = wb => wb.SheetNames.map(n => n + ':' + headersOf(wb.Sheets[n]).join('|')).join('||');

  /* ---------- screen ---------- */
  let overlay = null;
  function close() { if (overlay) { overlay.remove(); overlay = null; } d.body.classList.remove('scie-mapping-open'); }
  function open(wb, fileName, proceed) {
    close();
    const plan = initialPlan(wb), names = wb.SheetNames.slice();
    let saved = null; try { const all = JSON.parse(G.localStorage.getItem('scie.mapping.v1') || '{}'); saved = all[signature(wb)] || null; } catch (e) { saved = null; }
    overlay = d.createElement('div'); overlay.id = 'scie-map'; overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-labelledby', 'scie-map-h');
    d.body.appendChild(overlay); d.body.classList.add('scie-mapping-open');
    const anySuggest = () => plan.some(p => (!p.src && p.srcSuggest) || p.cols.some(c => !c.src && c.suggest));
    const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
    function draw(result) {
      const body = plan.map((p, i) => {
        const s = SPEC[i], hs = p.src && p.src !== SKIP ? headersOf(wb.Sheets[p.src]) : [];
        const sheetSel = `<select data-sheet="${i}" aria-label="Your sheet for ${esc(s.sheet)}">${opt('', '— choose your sheet —', !p.src)}${names.map(n => opt(n, n + (p.srcSuggest === n && !p.src ? '  (suggested)' : ''), p.src === n)).join('')}${s.skippable ? opt(SKIP, "I don't have this", p.src === SKIP) : ''}</select>`;
        const tag = p.src && p.src !== SKIP ? (p.srcHow === 'exact' ? '<span class="scie-mtag ok">same name</span>' : '<span class="scie-mtag">your choice</span>') : (p.srcSuggest ? `<span class="scie-mtag sug">suggested: ${esc(p.srcSuggest)}</span>` : '');
        const cols = p.src && p.src !== SKIP ? `<div class="scie-mcols">${p.cols.map((c, j) => {
          const col = s.cols[j];
          const sel = `<select data-col="${i}:${j}" aria-label="Your column for ${esc(col.label)}">${opt('', col.need === 'required' ? '— choose (required) —' : '— not in my data —', !c.src)}${col.zeroOK ? opt(ZERO, 'None allocated (use 0 for every row)', c.src === ZERO) : ''}${hs.map(h => opt(h, h + (c.suggest === h && !c.src ? '  (suggested)' : ''), c.src === h)).join('')}</select>`;
          const t = c.src ? (c.how === 'exact' ? '<span class="scie-mtag ok">same name</span>' : '<span class="scie-mtag">your choice</span>') : (c.suggest ? `<span class="scie-mtag sug">suggested: ${esc(c.suggest)}</span>` : '');
          return `<div class="scie-mrow${!c.src && col.need === 'required' ? ' need' : ''}"><label><span class="scie-mlabel">${esc(col.label)}</span> <span class="scie-mneed ${col.need}">${col.need}</span></label>${sel}${t}</div>`;
        }).join('')}</div>` : '';
        return `<section class="scie-msheet"><h3>${esc(s.sheet)}</h3><p class="scie-note">${esc(s.what)}</p><div class="scie-mrow"><label><span class="scie-mlabel">Your sheet</span></label>${sheetSel}${tag}</div>${cols}</section>`;
      }).join('');
      const res = result ? `<div class="scie-mresult" role="status">${result.errors.length ? `<h3>Please fix before continuing (${result.errors.length})</h3><ul class="err">${result.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<h3>Ready to analyse</h3>'}${result.warnings.length ? `<h4>Worth knowing (${result.warnings.length})</h4><ul class="warn">${result.warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${result.info.length ? `<ul class="info">${result.info.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>` : '';
      overlay.innerHTML = `<div class="scie-mbox"><div class="scie-mhead"><h2 id="scie-map-h">Match your workbook to SCIE</h2><button type="button" class="scie-btn scie-ghost" data-m="cancel">Cancel</button></div>
        <p>Your file <b>${esc(fileName)}</b> does not use SCIE's own sheet and column names, so tell SCIE where each piece of information is. Columns with the <b>same name</b> are matched for you. Likely matches are only <b>suggested</b>: nothing else is matched until you choose it. Nothing leaves your device.</p>
        <p class="scie-note"><b>Required</b>: SCIE cannot analyse without it. <b>Recommended</b>: results are reduced without it, and SCIE says which. <b>Optional</b>: extra detail. Blank cells are never treated as zero.</p>
        <div class="scie-mbar">${anySuggest() ? '<button type="button" class="scie-btn scie-ghost" data-m="suggest">Use all suggestions</button>' : ''}${saved ? '<button type="button" class="scie-btn scie-ghost" data-m="saved">Use the matches saved for this layout</button>' : ''}</div>
        ${body}${res}
        <div class="scie-mbar sticky"><button type="button" class="scie-btn scie-ghost" data-m="check">Check my data</button><button type="button" class="scie-btn" data-m="go"${result && result.ok ? '' : ' disabled'}>Analyse my data</button><label class="scie-msave"><input type="checkbox" data-m="remember" checked> Remember these matches in this browser</label></div></div>`;
    }
    draw(null);
    overlay.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.sheet !== undefined) { const p = plan[+t.dataset.sheet], s = SPEC[+t.dataset.sheet]; p.src = t.value || null; p.srcHow = t.value && norm(t.value) === norm(s.sheet) ? 'exact' : 'chosen'; const hs = p.src && p.src !== SKIP ? headersOf(wb.Sheets[p.src]) : []; p.cols = s.cols.map(c => { const g = suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }); draw(null); }
      else if (t.dataset.col) { const [i, j] = t.dataset.col.split(':').map(Number), c = plan[i].cols[j]; c.src = t.value || null; c.how = t.value && (norm(t.value) === norm(c.name)) ? 'exact' : 'chosen'; draw(null); }
    });
    overlay.addEventListener('click', e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      const m = b.dataset.m;
      if (m === 'cancel') { close(); const st = d.getElementById('st'); if (st) st.textContent = 'Loading cancelled.'; }
      if (m === 'suggest') { plan.forEach((p, i) => { if (!p.src && p.srcSuggest) { p.src = p.srcSuggest; p.srcHow = 'chosen'; const hs = headersOf(wb.Sheets[p.src]); p.cols = SPEC[i].cols.map(c => { const g = suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }); } p.cols.forEach(c => { if (!c.src && c.suggest) { c.src = c.suggest; c.how = 'chosen'; } }); }); draw(null); }
      if (m === 'saved' && saved) { saved.forEach((sp, i) => { if (!plan[i]) return; plan[i].src = sp.src; plan[i].srcHow = 'chosen'; plan[i].cols.forEach((c, j) => { const v = sp.cols[j]; const hs = sp.src && sp.src !== SKIP && wb.Sheets[sp.src] ? headersOf(wb.Sheets[sp.src]) : []; if (v && (v === ZERO || hs.includes(v))) { c.src = v; c.how = 'chosen'; } }); }); draw(null); }
      if (m === 'check') { const r = validate(wb, plan); draw(r); const box = overlay.querySelector('.scie-mresult'); if (box && box.scrollIntoView) box.scrollIntoView({ block: 'start' }); }
      if (m === 'go') {
        const r = validate(wb, plan); if (!r.ok) { draw(r); return; }
        const remember = overlay.querySelector('[data-m="remember"]');
        if (remember && remember.checked) { try { const all = JSON.parse(G.localStorage.getItem('scie.mapping.v1') || '{}'); all[signature(wb)] = plan.map(p => ({ src: p.src, cols: p.cols.map(c => c.src) })); G.localStorage.setItem('scie.mapping.v1', JSON.stringify(all)); } catch (e2) { /* storage unavailable: nothing saved */ } }
        const out = build(wb, plan); close(); proceed(out);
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
  G.CGMap = Object.freeze({ SPEC, logic: Object.freeze({ norm, headersOf, exactMatch, isExcel, suggestSheet, suggestCol, initialPlan, validate, build, ZERO, SKIP }), open, hook });
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', hook); else hook();
})(typeof globalThis !== 'undefined' ? globalThis : this);
