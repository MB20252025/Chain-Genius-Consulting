// Checking, profiling and column matching in the browser, with SCIE's own matching code (vendor/customer-matching.js) and
// its data-intelligence rules (vendor/data-intel.js), both copied from the SCIE app at build time. Several files are combined
// into one workbook, each sheet named after its file, so one matching covers everything the customer sent.
// Certain matches are accepted automatically; Likely and Unsure ones wait for a person (customer or consultant).
(function (G) {
  'use strict';
  const X = G.XLSX, M = G.CGMap, L = M.logic, I = G.CGIntel, esc = G.CG.esc;
  const NA = '__NOT_IN_DATA__';
  const base = n => String(n).replace(/\.[a-z0-9]+$/i, '');
  const clean = s => String(s).replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim();

  function parse(name, buf) {
    const isCsv = /\.(csv|txt)$/i.test(name);
    if (!isCsv && !L.isExcel(buf)) throw new Error('This is not an Excel or CSV file.');
    let wb;
    try { wb = isCsv ? I.readCsv(new TextDecoder().decode(buf)) : X.read(buf, { cellDates: true }); } // CSV: dates kept as written (no US-order guessing)
    catch (e) { throw new Error('This file could not be read. It may be damaged or saved in an unusual format. Open it in Excel, choose File › Save As › Excel Workbook (.xlsx), and replace it with the new copy.'); }
    if (!wb.SheetNames.length) throw new Error('This file has no worksheets.');
    if (isCsv) { const ws = wb.Sheets[wb.SheetNames[0]]; wb = X.utils.book_new(); X.utils.book_append_sheet(wb, ws, clean(base(name)).slice(0, 31) || 'Sheet'); }
    return { wb, isCsv };
  }
  function combine(files) { // files: [{name, buf}] → { wb, sources }
    const out = X.utils.book_new(), used = new Set(), sources = [], multi = files.length > 1;
    for (const f of files) {
      const { wb } = parse(f.name, f.buf), src = { file: f.name, sheets: [] };
      for (const sn of wb.SheetNames) {
        let nm = clean(multi && wb.SheetNames.length > 1 ? `${base(f.name).slice(0, 14)} - ${sn}` : multi ? base(f.name) : sn).slice(0, 31) || 'Sheet';
        let k = 2; const root = nm; while (used.has(nm.toLowerCase())) nm = root.slice(0, 28) + ' ' + k++; used.add(nm.toLowerCase());
        X.utils.book_append_sheet(out, wb.Sheets[sn], nm); src.sheets.push({ name: sn, as: nm });
      }
      sources.push(src);
    }
    return { wb: out, sources };
  }
  /* A file's profile (sheet names, headings, kinds, blanks, duplicates, odd values, what each sheet probably is). No cell
     values are kept in it. Returns { profile, status, note }: status checked, problem (worth a look) or unreadable. */
  function profile(name, buf) {
    let wb; try { wb = parse(name, buf).wb; } catch (e) { return { profile: { error: e.message, sheets: [] }, status: 'unreadable', note: e.message }; }
    const p = I.profile(wb, name);
    p.sheets.forEach(s => s.cols.forEach(c => { delete c.preview; }));
    const problems = p.sheets.flatMap(s => s.issues.map(x => `${s.name}: ${x}`).concat(s.cols.filter(c => c.issues.length).map(c => `${s.name}, "${c.name}": ${c.issues[0]}`)));
    return { profile: p, status: problems.length ? 'problem' : 'checked', note: problems.slice(0, 6).join('; ') || null };
  }
  const STOCK = /^(diagnostic-stock|quarterly-stock|health-check|monitor)$/; // SCIE Monitor is stock only
  const defaultOpts = pkg => STOCK.test(pkg || '') ? { productOnly: true } : {};
  /* Starting point: this assessment's saved matching; else the customer's remembered matching (re-checked against the new
     headings); else a fresh proposal from the files. Returns { plan, changes, from }. */
  function plan(wb, saved, remembered, pkg) {
    const fresh = L.initialPlan(wb);
    if (saved && Array.isArray(saved.plan) && saved.plan.length && saved.plan.every(p => !p.src || p.src === L.SKIP || wb.Sheets[p.src])) {
      const p = JSON.parse(JSON.stringify(saved.plan)), changes = [];
      /* A matching saved before it was finished (19 Dec 2026): fields still empty that nobody touched get SCIE's current
         suggestions, so recognition improvements reach assessments already started. Anything the person chose, accepted or
         marked "not in my data" is kept exactly; a completed matching is never changed. */
      if (saved.status && saved.status !== 'complete') { I.propose(wb, fresh);
        p.forEach(ps => { const f = fresh.find(q => q.sheet === ps.sheet); if (!f || !ps.src || ps.src === L.SKIP || f.src !== ps.src) return;
          const used = new Set(ps.cols.map(c => c.src).filter(Boolean));
          ps.cols.forEach((c, j) => { const n = f.cols[j]; if (c.src || c.unavailable || c.how === 'chosen' || !n || !n.src || used.has(n.src)) return;
            Object.assign(c, { src: n.src, how: n.how || 'suggested', accepted: false }); used.add(n.src); changes.push(`${ps.sheet}: SCIE now suggests "${n.src}" for ${c.name.replace(/_/g, ' ').toLowerCase()}.`); }); }); }
      I.assess(wb, p); return { plan: p, changes, from: 'saved' };
    }
    if (remembered && remembered.plan && remembered.plan.length) {
      const r = I.reuse(wb, remembered, fresh); I.propose(wb, r.plan);
      return { plan: r.plan, changes: r.changes, from: 'remembered' };
    }
    I.propose(wb, fresh);
    // a business that buys and sells finished products: no materials, bills of materials or production. Its purchase orders are
    // kept: they feed the separate reseller reordering analysis (vendor/resale-ordering.js), never the engine (13 Dec 2026)
    if (STOCK.test(pkg || '')) fresh.forEach(ps => { if (!ps.src && /^(Materials|BOM|Production Orders)$/.test(ps.sheet)) { ps.src = L.SKIP; ps.srcAccepted = true; } });
    return { plan: fresh, changes: [], from: 'new' };
  }
  const NEED = { required: 'Needed', recommended: 'Recommended', optional: 'Optional' };
  const badge = c => c ? `<span class="cg-conf cg-conf-${c.toLowerCase()}">${c}</span>` : '';
  // What a SCIE field holds, in plain words (19 Dec 2026): the format and unit, shown with the field and in the destination search
  const FMT = { id: 'a code', text: 'text', number: 'a number', date: 'a date', yn: 'Y/N', fraction: 'a fraction, 0 to 1' };
  const fmtOf = sc => `${FMT[sc.type] || 'a value'}${/£/.test(sc.label) ? ' in £' : /days/i.test(sc.label) ? ' in days' : /_Qty\b|quantity|units/i.test(sc.name + ' ' + sc.label) ? ', in units' : ''}`;
  const EFFECT = { required: 'SCIE cannot analyse this sheet without it.', recommended: 'The report still runs, but these results are reduced and flagged.', optional: 'Nothing is lost without it.' };
  function refill(wb, p) { // a sheet chosen by hand: columns suggested afresh from names, then judged
    const s = M.SPEC.find(q => q.sheet === p.sheet), hs = p.src && p.src !== L.SKIP && wb.Sheets[p.src] ? L.headersOf(wb.Sheets[p.src]) : [], used = new Set();
    p.cols = s.cols.map(c => { const g = L.suggestCol(c, hs.filter(h => !used.has(h))), src = g.pick || g.suggest || null; if (src) used.add(src); return { name: c.name, src, how: src ? 'suggested' : null }; });
  }
  // Shopify "Available" exports (one column per location) converted to one row per location, when the person chose it.
  // Applied to the in-memory copy each time the files are read; the stored file is never changed.
  function applyWide(wb, opts) { ((opts && opts.wide) || []).forEach(n => { const w = I.wideLocations(wb, n); if (w) I.meltLocations(wb, w); });
    ((opts && opts.variants) || []).forEach(n => { const v = I.variantKeys(wb, n); if (v) I.addVariantKeys(wb, v); });
    ((opts && opts.related) || []).forEach(n => { const m = I.relatedLines(wb, n); if (m) I.fillRelated(wb, m); }); // before codes: line fields get their own names first
    ((opts && opts.invoices) || []).forEach(n => { const m = I.invoiceLines(wb, n); if (m) I.keepIssued(wb, m); });
    ((opts && opts.codes) || []).forEach(n => { const d = I.displayCodes(wb, n); if (d) I.addDisplayCodes(wb, d); });
    ((opts && opts.ledger) || []).forEach(n => { const m = I.movementLedger(wb, n); if (m) I.keepSales(wb, m); });
    ((opts && opts.receipts) || []).forEach(n => { const m = I.receiptLinks && I.receiptLinks(wb, n); if (m) I.addReceipts(wb, m); }); return wb; } // movement ledgers: sales only // Shopify products without a SKU: handle and options
  // Renders the matching screen into el. Returns { plan, opts, accepted(), result() }.
  function matcher(el, wb, p, opts, extra) {
    const expanded = new Set(); // sheets whose automatically recognised matches are shown (hidden by default)
    const o = Object.assign({ gbp: true, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [], variants: [], codes: [], ledger: [], related: [], invoices: [], receipts: [] }, opts || {});
    applyWide(wb, o);
    // stock at several locations: ticked for the customer when the stock list proves it, never when it was decided before (19 Dec 2026)
    if (!opts || opts.sumLocations === undefined) { const ml = L.multiLocation && L.multiLocation(wb, p); if (ml && ml.pure) { o.sumLocations = true; o.sumAuto = { items: ml.items, locations: ml.locations }; } }
    const sheetProfiles = (extra && extra.profiles) || I.profile(wb).sheets, changes = (extra && extra.changes) || [], onChange = extra && extra.onChange;
    const assigned = () => new Set([...p.map(q => [q.src, ...(q.extra || [])]).flat(), ...(o.receipts || [])].filter(x => x && x !== L.SKIP));
    function draw() {
      I.assess(wb, p);
      const waiting = I.confirmations(p).length, likely = p.some(q => (q.srcAccepted === false && q.srcConf === 'Likely') || q.cols.some(c => c.src && !c.accepted && c.conf === 'Likely'));
      const unused = sheetProfiles.filter(s => !assigned().has(s.name));
      const wide = wb.SheetNames.map(n => I.wideLocations(wb, n)).filter(Boolean);
      const vks = wb.SheetNames.map(n => I.variantKeys(wb, n)).filter(v => v && !L.headersOf(wb.Sheets[v.sheet]).includes(v.column));
      const rcs = I.receiptLinks ? wb.SheetNames.filter(n => !(o.receipts || []).includes(n)).map(n => I.receiptLinks(wb, n)).filter(Boolean) : [];
      const rls = wb.SheetNames.map(n => I.relatedLines(wb, n)).filter(Boolean), ivs = wb.SheetNames.map(n => I.invoiceLines(wb, n)).filter(Boolean), dord = I.dateOrder(wb, p);
      const dcs = wb.SheetNames.map(n => I.displayCodes(wb, n)).filter(Boolean), mls = wb.SheetNames.map(n => I.movementLedger(wb, n)).filter(Boolean);
      const psl = o.productOnly ? productSupplierLinks(wb, p) : null;
      el.innerHTML = `${oldPanel()}${psl && psl.column ? `<p class="cg-hint">Supplier link found: the column "${esc(psl.column)}" in "${esc(psl.sheet)}" names each product's supplier (${psl.rows.length} products). Where no purchase orders measure a lead time, SCIE uses that supplier's stated lead time from your supplier list, and the report says so. A supplier your supplier list does not have is reported, not guessed.</p>` : ''}${psl && psl.alternatives && psl.alternatives.length ? `<p class="cg-hint cg-altsup">Alternative suppliers found: ${psl.alternatives.map(c => `"${esc(c)}"`).join(', ')} in "${esc(psl.sheet)}" (${psl.rows.filter(r => r.Alternatives).length} products). SCIE counts an alternative as approved only when your supplier list marks it approved, or it has supplied that product before; others are reported as not confirmed. Nothing to do here.</p>` : ''}${(a => a ? `<p class="cg-hint cg-approval">Supplier approval found: the column "${esc(a.column)}" in your supplier list (${a.rows.filter(r => r.Approved === 'Y').length} approved, ${a.rows.filter(r => r.Approved === 'N').length} not approved).</p>` : '')(o.productOnly ? supplierApprovalLinks(wb, p) : null)}${dord && dord.order && dord.order !== o.dates ? `<div class="cg-banner"><strong>Your dates are written as text, ${dord.order === 'ymd' ? 'year first' : 'day first'}</strong> (for example "${esc(dord.sample)}"; ${dord.values} dates checked, ${dord.order === 'ymd' ? 'all year-first' : 'some have a day over 12 and none a month over 12'}). <button type="button" class="cg-btn cg-small" data-dord="${dord.order}">Read them ${dord.order === 'ymd' ? 'year first' : 'day first'}</button> <span class="cg-hint">SCIE never guesses date order; the dates themselves settle it here.</span></div>` : ''}${dord && dord.monthFirst ? `<div class="cg-banner"><strong>Your dates are written month first</strong> (for example "${esc(dord.sample)}", the US order). SCIE does not read month-first dates, because 03/04 could be read the wrong way. Export again with UK (day-first) or year-first dates; in most systems this is the date format in your user or company settings.</div>` : ''}${rcs.map(m => `<div class="cg-banner cg-receipts"><strong>Goods received are in a separate sheet</strong>: "${esc(m.sheet)}" has ${m.receipts} receipt${m.receipts === 1 ? '' : 's'} for ${m.matched} of the orders in "${esc(m.target)}", matched by ${m.on.map(x => `"${esc(x[1])}"`).join(' and ')}. SCIE can add the ${[m.qty && 'quantity received', m.date && 'date received'].filter(Boolean).join(' and ')} to each order line: part deliveries are added up and the latest date is used; lines with no receipt stay open. <button type="button" class="cg-btn cg-small" data-receipts="${esc(m.sheet)}">Link the receipts to the orders</button> <span class="cg-hint">You confirm the two fields afterwards. Your file is not changed.</span></div>`).join('')}${(o.receipts || []).map(n => `<p class="cg-hint cg-receipts-done">Receipts from "${esc(n)}" are linked to the purchase orders${o.receiptNote ? ': ' + esc(o.receiptNote) : ''}.</p>`).join('')}${rls.map(m => `<div class="cg-banner"><strong>"${esc(m.sheet)}" lists order lines under their order</strong>: the order's own details (such as its date) are on the first line only, and ${m.continuation} of ${m.rows} rows have them blank, as Odoo exports related lines ("${esc(m.prefix)}…"). Read as they are, those lines would have no date. <button type="button" class="cg-btn cg-small" data-related="${esc(m.sheet)}">Copy each order's details to its lines</button> <span class="cg-hint">Line columns lose the "${esc(m.prefix)}" prefix. Your file is not changed.</span></div>`).join('')}${ivs.map(m => `<div class="cg-banner"><strong>"${esc(m.sheet)}" is an invoice list, not only sales</strong>: ${m.excluded ? `${m.excluded} of ${m.rows} rows are invoices never issued (${m.excludedStatuses.map(esc).join(', ')})` : ''}${m.excluded && m.credits ? ', and ' : ''}${m.credits ? `${m.credits} row${m.credits === 1 ? ' is a credit note' : 's are credit notes'}` : ''}. Used as they are, these would be counted as sales. <button type="button" class="cg-btn cg-small" data-invoice="${esc(m.sheet)}">Keep issued invoices; count credit notes as returns</button> <span class="cg-hint">Credit-note quantities then reduce that month's sales. Your file is not changed.</span></div>`).join('')}${mls.map(m => `<div class="cg-banner"><strong>"${esc(m.sheet)}" lists every stock movement, not only sales</strong> (as ${esc(m.system)} exports them): ${m.saleRows} of ${m.rows} rows are sales (${m.saleTypes.map(esc).join(', ')}); the rest are ${m.otherTypes.map(esc).join(', ')}. Used as they are, purchases and adjustments would be counted as sales${m.negative ? ', and sales would count as negative' : ''}. <button type="button" class="cg-btn cg-small" data-ledger="${esc(m.sheet)}">Use the sales rows only</button> <span class="cg-hint">${m.negative ? 'Sales are recorded as stock going out (negative) and will be counted as positive; a customer return then reduces that month\'s sales. ' : ''}Your file is not changed.</span></div>`).join('')}${dcs.map(d => `<div class="cg-banner"><strong>"${esc(d.sheet)}" holds products as "[code] name" in the column "${esc(d.column)}"</strong> (${d.withCode} of ${d.rows} rows), as Odoo exports them. SCIE needs the code on its own to join this file to your product list. <button type="button" class="cg-btn cg-small" data-dcode="${esc(d.sheet)}">Split into code and name</button> <span class="cg-hint">Your file is not changed.</span></div>`).join('')}${vks.map(v => `<div class="cg-banner"><strong>${v.blank} of ${v.rows} rows in "${esc(v.sheet)}" have no SKU.</strong> SCIE needs a code for every product. Shopify products without a SKU can be identified by their handle and options instead (for example "school-shoe / 37"). If your sales file uses SKUs, adding them in Shopify is better. <button type="button" class="cg-btn cg-small" data-vkey="${esc(v.sheet)}">Use handle and options</button></div>`).join('')}${wide.map(w => `<div class="cg-banner"><strong>"${esc(w.sheet)}" has one column per location</strong> (${w.locations.slice(0, 6).map(esc).join(', ')}${w.locations.length > 6 ? ', …' : ''}). This looks like Shopify's "Available" inventory export: its figures are stock not committed to orders. SCIE can turn it into one row per location and add the locations up. Shopify's "All states" export is better if you can send it: it has stock on hand and committed orders. <button type="button" class="cg-btn cg-small" data-melt="${esc(w.sheet)}">Use one row per location</button></div>`).join('')}${changes.length ? `<div class="cg-banner"><strong>Matching from your last assessment.</strong><ul>${changes.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="cg-opts">
        <label><input type="checkbox" data-o="productOnly"${o.productOnly ? ' checked' : ''}> We buy and sell finished products only (no materials or bill of materials)</label>
        <label><input type="checkbox" data-o="salesLines"${o.salesLines ? ' checked' : ''}> Our sales sheet has one row per sale or order line (add them up by month)</label>
        <label><input type="checkbox" data-o="sumLocations"${o.sumLocations ? ' checked' : ''}> Stock for the same item is listed at several locations (add them up)</label>${o.sumAuto && o.sumLocations ? `<p class="cg-hint cg-sumauto">Ticked for you: your stock list holds ${o.sumAuto.items} products across ${o.sumAuto.locations} locations, one row per product and location, so SCIE adds each product's stock together. Without this, each location would be analysed as a separate product with all of that product's sales.</p>` : ''}
        <label><input type="checkbox" data-o="caseFold"${o.caseFold ? ' checked' : ''}> Treat codes that differ only in capitals as the same</label>
        <label><input type="checkbox" data-o="gbp"${o.gbp ? ' checked' : ''}> Money values are in pounds sterling (£)</label>
        <label>Dates written as text <select data-o="dates"><option value="">We use Excel dates</option><option value="dmy"${o.dates === 'dmy' ? ' selected' : ''}>Day first (31/12/2026)</option><option value="ymd"${o.dates === 'ymd' ? ' selected' : ''}>Year first (2026-12-31)</option></select></label>
        <label>Stock figures dated <input type="date" data-o="stockDate" value="${esc(o.stockDate || '')}"> <span class="cg-hint">only needed if your stock report has no date column</span></label></div>
      <p class="cg-legend">${badge('Certain')} recognised and accepted automatically (hidden unless you show them) ${badge('Likely')} ${badge('Unsure')} suggestions: accept each one or choose another heading. Anything you change yourself is marked "Changed by you".</p>
      ${p.some(q => !q.src && (M.SPEC.find(s => s.sheet === q.sheet).skippable || (o.productOnly && /^(Materials|BOM)$/.test(q.sheet)))) ? '<p><button type="button" class="cg-btn cg-ghost cg-small" data-skip-rest="1">I haven\'t sent the remaining sheets</button> <span class="cg-hint">Marks each unanswered sheet as "I don\'t have this".</span></p>' : ''}
      ${waiting ? `<p class="cg-banner"><strong>${waiting} match${waiting === 1 ? '' : 'es'} to confirm.</strong> ${likely ? '<button type="button" class="cg-btn cg-small" data-accept-likely="1">Accept all Likely matches</button>' : ''}</p>` : ''}` +
      outstanding() +
      p.map((ps, i) => { const sp = M.SPEC.find(s => s.sheet === ps.sheet), skippable = sp.skippable || (o.productOnly && /^(Materials|BOM)$/.test(sp.sheet));
        const on = ps.src && ps.src !== L.SKIP && wb.Sheets[ps.src], hs = on ? L.headersOf(wb.Sheets[ps.src]).filter(Boolean) : [], usedCols = new Set(ps.cols.map(c => c.src));
        const isAuto = c => c.src && c.accepted && c.how !== 'chosen' && c.conf === 'Certain', isOpenOpt = (c, sc) => !c.src && !c.unavailable && sc.need === 'optional';
        const nAuto = on ? ps.cols.filter(isAuto).length : 0, showAll = expanded.has(i);
        const rows = on ? ps.cols.map((c, j) => { const sc = sp.cols[j], val = c.unavailable ? NA : c.src || '';
          if (!showAll && (isAuto(c) || isOpenOpt(c, sc))) return '';
          const missing = !c.src && !c.unavailable;
          return `<tr class="cg-need-${sc.need}${c.src && !c.accepted ? ' cg-wait' : ''}${missing && sc.need !== 'optional' ? ' cg-missing' : ''}"><th scope="row"><span class="cg-dest">SCIE field</span> ${esc(sc.label)} <span class="cg-tag">${NEED[sc.need]}</span><br><span class="cg-hint">${esc(fmtOf(sc))}</span></th>
            <td><span class="cg-dest">Your heading</span><select data-s="${i}" data-c="${j}" aria-label="${esc(sp.sheet + ': ' + sc.label)}"><option value="">Choose…</option><option value="${NA}"${val === NA ? ' selected' : ''}>Not in my data</option>${sc.zeroOK ? `<option value="${L.ZERO}"${c.src === L.ZERO ? ' selected' : ''}>None (0 for every row)</option>` : ''}${hs.map(h => `<option${h === c.src ? ' selected' : ''}>${esc(h)}</option>`).join('')}</select></td>
            <td>${c.manual && c.src ? '<span class="cg-conf cg-conf-certain">Changed by you</span>' : c.how === 'chosen' && c.src ? '<span class="cg-conf cg-conf-certain">Confirmed by you</span>' : c.src && c.src !== L.ZERO ? badge(c.conf) : missing && sc.need !== 'optional' ? '<span class="cg-tag">Still needed</span>' : ''}${c.src && !c.accepted ? ` <button type="button" class="cg-btn cg-small" data-acc="${i}:${j}">Accept</button>` : ''}</td>
            <td class="cg-why">${missing ? esc(EFFECT[sc.need] + ' If your file has it under another heading, choose that heading; if not, choose "Not in my data".') : c.manual && c.src && c.src !== L.ZERO ? 'You chose this heading.' : c.reason ? esc((c.src && !c.accepted ? 'Suggested because ' + c.reason[0].toLowerCase() + c.reason.slice(1) : c.reason)) : ''}${c.preview && c.preview.length ? `<br><span class="cg-hint">e.g. ${c.preview.map(esc).join(' · ')}</span>` : ''}</td></tr>`; }).join('') : '';
        const ignored = hs.filter(h => !usedCols.has(h));
        return `<fieldset class="cg-sheet"><legend>${esc(sp.sheet)}</legend><p class="cg-hint">${esc(sp.what || '')}</p>
          <label>Which of your sheets? <select data-s="${i}" aria-label="${esc(sp.sheet)}: your sheet"><option value="">Choose…</option>${skippable ? `<option value="${L.SKIP}"${ps.src === L.SKIP ? ' selected' : ''}>I don't have this</option>` : ''}${wb.SheetNames.map(n => `<option${n === ps.src ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
          ${on && ps.srcConf ? `<p>${badge(ps.srcConf)} <span class="cg-hint">${esc(ps.srcReason || '')}</span>${ps.srcAccepted === false ? ` <button type="button" class="cg-btn cg-small" data-acc-sheet="${i}">Accept</button>` : ''}</p>` : ''}
          ${on ? `<p class="cg-summary">${nAuto ? `<strong>${nAuto}</strong> of your headings recognised automatically` : 'No headings recognised automatically'}${nAuto ? ` <button type="button" class="cg-link" data-expand="${i}">${showAll ? 'Hide them' : 'Show them'}</button>` : ''}</p>` : ''}
          ${rows.trim() ? `<table class="cg-map"><thead><tr><th>SCIE field (what SCIE needs)</th><th>Your heading (from your file)</th><th>Status</th><th>Why</th></tr></thead><tbody>${rows}</tbody></table>` : on ? '<p class="cg-ok">Nothing on this sheet needs your attention.</p>' : ''}
          ${on && ignored.length ? unmatched(i, ps, sp, ignored) : ''}</fieldset>`; }).join('') +
      (unused.length ? `<fieldset class="cg-sheet"><legend>Sheets not used</legend><ul>${unused.map(s => `<li><strong>${esc(s.name)}</strong> (${s.rows} rows)${s.guess && s.guess.type ? `: probably ${esc(s.guess.type.toLowerCase())}. ${esc(s.guess.type === 'Purchase Orders' && o.productOnly ? 'SCIE reads purchase orders for materials only; for products bought for resale they are kept for the consultant, and ordering advice comes from stock, sales, lead times and safety stock.' : s.guess.note || '')}` : ''}</li>`).join('')}</ul><p class="cg-hint">Kept with your upload, not analysed. To use one, choose it above as the sheet for what it holds.</p></fieldset>` : '');
    }
    // What this assessment still needs (19 Dec 2026): SCIE fields no heading supplies, and sheets not chosen yet
    function outstanding() {
      const miss = [], sheets = []; let have = 0, total = 0;
      p.forEach(ps => { const sp = M.SPEC.find(s => s.sheet === ps.sheet), skippable = sp.skippable || (o.productOnly && /^(Materials|BOM)$/.test(sp.sheet));
        if (ps.src === L.SKIP) return; if (!ps.src) { sheets.push(`${sp.sheet}${skippable ? ' (or "I don\'t have this")' : ''}`); return; }
        ps.cols.forEach((c, j) => { const sc = sp.cols[j]; if (sc.need === 'optional') return; total++; if ((c.src && c.accepted) || c.unavailable) have++; else if (!c.src) miss.push({ sp, sc }); }); });
      if (!miss.length && !sheets.length) return `<section class="cg-card cg-outstanding"><h3>What SCIE needs</h3><p class="cg-ok">Everything SCIE needs has a heading or an answer (${have} of ${total} fields).</p></section>`;
      return `<section class="cg-card cg-outstanding"><h3>What SCIE still needs</h3><p class="cg-hint"><strong>Your heading</strong> is a column in your spreadsheet. <strong>SCIE field</strong> is something SCIE needs. A heading SCIE doesn't recognise is not a problem by itself: it stays in your file. A SCIE field that nothing supplies is what affects the assessment.</p>
        ${sheets.length ? `<p><strong>Sheets not chosen yet:</strong> ${sheets.map(esc).join(', ')}.</p>` : ''}
        ${miss.length ? `<ul>${miss.map(m => `<li><strong>${esc(m.sp.sheet)}: ${esc(m.sc.label)}</strong> <span class="cg-tag">${NEED[m.sc.need]}</span> ${esc(EFFECT[m.sc.need])}</li>`).join('')}</ul>` : ''}
        <p class="cg-hint">${have} of ${total} needed and recommended fields supplied so far.</p></section>`;
    }
    // The customer's own headings that no SCIE field uses: why, where they could go, and a way to ask for help
    function unmatched(i, ps, sp, ignored) {
      const open = ps.cols.map((c, j) => ({ c, sc: sp.cols[j], j })).filter(x => !x.c.src && !x.c.unavailable), id = `dest-${i}`;
      const opt = x => `${x.sc.label} (${fmtOf(x.sc)})${x.sc.need !== 'optional' ? ' · still needed' : ''}`;
      return `<div class="cg-unmatched"><p><strong>Your headings not used</strong> <span class="cg-hint">(kept in your file; nothing is deleted)</span></p>
        <datalist id="${id}">${open.map(x => `<option value="${esc(opt(x))}">`).join('')}</datalist><ul>${ignored.map(h => { const why = L.whyNotNeeded ? L.whyNotNeeded(h) : null;
          return `<li><span class="cg-dest">Your heading</span> <strong>${esc(h)}</strong>: ${why ? `<span class="cg-hint">Not needed by SCIE. ${esc(why)}</span>` : '<span class="cg-hint">Not recognised.</span>'}
            ${open.length ? `<label class="cg-inline">Use it as <input list="${id}" data-dest="${i}" data-h="${esc(h)}" placeholder="search SCIE fields…" aria-label="${esc('Use ' + h + ' as')}"></label>` : ''}
            ${extra && extra.help ? `<button type="button" class="cg-link" data-help="${i}" data-h="${esc(h)}">Ask for help with this heading</button>` : ''}</li>`; }).join('')}</ul></div>`;
    }
    const changed = () => { draw(); onChange && onChange(); };
    /* old open purchase orders (19 Dec 2026): asked, never assumed; the answer is saved in o.oldLines with the matching */
    let oldCache = null, oldOpen = false;
    const oldInfo = () => { if (!L.oldOpenLines) return null; const po = p.find(q => q.sheet === 'Purchase Orders'), k = po ? JSON.stringify([po.src, po.cols.map(c => c.src), o.dates]) : '';
      if (!oldCache || oldCache.k !== k) { let v = null; try { v = L.oldOpenLines(wb, p, o); } catch (e) { v = null; } oldCache = { k, v }; } return oldCache.v; };
    // three answers (20 Dec 2026): still coming, not coming, unsure (kept on order, shown as to investigate). Every old line needs an answer
    // before the assessment can be sent; one tap answers them all, or the customer answers line by line.
    const ANS = { coming: 'Still coming', not: 'Not coming', unsure: 'Unsure: investigate' };
    const answers = () => { if (o.oldLines && !o.oldLines.answers && o.oldLines.decided) { const info = oldInfo(), no = new Set(o.oldLines.notComing || []), a = {}; // answered before 20 Dec: not coming, or else still coming
        (info ? info.lines : []).forEach(l => { a[l.key] = no.has(l.key) ? 'not' : 'coming'; }); return a; } return (o.oldLines && o.oldLines.answers) || {}; };
    const record = a => { const info = oldInfo(), keys = info ? info.lines.map(l => l.key) : [], by = v => keys.filter(k => a[k] === v);
      o.oldLines = { answers: a, coming: by('coming'), notComing: by('not'), unsure: by('unsure'), total: keys.length, decided: keys.length > 0 && keys.every(k => a[k]), asOf: info ? info.asOf : null, at: new Date().toISOString().slice(0, 10) }; };
    const oldPanel = () => { const info = oldInfo(); if (!info || !info.lines.length) return ''; const n = info.lines.length, oldest = info.lines[0].daysOverdue, a = answers(), done = info.lines.filter(l => a[l.key]).length;
      if (!info.canRecord) return `<div class="cg-banner cg-oldpos"><strong>${n} open order line${n === 1 ? ' is' : 's are'} more than ${info.days} days past due</strong> (up to ${oldest} days). SCIE counts open orders as stock on the way. Match the order <em>status</em> column so you can tell SCIE which are still coming.</div>`;
      const count = v => info.lines.filter(l => a[l.key] === v).length;
      if (done === n && !oldOpen) return `<div class="cg-banner cg-oldpos cg-ok"><strong>Old open orders answered:</strong> ${[['coming', 'still coming'], ['not', 'not coming (left out)'], ['unsure', 'unsure (kept on order; the report asks you to check them)']].filter(([v]) => count(v)).map(([v, t]) => `${count(v)} ${t}`).join(', ')}. <button type="button" class="cg-btn cg-small cg-ghost" data-old="review">Change</button></div>`;
      const rest = done && done < n ? ' the rest' : ' all of them';
      const table = `<div class="cg-scroll"><table class="cg-table cg-oldtable"><thead><tr><th>Order</th><th>Product</th><th>Due</th><th>Days late</th><th>Outstanding</th><th>Your answer</th></tr></thead><tbody>${info.lines.slice(0, 300).map(l => `<tr><td>${esc(l.po)}</td><td>${esc(l.item == null ? '' : l.item)}</td><td>${esc(l.due)}</td><td>${l.daysOverdue}</td><td>${l.outstanding == null ? '–' : l.outstanding}</td><td><select data-oldans="${esc(l.key)}" aria-label="Order ${esc(l.po)}"><option value="">Choose</option>${Object.entries(ANS).map(([v, t]) => `<option value="${v}"${a[l.key] === v ? ' selected' : ''}>${t}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table></div>${n > 300 ? `<p class="cg-hint">Showing the 300 oldest of ${n}; use the buttons to answer the rest.</p>` : ''}`;
      return `<div class="cg-banner cg-oldpos"><strong>${n} open order line${n === 1 ? ' is' : 's are'} more than ${info.days} days past due</strong> (up to ${oldest} days, as at the ${esc(info.asOfFrom)} ${esc(info.asOf)}). SCIE counts every open order as stock arriving now, so if these are not coming, its reorder dates for those products are too late. Please answer before sending${done ? ` (${done} of ${n} answered)` : ''}.
        <div class="cg-actions"><button type="button" class="cg-btn cg-small" data-old="coming">Still coming:${rest}</button> <button type="button" class="cg-btn cg-small" data-old="not">Not coming:${rest}</button> <button type="button" class="cg-btn cg-small cg-ghost" data-old="unsure">Unsure:${rest}</button> <button type="button" class="cg-btn cg-small cg-ghost" data-old="${oldOpen ? 'close' : 'review'}">${oldOpen ? 'Hide the list' : 'Answer line by line'}</button></div>
        <p class="cg-hint">"Unsure" keeps the order as stock on the way and the report lists it for you to check. Your answers are saved with this matching and do not change your file.</p>${oldOpen ? table : ''}</div>`; };
    const oldSet = v => { const info = oldInfo(), a = Object.assign({}, answers()), done = info.lines.filter(l => a[l.key]).length, all = !done || done === info.lines.length; info.lines.forEach(l => { if (all || !a[l.key]) a[l.key] = v; }); record(a); oldOpen = false; changed(); };
    // "Use it as": a customer heading given a SCIE field from the search list (only a whole option counts, never partial typing)
    function useAs(t) { const ps = p[+t.dataset.dest], sp = M.SPEC.find(s => s.sheet === ps.sheet), v = t.value;
      const j = sp.cols.findIndex((sc, k) => !ps.cols[k].src && v.startsWith(sc.label + ' ('));
      if (j < 0) return; Object.assign(ps.cols[j], { src: t.dataset.h, unavailable: false, how: 'chosen', accepted: true, manual: true }); changed(); }
    el.addEventListener('input', e => { if (e.target.dataset && e.target.dataset.dest !== undefined) useAs(e.target); });
    el.addEventListener('change', e => { const t = e.target;
      if (t.dataset.oldans !== undefined) { const mine = oldInfo(); if (!el.contains(t) || !mine || !mine.lines.some(l => l.key === t.dataset.oldans)) return; const x = Object.assign({}, answers()); if (t.value) x[t.dataset.oldans] = t.value; else delete x[t.dataset.oldans]; record(x); onChange && onChange(); const info = oldInfo(); if (info && info.lines.every(l => x[l.key])) oldOpen = false; draw(); return; } // only a line in this matching's own list
      if (t.dataset.o) { o[t.dataset.o] = t.type === 'checkbox' ? t.checked : t.value; changed(); return; }
      if (t.dataset.dest !== undefined) { useAs(t); return; }
      if (t.dataset.s === undefined) return; const ps = p[+t.dataset.s];
      if (t.dataset.c === undefined) { ps.src = t.value || null; ps.srcHow = 'chosen'; ps.srcAccepted = true; ps.srcConf = ps.src && ps.src !== L.SKIP ? 'Certain' : null; ps.srcReason = ps.src && ps.src !== L.SKIP ? 'You chose this sheet.' : null; refill(wb, ps); }
      else { const c = ps.cols[+t.dataset.c]; c.unavailable = t.value === NA; c.src = t.value && t.value !== NA ? t.value : null; c.how = 'chosen'; c.accepted = true; c.manual = true; }
      changed(); });
    el.addEventListener('click', e => { const t = e.target;
      if (t.dataset.expand !== undefined) { const k = +t.dataset.expand; expanded.has(k) ? expanded.delete(k) : expanded.add(k); draw(); return; }
      if (t.dataset.help !== undefined && extra && extra.help) { const ps = p[+t.dataset.help]; extra.help({ sheet: ps.src, scie: ps.sheet, heading: t.dataset.h }); t.disabled = true; t.textContent = 'Help requested'; return; }
      if (t.dataset.acc) { const [i, j] = t.dataset.acc.split(':').map(Number); const c = p[i].cols[j]; c.accepted = true; c.how = 'chosen'; changed(); }
      if (t.dataset.accSheet) { p[+t.dataset.accSheet].srcAccepted = true; changed(); }
      if (t.dataset.ledger) { const m = I.movementLedger(wb, t.dataset.ledger); if (m) { I.keepSales(wb, m); o.ledger = [...new Set([...(o.ledger || []), m.sheet])]; o.salesLines = true;
          const dh = p.find(q => q.sheet === 'Demand History'); if (dh && (!dh.src || dh.src === L.SKIP)) { dh.src = m.sheet; dh.srcHow = 'suggested'; dh.srcConf = 'Likely'; dh.srcAccepted = false; dh.srcReason = 'The sales rows of a stock movement list.'; }
          p.forEach(q => { if (q.src === m.sheet) refill(wb, q); }); I.propose(wb, p); } changed(); }
      if (t.dataset.dord) { o.dates = t.dataset.dord; changed(); return; }
      if (t.dataset.old) { const info = oldInfo(), act = t.dataset.old; if (!info || !info.lines.length || !el.contains(t)) return; // not this matching's question
        if (ANS[act]) oldSet(act); else if (act === 'review') { oldOpen = true; draw(); } else if (act === 'close') { oldOpen = false; draw(); } return; }
      if (t.dataset.receipts) { const m = I.receiptLinks(wb, t.dataset.receipts); if (m) { const r = I.addReceipts(wb, m); o.receipts = [...new Set([...(o.receipts || []), m.sheet])];
          o.receiptNote = `${r.lines} order line${r.lines === 1 ? '' : 's'} received${r.parts ? `, ${r.parts} in part deliveries` : ''}${r.unmatched ? `; ${r.unmatched} receipt${r.unmatched === 1 ? '' : 's'} matched no order line and ${r.unmatched === 1 ? 'is' : 'are'} not used` : ''}${r.dateUnclear ? `; ${r.dateUnclear} line${r.dateUnclear === 1 ? '' : 's'} with several receipt dates written as text left blank` : ''}`;
          p.forEach(q => { if (q.src !== m.target) return; [['Received_Qty', r.qty], ['Received_Date', r.date]].forEach(([f, h]) => { const c = q.cols.find(x => x.name === f); if (h && c && !c.src && !c.unavailable && c.how !== 'chosen') Object.assign(c, { src: h, how: 'linked', accepted: false }); }); }); } changed(); }
      if (t.dataset.related) { const m = I.relatedLines(wb, t.dataset.related); if (m) { I.fillRelated(wb, m); o.related = [...new Set([...(o.related || []), m.sheet])]; o.salesLines = true; p.forEach(q => { if (q.src === m.sheet) refill(wb, q); }); I.propose(wb, p); } changed(); }
      if (t.dataset.invoice) { const m = I.invoiceLines(wb, t.dataset.invoice); if (m) { I.keepIssued(wb, m); o.invoices = [...new Set([...(o.invoices || []), m.sheet])]; o.salesLines = true; p.forEach(q => { if (q.src === m.sheet) refill(wb, q); }); I.propose(wb, p); } changed(); }
      if (t.dataset.dcode) { const d = I.displayCodes(wb, t.dataset.dcode); if (d) { I.addDisplayCodes(wb, d); o.codes = [...new Set([...(o.codes || []), d.sheet])]; p.forEach(q => { if (q.src === d.sheet) refill(wb, q); }); I.propose(wb, p); } changed(); }
      if (t.dataset.vkey) { const v = I.variantKeys(wb, t.dataset.vkey); if (v) { I.addVariantKeys(wb, v); o.variants = [...new Set([...(o.variants || []), v.sheet])]; p.forEach(q => { if (q.src === v.sheet) { refill(wb, q); } }); I.propose(wb, p); } changed(); }
      if (t.dataset.melt) { const w = I.wideLocations(wb, t.dataset.melt); if (w) { I.meltLocations(wb, w); o.wide = [...new Set([...(o.wide || []), w.sheet])]; o.sumLocations = true; p.forEach(q => { if (q.src === w.sheet) refill(wb, q); }); } changed(); }
      if (t.dataset.skipRest) { p.forEach(q => { const sp = M.SPEC.find(s => s.sheet === q.sheet); if (!q.src && (sp.skippable || (o.productOnly && /^(Materials|BOM)$/.test(q.sheet)))) { q.src = L.SKIP; q.srcAccepted = true; } }); changed(); }
      if (t.dataset.acceptLikely) { p.forEach(q => { if (q.srcAccepted === false && q.srcConf === 'Likely') q.srcAccepted = true; q.cols.forEach(c => { if (c.src && !c.accepted && c.conf === 'Likely') { c.accepted = true; c.how = 'chosen'; } }); }); changed(); } });
    draw();
    return { plan: p, opts: o, waiting: () => I.confirmations(p), result: () => check(wb, p, o) };
  }
  // Everything after matching: SCIE's checks, matches still waiting, relationships, validation and readiness
  // old open orders without an answer (20 Dec 2026): one line in "To confirm", so the matching cannot be sent until they are answered
  function oldWaiting(wb, p, o) { let info = null; try { info = L.oldOpenLines ? L.oldOpenLines(wb, p, o) : null; } catch (e) { info = null; }
    if (!info || !info.canRecord || !info.lines.length) return []; const a = (o.oldLines && o.oldLines.answers) || {}, legacy = new Set([...((o.oldLines && o.oldLines.notComing) || [])]);
    const left = info.lines.filter(l => !a[l.key] && !(o.oldLines && o.oldLines.decided && !o.oldLines.answers) && !legacy.has(l.key)).length;
    return left ? [`Purchase Orders: ${left} old open order line${left === 1 ? '' : 's'} (over ${info.days} days past due) need${left === 1 ? 's' : ''} your answer: still coming, not coming or unsure.`] : []; }
  function check(wb, p, o) {
    const forL = p.map(q => Object.assign({}, q, { src: q.srcAccepted === false ? null : q.src, cols: q.cols.map(c => Object.assign({}, c, { src: c.accepted ? c.src : null })) }));
    const v = L.validate(wb, forL, o), waiting = I.confirmations(p).concat(oldWaiting(wb, forL, o)), rel = I.relationships(wb, forL, o), chk = I.checks(wb, forL, o), rd = I.readiness(wb, forL, o);
    return { ok: v.ok && !waiting.length, toConfirm: waiting.length, waiting: waiting.slice(0, 60), errors: v.errors.slice(0, 60), warnings: v.warnings.slice(0, 60), info: (v.info || []).slice(0, 40),
      relationships: rel.map(r => ({ link: r.link, status: r.status, message: r.message })), checks: chk, readiness: { overall: rd.overall, label: rd.label, summary: rd.summary, items: rd.items.map(i => ({ id: i.id, name: i.name, status: i.status, label: i.label, says: i.says, improve: i.improve })) },
      opts: o, checkedAt: new Date().toISOString() };
  }
  const forSave = p => p.map(q => Object.assign({}, q, { cols: q.cols.map(c => { const x = Object.assign({}, c); delete x.preview; delete x.candidate; return x; }) }));
  const STATUS_ICON = { ready: '✓', limited: '◐', 'more-info': '!', 'not-supported': '–' };
  function showResult(el, r) { // plain-language results; used by the customer and the consultant
    const fix = r.errors.concat(r.checks.filter(c => c.severity === 'fix').map(c => `${c.area}: ${c.text}`), r.relationships.filter(x => x.status === 'problem').map(x => `${x.link}: ${x.message}`));
    const look = r.warnings.concat(r.checks.filter(c => c.severity === 'check').map(c => `${c.area}: ${c.text}`), r.relationships.filter(x => x.status === 'check').map(x => `${x.link}: ${x.message}`));
    const ok = r.relationships.filter(x => x.status === 'ok');
    el.innerHTML = `<h3>Result</h3>${r.ok && !fix.length ? '<p class="cg-msg cg-ok">The matching is complete and SCIE can read your data.</p>' : ''}
      ${r.waiting.length ? `<div class="cg-box cg-box-wait"><h4>To confirm (${r.waiting.length})</h4><ul>${r.waiting.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${fix.length ? `<div class="cg-box cg-box-fix"><h4>Needs correcting (${fix.length})</h4><ul>${fix.map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="cg-hint">Correct the file and use Replace, or tell us in a message.</p></div>` : ''}
      ${look.length ? `<details class="cg-box"><summary>Points to check (${look.length})</summary><ul>${look.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      ${ok.length ? `<details class="cg-box"><summary>How your files link together</summary><ul>${ok.map(x => `<li>${esc(x.link)}: ${esc(x.message)}</li>`).join('')}</ul></details>` : ''}
      <div class="cg-box"><h4>What SCIE can do with this data: ${esc(r.readiness.label)}</h4><p>${esc(r.readiness.summary)}</p>
      <table class="cg-table cg-ready"><tbody>${r.readiness.items.map(i => `<tr class="cg-r-${i.status}"><td><span class="cg-ri">${STATUS_ICON[i.status]}</span> ${esc(i.name)}</td><td><strong>${esc(i.label)}</strong><br><span class="cg-hint">${esc(i.says)}${i.improve && i.improve.length ? ` To improve: ${i.improve.map(esc).join(', ')}.` : ''}</span></td></tr>`).join('')}</tbody></table></div>`;
  }
  function buildDetailed(wb, p, opts) { // the matched workbook in SCIE's layout (accepted matches only), and what was filled in
    const forL = p.map(q => Object.assign({}, q, { cols: q.cols.map(c => Object.assign({}, c, { src: c.accepted ? c.src : null })) }));
    /* a reseller's purchase orders (products, not materials) go to their own sheet for the reseller analysis; the engine reads
       purchase orders for materials only, so its own sheet is left empty and none of its results change */
    const po = forL.find(q => q.sheet === 'Purchase Orders'), RS = G.CGResale; let out, rs = null;
    if (opts && opts.productOnly && RS && po && po.src && po.src !== L.SKIP) {
      rs = RS.split(L.prepare(wb, forL, opts).sheets); out = L.build(wb, forL.map(q => q === po ? Object.assign({}, q, { src: L.SKIP }) : q), opts);
      if (rs) X.utils.book_append_sheet(out, X.utils.json_to_sheet(rs.rows, { header: rs.header, cellDates: true }), RS.SHEET);
    } else out = L.build(wb, forL, opts);
    // the product list's supplier column (owner approval 13 Dec 2026): its own sheet, read only by the reseller analysis
    const ps = opts && opts.productOnly && RS ? productSupplierLinks(wb, forL) : null;
    if (ps) X.utils.book_append_sheet(out, X.utils.json_to_sheet(ps.rows, { header: ps.alternatives && ps.alternatives.length ? ['SKU', 'Supplier', 'Alternatives'] : ['SKU', 'Supplier'] }), RS.SUPPLIER_SHEET);
    // the supplier list's approval column (20 Dec 2026), for judging alternative suppliers: its own sheet, read only by the reseller analysis
    const ap = opts && opts.productOnly && RS && RS.APPROVAL_SHEET ? supplierApprovalLinks(wb, forL) : null;
    if (ap) X.utils.book_append_sheet(out, X.utils.json_to_sheet(ap.rows, { header: ['Supplier', 'Approved'] }), RS.APPROVAL_SHEET);
    // a blank stock cost takes the cost recorded in the product or material list (13 Dec 2026); the report says how many
    const cost = opts && opts.costFromProducts === false ? { filled: 0 } : I.fillStockCost(out);
    return { bytes: X.write(out, { type: 'array', bookType: 'xlsx' }), cost };
  }
  const build = (wb, p, opts) => buildDetailed(wb, p, opts).bytes;
  /* Stock packages (30 Dec 2026, owner decision): a Stock Diagnostic, SCIE Monitor or Quarterly Stock Review analyses products only,
     whatever the customer ticked, so its report, results and Excel can never hold materials or production. The prepared workbook
     keeps product rows only: Materials, BOM, Production Orders and the engine's (material) purchase orders are emptied; stock and
     the reseller's purchase-order and supplier-link rows keep only items that are products (in the product list or sales history)
     and are not materials. Cells are copied as they are (types and date formats kept). Nothing is calculated. */
  const STOCK_PACKAGES = ['diagnostic-stock', 'quarterly-stock', 'monitor', 'monitor-monthly', 'monitor-annual'];
  function stockScope(bytes, info) { // info (optional) receives what was set aside, for the report's scope note
    const w = X.read(bytes, { type: 'array', cellDates: true }), RS = G.CGResale || {}; // dates stay dates
    const col = (ws, name) => { const r = X.utils.decode_range(ws['!ref'] || 'A1'); for (let c = r.s.c; c <= r.e.c; c++) { const v = ws[X.utils.encode_cell({ r: r.s.r, c })]; if (v && String(v.v) === name) return c; } return -1; };
    const vals = (n, name) => { const ws = w.Sheets[n]; if (!ws || !ws['!ref']) return []; const c = col(ws, name), r = X.utils.decode_range(ws['!ref']), out = []; if (c < 0) return out;
      for (let i = r.s.r + 1; i <= r.e.r; i++) { const v = ws[X.utils.encode_cell({ r: i, c })]; if (v && v.v != null && v.v !== '') out.push(String(v.v)); } return out; };
    const keep = (n, test) => { const ws = w.Sheets[n]; if (!ws || !ws['!ref']) return; const r = X.utils.decode_range(ws['!ref']), nw = {}; let to = r.s.r;
      for (let i = r.s.r; i <= r.e.r; i++) { if (i > r.s.r && !test(i, ws)) continue; for (let c = r.s.c; c <= r.e.c; c++) { const a = ws[X.utils.encode_cell({ r: i, c })]; if (a) nw[X.utils.encode_cell({ r: to, c })] = a; } to++; }
      nw['!ref'] = X.utils.encode_range({ s: r.s, e: { r: Math.max(r.s.r, to - 1), c: r.e.c } }); w.Sheets[n] = nw; };
    const mats = new Set(vals('Materials', 'Material_ID').concat(vals('BOM', 'Material_ID'))), prods = new Set(vals('Products', 'SKU').concat(vals('Demand History', 'SKU')).filter(x => !mats.has(x)));
    const byCol = (n, name) => { const ws = w.Sheets[n]; const c = ws && ws['!ref'] ? col(ws, name) : -1; return (i, sh) => { if (c < 0) return true; const v = sh[X.utils.encode_cell({ r: i, c })]; return !!v && prods.has(String(v.v)); }; };
    if (info) { info.materials = mats.size; info.productionOrders = Math.max(0, vals('Production Orders', 'SKU').length); }
    for (const n of ['Materials', 'BOM', 'Production Orders', 'Purchase Orders']) keep(n, () => false);
    keep('Inventory', byCol('Inventory', 'Item_ID'));
    for (const n of [RS.SHEET, RS.SUPPLIER_SHEET, RS.APPROVAL_SHEET].filter(Boolean)) keep(n, byCol(n, 'SKU'));
    return new Uint8Array(X.write(w, { type: 'array', bookType: 'xlsx', cellDates: true }));
  }

  function productSupplierLinks(wb, p) { // { column, sheet, rows } when the product list has a clearly named supplier column
    const pr = p.find(q => q.sheet === 'Products'), RS = G.CGResale; if (!RS || !RS.productSuppliers || !pr || !pr.src || pr.src === L.SKIP || !wb.Sheets[pr.src]) return null;
    const sku = (pr.cols.find(c => c.name === 'SKU') || {}).src; if (!sku || (pr.cols.find(c => c.name === 'SKU') || {}).accepted === false) return null;
    const r = RS.productSuppliers(X.utils.sheet_to_json(wb.Sheets[pr.src], { defval: null }), sku); return r ? Object.assign(r, { sheet: pr.src }) : null;
  }

  function supplierApprovalLinks(wb, p) { // { column, rows } when the supplier list has a clearly named approval column
    const sp = p.find(q => q.sheet === 'Suppliers'), RS = G.CGResale; if (!RS || !RS.supplierApprovals || !sp || !sp.src || sp.src === L.SKIP || !wb.Sheets[sp.src]) return null;
    const c = sp.cols.find(x => x.name === 'Supplier_ID'); if (!c || !c.src || c.accepted === false) return null;
    return RS.supplierApprovals(X.utils.sheet_to_json(wb.Sheets[sp.src], { defval: null }), c.src);
  }

  /* Opens SCIE (served by the portal at /scie/) in a new tab with the files read into this browser's memory, already matched
     when the matching is complete. Nothing is written to disk. Unconfirmed matches are never analysed. */
  async function openInScie(caseId, title, files, mapping) {
    const { wb } = combine(files); applyWide(wb, mapping && mapping.result && mapping.result.opts); let bytes;
    if (files.length === 1 && L.exactMatch(wb)) bytes = new Uint8Array(files[0].buf);
    else if (mapping && mapping.plan && mapping.plan.length && mapping.status === 'complete') bytes = build(wb, mapping.plan, (mapping.result && mapping.result.opts) || {});
    else if (mapping && mapping.status === 'needs-confirmation') throw new Error('Some column matches or answers on old open orders still wait for confirmation. Review the matching first: unconfirmed matches are never analysed.');
    else bytes = X.write(wb, { type: 'array', bookType: 'xlsx' }); // no matching saved: SCIE's own matching screen opens
    const name = `${title} - ${caseId}.xlsx`.replace(/[\\/:*?"<>|]/g, ' '), w = window.open(`scie/?case=${encodeURIComponent(caseId)}`, '_blank');
    if (!w) throw new Error('Allow pop-ups for this site to open SCIE.');
    const t0 = Date.now(); await new Promise((res, rej) => { const tick = () => { try { const inp = w.document.getElementById('f');
      if (inp && typeof inp.onchange === 'function' && w.document.readyState === 'complete') { const dt = new w.DataTransfer(); dt.items.add(new w.File([bytes], name)); inp.files = dt.files; inp.dispatchEvent(new w.Event('change')); return res(); } } catch (e) { /* loading */ }
      if (Date.now() - t0 > 20000) return rej(new Error('SCIE did not open in time.')); setTimeout(tick, 200); }; tick(); });
  }
  // Heading rules the owner set (admin › Headings): suggestions only, loaded before SCIE proposes matches for a new upload
  let rulesAt = 0;
  async function loadRules() { if (Date.now() - rulesAt < 60000 || !G.CG) return; try { const r = await G.CG.api('/api/heading-rules'); L.setRules(r.rules || []); rulesAt = Date.now(); } catch (e) { /* matching works without rules */ } }
  G.CGIntake = { STOCK_PACKAGES, stockScope, loadRules, productSupplierLinks, supplierApprovalLinks, applyWide, openInScie, combine, profile, plan, defaultOpts, matcher, check, showResult, forSave, build, buildDetailed, signatures: (wb, p) => I.signatures(wb, p), exact: L.exactMatch };
})(window);
