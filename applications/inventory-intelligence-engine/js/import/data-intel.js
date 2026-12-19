/* Chain Genius SCIE: data intelligence for customer files (owner brief 12 Dec 2026, section 4).
 * Pure logic, no page access: used by the customer portal and the consultant's review, and tested in Node.
 * Builds on the matching rules in customer-matching.js (CGMap): same field list, same preparation, same checks.
 *
 *   profile(wb, fileName)        what each sheet holds: rows, columns, types, blanks, duplicates, odd values, date formats,
 *                                currency, codes; and what the sheet probably is (with Certain / Likely / Unsure and reasons)
 *   assess(wb, plan)             a confidence, reason and preview for every matched column; content-only suggestions for
 *                                fields with no name match. Likely and Unsure matches are never accepted without a person.
 *   relationships(wb, plan, o)   how the files join: codes found, missing, duplicated, or matching only after tidying
 *   checks(wb, plan, o)          validation after matching (missing costs, impossible quantities, invalid dates, ...)
 *   readiness(wb, plan, o)       per analysis: Ready / Ready with limitations / More information required / Not supported
 *   signature(wb, sheet)         a sheet's structure, to recognise the same export next time and spot changed headings
 *   ANALYSES                     the analyses and what each needs: one source for readiness and the data requirements guide
 *
 * Nothing here changes a calculation: it reads the customer's data and the prepared SCIE rows only. */
(function (G) {
  'use strict';
  const M = G.CGMap, L = M && M.logic;
  if (!L) return;
  const SPEC = M.SPEC, norm = L.norm, SKIP = L.SKIP, ZERO = L.ZERO;
  const isBlank = v => v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
  const rowsOf = ws => G.XLSX.utils.sheet_to_json(ws, { defval: null, raw: true });
  const short = v => { const s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v); return s.length > 28 ? s.slice(0, 27) + '…' : s; };
  const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
  const numLike = v => typeof v === 'number' ? isFinite(v) : typeof v === 'string' && /^\s*[-+(]?\s*[£$€]?\s*[\d,]*\.?\d+\s*\)?\s*%?\s*$/.test(v) && /\d/.test(v);
  const asNum = v => typeof v === 'number' ? v : Number(String(v).replace(/[£$€,\s%()]/g, '')) * (/^\s*\(.*\)\s*$/.test(String(v)) || /^\s*-/.test(String(v)) ? -1 : 1);
  const DMY = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/, YMD = /^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})(?:[T ].*)?$/;
  const MONTHS = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ \-]?\d{2,4}$/i;
  const dateLike = v => (v instanceof Date && !isNaN(v)) || (typeof v === 'string' && (DMY.test(v.trim()) || YMD.test(v.trim()) || MONTHS.test(v.trim())));

  /* CSV files are read without guessing: a date such as 03/04/2026 stays as written (day-first or month-first is the customer's
     choice), and only unambiguous values are converted: ISO dates (2026-04-03) and plain numbers (not codes with leading zeros). */
  function readCsv(text) {
    const X = G.XLSX, wb = X.read(String(text).replace(/^\uFEFF/, ''), { type: 'string', raw: true }), ws = wb.Sheets[wb.SheetNames[0]]; // a leading byte-order mark (QuickBooks, Xero) is not part of the first heading
    for (const k of Object.keys(ws)) { if (k[0] === '!') continue; const c = ws[k]; if (c.t !== 's') continue; const v = String(c.v).trim(); let m;
      if (/^not stocked$/i.test(v)) { delete ws[k]; continue; } // Shopify's marker for a location that holds none of the item: blank, never a number or zero
      if ((m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v))) { const d0 = new Date(+m[1], +m[2] - 1, +m[3]); if (d0.getMonth() === +m[2] - 1) { c.t = 'd'; c.v = d0; delete c.w; } }
      else if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(v) && v.length < 16) { c.t = 'n'; c.v = Number(v); delete c.w; } }
    return wb;
  }

  /* ---------- 1. column and sheet profile ---------- */
  function dateFormat(vals) {
    let excel = 0, ymd = 0, slash = 0, first13 = 0, second13 = 0, named = 0;
    for (const v of vals) {
      if (v instanceof Date) { excel++; continue; } if (typeof v !== 'string') continue; const t = v.trim(), m = DMY.exec(t);
      if (YMD.test(t)) ymd++; else if (MONTHS.test(t)) named++; else if (m) { slash++; if (+m[1] > 12) first13++; if (+m[2] > 12) second13++; }
    }
    const kinds = [excel && 'excel', ymd && 'ymd', slash && 'slash', named && 'named'].filter(Boolean);
    if (!kinds.length) return null;
    const slashKind = first13 && second13 ? 'conflicting' : first13 ? 'dmy' : second13 ? 'mdy' : slash ? 'ambiguous' : null;
    return { mixed: kinds.length > 1, excel, ymd, named, slash, slashKind };
  }
  function profileColumn(name, vals) {
    const n = vals.length, filled = vals.filter(v => !isBlank(v)), f = filled.length;
    const nums = filled.filter(numLike), dates = filled.filter(dateLike), texts = filled.filter(v => typeof v === 'string');
    const kind = !f ? 'empty' : dates.length >= 0.8 * f ? 'date' : nums.length >= 0.8 * f ? 'number' : 'text';
    const col = { name: String(name), rows: n, filled: f, blankPct: pct(n - f, n), kind, preview: filled.slice(0, 3).map(short), issues: [] };
    const distinct = new Set(filled.map(v => typeof v === 'string' ? v.trim() : String(v))); col.distinct = distinct.size;
    if (kind === 'number') {
      const xs = nums.map(asNum); col.min = Math.min(...xs); col.max = Math.max(...xs); col.negative = xs.filter(x => x < 0).length;
      const asText = nums.filter(v => typeof v === 'string').length; if (asText) col.issues.push(`${asText} number${asText === 1 ? '' : 's'} stored as text`);
      const cur = new Set(nums.filter(v => typeof v === 'string').map(v => (String(v).match(/[£$€]/) || [])[0]).filter(Boolean)); col.currency = [...cur];
      if (cur.size && [...cur].some(c => c !== '£')) col.issues.push(`values in ${[...cur].join(' and ')}: SCIE reads money as pounds`);
      const bad = f - nums.length; if (bad) col.issues.push(`${bad} value${bad === 1 ? ' is' : 's are'} not a number (for example "${short(filled.find(v => !numLike(v)))}")`);
    }
    if (kind === 'date') { col.dates = dateFormat(filled); const bad = f - dates.length;
      if (bad) col.issues.push(`${bad} value${bad === 1 ? ' is' : 's are'} not a date (for example "${short(filled.find(v => !dateLike(v)))}")`);
      if (col.dates && col.dates.mixed) col.issues.push('dates are written in more than one way');
      if (col.dates && col.dates.slashKind === 'ambiguous') col.issues.push('dates written as text could be day-first or month-first: confirm which');
      if (col.dates && col.dates.slashKind === 'mdy') col.issues.push('some dates are month-first (US style)');
      if (col.dates && col.dates.slashKind === 'conflicting') col.issues.push('some dates are day-first and some month-first'); }
    if (kind === 'text') {
      const sp = texts.filter(v => v !== v.trim()).length; if (sp) col.issues.push(`${sp} value${sp === 1 ? ' has' : 's have'} extra spaces`);
      const lz = texts.filter(v => /^0\d+$/.test(v.trim())).length; if (lz) col.leadingZeros = lz;
      const upper = new Map(); for (const v of texts) { const k = v.trim().toUpperCase(); upper.set(k, (upper.get(k) || new Set()).add(v.trim())); }
      const caseVar = [...upper.values()].filter(s => s.size > 1).length; if (caseVar) col.issues.push(`${caseVar} value${caseVar === 1 ? ' is' : 's are'} written with different capitals`);
    }
    col.codeLike = f > 0 && kind !== 'date' && filled.every(v => (typeof v === 'number' && Number.isInteger(v)) || (typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_\-./ ]{0,30}$/.test(v.trim()) && !/\s{2,}/.test(v.trim()) && v.trim().split(/\s+/).length <= 2));
    col.unique = f > 0 && distinct.size === f;
    return col;
  }
  const EXTRA_TYPES = [ // sheets SCIE recognises but does not read directly
    { type: 'Goods received', words: ['grn', 'goods received', 'receipt', 'receipts', 'goods in'], hint: 'Received quantities and dates belong on the purchase-order lines (Received date, Quantity received).' },
    { type: 'Stock movements', words: ['movement', 'movements', 'transaction', 'transactions', 'stock journal', 'adjustment', 'adjustments', 'ledger'], hint: 'SCIE reads stock at one date and sales by month, not a movement ledger. Send a stock list and a sales report instead, or ask us to prepare them.' }];
  function classify(name, cols, nRows) {
    const hs = cols.map(c => norm(c.name)), sn = norm(name), scores = [];
    for (const s of SPEC) {
      let score = 0; const why = [];
      if (sn === norm(s.sheet) || (s.alt || []).some(a => norm(a) === sn)) { score += 4; why.push(`the sheet is called "${name}"`); }
      else if ((s.alt || []).concat([s.sheet]).some(a => norm(a).length > 3 && sn.includes(norm(a)))) { score += 2; why.push(`the sheet name contains "${(s.alt || []).concat([s.sheet]).find(a => norm(a).length > 3 && sn.includes(norm(a)))}"`); }
      const hit = s.cols.filter(c => hs.includes(norm(c.name)) || hs.includes(norm(c.label)) || (c.alt || []).some(a => hs.includes(norm(a))));
      const req = hit.filter(c => c.need === 'required').length; score += req * 2 + (hit.length - req);
      if (hit.length) why.push(`${hit.length} heading${hit.length === 1 ? '' : 's'} match (${hit.slice(0, 3).map(c => c.label).join(', ')}${hit.length > 3 ? ', …' : ''})`);
      const ids = cols.filter(c => c.codeLike), dates = cols.filter(c => c.kind === 'date'), nums = cols.filter(c => c.kind === 'number');
      if (s.sheet === 'Demand History' && dates.length && nums.length && ids.some(c => !c.unique)) { score += 2; why.push('dates, quantities and product codes that repeat (several rows per product)'); }
      if (s.sheet === 'Inventory' && nums.length && ids.some(c => c.unique) && !dates.length) { score += 1; why.push('one row per code with quantities'); }
      if (s.sheet === 'Inventory' && hs.includes('handle') && hs.includes('title') && hs.includes('location') && hs.some(h => /^(onhand|available|committed)/.test(h))) { score += 8; why.push('the layout of Shopify\'s inventory export (one row per product and location)'); }
      if (s.sheet === 'BOM' && ids.filter(c => !c.unique).length >= 2 && nums.length) { score += 2; why.push('two columns of repeating codes and a quantity (parent and component)'); }
      if (s.sheet === 'Purchase Orders' && dates.length >= 2 && nums.length) { score += 2; why.push('several date columns with quantities'); }
      if ((s.sheet === 'Products' || s.sheet === 'Materials') && ids.some(c => c.unique) && cols.some(c => c.kind === 'text' && !c.codeLike)) { score += 1; why.push('unique codes with descriptions'); }
      if (s.sheet === 'Suppliers' && nRows < 200 && cols.some(c => c.kind === 'text' && !c.codeLike) && !dates.length && nums.length <= 1) { score += 1; why.push('a short list of names'); }
      scores.push({ sheet: s.sheet, score, why });
    }
    for (const e of EXTRA_TYPES) { const w = e.words.filter(x => sn.includes(norm(x)) || hs.some(h => h.includes(norm(x)))); if (w.length) scores.push({ sheet: e.type, score: 2 + w.length * 2, why: [`words such as "${w[0]}" in the sheet or its headings`], extra: e.hint }); }
    scores.sort((a, b) => b.score - a.score); const top = scores[0], next = scores[1] || { score: 0 };
    if (!top || top.score < 3) return { type: null, confidence: 'Unsure', reason: 'The headings and contents do not clearly match any of the information SCIE uses.', alternatives: [] };
    const conf = top.score >= 8 && top.score - next.score >= 4 ? 'Certain' : top.score >= 4 && top.score - next.score >= 2 ? 'Likely' : 'Unsure';
    return { type: top.sheet, confidence: conf, reason: 'Probably ' + top.sheet.toLowerCase() + ': ' + top.why.join('; ') + '.', note: top.extra || null,
      alternatives: scores.slice(1, 3).filter(x => x.score >= 3).map(x => x.sheet) };
  }
  function profileSheet(name, ws) {
    const rows = rowsOf(ws), headers = L.headersOf(ws).filter(h => !isBlank(h));
    const cols = headers.slice(0, 80).map(h => profileColumn(h, rows.map(r => r[h])));
    const keyed = rows.map(r => JSON.stringify(headers.map(h => r[h] instanceof Date ? r[h].getTime() : r[h])));
    const seen = new Map(); keyed.forEach(k => seen.set(k, (seen.get(k) || 0) + 1));
    const dupRows = [...seen.values()].filter(c => c > 1).reduce((a, c) => a + c - 1, 0);
    const blankRows = rows.filter(r => headers.every(h => isBlank(r[h]))).length;
    const unnamed = L.headersOf(ws).filter(h => /^__EMPTY/.test(String(h))).length;
    const issues = [];
    if (dupRows) issues.push(`${dupRows} row${dupRows === 1 ? ' is an exact repeat' : 's are exact repeats'} of another row`);
    if (blankRows) issues.push(`${blankRows} empty row${blankRows === 1 ? '' : 's'}`);
    if (unnamed) issues.push(`${unnamed} column${unnamed === 1 ? ' has' : 's have'} no heading`);
    const empty = cols.filter(c => c.kind === 'empty').map(c => c.name); if (empty.length) issues.push(`empty column${empty.length === 1 ? '' : 's'}: ${empty.slice(0, 5).join(', ')}`);
    if (rows.length === 0) issues.push('no rows of data');
    return { name, rows: rows.length, columns: headers.length, cols, dupRows, blankRows, emptyCols: empty, issues, guess: classify(name, cols, rows.length) };
  }
  function profile(wb, fileName) {
    return { file: fileName || null, sheets: wb.SheetNames.slice(0, 60).map(n => profileSheet(n, wb.Sheets[n])) };
  }

  /* ---------- 2. confidence for each matched column ---------- */
  const fitOf = (type, vals) => { const f = vals.filter(v => !isBlank(v)); if (!f.length) return { fit: 0, filled: 0 };
    const ok = type === 'number' ? f.filter(numLike).length : type === 'fraction' ? f.filter(v => numLike(v) && asNum(v) >= 0 && asNum(v) <= 1).length
      : type === 'date' ? f.filter(dateLike).length : type === 'yn' ? f.filter(v => /^(y|n|yes|no|true|false|1|0|active|inactive)$/i.test(String(v).trim())).length
      : type === 'itemtype' ? f.filter(v => /finish|raw|material|product|component|fg|rm|good|part/i.test(String(v))).length
      : type === 'id' ? f.filter(v => typeof v === 'number' || (typeof v === 'string' && v.trim().length <= 40)).length : f.length;
    return { fit: ok / f.length, filled: f.length / vals.length }; };
  const GENERIC = new Set(['number', 'code', 'date', 'price', 'quantity', 'name', 'id', 'value', 'total', 'cost', 'type', 'unit', 'units', 'item', 'order', 'status', 'per', 'days', 'time', 'in']);
  const tokens = s => String(s).toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 1 && !['qty', 'no', 'of', 'the', 'gbp'].includes(t));
  function nameMatch(col, header, sheet) {
    const h = norm(header);
    if (h === norm(col.name) || h === norm(col.label)) return { level: 'exact', why: `the heading "${header}" is SCIE's own name for ${col.label.toLowerCase()}` };
    const a = (col.alt || []).find(x => norm(x) === h); if (a) return { level: 'alt', why: `"${header}" is a common heading for ${col.label.toLowerCase()}` };
    // same words once units/quantity and currency words are read alike (19 Dec 2026): "Allocated_Units" = "Allocated_Qty"
    if (L.canon && L.canon(header) && [col.name, col.label, ...(col.alt || [])].map(L.canon).includes(L.canon(header))) return { level: 'alt', why: `"${header}" means the same as SCIE's "${col.name}" (${col.label.toLowerCase()})` };
    if (L.ruleFor && sheet && L.ruleFor(sheet, col.name, header)) return { level: 'rule', why: `"${header}" is matched to ${col.label.toLowerCase()} by a heading rule set by Chain Genius` };
    const t = tokens(header), want = new Set(tokens(col.label).concat(...(col.alt || []).map(tokens)));
    /* real exports (13 Dec 2026): QuickBooks' "Sales Price / Rate" shared the word "sales" with "Qty on sales order". A money
       heading is never a quantity, and a quantity heading is never money. */
    if (/_Qty$/.test(col.name) && /price|cost|rate|value|amount|£|gbp|margin/i.test(header) && !/qty|quantity/i.test(header)) return { level: 'none', why: `the heading "${header}" is a money amount, not a quantity` };
    if (/GBP|Price|Cost/.test(col.name) && /\bqty\b|quantity|units?\b|on hand|in stock/i.test(header) && !/price|cost|value|£/i.test(header)) return { level: 'none', why: `the heading "${header}" is a quantity, not money` };
    const common = t.filter(x => want.has(x)); if (common.length && common.every(x => GENERIC.has(x))) return { level: 'generic', why: `the heading "${header}" shares only the general word "${common[0]}"` };
    if (common.length) return { level: 'partial', why: `the heading "${header}" shares the word${common.length > 1 ? 's' : ''} "${common.join('", "')}"` };
    return { level: 'none', why: `the heading "${header}" does not match` };
  }
  const TYPE_WORD = { itemtype: 'item types (finished product or raw material)', number: 'numbers', fraction: 'fractions between 0 and 1', date: 'dates', yn: 'yes/no values', id: 'codes', text: 'text' };
  // Fields where a near-name means something different: never more than Unsure
  const TRAPS = [{ field: 'On_Hand_Qty', words: /available|committed|unavailable|incoming|new|free/i, why: 'it may be stock after orders are allowed for (for example Shopify "Available" or Odoo "Free to Use"), not stock on hand: using it with "allocated" would count orders twice' },
    { field: /^(Unit_Cost_GBP|Standard_Cost_GBP)$/, words: /price/i, unless: /cost/i, cap: 'Likely', why: 'a "price" can be what you pay or what you charge: confirm it is your cost' }];
  function judge(s, col, header, vals) {
    const ftype = col.name === 'Item_Type' ? 'itemtype' : col.type, nm = nameMatch(col, header, s && s.sheet), { fit, filled } = fitOf(ftype, vals), pf = Math.round(fit * 100);
    let conf = (nm.level === 'exact' || nm.level === 'alt') && fit >= 0.95 ? 'Certain' : (nm.level === 'exact' || nm.level === 'alt') && fit >= 0.7 ? 'Likely' : nm.level === 'partial' && fit >= 0.95 ? 'Likely' : nm.level === 'rule' && fit >= 0.7 ? 'Likely' : 'Unsure'; // a heading rule never makes a match Certain
    let reason = `${nm.why[0].toUpperCase()}${nm.why.slice(1)}; ${pf}% of the filled values are ${TYPE_WORD[ftype] || 'suitable'}`;
    if (ftype === 'itemtype' && fit < 0.7) conf = 'Unsure';
    if (filled < 0.5 && col.need !== 'optional') { if (conf === 'Certain') conf = 'Likely'; reason += `; only ${Math.round(filled * 100)}% of rows are filled`; }
    const trap = TRAPS.find(t => (t.field instanceof RegExp ? t.field.test(col.name) : t.field === col.name) && t.words.test(String(header)) && !(t.unless && t.unless.test(String(header))) && nm.level !== 'exact');
    if (trap) { if (trap.cap) { if (conf === 'Certain') conf = trap.cap; } else conf = 'Unsure'; reason += `. Check: ${trap.why}`; }
    return { conf, reason: reason + '.' };
  }
  // Best content-only candidate for a field with no match: a column of the right kind whose heading shares a word
  function contentCandidate(s, col, headers, rows, used) {
    let best = null;
    for (const h of headers) { if (used.has(h)) continue; const nm = nameMatch(col, h); if (nm.level !== 'partial') continue;
      if (TRAPS.some(t => !t.cap && t.field === col.name && t.words.test(String(h)))) continue;
      const vals = rows.map(r => r[h]), { fit, filled } = fitOf(col.name === 'Item_Type' ? 'itemtype' : col.type, vals); if (fit < 0.95 || filled < 0.5) continue;
      const score = fit + filled; if (!best || score > best.score) best = { h, score, nm }; }
    return best ? { src: best.h, conf: 'Unsure', reason: `Suggested from the contents: ${best.nm.level === 'partial' ? best.nm.why + ' and ' : ''}its values are ${TYPE_WORD[col.type]}. Please confirm.` } : null;
  }
  /* Adds conf, reason, preview and accepted to each plan column (in place) and returns a summary. A match is accepted
     automatically only when Certain; Likely and Unsure stay unaccepted until a person accepts or changes them. A column
     the person chose or accepted keeps accepted = true. */
  function assess(wb, plan) {
    const sum = { certain: 0, likely: 0, unsure: 0, toConfirm: 0, missingRequired: 0 };
    for (const p of plan) {
      const s = SPEC.find(q => q.sheet === p.sheet); if (!p.src || p.src === SKIP || !wb.Sheets[p.src]) { p.cols.forEach(c => { c.conf = null; c.reason = null; c.preview = []; }); continue; }
      const rows = rowsOf(wb.Sheets[p.src]), headers = L.headersOf(wb.Sheets[p.src]).filter(h => !isBlank(h)), used = new Set(p.cols.map(c => c.src).filter(Boolean));
      p.cols.forEach((c, j) => { const col = s.cols[j];
        if (c.src === ZERO) { c.conf = 'Certain'; c.reason = 'You chose none (0) for every row.'; c.preview = []; c.accepted = true; return; }
        if (c.unavailable) { c.conf = null; c.reason = 'Marked as not in your data.'; c.preview = []; c.accepted = true; return; }
        if (!c.src) { const cand = col.need !== 'optional' ? contentCandidate(s, col, headers, rows, used) : null;
          c.conf = null; c.preview = []; c.reason = null; c.candidate = cand; if (col.need === 'required') sum.missingRequired++; return; }
        const vals = rows.map(r => r[c.src]), j2 = judge(s, col, c.src, vals);
        c.conf = j2.conf; c.reason = j2.reason; c.preview = vals.filter(v => !isBlank(v)).slice(0, 3).map(short); c.candidate = null;
        if (c.how === 'linked' && c.conf === 'Certain') { c.conf = 'Likely'; c.reason = `Taken from another sheet by order number: ${j2.reason} Please confirm.`; } // a link is never accepted without the person
        if (p.sheet === 'Demand History' && c.name === 'Units_Sold' && c.how !== 'chosen') { const ml = movementLedger(wb, p.src); // purchases and adjustments must not become sales
          if (ml) { c.conf = 'Unsure'; c.reason = `This sheet lists every stock movement (${ml.otherTypes.join(', ')} as well as sales). Choose "Use the sales rows only" first.`; if (c.accepted === true && c.how !== 'chosen') c.accepted = false; } }
        if (c.how === 'chosen') c.accepted = true; else if (c.accepted !== true) c.accepted = c.conf === 'Certain';
        sum[c.conf.toLowerCase()]++; if (!c.accepted) sum.toConfirm++; });
    }
    return sum;
  }
  /* Fills a fresh plan from the evidence: each SCIE sheet without a source gets the customer sheet that most probably holds it
     (one customer sheet is not given to two SCIE sheets), and each field gets the column a name or the contents point to.
     Nothing is accepted here except Certain matches (see assess); everything else waits for a person. */
  function propose(wb, plan, prof) {
    const pr = prof || profile(wb), taken = new Set(plan.map(p => p.src).filter(x => x && x !== SKIP));
    const ranked = pr.sheets.filter(s => s.guess && s.guess.type && SPEC.some(q => q.sheet === s.guess.type)).sort((a, b) => ({ Certain: 0, Likely: 1, Unsure: 2 })[a.guess.confidence] - ({ Certain: 0, Likely: 1, Unsure: 2 })[b.guess.confidence]);
    for (const sh of ranked) { const p = plan.find(q => q.sheet === sh.guess.type); if (!p || p.src || taken.has(sh.name)) continue;
      p.src = sh.name; p.srcHow = 'detected'; p.srcConf = sh.guess.confidence; p.srcReason = sh.guess.reason; p.srcAccepted = sh.guess.confidence === 'Certain'; taken.add(sh.name);
      const s = SPEC.find(q => q.sheet === p.sheet), hs = L.headersOf(wb.Sheets[sh.name]), used = new Set();
      const rows = rowsOf(wb.Sheets[sh.name]);
      p.cols = s.cols.map(c => { const g = L.suggestCol(c, hs.filter(h => !used.has(h)), s.sheet); let src = g.pick || g.suggest || null;
        if (src && fitOf(c.name === 'Item_Type' ? 'itemtype' : c.type, rows.map(r => r[src])).fit < 0.5) src = null; // the contents contradict the name
        if (src) used.add(src); return { name: c.name, src, how: src ? 'suggested' : null, suggest: null }; }); }
    // sheets recognised by name keep SCIE's own name-based column suggestions: apply them (still to be confirmed unless Certain)
    for (const p of plan) { if (!p.src || p.src === SKIP || !wb.Sheets[p.src] || p.srcHow === 'detected') continue; const used = new Set(p.cols.map(c => c.src).filter(Boolean)), rows = rowsOf(wb.Sheets[p.src]), s = SPEC.find(q => q.sheet === p.sheet);
      const hs = L.headersOf(wb.Sheets[p.src]);
      p.cols.forEach((c, j) => { if (!c.src && c.suggest && used.has(c.suggest)) { const sc = s.cols[j], alt = hs.find(h => !used.has(h) && (sc.alt || []).some(a => norm(a) === norm(h))); c.suggest = alt || null; }
        if (!c.src && c.suggest && !used.has(c.suggest) && fitOf(s.cols[j].name === 'Item_Type' ? 'itemtype' : s.cols[j].type, rows.map(r => r[c.suggest])).fit >= 0.5) { c.src = c.suggest; c.how = 'suggested'; used.add(c.src); } }); }
    /* real exports (13 Dec 2026): Shopify, Xero and QuickBooks put the product list and the stock in ONE export. When the stock
       (or the product list) has no sheet of its own, the same sheet is offered for it too, as Likely: the person confirms. */
    const both = [['Products', 'Inventory', ['On_Hand_Qty']], ['Inventory', 'Products', ['Product_Name', 'Standard_Cost_GBP', 'Selling_Price_GBP']]];
    for (const [have, want, signal] of both) { const ph = plan.find(q => q.sheet === have), pw = plan.find(q => q.sheet === want);
      if (!ph || !pw || !ph.src || ph.src === SKIP || pw.src || !wb.Sheets[ph.src]) continue;
      const s = SPEC.find(q => q.sheet === want), hs = L.headersOf(wb.Sheets[ph.src]), rows = rowsOf(wb.Sheets[ph.src]), used = new Set();
      const cols = s.cols.map(c => { const g = L.suggestCol(c, hs.filter(h => !used.has(h)), s.sheet); let src = g.pick || g.suggest || null;
        if (src && fitOf(c.name === 'Item_Type' ? 'itemtype' : c.type, rows.map(r => r[src])).fit < 0.5) src = null; if (src) used.add(src); return { name: c.name, src, how: src ? 'suggested' : null, suggest: null }; });
      if (!cols.some(c => c.src && signal.includes(c.name)) || !(cols.find(c => c.name === (want === 'Inventory' ? 'Item_ID' : 'SKU')) || {}).src) continue;
      pw.src = ph.src; pw.srcHow = 'detected'; pw.srcConf = 'Likely'; pw.srcAccepted = false; pw.cols = cols;
      pw.srcReason = `Your sheet "${ph.src}" also holds ${want === 'Inventory' ? 'stock quantities' : 'product names, costs or prices'}: one export often holds both (Shopify, Xero, QuickBooks).`; }
    { const inv = plan.find(q => q.sheet === 'Inventory'); if (inv && inv.src && inv.src !== SKIP && wb.Sheets[inv.src]) { const oh = inv.cols.find(c => c.name === 'On_Hand_Qty'), av = L.headersOf(wb.Sheets[inv.src]).find(h => h === 'Available (all locations sheet)');
      if (oh && !oh.src && av) Object.assign(oh, { src: av, how: 'suggested', conf: 'Unsure', accepted: false, reason: 'Shopify\'s "Available" is stock not yet promised to orders, not stock on hand. Accept it to analyse available stock (orders already promised are then left out, and nothing is counted twice), or send Shopify\'s "All states" export instead.' }); } }
    { const inv = plan.find(q => q.sheet === 'Inventory'), pr = plan.find(q => q.sheet === 'Products'); // the variant key, once added, is the item code
      [[inv, 'Item_ID'], [pr, 'SKU']].forEach(([p, f]) => { if (!p || !p.src || p.src === SKIP || !wb.Sheets[p.src]) return; const vk = L.headersOf(wb.Sheets[p.src]).find(h => h === 'Variant (handle and options)'), c = p.cols.find(x => x.name === f);
        if (vk && c && c.src !== vk) Object.assign(c, { src: vk, how: 'suggested', conf: 'Likely', accepted: false, reason: 'The SKU, or for products without one, the handle and options (the key you asked SCIE to build).' }); }); }
    for (const p of plan) if (p.src && p.src !== SKIP && p.srcAccepted === undefined) { p.srcAccepted = p.srcHow !== 'detected'; if (!p.srcConf) { p.srcConf = 'Certain'; p.srcReason = `Your sheet is called "${p.src}".`; } }
    const sum = assess(wb, plan);
    // a field with no name match but a clear content candidate is proposed (Unsure, unaccepted)
    for (const p of plan) { if (!p.src || p.src === SKIP) continue; const used = new Set(p.cols.map(c => c.src).filter(Boolean));
      p.cols.forEach(c => { if (!c.src && c.candidate && !used.has(c.candidate.src)) { c.src = c.candidate.src; used.add(c.src); c.how = 'suggested'; c.conf = 'Unsure'; c.reason = c.candidate.reason; c.accepted = false; } c.candidate = null; }); }
    return assess(wb, plan) || sum;
  }
  function confirmations(plan) { // plain-language list of matches still waiting for a person
    const out = [];
    for (const p of plan) { if (!p.src || p.src === SKIP) continue; const s = SPEC.find(q => q.sheet === p.sheet);
      if (p.srcAccepted === false) out.push(`${p.sheet}: your sheet "${p.src}" was chosen because it ${String(p.srcConf).toLowerCase() === "likely" ? "probably holds" : "might hold"} this. Accept it or choose another sheet.`);
      p.cols.forEach((c, j) => { if (c.src && c.src !== ZERO && !c.accepted) out.push(`${p.sheet}: "${s.cols[j].label}" from your column "${c.src}" is ${String(c.conf).toLowerCase()}. Accept it or choose another column.`); }); }
    return out;
  }

  /* ---------- 3. relationships between files ---------- */
  const keyNorm = (v, mode) => { let s = String(v).trim(); if (mode >= 1) s = s.toUpperCase().replace(/\s+/g, ''); if (mode >= 2) s = s.replace(/[-_./]/g, '').replace(/^0+(?=\d)/, ''); return s; };
  const LINKS = [ // child sheet.field → parent sheet.field(s); what it means when codes do not join
    { from: ['Demand History', 'SKU'], to: [['Products', 'SKU']], fallback: [['Inventory', 'Item_ID']], what: 'sales', impact: 'sales for these codes cannot be linked to a product, so they are left out of forecasts, ABC and excess.' },
    { from: ['Inventory', 'Item_ID'], to: [['Products', 'SKU'], ['Materials', 'Material_ID']], what: 'stock', impact: 'stock for these codes has no product or material record (no name, cost or supplier), so its value and cover may be incomplete.' },
    { from: ['BOM', 'SKU'], to: [['Products', 'SKU']], what: 'bill-of-materials products', impact: 'these bill-of-materials lines belong to no known product, so their material usage is not counted.' },
    { from: ['BOM', 'Material_ID'], to: [['Materials', 'Material_ID']], what: 'bill-of-materials components', impact: 'these components are not in the material list, so they cannot be planned or valued.' },
    { from: ['Materials', 'Default_Supplier_ID'], to: [['Suppliers', 'Supplier_ID']], what: 'material suppliers', impact: 'these materials point to suppliers not in the supplier list, so supplier names and terms are missing.' },
    { from: ['Purchase Orders', 'Supplier_ID'], to: [['Suppliers', 'Supplier_ID']], what: 'purchase-order suppliers', impact: 'orders for these suppliers cannot be shown against a supplier name.' },
    { from: ['Purchase Orders', 'Material_ID'], to: [['Materials', 'Material_ID'], ['Products', 'SKU']], what: 'purchase-order items', impact: 'these order lines are for codes SCIE does not know, so they are not counted as stock on order.' },
    { from: ['Production Orders', 'SKU'], to: [['Products', 'SKU']], what: 'production-order products', impact: 'these production orders are for unknown products and are left out of production analysis.' }];
  function prepared(wb, plan, opts) { try { return L.prepare(wb, plan.filter(q => !q.src || q.src === SKIP || wb.Sheets[q.src]), opts || {}).sheets; } catch (e) { return null; } }
  function relationships(wb, plan, opts) {
    const P = prepared(wb, plan, opts), out = []; if (!P) return out;
    const vals = (sheet, field) => ((P[sheet] || {}).rows || []).map(r => r[field]).filter(v => !isBlank(v));
    const sources = sheet => { const p = plan.find(q => q.sheet === sheet); return p && p.src && p.src !== SKIP ? [p.src, ...(p.extra || [])].join(', ') : null; };
    for (const k of LINKS) {
      const child = vals(...k.from); if (!child.length) continue;
      const supplied = sh => { const q = plan.find(x => x.sheet === sh); return !!(q && q.src && q.src !== SKIP); }; // a list SCIE made up from other sheets is not evidence
      let parents = k.to.filter(([s, f]) => supplied(s) && vals(s, f).length); if (!parents.length && k.fallback) parents = k.fallback.filter(([s, f]) => supplied(s) && vals(s, f).length); if (!parents.length) continue;
      const pv = parents.flatMap(([s, f]) => vals(s, f)), sets = [0, 1, 2].map(m => new Set(pv.map(v => keyNorm(v, m))));
      const uniq = [...new Set(child.map(v => String(v).trim()))];
      const exact = uniq.filter(v => sets[0].has(keyNorm(v, 0))), tidy = uniq.filter(v => !sets[0].has(keyNorm(v, 0)) && (sets[1].has(keyNorm(v, 1)) || sets[2].has(keyNorm(v, 2)))), none = uniq.filter(v => !sets[0].has(keyNorm(v, 0)) && !sets[1].has(keyNorm(v, 1)) && !sets[2].has(keyNorm(v, 2)));
      const rel = { link: `${k.from[0]} → ${parents.map(p => p[0]).join(' or ')}`, from: k.from, to: parents, files: { from: sources(k.from[0]), to: parents.map(p => sources(p[0])).filter(Boolean).join(', ') },
        codes: uniq.length, matched: exact.length, tidyOnly: tidy.length, unmatched: none.length, examples: { tidy: tidy.slice(0, 5), unmatched: none.slice(0, 5) }, status: 'ok', message: '' };
      if (!none.length && !tidy.length) rel.message = `All ${uniq.length} ${k.what} codes match.`;
      else { rel.status = none.length > 0.2 * uniq.length ? 'problem' : 'check';
        rel.message = `${exact.length} of ${uniq.length} ${k.what} codes match.` +
          (tidy.length ? ` ${tidy.length} match only if spaces, capitals, dashes or leading zeros are ignored (for example "${tidy[0]}"); tick "Treat codes that differ only in capitals as the same" or correct the files.` : '') +
          (none.length ? ` ${none.length} have no match (for example ${none.slice(0, 3).map(x => `"${x}"`).join(', ')}): ${k.impact}` : ''); }
      out.push(rel);
    }
    // duplicate codes in master lists: one code, two records
    for (const [sheet, field, what] of [['Products', 'SKU', 'product'], ['Materials', 'Material_ID', 'material'], ['Suppliers', 'Supplier_ID', 'supplier']]) {
      const v = vals(sheet, field).map(x => String(x).trim()), c = new Map(); v.forEach(x => c.set(x, (c.get(x) || 0) + 1));
      const d = [...c.entries()].filter(([, n]) => n > 1); if (d.length) out.push({ link: `${sheet}: duplicate codes`, status: 'problem', codes: v.length, unmatched: d.length,
        message: `${d.length} ${what} code${d.length === 1 ? ' appears' : 's appear'} more than once (for example "${d[0][0]}"). Each ${what} should have one row; tell us which row is right, or remove the repeats.`, examples: { unmatched: d.slice(0, 5).map(x => x[0]) } });
    }
    // codes used as both product and material: allowed (bought for resale) but worth saying
    const both = new Set(vals('Products', 'SKU').map(String)); const shared = [...new Set(vals('Materials', 'Material_ID').map(String))].filter(x => both.has(x));
    if (shared.length) out.push({ link: 'Products and Materials share codes', status: 'check', codes: shared.length, message: `${shared.length} code${shared.length === 1 ? ' is' : 's are'} listed as both a product and a material (for example "${shared[0]}"). Stock for such a code is read once; check it is not counted in both lists.` });
    return out;
  }

  /* ---------- 4. validation after matching ---------- */
  function checks(wb, plan, opts) {
    const P = prepared(wb, plan, opts), out = []; if (!P) return out;
    const RS = s => (P[s] || {}).rows || [], add = (sev, area, text) => out.push({ severity: sev, area, text });
    const fin = v => typeof v === 'number' && isFinite(v);
    const prods = RS('Products'), mats = RS('Materials'), inv = RS('Inventory'), dem = RS('Demand History'), bom = RS('BOM'), po = RS('Purchase Orders'), sup = RS('Suppliers');
    const costOf = new Map(); prods.forEach(p => { if (fin(p.Standard_Cost_GBP) && p.Standard_Cost_GBP > 0) costOf.set(String(p.SKU), 1); }); mats.forEach(m => { if (fin(m.Standard_Cost_GBP) && m.Standard_Cost_GBP > 0) costOf.set(String(m.Material_ID), 1); });
    const stocked = inv.filter(r => fin(r.On_Hand_Qty) && r.On_Hand_Qty > 0), noCost = stocked.filter(r => !(fin(r.Unit_Cost_GBP) && r.Unit_Cost_GBP > 0) && !costOf.has(String(r.Item_ID)));
    if (noCost.length) add(noCost.length > 0.05 * stocked.length ? 'fix' : 'check', 'Costs', `${noCost.length} of ${stocked.length} items in stock have no cost (for example "${noCost[0].Item_ID}"). Money figures will be shown as "at least" amounts or withheld until costs are supplied.`);
    const negInv = inv.filter(r => fin(r.On_Hand_Qty) && r.On_Hand_Qty < 0); if (negInv.length) add('fix', 'Stock', `${negInv.length} item${negInv.length === 1 ? ' has' : 's have'} negative stock (for example "${negInv[0].Item_ID}": ${negInv[0].On_Hand_Qty}). Negative stock is treated as none and reported.`);
    const alloc = inv.filter(r => fin(r.On_Hand_Qty) && fin(r.Allocated_Qty) && r.Allocated_Qty > Math.max(0, r.On_Hand_Qty) && r.Allocated_Qty > 0); if (alloc.length) add('check', 'Stock', `${alloc.length} item${alloc.length === 1 ? ' has' : 's have'} more allocated than in stock (for example "${alloc[0].Item_ID}"). Check that "allocated" is not already taken off the stock figure.`);
    const negSales = dem.filter(r => fin(r.Units_Sold) && r.Units_Sold < 0); if (negSales.length) add('check', 'Sales', `${negSales.length} sales figure${negSales.length === 1 ? ' is' : 's are'} negative (returns or credits). They are kept, and lower the demand for that month.`);
    const badDates = (rows, fields, area) => { let n = 0, ex = null; rows.forEach(r => fields.forEach(f => { const v = r[f]; if (!isBlank(v) && !(v instanceof Date && !isNaN(v))) { n++; ex = ex || v; } })); if (n) add('fix', area, `${n} date${n === 1 ? ' could' : 's could'} not be read (for example "${short(ex)}"). Use real dates, or choose how text dates are written.`); };
    badDates(dem, ['Month_Start'], 'Sales'); badDates(po, ['Order_Date', 'Promised_Date', 'Received_Date'], 'Purchase orders'); badDates(inv, ['Snapshot_Date'], 'Stock');
    const future = dem.filter(r => r.Month_Start instanceof Date && r.Month_Start.getTime() > Date.now() + 31 * 864e5); if (future.length) add('check', 'Sales', `${future.length} sales row${future.length === 1 ? ' is' : 's are'} dated in the future. Check the date column and its format.`);
    const months = new Set(dem.filter(r => r.Month_Start instanceof Date).map(r => r.Month_Start.getFullYear() * 12 + r.Month_Start.getMonth()));
    if (dem.length && months.size < 6) add('fix', 'Sales', `Sales cover ${months.size} month${months.size === 1 ? '' : 's'}. Forecasts need at least 6 months and are much better with 12 or more.`);
    else if (dem.length && months.size < 12) add('check', 'Sales', `Sales cover ${months.size} months. Results are given with lower confidence until there are 12 months.`);
    const madeProducts = prods.filter(p => !/^(b|bought|bought[ -]?in|buy|purchased|purchase|resale|resold|traded)$/i.test(String(p.Made_or_Bought || '').trim()));
    if (bom.length) { const withBom = new Set(bom.map(b => String(b.SKU))), sold = new Set(dem.map(r => String(r.SKU))); const gap = madeProducts.filter(p => sold.has(String(p.SKU)) && !withBom.has(String(p.SKU)));
      if (gap.length) add(gap.length > 0.05 * Math.max(1, madeProducts.length) ? 'fix' : 'check', 'Bill of materials', `${gap.length} product${gap.length === 1 ? '' : 's'} with sales ha${gap.length === 1 ? 's' : 've'} no bill of materials (for example "${gap[0].SKU}"). If ${gap.length === 1 ? 'it is' : 'they are'} bought in ready-made, mark ${gap.length === 1 ? 'it' : 'them'} "Bought" in the Made or bought in column; otherwise material figures are qualified or withheld.`);
      const zeroQ = bom.filter(b => !(fin(b.Qty_Per_Finished_Unit) && b.Qty_Per_Finished_Unit > 0)); if (zeroQ.length) add('fix', 'Bill of materials', `${zeroQ.length} bill-of-materials line${zeroQ.length === 1 ? ' has' : 's have'} no usable quantity.`);
      const huge = bom.filter(b => fin(b.Qty_Per_Finished_Unit) && (b.Qty_Per_Finished_Unit >= 500 || (b.Qty_Per_Finished_Unit > 0 && b.Qty_Per_Finished_Unit < 0.0005)));
      if (huge.length) add('check', 'Units of measure', `${huge.length} bill-of-materials quantit${huge.length === 1 ? 'y is' : 'ies are'} very large or very small (for example ${huge[0].Qty_Per_Finished_Unit} of "${huge[0].Material_ID}" per "${huge[0].SKU}"). Check grams and kilograms, or each and box, are not mixed.`); }
    if (mats.length) { const noSup = mats.filter(m => isBlank(m.Default_Supplier_ID)); if (noSup.length) add('check', 'Suppliers', `${noSup.length} of ${mats.length} materials have no supplier.`);
      const noLt = mats.filter(m => !(fin(m.Lead_Time_Days) && m.Lead_Time_Days > 0)); if (noLt.length) add(noLt.length > 0.5 * mats.length ? 'fix' : 'check', 'Lead times', `${noLt.length} of ${mats.length} materials have no lead time. Ordering advice for them uses purchase-order history where it exists, otherwise it is limited.`); }
    if (po.length) { const inc = po.filter(r => isBlank(r.Order_Date) || !(fin(r.Ordered_Qty) && r.Ordered_Qty > 0)); if (inc.length) add('check', 'Purchase orders', `${inc.length} purchase-order line${inc.length === 1 ? ' is' : 's are'} missing an order date or quantity, so ${inc.length === 1 ? 'it is' : 'they are'} left out of lead times and supplier scores.`);
      const noProm = po.filter(r => isBlank(r.Promised_Date)); if (noProm.length > 0.5 * po.length) add('check', 'Purchase orders', `${noProm.length} of ${po.length} order lines have no promised date, so on-time delivery cannot be measured for them.`); }
    const uom = new Map(); [...prods.map(p => [p.SKU, p.Unit_of_Measure]), ...mats.map(m => [m.Material_ID, m.Unit_of_Measure])].forEach(([k, u]) => { if (isBlank(k) || isBlank(u)) return; const s = uom.get(String(k)) || new Set(); s.add(String(u).trim().toLowerCase()); uom.set(String(k), s); });
    const mixedU = [...uom.entries()].filter(([, s]) => s.size > 1); if (mixedU.length) add('check', 'Units of measure', `${mixedU.length} code${mixedU.length === 1 ? ' has' : 's have'} different units of measure in different lists (for example "${mixedU[0][0]}": ${[...mixedU[0][1]].join(' and ')}).`);
    if (!opts || !opts.sumLocations) { const c = new Map(); inv.forEach(r => { if (!isBlank(r.Item_ID)) { const k = String(r.Item_ID); const s = c.get(k) || []; s.push(r.On_Hand_Qty); c.set(k, s); } });
      const conflict = [...c.entries()].filter(([, q]) => q.length > 1 && new Set(q.map(String)).size > 1); if (conflict.length) add('fix', 'Stock', `${conflict.length} item${conflict.length === 1 ? ' has' : 's have'} different stock figures on different rows (for example "${conflict[0][0]}"). If these are locations, tick "add them up"; if they are two exports of the same stock, keep one.`); }
    /* resellers (13 Dec 2026): purchase orders for products feed the separate reseller reordering analysis (js/resale/); the engine
       never reads them. A note only when the lines cannot support it. */
    if (po.length && opts && opts.productOnly) { const open = po.filter(r => !(r.Received_Date instanceof Date) && !/^(received|closed|complete|completed|cancel.*|rejected|void)$/i.test(String(r.PO_Status || '').trim()));
      if (!po.some(r => r.Promised_Date instanceof Date)) add('check', 'Purchase orders', 'The purchase orders have no due dates, so open orders cannot be placed on a delivery date and supplier delivery cannot be measured. Add the due (promised) date if your system has it.');
      else if (open.some(r => !(r.Promised_Date instanceof Date))) add('check', 'Purchase orders', `${open.filter(r => !(r.Promised_Date instanceof Date)).length} open order lines have no due date: those products are not assessed for reordering until they have one.`); }
    if (sup.length) { const noName = sup.filter(s => isBlank(s.Supplier_Name)); if (noName.length) add('check', 'Suppliers', `${noName.length} supplier${noName.length === 1 ? ' has' : 's have'} no name.`); }
    return out;
  }

  /* ---------- 5. readiness per analysis (also the source for the data requirements guide) ---------- */
  const READY = 'ready', LIMITED = 'limited', MORE = 'more-info', NONE = 'not-supported';
  const STATUS_LABEL = { ready: 'Ready', limited: 'Ready with limitations', 'more-info': 'More information required', 'not-supported': 'Not supported by the supplied data' };
  const ANALYSES = [
    { id: 'stock-health', name: 'Inventory and stock health', minimum: 'Stock on hand by product (code and quantity).', recommended: 'Sales history (12 months), unit costs.', optional: 'Stock date, locations.',
      gives: 'Stock position, days of cover, stock age bands and health classes.', limited: 'Without sales, cover and age cannot be judged: stock is listed but not classed.', obtain: 'A stock or "stock on hand" report from your stock or accounting system.' },
    { id: 'excess', name: 'Excess and slow-moving stock', minimum: 'Stock on hand and sales history.', recommended: 'Unit costs for every stocked item.', optional: 'Product families, active flags.',
      gives: 'Stock beyond what demand needs, slow movers and stock with no recorded demand, with the money tied up.', limited: 'Without costs, quantities only, or "at least" money figures.', obtain: 'Stock report with cost price, plus a sales report by product and month.' },
    { id: 'forecast', name: 'Demand forecasting', minimum: '6 months of sales by product.', recommended: '12 months or more.', optional: 'Your own forecast, number of orders.',
      gives: 'Monthly demand forecasts per product, with accuracy where history allows.', limited: 'With 6 to 11 months, forecasts carry lower confidence and seasonality is not judged.', obtain: 'Sales report by product and month (or every sales line, which SCIE adds up).' },
    { id: 'shortage', name: 'Shortage risk', minimum: 'Stock on hand and sales history.', recommended: 'Quantities on order, lead times.', optional: 'Allocated quantities.',
      gives: 'Products likely to run out before more stock arrives.', limited: 'Without lead times or on-order quantities, risk dates are approximate.', obtain: 'Stock report including on-order and allocated columns.' },
    { id: 'replenishment', name: 'Replenishment and ordering', minimum: 'Stock, sales history and lead times.', recommended: 'Reorder points or safety stock, minimum order quantities.', optional: 'Pack sizes.',
      gives: 'What to order and when, ordering at safety stock; SCIE suggests, your business decides (no orders are placed).', limited: 'Without lead times, ordering advice is limited; without reorder points, SCIE compares against its own calculation only.', obtain: 'Product or supplier lists with lead times; reorder levels from your stock system.' },
    { id: 'supplier', name: 'Supplier performance', minimum: 'Purchase-order lines with promised and received dates.', recommended: '12 months of orders, supplier names.', optional: 'Payment terms, countries.',
      gives: 'On-time delivery and quantity accuracy by supplier.', limited: 'Without received or promised dates, delivery performance cannot be measured.', obtain: 'Purchase-order report including received (goods-in) dates.' },
    { id: 'leadtime', name: 'Lead-time analysis', minimum: 'Purchase-order lines with order and received dates, or stated lead times.', recommended: 'Both: stated lead times and order history.', optional: '',
      gives: 'Actual lead times compared with stated ones.', limited: 'With stated lead times only, SCIE cannot check them against reality.', obtain: 'Purchase-order history; supplier or item lead times from your system.' },
    { id: 'bom', name: 'Bills of materials', minimum: 'Bill of materials (product, component, quantity) and a material list.', recommended: 'Made or bought in for every product.', optional: 'Scrap allowances.',
      gives: 'Material usage per product and coverage checks.', limited: 'Where 5% or more of sales lack a bill of materials, material quantities and values are withheld.', obtain: 'Bill-of-materials or recipe report from your production or stock system.', makers: true },
    { id: 'mrp', name: 'Production and material requirements', minimum: 'Bill of materials, material list, material stock and sales history.', recommended: 'Production orders, material lead times and suppliers.', optional: 'Planned and actual production dates.',
      gives: 'Material requirements, what to buy for production, and production feasibility.', limited: 'Without production orders, schedule attainment is not assessed.', obtain: 'Works-order or production-order report, plus the bill of materials.', makers: true },
    { id: 'financial', name: 'Financial exposure', minimum: 'Unit costs for stocked items.', recommended: 'Costs for every item, selling prices.', optional: '',
      gives: 'Money tied up in excess and slow-moving stock, and value at risk.', limited: 'Missing costs give "at least" figures; with most costs missing, money figures are withheld.', obtain: 'Cost prices from your stock or accounting system (standard or average cost).' },
    { id: 'abc', name: 'ABC classification', minimum: 'Sales history.', recommended: 'Selling prices or costs (to rank by value).', optional: '',
      gives: 'Products ranked by contribution, so attention goes to what matters most.', limited: 'Without prices or costs, ranking is by units only.', obtain: 'Sales report and price list.' },
    { id: 'scenarios', name: 'Scenarios and recommendations', minimum: 'Everything needed for forecasting and replenishment.', recommended: 'Costs and lead times.', optional: '',
      gives: 'Prioritised findings (Act now, Act this week, Monitor) and policy comparisons.', limited: 'Limited wherever forecasting or ordering advice is limited.', obtain: '' }];
  function facts(P, opts) {
    const RS = s => (P[s] || {}).rows || [], fin = v => typeof v === 'number' && isFinite(v);
    const inv = RS('Inventory'), dem = RS('Demand History'), prods = RS('Products'), mats = RS('Materials'), bom = RS('BOM'), po = RS('Purchase Orders'), prod = RS('Production Orders'), sup = RS('Suppliers');
    const months = new Set(dem.filter(r => r.Month_Start instanceof Date).map(r => r.Month_Start.getFullYear() * 12 + r.Month_Start.getMonth())).size;
    const costed = new Set(); prods.forEach(p => fin(p.Standard_Cost_GBP) && p.Standard_Cost_GBP > 0 && costed.add(String(p.SKU))); mats.forEach(m => fin(m.Standard_Cost_GBP) && m.Standard_Cost_GBP > 0 && costed.add(String(m.Material_ID))); inv.forEach(r => fin(r.Unit_Cost_GBP) && r.Unit_Cost_GBP > 0 && costed.add(String(r.Item_ID)));
    const stocked = inv.filter(r => fin(r.On_Hand_Qty) && r.On_Hand_Qty > 0);
    const bought = p => /^(b|bought|bought[ -]?in|buy|purchased|purchase|resale|resold|traded)$/i.test(String(p.Made_or_Bought || '').trim());
    const sold = new Set(dem.map(r => String(r.SKU))), withBom = new Set(bom.map(b => String(b.SKU))), made = prods.filter(p => !bought(p) && sold.has(String(p.SKU)));
    const ltStated = mats.filter(m => fin(m.Lead_Time_Days) && m.Lead_Time_Days > 0).length + sup.filter(s => fin(s.Standard_Lead_Time_Days) && s.Standard_Lead_Time_Days > 0).length;
    return { stock: inv.length, stocked: stocked.length, months, salesRows: dem.length, products: prods.length, materials: mats.length, bomLines: bom.length,
      costShare: stocked.length ? stocked.filter(r => costed.has(String(r.Item_ID))).length / stocked.length : 0,
      bomGap: made.length ? made.filter(p => !withBom.has(String(p.SKU))).length / made.length : 0, productOnly: !!(opts && opts.productOnly),
      poLines: po.length, poReceived: po.filter(r => r.Received_Date instanceof Date).length, poPromised: po.filter(r => r.Promised_Date instanceof Date && r.Received_Date instanceof Date).length,
      ltStated, onOrder: inv.some(r => fin(r.On_Order_Qty)), rop: inv.filter(r => fin(r.Reorder_Point_Qty) || fin(r.Safety_Stock_Qty)).length, prices: prods.filter(p => fin(p.Selling_Price_GBP) && p.Selling_Price_GBP > 0).length,
      production: prod.length, suppliers: sup.length };
  }
  function rate(id, f) {
    const r = (status, says, improve) => ({ status, says, improve: improve || [] });
    const sales = f.months >= 12 ? 'ok' : f.months >= 6 ? 'short' : 'none';
    switch (id) {
      case 'stock-health': return !f.stock ? r(MORE, 'No stock figures were supplied.', ['a stock-on-hand report']) : sales === 'none' ? r(LIMITED, 'Stock is listed, but without enough sales history cover and age cannot be judged.', ['12 months of sales']) : sales === 'short' ? r(LIMITED, `Based on ${f.months} months of sales: classes carry lower confidence.`, ['12 months of sales']) : r(READY, 'Stock and 12 months or more of sales are supplied.');
      case 'excess': return !f.stock || sales === 'none' ? r(MORE, 'Needs stock and at least 6 months of sales.', ['stock report', 'sales by month']) : f.costShare < 0.5 ? r(LIMITED, 'Most stocked items have no cost: excess is shown in quantities; money figures are withheld.', ['unit costs']) : f.costShare < 0.95 || sales === 'short' ? r(LIMITED, f.costShare < 0.95 ? `Costs cover ${Math.round(f.costShare * 100)}% of stocked items: money figures are "at least" amounts.` : `Based on ${f.months} months of sales.`, ['costs for every stocked item', '12 months of sales'].slice(f.costShare < 0.95 ? 0 : 1)) : r(READY, 'Stock, sales and costs are supplied.');
      case 'forecast': return sales === 'none' ? r(MORE, f.months ? `Only ${f.months} month${f.months === 1 ? '' : 's'} of sales: at least 6 are needed.` : 'No sales history was supplied.', ['sales by product and month, 12 months or more']) : sales === 'short' ? r(LIMITED, `${f.months} months of sales: forecasts carry lower confidence and seasonality is not judged.`, ['12 months of sales']) : r(READY, `${f.months} months of sales.`);
      case 'shortage': return !f.stock || sales === 'none' ? r(MORE, 'Needs stock and sales history.', ['stock report', 'sales by month']) : !f.ltStated && !f.poReceived ? r(LIMITED, 'No lead times: shortage dates are approximate.', ['lead times or purchase-order history']) : !f.onOrder ? r(LIMITED, 'Quantities on order are not supplied: incoming stock is not counted.', ['quantity on order']) : r(READY, 'Stock, sales, lead times and on-order quantities are supplied.');
      case 'replenishment': return !f.stock || sales === 'none' ? r(MORE, 'Needs stock and sales history.', ['stock report', 'sales by month']) : !f.ltStated && !f.poReceived ? r(LIMITED, 'No lead times: ordering advice is limited.', ['lead times (days) by item or supplier']) : !f.rop ? r(LIMITED, 'No reorder points or safety stock: SCIE uses its own calculation and cannot compare with yours.', ['your reorder points or safety stock']) : r(READY, 'Stock, sales, lead times and your reorder settings are supplied.');
      case 'supplier': return f.productOnly ? (!f.poLines ? r(MORE, 'No purchase orders were supplied, so supplier delivery cannot be measured.', ['purchase-order lines with due and received dates']) : !f.poPromised ? r(LIMITED, 'Purchase orders lack due or received dates, so delivery performance cannot be measured.', ['due and received dates']) : f.poPromised < 20 ? r(LIMITED, `Only ${f.poPromised} received order lines with due dates: treat supplier figures as indicative.`, ['12 months of purchase orders']) : r(READY, `Supplier delivery is measured from ${f.poPromised} received order lines for the products you buy in.`)) : !f.poLines ? r(MORE, 'No purchase orders were supplied.', ['purchase-order lines with promised and received dates']) : !f.poPromised ? r(LIMITED, 'Purchase orders lack promised or received dates, so delivery performance cannot be measured.', ['promised and received dates']) : f.poPromised < 20 ? r(LIMITED, `Only ${f.poPromised} received order lines with promised dates: treat scores as indicative.`, ['more order history']) : r(READY, `${f.poPromised} received order lines with promised dates.`);
      case 'leadtime': return f.productOnly ? (f.poReceived ? r(READY, `Lead times are measured from ${f.poReceived} received order lines for the products you buy in.`) : f.ltStated ? r(LIMITED, 'Stated lead times are used; without purchase-order history they cannot be checked against actual deliveries.', ['purchase orders with order and received dates']) : r(MORE, 'No lead times were supplied.', ['lead times (days) by supplier, or purchase orders with order and received dates'])) : !f.poReceived && !f.ltStated ? r(MORE, 'No lead times or purchase-order history.', ['lead times', 'purchase-order history']) : !f.poReceived ? r(LIMITED, 'Stated lead times only: they cannot be checked against actual deliveries.', ['purchase-order history with received dates']) : r(READY, `${f.poReceived} received order lines.`);
      case 'bom': return f.productOnly ? r(NONE, 'You buy and sell finished products only, so bills of materials do not apply.') : !f.bomLines ? r(MORE, 'No bill of materials was supplied.', ['bill of materials', 'or mark bought-in products "Bought"']) : f.bomGap >= 0.05 ? r(LIMITED, `${Math.round(f.bomGap * 100)}% of sold, made products have no bill of materials: material quantities and values are withheld.`, ['missing bills of materials', 'or mark bought-in products "Bought"']) : f.bomGap > 0 ? r(LIMITED, 'A few sold products have no bill of materials: confidence in material figures is reduced.', ['the missing bills of materials']) : r(READY, 'Every sold, made product has a bill of materials.');
      case 'mrp': return f.productOnly ? r(NONE, 'You buy and sell finished products only, so production and material requirements do not apply.') : !f.bomLines || !f.materials ? r(MORE, 'Needs a bill of materials and a material list.', ['bill of materials', 'material list']) : sales === 'none' ? r(MORE, 'Needs sales history to plan materials.', ['sales by month']) : f.bomGap >= 0.05 ? r(LIMITED, 'Material quantities are withheld until bills of materials are complete.', ['missing bills of materials']) : !f.production ? r(LIMITED, 'No production orders: material requirements are given, schedule attainment is not assessed.', ['production or works orders']) : r(READY, 'Bill of materials, materials, stock, sales and production orders are supplied.');
      case 'financial': return !f.stocked ? r(MORE, 'No stock figures were supplied.', ['stock report']) : f.costShare < 0.5 ? r(MORE, `Only ${Math.round(f.costShare * 100)}% of stocked items have a cost: money figures are withheld.`, ['unit costs']) : f.costShare < 0.95 ? r(LIMITED, `Costs cover ${Math.round(f.costShare * 100)}% of stocked items: figures are "at least" amounts.`, ['the missing costs']) : r(READY, 'Costs cover the stocked items.');
      case 'abc': return sales === 'none' ? r(MORE, 'Needs sales history.', ['sales by month']) : !f.prices && f.costShare < 0.5 ? r(LIMITED, 'No prices or costs: products are ranked by units sold only.', ['selling prices or costs']) : r(READY, 'Sales and values are supplied.');
      default: return null;
    }
  }
  function readiness(wb, plan, opts) {
    const P = prepared(wb, plan, opts); if (!P) return { items: [], overall: MORE, label: STATUS_LABEL[MORE], summary: 'The matching is not complete enough to judge readiness.' };
    const f = facts(P, opts), items = [];
    for (const a of ANALYSES) {
      let x = a.id === 'scenarios' ? null : rate(a.id, f);
      if (a.id === 'scenarios') { const dep = items.filter(i => i.id === 'forecast' || i.id === 'replenishment'); const worst = dep.find(i => i.status === MORE) ? MORE : dep.find(i => i.status === LIMITED) ? LIMITED : READY;
        x = { status: worst, says: worst === READY ? 'Forecasting and ordering advice are both available.' : 'Limited where forecasting or ordering advice is limited.', improve: [] }; }
      items.push(Object.assign({ id: a.id, name: a.name, label: STATUS_LABEL[x.status] }, x));
    }
    const applicable = items.filter(i => i.status !== NONE), core = items.filter(i => ['stock-health', 'excess', 'forecast'].includes(i.id));
    const overall = core.some(i => i.status === MORE) ? MORE : applicable.some(i => i.status !== READY) ? LIMITED : READY;
    const n = s => applicable.filter(i => i.status === s).length;
    return { items, facts: f, overall, label: STATUS_LABEL[overall],
      summary: `${n(READY)} of ${applicable.length} analyses ready, ${n(LIMITED)} with limitations, ${n(MORE)} need more information${items.length - applicable.length ? `, ${items.length - applicable.length} do not apply to your business` : ''}.` };
  }

  /* ---------- 5b. one column per location (Shopify "Available" export) ----------
     Shopify's "Available" inventory export puts each location in its own column, holding available quantities (stock not
     committed to orders). It is recognised by Handle and Title plus numeric columns that are not Shopify's own. Converting it
     gives one row per item and location (Location, Available), which SCIE adds up per item when "add up locations" is ticked.
     Available is stock after committed orders, so nothing is matched to "allocated" (no double counting); the stock figure is
     available stock, and the customer is told so. Shopify's "All states" export is better: it has On hand and Committed. */
  /* real exports (13 Dec 2026): Shopify's older inventory export has a Location column and plain quantity headings (Incoming,
     Unavailable, Committed, Available, On hand); none of those is a location. A sheet with a Location column is already one row
     per location, so it is never converted. */
  const SHOPIFY_COLS = /^(handle|title|option\d+ (name|value)|sku|hs code|coo|location|bin name|(incoming|unavailable|committed|available|on hand)( \((not editable|current|new)\))?|variant .*)$/i;
  function wideLocations(wb, sheet) {
    const ws = wb.Sheets[sheet]; if (!ws) return null; const hs = L.headersOf(ws).filter(h => !isBlank(h)).map(String);
    if (!hs.some(h => /^handle$/i.test(h)) || !hs.some(h => /^title$/i.test(h)) || hs.some(h => /^location$/i.test(h.trim()))) return null;
    const rows = rowsOf(ws), locs = hs.filter(h => !SHOPIFY_COLS.test(h) && rows.filter(r => !isBlank(r[h])).every(r => numLike(r[h]) || /^not stocked$/i.test(String(r[h]).trim())));
    return locs.length ? { sheet, locations: locs, ids: hs.filter(h => !locs.includes(h)) } : null;
  }
  /* Shopify products without a SKU (common in small shops): each variant can be identified by its handle and option values,
     for example "school-shoe / 37". Offered to the person, never applied silently; the stored file is not changed. */
  function variantKeys(wb, sheet) {
    const ws = wb.Sheets[sheet]; if (!ws) return null; const hs = L.headersOf(ws).map(String);
    if (!hs.some(h => /^handle$/i.test(h)) || !hs.some(h => /^sku$/i.test(h))) return null;
    const rows = rowsOf(ws), sku = hs.find(h => /^sku$/i.test(h)), blank = rows.filter(r => isBlank(r[sku])).length;
    return blank ? { sheet, blank, rows: rows.length, column: 'Variant (handle and options)' } : null;
  }
  function addVariantKeys(wb, v) { // in place: adds the key column; rows with a SKU use the SKU, so codes still match other files
    const ws = wb.Sheets[v.sheet], hs = L.headersOf(ws).map(String), rows = rowsOf(ws), h = n => hs.find(x => new RegExp('^' + n + '$', 'i').test(x));
    const sku = h('sku'), opts = [1, 2, 3].map(i => h(`option${i} value`)).filter(Boolean);
    rows.forEach(r => { r[v.column] = !isBlank(r[sku]) ? String(r[sku]).trim() : [r[h('handle')], ...opts.map(o => r[o]).filter(x => !isBlank(x) && !/^default title$/i.test(String(x)))].filter(x => !isBlank(x)).join(' / '); });
    wb.Sheets[v.sheet] = G.XLSX.utils.json_to_sheet(rows, { header: [...hs.filter(x => x !== v.column), v.column] }); return rows.length;
  }
  /* Odoo writes a product as "[internal reference] name" in one column in many exports (a stock count, stock by location,
     sales and purchase lines). Without the code the rows cannot be joined to the product list. Found when at least 80% of a
     column's filled cells have that form; offered to the person, never applied silently; the stored file is not changed.
     The code goes into a column headed "Internal Reference" (Odoo's own heading for it) and the rest into "Name" (as in Odoo's product export).
     A row without brackets (an Odoo product with no internal reference) gets no code, and SCIE's checks then say so. */
  const ODOO_REF = /^\[([^\]\s][^\]]*)\]\s*(.*)$/;
  function displayCodes(wb, sheet) {
    const ws = wb.Sheets[sheet]; if (!ws) return null; const hs = L.headersOf(ws).map(String); if (hs.some(h => /^(internal reference|name)$/i.test(h.trim()))) return null;
    const rows = rowsOf(ws);
    for (const h of hs) { const vals = rows.map(r => r[h]).filter(v => !isBlank(v)).map(v => String(v).trim()); if (vals.length < 2) continue;
      const hit = vals.filter(v => ODOO_REF.test(v)).length; if (hit / vals.length >= 0.8) return { sheet, column: h, rows: vals.length, withCode: hit, code: 'Internal Reference', name: 'Name' }; }
    return null;
  }
  function addDisplayCodes(wb, d) { // in place: adds the code and name columns beside the original, which is kept
    const ws = wb.Sheets[d.sheet], hs = L.headersOf(ws).map(String), rows = rowsOf(ws);
    const kept = 'Display name (as exported)'; // the original column, renamed in this copy so it is not mistaken for the code
    rows.forEach(r => { const v = r[d.column], m = isBlank(v) ? null : String(v).trim().match(ODOO_REF); r[d.code] = m ? m[1].trim() : null; r[d.name] = m ? m[2].trim() : isBlank(v) ? null : String(v).trim(); r[kept] = v; delete r[d.column]; });
    wb.Sheets[d.sheet] = G.XLSX.utils.json_to_sheet(rows, { header: [d.code, d.name, ...hs.filter(x => x !== d.column && x !== d.code && x !== d.name), kept], cellDates: true }); return rows.length;
  }
  /* Stock movement ledgers used as sales history (owner brief 13 Dec 2026, "first live customers"). Business Central's item
     ledger entries and Sage 50's product transactions list every movement in one sheet: sales, purchases, adjustments,
     transfers, production. Read as they are, purchases and adjustments would count as sales, and Business Central's sales
     (negative quantities, as Microsoft documents) would reduce demand. Found from the movement-type column; offered to the
     person, never applied silently; the stored file is not changed. Keeping sales keeps only sale rows and, where sales are
     recorded as stock going out (negative), reverses the sign, so a customer return (a sale entry with a positive quantity)
     correctly reduces the month's sales. Types left out are listed so the person can see what was excluded. */
  const LEDGER = [
    { system: 'Business Central', head: /^(item ledger )?entry type$/i, sale: /^sale$/i, known: /^(sale|purchase|positive adjmt\.?|negative adjmt\.?|transfer|consumption|output|assembly consumption|assembly output)$/i },
    { system: 'Sage 50', head: /^(type|transaction type|trans\.? type)$/i, sale: /^go$/i, known: /^(ai|ao|gi|go|gr|mi|mo|di|do|wo)$/i },
    { system: 'a stock movement list', head: /(movement|transaction|entry) type|^type$/i, sale: /^(sale|sales|sales shipment|shipment|despatch|dispatch|sales invoice|invoice|goods out)$/i, known: /./ }];
  function movementLedger(wb, sheet) {
    const ws = wb.Sheets[sheet]; if (!ws) return null; const hs = L.headersOf(ws).map(String), rows = rowsOf(ws); if (rows.length < 2) return null;
    const qty = hs.find(h => /^(quantity|qty|invoiced quantity)$/i.test(h.trim())); if (!qty) return null;
    for (const k of LEDGER) for (const h of hs.filter(x => k.head.test(x.trim()))) {
      const vals = rows.map(r => r[h]).filter(v => !isBlank(v)).map(v => String(v).trim()); if (vals.length < 2) continue;
      if (vals.filter(v => k.known.test(v)).length / vals.length < 0.9 || !vals.some(v => k.sale.test(v))) continue;
      const types = [...new Set(vals)], sales = rows.filter(r => !isBlank(r[h]) && k.sale.test(String(r[h]).trim())), q = sales.map(r => Number(r[qty])).filter(Number.isFinite);
      if (types.length < 2 && !(q.length && q.filter(x => x < 0).length > q.length / 2)) return null; // only sales, mostly positive (a return may be negative): nothing to do
      return { sheet, system: k.system, column: h, qty, saleTypes: types.filter(v => k.sale.test(v)), otherTypes: types.filter(v => !k.sale.test(v)), rows: rows.length, saleRows: sales.length,
        negative: q.length > 0 && q.filter(x => x < 0).length > q.length / 2 };
    }
    return null;
  }
  function keepSales(wb, m) { // in place: only sale rows; negative sales made positive (returns then reduce the month's sales)
    const ws = wb.Sheets[m.sheet], hs = L.headersOf(ws).map(String), k = LEDGER.find(x => x.system === m.system);
    const rows = rowsOf(ws).filter(r => !isBlank(r[m.column]) && k.sale.test(String(r[m.column]).trim())).map(r => { const n = Number(r[m.qty]); if (m.negative && Number.isFinite(n)) r[m.qty] = -n; return r; });
    wb.Sheets[m.sheet] = G.XLSX.utils.json_to_sheet(rows, { header: hs, cellDates: true }); return rows.length;
  }
  /* Text dates (13 Dec 2026, genuine Shopify and Odoo exports): a CSV keeps dates as text, and SCIE never guesses their order.
     Where the text itself settles it, SCIE now says so: every date written year-first (2025-09-13, with or without a time and
     time zone) is year-first; day/month dates where some first number is over 12 and no second number is are day-first. Where
     it cannot tell (every number 12 or under), it still asks the person. Month-first (US) dates are recognised and refused. */
  function dateOrder(wb, plan) {
    const vals = [];
    for (const p of plan) { if (!p.src || p.src === SKIP || !wb.Sheets[p.src]) continue; const s = SPEC.find(q => q.sheet === p.sheet), rows = rowsOf(wb.Sheets[p.src]);
      p.cols.forEach((c, j) => { if (c.src && s.cols[j] && s.cols[j].type === 'date') rows.forEach(r => { const v = r[c.src]; if (typeof v === 'string' && v.trim()) vals.push(v.trim()); }); }); }
    if (!vals.length) return null;
    if (vals.every(v => /^\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2}(?:[T ].*)?$/.test(v))) return { order: 'ymd', sample: vals[0], values: vals.length };
    const m = vals.map(v => /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})(?:[T ].*)?$/.exec(v)); if (!m.every(Boolean)) return null;
    const first = m.some(x => +x[1] > 12), second = m.some(x => +x[2] > 12);
    if (first && !second) return { order: 'dmy', sample: vals[0], values: vals.length };
    if (second && !first) return { order: null, monthFirst: true, sample: vals[0], values: vals.length };
    return { order: null, ambiguous: true, sample: vals[0], values: vals.length };
  }
  /* Related-record exports (Odoo and similar): an order's lines exported as "Order Lines/Quantity", "Order Lines/Product"...
     with the order's own fields (date, reference, customer) only on its first line. Offered: fill the order fields down to each
     of its lines, and name the line fields without the prefix, so a sales history has a date and quantity on every line. */
  function relatedLines(wb, sheet) {
    const ws = wb.Sheets[sheet]; if (!ws) return null; const hs = L.headersOf(ws).map(String), pre = {};
    hs.forEach(h => { const i = h.indexOf('/'); if (i > 0 && i < h.length - 1) { const k = h.slice(0, i + 1); pre[k] = (pre[k] || 0) + 1; } });
    const prefix = Object.keys(pre).sort((a, b) => pre[b] - pre[a])[0]; if (!prefix || pre[prefix] < 2) return null;
    const parents = hs.filter(h => !h.startsWith(prefix)), rows = rowsOf(ws), cont = rows.filter(r => parents.every(h => isBlank(r[h])) && hs.some(h => h.startsWith(prefix) && !isBlank(r[h]))).length;
    return cont ? { sheet, prefix, parents, rows: rows.length, continuation: cont } : null;
  }
  function fillRelated(wb, m) {
    const ws = wb.Sheets[m.sheet], hs = L.headersOf(ws).map(String), taken = new Set(m.parents.map(h => h.toLowerCase()));
    const name = h => { let n = h.slice(m.prefix.length).replace(/^Product Template$/i, 'Product'); if (taken.has(n.toLowerCase())) n = n + ' (line)'; taken.add(n.toLowerCase()); return n; };
    const ren = Object.fromEntries(hs.filter(h => h.startsWith(m.prefix)).map(h => [h, name(h)])); let last = null;
    const rows = rowsOf(ws).map(r => { const cont = m.parents.every(h => isBlank(r[h])); if (!cont) last = r; const o = {};
      m.parents.forEach(h => { o[h] = cont && last ? last[h] : r[h]; }); Object.entries(ren).forEach(([a, b]) => { o[b] = r[a]; }); return o; });
    wb.Sheets[m.sheet] = G.XLSX.utils.json_to_sheet(rows, { header: [...m.parents, ...Object.values(ren)], cellDates: true }); return rows.length;
  }
  /* Goods received in a separate sheet (19 Dec 2026, the owner's 17 Dec upload: "PO Receipts" beside "Purchase Orders").
     SCIE reads one sheet per area, so received dates and quantities kept elsewhere were lost. Offered, never automatic: link the
     receipts to their purchase-order lines by order number (and product, where both sheets have it), and add two columns to the
     in-memory copy of the purchase-order sheet. Several receipts for one line (part deliveries): quantities are added up and the
     latest date is used, the date the line was complete. Lines with no receipt stay blank (still open). The stored file and every
     column already matched are unchanged; the new columns are only suggested, for the person to confirm. */
  const FROM = n => ` (from ${n})`, keyOf = v => isBlank(v) ? null : String(v).trim().toUpperCase();
  const specCol = (sheet, name) => (SPEC.find(q => q.sheet === sheet) || { cols: [] }).cols.find(c => c.name === name);
  const colFor = (sheet, name, hs) => { const g = L.suggestCol(specCol(sheet, name), hs, sheet) || {}; return g.pick || g.suggest || null; };
  const ymd = v => v instanceof Date && !isNaN(v) ? v.toISOString().slice(0, 10) : typeof v === 'string' && YMD.test(v.trim()) ? v.trim().slice(0, 10).replace(/[/.]/g, '-') : null;
  function receiptLinks(wb, sheet) {
    const wt = wb.Sheets[sheet]; if (!wt) return null; const ht = L.headersOf(wt).map(String);
    if (ht.some(h => h.endsWith(')') && h.includes(' (from '))) return null;
    const poT = colFor('Purchase Orders', 'PO_ID', ht), qtyT = colFor('Purchase Orders', 'Received_Qty', ht), dateT = colFor('Purchase Orders', 'Received_Date', ht);
    if (!poT || (!qtyT && !dateT)) return null;
    const rowsT = rowsOf(wt).filter(r => keyOf(r[poT]) !== null); if (!rowsT.length) return null;
    const keysT = new Set(rowsT.map(r => keyOf(r[poT])));
    let best = null;
    for (const n of wb.SheetNames) { if (n === sheet) continue; const hs = L.headersOf(wb.Sheets[n]).map(String);
      if (hs.some(h => h.includes(FROM(sheet)))) continue; // already linked
      const poS = colFor('Purchase Orders', 'PO_ID', hs); if (!poS || colFor('Purchase Orders', 'Received_Qty', hs) || colFor('Purchase Orders', 'Received_Date', hs)) continue;
      const rowsS = rowsOf(wb.Sheets[n]), keysS = new Set(rowsS.map(r => keyOf(r[poS])).filter(Boolean)); if (!keysS.size) continue;
      const hit = [...keysT].filter(k => keysS.has(k)).length; if (hit < Math.min(3, keysT.size) || hit / keysT.size < 0.8) continue;
      const skuS = colFor('Purchase Orders', 'Material_ID', hs), skuT = colFor('Purchase Orders', 'Material_ID', ht);
      const perPO = {}; rowsS.forEach(r => { const k = keyOf(r[poS]); if (k) perPO[k] = (perPO[k] || 0) + 1; }); const multi = Object.values(perPO).some(x => x > 1);
      let on = [[poS, poT]];
      if (skuS && skuT) { const pairS = new Set(rowsS.map(r => keyOf(r[poS]) + '\u0000' + keyOf(r[skuS]))), pm = rowsT.filter(r => pairS.has(keyOf(r[poT]) + '\u0000' + keyOf(r[skuT]))).length;
        if (pm / rowsT.length >= 0.8) on = [[poS, poT], [skuS, skuT]]; else if (multi) continue; }
      else if (multi) continue; // receipts by order only, but orders with several lines: which line was received cannot be told
      if (!best || hit > best.matched) best = { sheet, target: n, on, qty: qtyT, date: dateT, matched: hit, receipts: rowsT.length, orders: keysT.size };
    }
    return best;
  }
  function addReceipts(wb, m) {
    const key = r => m.on.map(([s]) => keyOf(r[s])).join('\u0000'), keyT = r => m.on.map(([, t]) => keyOf(r[t])).join('\u0000');
    const got = new Map(); let unmatched = 0, dateUnclear = 0;
    rowsOf(wb.Sheets[m.sheet]).forEach(r => { if (keyOf(r[m.on[0][1]]) === null) return; const k = keyT(r), e = got.get(k) || { q: 0, qOk: true, dates: [], n: 0 }; e.n++;
      if (m.qty) { const v = r[m.qty]; if (isBlank(v)) {} else if (numLike(v)) e.q += asNum(v); else e.qOk = false; }
      if (m.date && !isBlank(r[m.date])) e.dates.push(r[m.date]); got.set(k, e); });
    const rowsS = rowsOf(wb.Sheets[m.target]), hs = L.headersOf(wb.Sheets[m.target]).map(String), seen = new Set(); let lines = 0, parts = 0;
    const qn = m.qty ? m.qty + FROM(m.sheet) : null, dn = m.date ? m.date + FROM(m.sheet) : null;
    const out = rowsS.map(r => { const o = Object.assign({}, r), e = got.get(key(r)); if (qn) o[qn] = null; if (dn) o[dn] = null;
      if (e && !seen.has(key(r))) { seen.add(key(r)); lines++; if (e.n > 1) parts++;
        if (qn) o[qn] = e.qOk ? e.q : null;
        if (dn) { if (e.dates.length === 1) o[dn] = e.dates[0]; else { const ks = e.dates.map(ymd); if (ks.every(Boolean)) o[dn] = e.dates[ks.indexOf(ks.slice().sort().pop())]; else dateUnclear++; } } }
      return o; });
    got.forEach((e, k) => { if (!rowsS.some(r => key(r) === k)) unmatched += e.n; });
    wb.Sheets[m.target] = G.XLSX.utils.json_to_sheet(out, { header: [...hs, ...(qn ? [qn] : []), ...(dn ? [dn] : [])], cellDates: true });
    return { lines, parts, unmatched, dateUnclear, qty: qn, date: dn };
  }
  /* Invoice exports used as sales history (13 Dec 2026, a genuine Xero sales-invoice export): drafts, invoices awaiting
     approval, voided and deleted invoices are not sales, and credit notes are returns. Offered: keep issued invoices only and
     count credit-note quantities as negative (Xero exports them as positive). */
  const NOT_ISSUED = /^(draft|submitted|awaiting approval|voided|void|deleted|cancelled|canceled)$/i, ISSUED = /^(awaiting payment|paid|authorised|authorized|sent|open|overdue|partially paid)$/i, CREDIT = /credit\s*note|credit\s*memo|refund/i;
  function invoiceLines(wb, sheet) {
    const ws = wb.Sheets[sheet]; if (!ws) return null; const hs = L.headersOf(ws).map(String), rows = rowsOf(ws); if (rows.length < 2) return null;
    const st = hs.find(h => /^\*?(invoice )?status$/i.test(h.trim())), ty = hs.find(h => /^\*?(invoice )?type$/i.test(h.trim())), qty = hs.find(h => /^\*?(quantity|qty)$/i.test(h.trim())); if (!qty || (!st && !ty)) return null;
    const sv = st ? rows.map(r => r[st]).filter(v => !isBlank(v)).map(v => String(v).trim()) : [], tv = ty ? rows.map(r => r[ty]).filter(v => !isBlank(v)).map(v => String(v).trim()) : [];
    if (st && sv.some(v => !NOT_ISSUED.test(v) && !ISSUED.test(v))) return null; if (ty && !tv.every(v => /invoice|credit|memo|refund|receipt/i.test(v))) return null;
    const excluded = st ? rows.filter(r => !isBlank(r[st]) && NOT_ISSUED.test(String(r[st]).trim())).length : 0, credits = ty ? rows.filter(r => !isBlank(r[ty]) && CREDIT.test(String(r[ty]))).length : 0;
    return excluded || credits ? { sheet, status: st || null, type: ty || null, qty, rows: rows.length, excluded, credits, excludedStatuses: [...new Set(sv.filter(v => NOT_ISSUED.test(v)))] } : null;
  }
  function keepIssued(wb, m) {
    const ws = wb.Sheets[m.sheet], hs = L.headersOf(ws).map(String);
    const rows = rowsOf(ws).filter(r => !(m.status && !isBlank(r[m.status]) && NOT_ISSUED.test(String(r[m.status]).trim()))).map(r => { const n = Number(r[m.qty]);
      if (m.type && !isBlank(r[m.type]) && CREDIT.test(String(r[m.type])) && Number.isFinite(n)) r[m.qty] = -Math.abs(n); return r; });
    wb.Sheets[m.sheet] = G.XLSX.utils.json_to_sheet(rows, { header: hs, cellDates: true }); return rows.length;
  }
  /* Missing stock cost (owner brief 13 Dec 2026, "stock valuation and missing cost handling"). Many stock exports (Shopify,
     Xero, a stock count) carry no cost, while the product or material list does. The engine values stock from the stock
     sheet's Unit_Cost_GBP only, so without this every stock value is "not available". Applied to the SCIE-layout workbook the
     portal builds: where an item's stock cost is blank, the cost recorded for that code in the product or material list is
     used. Never zero, never an estimate: a code with no recorded cost stays blank. Returns what was filled, so the report can
     say so. The engine's own calculations are unchanged. */
  function fillStockCost(sw) {
    const X = G.XLSX, rows = n => sw.Sheets[n] ? X.utils.sheet_to_json(sw.Sheets[n], { defval: null }) : [];
    const cost = new Map(); rows('Products').forEach(r => { if (!isBlank(r.SKU) && typeof r.Standard_Cost_GBP === 'number' && r.Standard_Cost_GBP > 0) cost.set(String(r.SKU).trim(), r.Standard_Cost_GBP); });
    rows('Materials').forEach(r => { if (!isBlank(r.Material_ID) && typeof r.Standard_Cost_GBP === 'number' && r.Standard_Cost_GBP > 0 && !cost.has(String(r.Material_ID).trim())) cost.set(String(r.Material_ID).trim(), r.Standard_Cost_GBP); });
    const inv = rows('Inventory'); if (!inv.length || !cost.size) return { filled: 0, items: 0, stillMissing: inv.filter(r => !(typeof r.Unit_Cost_GBP === 'number')).length };
    const ws = sw.Sheets.Inventory, header = L.headersOf(ws).map(String); let filled = 0;
    inv.forEach(r => { if (!(typeof r.Unit_Cost_GBP === 'number' && isFinite(r.Unit_Cost_GBP)) && !isBlank(r.Item_ID) && cost.has(String(r.Item_ID).trim())) { r.Unit_Cost_GBP = cost.get(String(r.Item_ID).trim()); filled++; } });
    if (filled) sw.Sheets.Inventory = X.utils.json_to_sheet(inv, { header: header.includes('Unit_Cost_GBP') ? header : [...header, 'Unit_Cost_GBP'], cellDates: true });
    return { filled, items: inv.length, stillMissing: inv.filter(r => !(typeof r.Unit_Cost_GBP === 'number')).length };
  }
  function meltLocations(wb, w) { // in place: the sheet becomes one row per item and location
    const rows = rowsOf(wb.Sheets[w.sheet]), out = [];
    for (const r of rows) for (const loc of w.locations) { const v = r[loc]; if (isBlank(v) || /^not stocked$/i.test(String(v).trim())) continue;
      const x = {}; w.ids.forEach(h => { x[h] = r[h]; }); x.Location = loc; x['Available (all locations sheet)'] = asNum(v); out.push(x); }
    wb.Sheets[w.sheet] = G.XLSX.utils.json_to_sheet(out, { header: [...w.ids, 'Location', 'Available (all locations sheet)'] });
    return out.length;
  }

  /* ---------- 6. structure signature: recognise the same export next time ---------- */
  function signature(wb, sheet) { const hs = L.headersOf(wb.Sheets[sheet] || {}).filter(h => !isBlank(h)).map(String); return { sheet: String(sheet), headers: hs, key: norm(sheet) + '|' + hs.map(norm).sort().join(',') }; }
  /* Re-applies a remembered plan to a new workbook. Same sheet and headings: accepted as before. Changed headings: the matches
     whose columns still exist are kept but must be confirmed again, with the change explained; missing columns are cleared. */
  function reuse(wb, saved, fresh) {
    const out = JSON.parse(JSON.stringify(fresh)), changes = [];
    for (const sp of saved.plan || []) {
      const p = out.find(q => q.sheet === sp.sheet); if (!p || !sp.src) continue;
      if (sp.src === SKIP) { p.src = SKIP; continue; }
      const sig0 = (saved.signatures || {})[sp.src]; const match = wb.Sheets[sp.src] ? sp.src : wb.SheetNames.find(n => sig0 && signature(wb, n).key.split('|')[1] === sig0.key.split('|')[1]);
      if (!match) { changes.push(`${sp.sheet}: last time this came from "${sp.src}", which is not in these files.`); continue; }
      const now = signature(wb, match), same = sig0 && sig0.key.split('|')[1] === now.key.split('|')[1];
      const added = sig0 ? now.headers.filter(h => !sig0.headers.includes(h)) : [], removed = sig0 ? sig0.headers.filter(h => !now.headers.includes(h)) : [];
      p.src = match; p.srcHow = 'remembered';
      p.cols = sp.cols.map(c => { const keep = c.src && (c.src === ZERO || now.headers.includes(c.src)); return Object.assign({}, c, { src: keep ? c.src : null, how: keep ? 'remembered' : null, accepted: keep && same ? true : false, unavailable: !!c.unavailable }); });
      if (!same) changes.push(`${sp.sheet} ("${match}"): the columns have changed since last time${added.length ? `; new: ${added.slice(0, 4).map(h => `"${h}"`).join(', ')}` : ''}${removed.length ? `; gone: ${removed.slice(0, 4).map(h => `"${h}"`).join(', ')}` : ''}. Please confirm the matching again.`);
    }
    return { plan: out, changes };
  }
  function signatures(wb, plan) { const o = {}; plan.forEach(p => [p.src, ...(p.extra || [])].filter(n => n && n !== SKIP && wb.Sheets[n]).forEach(n => { o[n] = signature(wb, n); })); return o; }

  G.CGIntel = Object.freeze({ receiptLinks, addReceipts, wideLocations, meltLocations, displayCodes, addDisplayCodes, movementLedger, keepSales, dateOrder, relatedLines, fillRelated, invoiceLines, keepIssued, readCsv, profile, propose, assess, confirmations, relationships, checks, readiness, signature, signatures, reuse, ANALYSES, STATUS_LABEL, variantKeys, addVariantKeys, fillStockCost, _: { profileColumn, classify, judge, keyNorm, facts } });
})(typeof window !== 'undefined' ? window : globalThis);
