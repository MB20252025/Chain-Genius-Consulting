// Automated file checking, profiling and column matching, run in the browser with SCIE's own matching code
// (vendor/customer-matching.js, copied from the SCIE app at build time). Several files are combined into one workbook,
// each sheet named after its file, so one matching plan covers everything the customer sent.
(function (G) {
  'use strict';
  const X = G.XLSX, M = G.CGMap, L = M.logic, esc = G.CG.esc;
  const base = n => String(n).replace(/\.[a-z0-9]+$/i, '');
  const clean = s => String(s).replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim();

  function parse(name, buf) {
    const isCsv = /\.(csv|txt)$/i.test(name);
    if (!isCsv && !L.isExcel(buf)) throw new Error(`${name}: not an Excel or CSV file.`);
    const wb = isCsv ? X.read(new TextDecoder().decode(buf), { type: 'string', cellDates: true, raw: false }) : X.read(buf, { cellDates: true });
    return { wb, isCsv };
  }
  function combine(files) { // files: [{name, buf}] → { wb, sources }
    const out = X.utils.book_new(), used = new Set(), sources = [], multi = files.length > 1;
    for (const f of files) {
      const { wb, isCsv } = parse(f.name, f.buf), src = { file: f.name, sheets: [] };
      for (const sn of wb.SheetNames) {
        let nm = clean(isCsv ? base(f.name) : multi ? `${base(f.name).slice(0, 14)} - ${sn}` : sn).slice(0, 31) || 'Sheet';
        let k = 2, cand = nm; while (used.has(cand.toLowerCase())) cand = nm.slice(0, 28) + ' ' + k++; used.add(cand.toLowerCase());
        X.utils.book_append_sheet(out, wb.Sheets[sn], cand); src.sheets.push({ name: sn, as: cand });
      }
      sources.push(src);
    }
    return { wb: out, sources };
  }
  function profileSheet(ws) {
    const headers = L.headersOf(ws).filter(Boolean), rows = X.utils.sheet_to_json(ws, { defval: null, raw: true }), n = rows.length;
    const cols = headers.slice(0, 60).map(h => { let blank = 0, num = 0, dt = 0;
      for (const r of rows) { const v = r[h]; if (v == null || (typeof v === 'string' && !v.trim())) blank++; else if (v instanceof Date) dt++; else if (typeof v === 'number') num++; }
      return { name: String(h).slice(0, 80), blankPct: n ? Math.round(100 * blank / n) : 0, kind: dt > n / 2 ? 'date' : num > n / 2 ? 'number' : 'text' }; });
    return { rows: n, columns: headers.length, cols };
  }
  // Column names, counts and blank shares only: no cell values leave the browser in the profile.
  function profile(name, buf) {
    const { wb, isCsv } = parse(name, buf);
    return { type: isCsv ? 'csv' : 'excel', sheets: wb.SheetNames.slice(0, 40).map(sn => Object.assign({ name: isCsv ? base(name) : sn }, profileSheet(wb.Sheets[sn]))) };
  }
  // Stock packages (retail, wholesale, e-commerce) have no materials, bill of materials or production: those start as
  // "I don't have this", and the finished-products-only option starts ticked. The customer can change both.
  const STOCK = /^(diagnostic-stock|quarterly-stock|health-check)$/;
  function plan(wb, saved, pkg) {
    if (saved && Array.isArray(saved.plan) && saved.plan.length && saved.plan.every(p => !p.src || p.src === L.SKIP || wb.Sheets[p.src])) return JSON.parse(JSON.stringify(saved.plan));
    const p = L.initialPlan(wb);
    if (STOCK.test(pkg || '')) p.forEach(ps => { if (!ps.src && /^(Materials|BOM|Production Orders)$/.test(ps.sheet)) ps.src = L.SKIP; });
    return p;
  }
  const defaultOpts = pkg => STOCK.test(pkg || '') ? { productOnly: true } : {};
  const NEED = { required: 'Needed', recommended: 'Recommended', optional: 'Optional' };
  // Renders the matching screen into el. Returns { plan, opts, check() }.
  function matcher(el, wb, p, opts, onChange) {
    const o = Object.assign({ gbp: false, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true }, opts || {});
    const sheetOpts = (cur, skippable) => `<option value="">Choose…</option>${skippable ? `<option value="${L.SKIP}"${cur === L.SKIP ? ' selected' : ''}>I don't have this</option>` : ''}` +
      wb.SheetNames.map(n => `<option${n === cur ? ' selected' : ''}>${esc(n)}</option>`).join('');
    function colOpts(sp, c, hs) { return `<option value="">Not in my data</option>${sp.zeroOK ? `<option value="${L.ZERO}"${c.src === L.ZERO ? ' selected' : ''}>None (0 for every row)</option>` : ''}` + hs.map(h => `<option${h === c.src ? ' selected' : ''}>${esc(h)}</option>`).join(''); }
    function draw() {
      el.innerHTML = `<div class="cg-opts">
        <label><input type="checkbox" data-o="gbp"${o.gbp ? ' checked' : ''}> Money values are in pounds sterling (£)</label>
        <label><input type="checkbox" data-o="productOnly"${o.productOnly ? ' checked' : ''}> We buy and sell finished products only (no materials or bill of materials)</label>
        <label><input type="checkbox" data-o="salesLines"${o.salesLines ? ' checked' : ''}> Our sales sheet has one row per sale or order line (add them up by month)</label>
        <label><input type="checkbox" data-o="sumLocations"${o.sumLocations ? ' checked' : ''}> Stock for the same item is listed at several locations (add them up)</label>
        <label>Dates written as text <select data-o="dates"><option value="">We use Excel dates</option><option value="dmy"${o.dates === 'dmy' ? ' selected' : ''}>Day first (31/12/2026)</option><option value="ymd"${o.dates === 'ymd' ? ' selected' : ''}>Year first (2026-12-31)</option></select></label></div>` +
      p.map((ps, i) => { const sp = M.SPEC.find(s => s.sheet === ps.sheet), skippable = sp.skippable || (o.productOnly && /^(Materials|BOM)$/.test(sp.sheet));
        const hs = ps.src && ps.src !== L.SKIP ? L.headersOf(wb.Sheets[ps.src]).filter(Boolean) : [];
        const rows = ps.src && ps.src !== L.SKIP ? ps.cols.map((c, j) => { const sc = sp.cols[j]; return `<tr class="cg-need-${sc.need}"><th scope="row">${esc(sc.label)} <span class="cg-tag">${NEED[sc.need]}</span></th><td><select data-s="${i}" data-c="${j}" aria-label="${esc(sp.sheet + ': ' + sc.label)}">${colOpts(sc, c, hs)}</select>${c.how === 'exact' ? ' <span class="cg-ok">matched</span>' : c.src ? '' : c.suggest ? ` <button type="button" class="cg-link" data-sug="${i}:${j}">Use “${esc(c.suggest)}”?</button>` : ''}</td></tr>`; }).join('') : '';
        return `<fieldset class="cg-sheet"><legend>${esc(sp.sheet)}</legend><p class="cg-hint">${esc(sp.what || '')}</p>
          <label>Which of your sheets? <select data-s="${i}" aria-label="${esc(sp.sheet)}: your sheet">${sheetOpts(ps.src, skippable)}</select></label>
          ${ps.srcSuggest && !ps.src ? ` <button type="button" class="cg-link" data-sheet-sug="${i}">Use “${esc(ps.srcSuggest)}”?</button>` : ''}
          ${rows ? `<table class="cg-map"><tbody>${rows}</tbody></table>` : ''}</fieldset>`; }).join('');
    }
    el.addEventListener('change', e => { const t = e.target;
      if (t.dataset.o) { o[t.dataset.o] = t.type === 'checkbox' ? t.checked : t.value; draw(); onChange && onChange(); return; }
      if (t.dataset.s === undefined) return; const ps = p[+t.dataset.s];
      if (t.dataset.c === undefined) { ps.src = t.value || null; ps.srcHow = 'chosen'; const hs = ps.src && ps.src !== L.SKIP ? L.headersOf(wb.Sheets[ps.src]) : [];
        const sp = M.SPEC.find(s => s.sheet === ps.sheet); ps.cols = sp.cols.map(c => { const g = L.suggestCol(c, hs); return { name: c.name, src: g.pick, how: g.how, suggest: g.suggest || null }; }); draw(); }
      else { const c = ps.cols[+t.dataset.c]; c.src = t.value || null; c.how = 'chosen'; }
      onChange && onChange(); });
    el.addEventListener('click', e => { const t = e.target;
      if (t.dataset.sug) { const [i, j] = t.dataset.sug.split(':').map(Number), c = p[i].cols[j]; c.src = c.suggest; c.how = 'chosen'; draw(); onChange && onChange(); }
      if (t.dataset.sheetSug) { const ps = p[+t.dataset.sheetSug]; const s = el.querySelector(`select[data-s="${t.dataset.sheetSug}"]:not([data-c])`); s.value = ps.srcSuggest; s.dispatchEvent(new Event('change', { bubbles: true })); } });
    draw();
    return { plan: p, opts: o, check: () => L.validate(wb, p, o) };
  }
  function summary(v) { return { ok: v.ok, errors: v.errors.slice(0, 50), warnings: v.warnings.slice(0, 50), info: (v.info || []).slice(0, 50), checkedAt: new Date().toISOString() }; }
  function build(wb, p, opts) { return X.write(L.build(wb, p, opts), { type: 'array', bookType: 'xlsx' }); }
  G.CGIntake = { combine, profile, plan, defaultOpts, matcher, summary, build, exact: L.exactMatch };
})(window);
