// Automatic PDF report (owner brief 13 Dec 2026, section 1). A headless browser (Cloudflare Browser Rendering, or a local Chrome
// in development) does what the consultant does by hand: it opens SCIE with the case's matched files, lets SCIE's own engine
// analyse them, opens SCIE's own Diagnostic report and prints it to PDF. The calculations, safeguards, wording and design are
// SCIE's: nothing is recalculated here. The portal adds, in SCIE's own report markup and styles:
//   - the consultant's commentary, as its own page after the cover;
//   - for a business that buys products for resale, the separate reseller reordering section (vendor/resale-ordering.js);
//   - changes in demand, when they affect what to order (vendor/demand-signals.js);
//   - a scope line that is true for the hosted service (the files were uploaded to the portal, not kept on one device);
// It returns the PDF and a short summary of the findings for the consultant's review. `browser` is a Puppeteer Browser
// (@cloudflare/puppeteer in the Worker; puppeteer-core in development tools): only the common API is used.
import { collectResults } from './results.js';
import { COVER, coverInPage, mfgSectionInPage, STOCK_SCOPE_NOTE, stockScopeNoteInPage } from './package-report.js';
import { compareFindings, withHistory, sinceLastHtml, stockPosition, attentionNext } from './monitor-compare.js';
import { deadStockHtml, releasable } from './dead-stock-section.js';
const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function renderReport(browser, { base, token, customerName, commentary, consultant, alternativesApproved, previous = null, timeoutMs = 120000 }) {
  const hdr = { 'X-CG-Render': token }, errors = [];
  const T0 = Date.now(), T = {}, mark = k => { T[k] = Date.now() - T0; }; // seconds per stage, kept with the build (browser time is the daily limit)
  const p1 = await browser.newPage();
  await p1.setExtraHTTPHeaders(hdr);
  await p1.goto(base + '/render.html', { waitUntil: 'load', timeout: 30000 });
  await p1.waitForFunction(() => !!(window.CGRender && window.CGIntake), { timeout: 15000 });
  const prep = await p1.evaluate(t => window.CGRender.prepare(t).catch(e => ({ error: String(e && e.message || e) })), token);
  await p1.close(); mark('prepared');
  if (!prep || prep.error) throw new Error('The files could not be prepared for SCIE: ' + (prep && prep.error || 'unknown reason'));
  return renderPrepared(browser, { base, headers: hdr, prep, customerName, commentary, consultant, alternativesApproved, previous, timeoutMs, T0, T });
}

/* The second half: SCIE analyses an already prepared workbook and prints its report. Also used by the read-only checks
   (scripts/verify-report.mjs) to render a report from the same code without creating anything in the portal.
   prep = { b64, name, job: { case: { id, package } }, cost }. */
const MFG_SENS = ['diagnostic-manufacturing', 'quarterly-manufacturing']; // 1 Jan 2027: material decisions are checked only for a package that includes materials
export async function renderPrepared(browser, { base, headers = {}, prep, customerName, commentary, consultant, alternativesApproved, previous = null, timeoutMs = 120000, T0 = Date.now(), T = {} }) {
  const hdr = headers, errors = [], mark = k => { T[k] = Date.now() - T0; }; // milliseconds since the build opened its first page
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push(String(e && e.message || e).slice(0, 300)));
  await page.setExtraHTTPHeaders(hdr);
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(`${base}/scie/?case=${encodeURIComponent(prep.job.case.id)}`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => { const i = document.getElementById('f'); return i && typeof i.onchange === 'function' && document.readyState === 'complete'; }, { timeout: 30000 });
  await page.evaluate((b64, name) => {
    const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const dt = new DataTransfer(); dt.items.add(new File([u], name)); const inp = document.getElementById('f'); inp.files = dt.files; inp.dispatchEvent(new Event('change'));
  }, prep.b64, prep.name);
  try {
    await page.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: timeoutMs, polling: 500 });
  } catch (e) {
    const st = await page.evaluate(() => (document.getElementById('st') || {}).textContent || '').catch(() => '');
    throw new Error('SCIE did not finish the analysis' + (st ? `: ${st}` : '') + (errors.length ? ` (${errors[0]})` : ''));
  }
  await page.evaluate(() => { const b = document.querySelector('[data-go="reports/report"]'); if (b) b.click(); }); await sleep(700);
  await page.evaluate(() => { const b = document.querySelector('[data-act="doc-diagnostic"]'); if (b) b.click(); }); await sleep(1000);
  mark('analysed'); const has = await page.evaluate(() => !!document.querySelector('.scie-report .scie-report-cover'));
  if (!has) throw new Error('SCIE did not open its Diagnostic report.');
  if (customerName) await page.evaluate(n => { const el = document.querySelector('input[data-report-for]'); if (el) { el.value = n; el.dispatchEvent(new Event('input', { bubbles: true })); } }, String(customerName).slice(0, 120));
  await page.addScriptTag({ url: base + '/vendor/resale-ordering.js' });
  await page.addScriptTag({ url: base + '/vendor/demand-signals.js' }); // changes in demand (19 Dec 2026)
  await page.addScriptTag({ url: base + '/vendor/exposure.js' });
  await page.addScriptTag({ url: base + '/vendor/investigate.js' }); // why the urgent problems happen (31 Dec 2026)
  await page.addScriptTag({ url: base + '/vendor/sensitivity.js' }); // could a data gap change an ordering decision (31 Dec 2026)
  await page.addScriptTag({ url: base + '/vendor/change-explain.js' }); // why figures changed since the last report (31 Dec 2026)
  await page.addScriptTag({ url: base + '/scie/js/shadow/insights-shadow.js' }).catch(() => null); await page.addScriptTag({ url: base + '/scie/js/shadow/supplier-behaviour-shadow.js' }).catch(() => null); await page.addScriptTag({ url: base + '/scie/js/shadow/arrival-risk-shadow.js' }).catch(() => null); await page.addScriptTag({ url: base + '/scie/js/shadow/demand-trend-shadow.js' }).catch(() => null); // owner-only supplier behaviour and arrival risk (28 Dec 2026) // SHADOW indicators (28 Dec 2026): kept for the owner only, never printed // the exposure summary at the start of the report (20 Dec 2026)

  mark('report-opened'); const summary = await page.evaluate((comment, who, cost, alts) => {
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const rep = document.querySelector('.scie-report'), out = { resale: null, notes: [] };
    // 28 Dec 2026: SCIE's findings, kept with the report so the next SCIE Monitor refresh can say what changed (types, urgency, amount, products)
    try { out.findingsDetail = CGShared.findingsModel().rows.slice(0, 60).map(f => ({ id: f.id, tier: f.tier, title: String(f.title || '').slice(0, 200), stake: typeof f.stakeGBP === 'number' && isFinite(f.stakeGBP) ? f.stakeGBP : null, kind: f.stakeKind || '', products: (f.products || []).slice(0, 200).map(String) })); } catch (e) { out.findingsDetail = null; }
    // 28 Dec 2026: the stock position in figures SCIE already calculates, kept so SCIE Monitor can show how it moves between reports
    try { const r = CGEngine.current().result, fg = r.fg || [], cv = r.cov || {}, rnd = v => typeof v === 'number' && isFinite(v) ? Math.round(v) : null;
      const months = fg.reduce((m, x) => Math.max(m, (x.h || []).length), 0), dem = (a, b) => fg.reduce((t, x) => { const h = x.h || []; if (h.length < months) return t; return t + h.slice(a, b).reduce((u, v) => u + (typeof v === 'number' && isFinite(v) ? v : 0), 0); }, 0);
      const crit = (out.findingsDetail || []).filter(f => /CRITICAL/.test(f.id)).reduce((a, f) => a.concat(f.products || []), []);
      out.metrics = { snap: +r.snap > 0 ? new Date(+r.snap).toISOString().slice(0, 10) : null, items: cv.n ?? null, valued: cv.valued ?? null, stockValue: rnd((r.fgV || 0) + (r.rmV || 0)), excessValue: rnd(r.exV),
        criticalProducts: new Set(crit).size, demandLast3: months >= 6 ? rnd(dem(-3)) : null, demandPrev3: months >= 6 ? rnd(dem(-6, -3)) : null, months }; } catch (e) { out.metrics = null; }
    // owner-only (28 Dec 2026): how demand for each product is moving, from SCIE's own monthly history; kept for Monitor comparisons
    try { const r = CGEngine.current().result, S = window.SCIE_SHADOW || {}; if (S.demandTrendShadow) { const dt = S.demandTrendShadow(r.fg, r.months, { snapshot: +r.snap > 0 ? +r.snap : undefined });
      out.demandTrends = { items: dt.items.slice(0, 80), counts: dt.counts, notes: dt.notes, monthsUsed: dt.monthsUsed }; } } catch (e) { out.demandTrends = { error: String(e && e.message || e).slice(0, 120) }; }
    // owner-only (28 Dec 2026): will material deliveries arrive before materials run out (manufacturers; from the engine's purchase orders)
    try { const r = CGEngine.current().result, S = window.SCIE_SHADOW || {}, wb0 = typeof WB !== 'undefined' ? WB : null;
      if (S.materialArrivalRisk && (r.rm || []).length && wb0 && wb0.Sheets['Purchase Orders']) { const po = XLSX.utils.sheet_to_json(wb0.Sheets['Purchase Orders'], { defval: null });
        if (po.length) { const ma = S.materialArrivalRisk(r.rm, po, r.bomS, { snapshot: +r.snap > 0 ? +r.snap : undefined }); out.materialArrival = { items: ma.items.slice(0, 60), notes: ma.notes }; } } }
    catch (e) { out.materialArrival = { error: String(e && e.message || e).slice(0, 120) }; }
    // 1. the reseller section, before "Scope and method", numbered in sequence; later sections and the contents list follow on
    try {
      const wb = typeof WB !== 'undefined' ? WB : null, RS = window.CGResale;
      if (wb && RS && (wb.Sheets[RS.SHEET] || (RS.SUPPLIER_SHEET && wb.Sheets[RS.SUPPLIER_SHEET]))) {
        const rows = wb.Sheets[RS.SHEET] ? XLSX.utils.sheet_to_json(wb.Sheets[RS.SHEET], { defval: null }) : [];
        try { const res0 = CGEngine.current().result; if (window.SCIE_SHADOW && SCIE_SHADOW.insightsShadow) out.shadowInsights = SCIE_SHADOW.insightsShadow(res0.fg, rows, { snapshot: +res0.snap > 0 ? +res0.snap : undefined }); } catch (e) { out.shadowInsights = { error: String(e && e.message || e).slice(0, 120) }; }
        // owner-only (28 Dec 2026): will incoming stock arrive in time, and how each supplier is behaving; products at risk link the two
        try { const res0 = CGEngine.current().result, snap = +res0.snap > 0 ? +res0.snap : undefined, S = window.SCIE_SHADOW || {};
          const recentRate = {}; ((out.demandTrends || {}).items || []).filter(x => /increasing|declining/.test(x.trend) && /High|Medium/.test(x.confidence || '')).forEach(x => { recentRate[x.id] = { daily: x.recentMonthly / 30.4, trend: x.trend }; });
          if (S.arrivalRiskShadow) { const ar = S.arrivalRiskShadow(res0.fg, rows, { snapshot: snap, recentRate }); out.arrivalRisk = { items: ar.items.slice(0, 80), notes: ar.notes }; 
            if (S.reconcileOutrun && out.shadowInsights && Array.isArray(out.shadowInsights.outrun)) out.shadowInsights.outrun = S.reconcileOutrun(out.shadowInsights.outrun, ar.items); }
          if (S.supplierBehaviourShadow) { const atRisk = ((out.arrivalRisk || {}).items || []).filter(x => /unlikely|nothing|already|uncertain/.test(x.verdict)).map(x => x.id);
            const sb = S.supplierBehaviourShadow(rows, { atRisk, products: res0.fg });
            out.supplierBehaviour = { behaviours: sb.behaviours.slice(0, 60), insufficient: sb.insufficient.slice(0, 60) }; } }
        catch (e) { out.arrivalRisk = out.arrivalRisk || { error: String(e && e.message || e).slice(0, 120) }; }
        const a = ((r0, rw, op) => { window.__cgResaleIn = { rows: rw, opts: op }; return RS.analyse(r0, rw, op); })(CGEngine.current().result, rows, RS.optionsFromBook ? Object.assign(RS.optionsFromBook(wb, XLSX), { consultantApproved: alts || {} }) /* alternatives the consultant approved (20 Dec 2026) */ : ((b, X) => { const o = { supplierLead: {}, supplierNames: {}, productSupplier: {} }; (b.Sheets.Suppliers ? X.utils.sheet_to_json(b.Sheets.Suppliers, { defval: null }) : []).forEach(r => { if (r.Supplier_ID != null) { o.supplierLead[r.Supplier_ID] = r.Standard_Lead_Time_Days; o.supplierNames[r.Supplier_ID] = r.Supplier_Name; } }); (b.Sheets[RS.SUPPLIER_SHEET] ? X.utils.sheet_to_json(b.Sheets[RS.SUPPLIER_SHEET], { defval: null }) : []).forEach(r => { if (r.SKU != null) o.productSupplier[String(r.SKU).trim()] = r.Supplier; }); return o; })(wb, XLSX) /* the reading before 20 Dec 2026, for checks of older builds */); window.__cgResale = a; // its open orders feed the demand section below
        // the consultant's case page lists the alternative suppliers seen for single-sourced products, to review and approve
        const supName = id => ((a.suppliers || []).find(x => x.id === id) || {}).name || null;
        // the customer's results pages (29 Dec 2026): the same rows as the report's 'Products to reorder' table
        window.__cgResults = { reorder: a.rows.filter(r => r.tier).sort((x, y) => x.actByDays - y.actByDays).slice(0, 60).map(r => ({ id: r.id, name: r.name || null, status: r.status || null, tier: r.tier, actBy: r.actByDate || null, available: r.av == null ? null : Math.round(r.av), onOrder: r.onOrder == null ? null : r.onOrder, lead: r.lt == null ? null : r.lt, leadAssumed: !!r.ltAssumed, leadFrom: r.ltSource ? String(r.ltSource).slice(0, 120) : null, qty: r.qty == null ? null : r.qty, value: r.valueGBP == null ? null : r.valueGBP, supplier: r.mainSupplierName || r.onlySupplier || null })) };
        out.alternatives = a.rows.filter(r => (r.alternatives || []).length && (r.onlySupplier || !(r.sources > 1))).slice(0, 150).map(r => ({ sku: r.id, name: r.name || null, main: r.onlySupplier || null, mainName: r.mainSupplierName || (r.onlySupplier ? supName(r.onlySupplier) : null), tier: r.tier || null,
          alts: r.alternatives.map(q => ({ id: q.id, name: q.name || null, status: q.status, from: q.from, reason: String(q.reason || '').slice(0, 160) })) }));
        const secs = [...rep.querySelectorAll('.scie-report-sec')], scope = secs.find(s => /Scope and method/.test((s.querySelector('h2') || {}).textContent || ''));
        const num = scope ? +((scope.querySelector('h2').textContent.match(/^(\d+)/) || [])[1]) : secs.length + 1;
        const holder = document.createElement('div'); holder.innerHTML = RS.reportHtml(a, num); const sec = holder.firstElementChild;
        if (scope) { scope.before(sec); secs.slice(secs.indexOf(scope)).forEach(s => { const h = s.querySelector('h2'); h.textContent = h.textContent.replace(/^(\d+)/, d => String(+d + 1)); }); } else rep.appendChild(sec);
        const toc = rep.querySelector('.scie-report-toc'); if (toc) { const li = document.createElement('li'); li.textContent = 'Reordering products you buy in'; const at = [...toc.children].find(x => /Scope and method/.test(x.textContent)); at ? at.before(li) : toc.appendChild(li); }
        /* SCIE's own sections say purchase orders were not supplied (the engine reads purchase orders for materials only).
           Where the reseller section uses them, say so beside each of those statements, so the report does not contradict itself */
        const said = /Purchase Orders?|purchase orders/, missing = /not supplied|not available|left out|cannot be|no purchase orders/i, note = ` (For this business, the purchase orders for products bought in are analysed separately in section ${num}.)`;
        [...rep.querySelectorAll('li, dd, td, p')].filter(el => !sec.contains(el) && said.test(el.textContent) && missing.test(el.textContent) && ![...el.querySelectorAll('li, dd, td, p')].some(k => said.test(k.textContent) && missing.test(k.textContent)))
          .forEach(el => { const s = document.createElement('span'); s.className = 'scie-note scie-resale-ref'; s.textContent = note; el.appendChild(s); });
        // Supplier scorecard PROTOTYPE (28 Dec 2026, owner review only): the supplier measures the reseller analysis already makes
        try { out.supplierScorecard = (a.suppliers || []).filter(x => x.orders > 0).slice(0, 40).map(x => ({ id: x.id, name: x.name || null, orders: x.orders, onTimePct: x.onTimePct, medianDaysLate: x.medianDaysLate, shortPct: x.shortPct,
          medianLeadDays: x.medianLeadDays, statedLeadDays: x.statedLeadDays, leadN: x.leadN, recentMedianLeadDays: x.recentMedianLeadDays, priorMedianLeadDays: x.priorMedianLeadDays })); } catch (e) { out.supplierScorecard = null; }
        out.resale = { links: a.links ? { fromProductList: a.links.fromProductList, unknown: a.links.unknown.length, noLeadTime: a.links.noLeadTime.length } : null, products: a.products, lines: a.lines, open: a.openLines, findings: a.findings.map(f => ({ id: f.id, tier: f.tier, title: f.title, impact: f.impact, confidence: f.confidence })),
          actNow: a.rows.filter(r => r.status === 'Act now').length, notAssessed: a.rows.filter(r => r.status === 'Not assessed').length,
          ltAssumedShare: a.rows.filter(r => r.lt != null).length ? a.rows.filter(r => r.lt != null && r.ltAssumed).length / a.rows.filter(r => r.lt != null).length : 0 };
      }
    } catch (e) { out.notes.push('The reseller section could not be added: ' + String(e && e.message || e)); }
    // 1b. changes in demand (19 Dec 2026): a section only when a change affects what to order; placed before "Scope and method"
    try {
      const DM = window.CGDemand, oo = {}; ((window.__cgResale && window.__cgResale.rows) || []).forEach(r => { if (r.onOrder != null) oo[r.id] = r.onOrder; }); const d = DM && DM.analyse(CGEngine.current().result, { onOrder: oo });
      if (d && d.findings.length) {
        const secs = [...rep.querySelectorAll('.scie-report-sec')], scope = secs.find(s => /Scope and method/.test((s.querySelector('h2') || {}).textContent || ''));
        const num = scope ? +((scope.querySelector('h2').textContent.match(/^(\d+)/) || [])[1]) : secs.length + 1;
        const holder = document.createElement('div'); holder.innerHTML = DM.reportHtml(d, num); const sec = holder.firstElementChild;
        if (scope) { scope.before(sec); secs.slice(secs.indexOf(scope)).forEach(s => { const h = s.querySelector('h2'); h.textContent = h.textContent.replace(/^(\d+)/, x => String(+x + 1)); }); } else rep.appendChild(sec);
        const toc = rep.querySelector('.scie-report-toc'); if (toc) { const li = document.createElement('li'); li.textContent = 'Changes in demand'; const at = [...toc.children].find(x => /Scope and method/.test(x.textContent)); at ? at.before(li) : toc.appendChild(li); }
      }
      out.demand = d ? { products: d.products, findings: d.findings.map(f => ({ id: f.id, tier: f.tier, title: f.title, confidence: f.confidence, count: f.items.length })) } : null;
    } catch (e) { out.notes.push('The demand section could not be added: ' + String(e && e.message || e)); }
    // 1c. the exposure summary (20 Dec 2026): unnumbered, before the first numbered section, linking to the findings by their labels
    try {
      const X = window.CGExposure, dm = window.CGDemand, oo2 = {}; ((window.__cgResale && window.__cgResale.rows) || []).forEach(r => { if (r.onOrder != null) oo2[r.id] = r.onOrder; });
      const s = X && X.summarise({ engine: CGEngine.current().result, resale: window.__cgResale || null, demand: dm ? dm.analyse(CGEngine.current().result, { onOrder: oo2 }) : null });
      if (s && s.items.length) { const first = rep.querySelector('.scie-report-sec'), holder = document.createElement('div'); holder.innerHTML = X.reportHtml(s); first ? first.before(holder.firstElementChild) : rep.appendChild(holder.firstElementChild); }
      window.__cgExposure = s || null; // the Free Health Check shows its short version
      // why the urgent problems are happening (31 Dec 2026): rule-based, from the results above; its section follows the exposure summary
      try { const IV = window.CGInvestigate, fz = (() => { try { return typeof feas === 'function' ? feas() : null; } catch (e) { return null; } })();
        const v = IV && IV.investigate({ engine: CGEngine.current().result, resale: window.__cgResale || null, demand: dm ? dm.analyse(CGEngine.current().result, { onOrder: oo2 }) : null, feasibility: fz });
        if (v && v.problems.length) { const ex = rep.querySelector('.scie-exposure'), first = rep.querySelector('.scie-report-sec'), holder = document.createElement('div'); holder.innerHTML = IV.reportHtml(v);
          ex ? ex.after(holder.firstElementChild) : first ? first.before(holder.firstElementChild) : rep.appendChild(holder.firstElementChild); }
        out.investigation = v && v.problems.length ? { problems: v.problems.map(p => ({ key: p.key, area: p.area, tier: p.tier, title: p.title, names: p.names ? p.names.slice(0, 20) : null, products: p.products.length,
          factors: p.factors.map(f => ({ kind: f.kind, text: f.text })), consequence: { text: p.consequence.text, value: p.consequence.value, measure: p.consequence.measure, basis: p.consequence.basis } })),
          connections: v.connections.map(c => ({ name: c.name, problems: c.problems.map(k => (v.problems.find(p => p.key === k) || {}).title).filter(Boolean) })) } : null;
      } catch (e) { out.notes.push('The investigation could not be added: ' + String(e && e.message || e)); }
      out.exposure = s ? s.items.map(i => ({ key: i.key, tier: i.tier, value: i.value, basis: i.basis, products: i.products })) : null;
    } catch (e) { out.notes.push('The exposure summary could not be added: ' + String(e && e.message || e)); }
    // 2. a scope line that is true for the hosted service
    [...rep.querySelectorAll('li')].forEach(li => { if (/the file did not leave the device/.test(li.textContent)) li.textContent = 'Calculated by SCIE from the files uploaded to the Chain Genius customer portal and read in a secure browser session. No data was sent to any AI service.'; });
    // 2b. stock costs taken from the product or material list, said where the report lists what SCIE knows and in the scope
    if (cost && cost.filled) { const t = `Stock values for ${cost.filled} of ${cost.items} stock lines use the cost recorded in your product or material list, because your stock report has no cost for them.`;
      const scope = [...rep.querySelectorAll('.scie-report-sec')].find(s => /Scope and method/.test((s.querySelector('h2') || {}).textContent || '')), ul = scope && scope.querySelector('ul');
      if (ul) { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); } out.costFilled = cost.filled; }
    // 3. the consultant's commentary, its own page after the cover
    if (comment && comment.trim()) {
      const sec = document.createElement('section'); sec.className = 'scie-report-sec scie-report-commentary';
      sec.innerHTML = `<h2 class="scie-report-h">Consultant's commentary</h2>${comment.trim().split(/\n{2,}/).map(p => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')}<p class="scie-note">${esc(who || 'Chain Genius Consulting')}</p>`;
      const cover = rep.querySelector('.scie-report-cover'); cover.after(sec);
    }
    // 3b. facts for the automatic quality rules (lib/qc.js), read from the engine's own results: nothing is recalculated
    try { const c = CGEngine.current(), R = c.result, all = [...(R.fg || []), ...(R.rm || [])], stocked = all.filter(x => typeof x.oh === 'number' && x.oh > 0);
      const ordered = all.filter(x => typeof x.lt === 'number'), Fm = c.shared.findingsModel();
      const ms = (R.months || []).filter(d => d instanceof Date && !isNaN(d)), lastM = ms.length ? ms.reduce((a, b) => (b > a ? b : a)) : null;
      out.facts = { snapshot: R.snap instanceof Date && !isNaN(R.snap) && +R.snap > 0 ? R.snap.toISOString() : null, lastMonth: lastM ? lastM.toISOString() : null, months: (R.months || []).length, items: all.length, products: (R.fg || []).length, materials: (R.rm || []).length,
        unknownCostShare: stocked.length ? stocked.filter(x => !(typeof x.cost === 'number' && x.cost > 0)).length / stocked.length : 0,
        ltAssumedShare: ordered.length ? ordered.filter(x => /^Assumed/i.test(String(x.ltSrc || ''))).length / ordered.length : 0,
        dqHigh: (R.dq || []).filter(d => d.sev === 'High').slice(0, 60).map(d => ({ sheet: d.sheet, msg: d.msg })),
        engineFindings: (Fm.rows || []).map(r => ({ id: r.id, tier: r.tier, confidence: r.confidence, status: r.status || null })) };
    } catch (e) { out.notes.push('The quality facts could not be read: ' + String(e && e.message || e)); }
    // 4. what the consultant reviews before approving: every finding in the report, most urgent first
    out.findings = [...rep.querySelectorAll('.scie-finding')].map(li => ({ rank: ((li.querySelector('.scie-frank') || {}).textContent || '').trim() || null, tier: (li.querySelector('.scie-ftier') || {}).textContent || '', title: (li.querySelector('.scie-ftitle') || {}).textContent || '',
      impact: (li.querySelector('.scie-fimpact') || {}).textContent || '', confidence: ((li.querySelector('.scie-fconf') || {}).textContent || '').replace(/^Data confidence:\s*/, ''), status: (li.querySelector('.scie-fstatus') || {}).textContent || null }));
    out.sections = [...rep.querySelectorAll('.scie-report-sec > h2')].map(h => h.textContent.trim()).filter(Boolean); // the sections' own headings, not headings inside panels
    out.cover = ((rep.querySelector('.scie-report-cover [data-cover-for]') || {}).textContent || '').trim();
    // 31 Dec 2026: a small snapshot of figures SCIE already calculated (stock, orders, sales, cost; no safety stock or reorder point), so the next
    // report can say why figures changed without running the engine again. 1 Jan 2027: taken last, after the reseller analysis (it holds the
    // open orders and suppliers), with the units received to date from the customer's purchase-order lines
    try { out.changeSnap = window.CGChange ? CGChange.snapshot(CGEngine.current().result, window.__cgResale || null, { findings: out.findingsDetail || [], lines: window.__cgResaleIn && window.CGResale ? CGResale.lines(window.__cgResaleIn.rows) : null }) : null; } catch (e) { out.changeSnap = null; }
    return out;
  }, commentary || '', consultant || '', prep.cost || null, alternativesApproved || {});

  /* Free Health Check (19 Dec 2026): the offer is a short overview, not the full Diagnostic. SCIE's own Health Check print
     (the Overview: headline figures, the top findings, highest-risk products and how far to rely on them) is the PDF; the quality
     facts above are still read from the full analysis, so the same rules apply. A last page says what the Diagnostic adds. */
  const health = (prep.job.case || {}).package === 'health-check';
  if (health) {
    await page.evaluate(() => { const b = document.querySelector('[data-go="overview/dashboard"]'); if (b) b.click(); }); await sleep(900);
    const ok = await page.evaluate(() => !!document.querySelector('.scie-printonly') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''));
    if (!ok) throw new Error('SCIE did not open its Health Check summary.');
    await page.evaluate((n, days, resaleUsed) => {
      const el = document.querySelector('#scie-view input[data-report-for]'); if (el && n) { el.value = n; el.dispatchEvent(new Event('input', { bubbles: true })); }
      const cov = document.querySelector('#scie-view .scie-printonly [data-cover-for]'); if (cov && n) cov.textContent = 'Prepared for ' + n;
      // the laptop app's privacy lines do not describe the portal: say where the analysis ran
      const tw = document.createTreeWalker(document.getElementById('scie-view') || document.body, NodeFilter.SHOW_TEXT);
      for (let t = tw.nextNode(); t; t = tw.nextNode()) t.nodeValue = t.nodeValue.replace(/calculated in your browser;?\s*your file never leaves this device\.?/i, 'calculated by SCIE from the files uploaded to your Chain Genius account.')
        .replace(/the file did not leave the device\.?/i, 'the files were uploaded to the Chain Genius customer portal.');
      // as in the Diagnostic: where the reseller analysis uses the purchase orders, SCIE's "not supplied" line must not contradict it
      if (resaleUsed) [...document.querySelectorAll('#scie-view .scie-finding, #scie-view li, #scie-view dd, #scie-view p')].filter(el => /Purchase Orders?/.test(el.textContent) && /not supplied/i.test(el.textContent) && !el.querySelector('.scie-resale-ref'))
        .slice(0, 1).forEach(el => { const s = document.createElement('p'); s.className = 'scie-note scie-resale-ref'; s.textContent = 'For this business, the purchase orders for products bought in were supplied: the full Diagnostic analyses them (supplier delivery and overdue orders).'; el.appendChild(s); });
      // the short exposure summary (20 Dec 2026): areas, priorities and product counts only, after the Health Check's opening page
      if (window.CGExposure && window.CGExposure.freeHtml && window.__cgExposure && window.__cgExposure.items.length) {
        const view = document.getElementById('scie-view') || document.body, h = document.createElement('div'); h.innerHTML = window.CGExposure.freeHtml(window.__cgExposure);
        const anchor = [...view.querySelectorAll('h2, h3')].find(x => /What needs attention first/.test(x.textContent)), sec = anchor && (anchor.closest('section, .scie-panel') || anchor);
        let top = sec; while (top && top.parentNode && top.parentNode !== view) top = top.parentNode; // full width: before the whole grid, not inside one of its columns
        if (top && top.parentNode === view) view.insertBefore(h.firstElementChild, top); else view.appendChild(h.firstElementChild);
      }
      const up = document.createElement('section'); up.className = 'scie-printonly scie-hc-upgrade';
      // 28 Dec 2026: the closing page speaks to THIS business: what its Health Check found, what the Diagnostic would put a value
      // on, and what happens after buying. Counts only, taken from the exposure summary above; no money figure, no promised saving.
      const ex = (window.__cgExposure && window.__cgExposure.items) || [], nowN = ex.filter(i => i.tier === 'Act now').length, weekN = ex.filter(i => i.tier === 'Act this week').length;
      const found = ex.length ? '<p class="scie-hc-found"><strong>For your business:</strong> this Health Check found ' + ex.length + ' area' + (ex.length === 1 ? '' : 's') + ' of exposure'
        + (nowN || weekN ? ' (' + [nowN ? nowN + ' needing action now' : '', weekN ? weekN + ' this week' : ''].filter(Boolean).join(', ') + ')' : '') + '. It shows where they are, not how much each is worth or which orders are behind them: that is what the Diagnostic works out from the files you have already sent.</p>' : '';
      const after = '<h3>What happens if you upgrade</h3><ol><li>Choose the Stock or Manufacturing Diagnostic in your customer portal (Billing). The fixed price is shown before you pay.</li><li>SCIE reuses the files and column matching from this Health Check: nothing to upload again.</li><li>Your written Diagnostic report appears in your portal, and we email you when it is ready.</li></ol><p class="scie-note">The figures in a Diagnostic are exposures, purchase values or upper bounds from your own data. They are not promised savings; you decide what to act on.</p>';
      up.innerHTML = '<h2>What the full SCIE Diagnostic adds</h2>' + found + '<p>This Free Health Check is a short overview. The SCIE Diagnostic analyses the same data in full and gives you a written report with:</p><ul>'
        + ['the value of each area of exposure, and the products and orders behind it', 'every finding, not only the top five, with the evidence behind each one', 'forecast demand for each product and when to reorder, using order-at-safety-stock', 'excess and slow-moving stock with its value', 'supplier lead times and reliability from your purchase orders', 'a data-quality review: what to fix and what it would change', 'a prioritised action plan']
          .map(t => '<li>' + t + '</li>').join('') + '</ul>' + after + '<p>Your files and matching are kept for ' + days + ' days after this report: you can upgrade in your customer portal without uploading again.</p>';
      (document.getElementById('scie-view') || document.body).appendChild(up);
      window.print = () => {}; document.querySelectorAll('.scie-finding details').forEach(e => { e.open = true; }); document.body.classList.add('scie-print-findings', 'scie-print-overview');
    }, customerName ? String(customerName).slice(0, 120) : '', 30, !!summary.resale);
    summary.reportKind = 'health-check'; summary.hcExposure = await page.evaluate(() => { const t = document.querySelector('#scie-view .scie-hc-exposure'); return t ? { rows: t.querySelectorAll('tbody tr').length, text: t.innerText.slice(0, 3000) } : null; });
  }
  // approved 28 Dec 2026: products still being bought without recent sales (High/Medium confidence, not possibly seasonal)
  if (!health && summary.shadowInsights && Array.isArray(summary.shadowInsights.dead)) {
    try { const html = deadStockHtml(summary.shadowInsights.dead);
      if (html) { await page.evaluate(h => { const v = document.querySelector('.scie-report'), ex = v && v.querySelector('.scie-report-exec'), d = document.createElement('div'); d.innerHTML = h;
        if (ex) ex.after(d.firstElementChild); else if (v) v.append(d.firstElementChild); }, html); summary.deadBoughtShown = releasable(summary.shadowInsights.dead).map(x => x.id); }
    } catch (e) { summary.notes = (summary.notes || []).concat(['dead-stock section left out: ' + String(e && e.message || e).slice(0, 120)]); }
  }
  // owner-only (28 Dec 2026): what changed in each product's demand trend since the business's previous report (Monitor)
  if (!health && previous && previous.demandTrends && summary.demandTrends && !summary.demandTrends.error) {
    try { summary.demandTrendChanges = await page.evaluate((a, b) => window.SCIE_SHADOW && SCIE_SHADOW.compareTrends ? SCIE_SHADOW.compareTrends(a, b) : null, previous.demandTrends, summary.demandTrends); } catch (e) { summary.demandTrendChanges = null; }
  }
  if (health) delete summary.changeSnap; // the Free Health Check is never compared (31 Dec 2026)
  // decision sensitivity (31 Dec 2026): paid reports only (never the Free Health Check, to keep its browser time small); at most five
  // ordering decisions a data gap could change, after the investigation section
  mark('summary'); if (!health) { try { const withMaterials = MFG_SENS.includes((prep.job.case || {}).package); const v = await page.evaluate((withMaterials) => { const S = window.CGSensitivity, I = window.__cgResaleIn; if (!S || (!withMaterials && (!window.__cgResale || !I))) return null;
      const v = S.check({ engine: CGEngine.current().result, resale: window.__cgResale || null, poRows: I && I.rows, opts: I && I.opts, analyse: window.CGResale && CGResale.analyse, mrpRows: withMaterials && typeof mrp === 'function' ? mrp() : null }), h = v && S.reportHtml(v);
      if (h) { const rep = document.querySelector('.scie-report'), at = rep && (rep.querySelector('.scie-investigation') || rep.querySelector('.scie-exposure')), d = document.createElement('div'); d.innerHTML = h;
        if (at) at.after(d.firstElementChild); else if (rep) rep.appendChild(d.firstElementChild); }
      return v; }, withMaterials);
    mark('sensitivity'); summary.sensitivity = v ? { checked: v.checked, changed: v.changed, more: v.more, items: v.items } : null;
  } catch (e) { summary.notes = (summary.notes || []).concat(['decision check left out: ' + String(e && e.message || e).slice(0, 120)]); } }
  let monitorPage = null; // the customer's "Since your last report" page (Monitor), from the same comparison as the PDF
  if (!health && previous && previous.findings && summary.findingsDetail) { // SCIE Monitor: "Since your last report", after the executive summary
    try { const diff = withHistory(compareFindings(previous.findings, summary.findingsDetail), previous.history || [previous]), html = sinceLastHtml(diff, previous.date, previous.metrics, summary.metrics);
      if (html) { await page.evaluate(h => { const v = document.querySelector('.scie-report'), ex = v && v.querySelector('.scie-report-exec'), d = document.createElement('div'); d.innerHTML = h;
        if (ex) ex.after(d.firstElementChild); else if (v) v.prepend(d.firstElementChild); }, html); monitorPage = { prevDate: previous.date || null, counts: { new: diff.newCount, back: diff.backCount || 0, continuing: diff.continuingCount, gone: diff.goneCount }, unchanged: !!diff.unchanged,
          rows: diff.rows.slice(0, 25).map(r => ({ change: r.change, title: r.title, tier: r.tier || null, wasTier: r.wasTier || null, urgency: r.urgency || null, streak: r.streak || null, since: r.since || null, lastSeen: r.lastSeen || null, added: (r.productsAdded || []).length, gone: (r.productsGone || []).length })),
          position: stockPosition(previous.metrics, summary.metrics), next: attentionNext(diff) };
        summary.sinceLast = { from: previous.caseId || null, new: diff.newCount, back: diff.backCount || 0, continuing: diff.continuingCount, gone: diff.goneCount, unchanged: diff.unchanged };
        // why it changed (31 Dec 2026): traced from the two reports' stored snapshots, after "Since your last report"; the engine is not run again
        if (previous.changeSnap && summary.changeSnap) { try {
          const why = await page.evaluate((a, b, rows) => { if (!window.CGChange) return null; const x = CGChange.explain(a, b, rows), h = x && CGChange.html(x);
            if (h) { const s = document.querySelector('.scie-since-last'), d = document.createElement('div'); d.innerHTML = h; if (s) s.appendChild(d.firstElementChild); } return x; },
            previous.changeSnap, summary.changeSnap, diff.rows.map(r => ({ id: r.id, title: r.title, tier: r.tier, change: r.change, productsAdded: r.productsAdded || [], productsGone: r.productsGone || [], products: ((summary.findingsDetail || []).find(f => f.id === r.id) || {}).products || [] })));
          if (why) { monitorPage.why = { figures: why.figures, findings: why.findings.slice(0, 6), suppliers: why.suppliers.slice(0, 6), data: why.data, note: why.note };
            summary.changeExplain = { figures: why.figures.length, findings: why.findings.length, suppliers: why.suppliers.length, data: why.data.length }; }
        } catch (e) { summary.notes = (summary.notes || []).concat(['why figures changed left out: ' + String(e && e.message || e).slice(0, 120)]); } } }
    } catch (e) { summary.notes = (summary.notes || []).concat(['comparison with the last report left out: ' + String(e && e.message || e).slice(0, 120)]); }
  }
  // 30 Dec 2026: each paid report names its package on the cover; the Manufacturing Diagnostic adds "Materials and production"
  { const pk = prep.job && prep.job.case ? prep.job.case.package : null, cov = !health && (COVER[pk] || (previous ? COVER.monitor : null));
    try { if (cov) await page.evaluate(coverInPage, pk === 'monitor' ? COVER.monitor : cov); if (!health && (pk === 'diagnostic-manufacturing' || pk === 'quarterly-manufacturing')) { const r = await page.evaluate(mfgSectionInPage); if (!r.added) summary.notes = (summary.notes || []).concat(['materials and production section left out: ' + r.why]); } }
    catch (e) { summary.notes = (summary.notes || []).concat(['package section left out: ' + String(e && e.message || e).slice(0, 120)]); } }
    // a Stock package whose data held materials or production: say they were set aside (30 Dec 2026)
    try { const sc = prep.scoped; if (!health && sc && (sc.materials > 0 || sc.productionOrders > 0)) await page.evaluate(stockScopeNoteInPage, STOCK_SCOPE_NOTE); } catch (e) { summary.notes = (summary.notes || []).concat(['stock scope note not added']); }
  mark('investigations'); if (!health) await page.evaluate(() => { window.print = () => {}; document.querySelectorAll('.scie-finding details').forEach(e => { e.open = true; }); document.body.classList.add('scie-print-findings', 'scie-print-diagnostic'); });
  await page.emulateMediaType('print');
  // SCIE's print stylesheet sets the page size, margins and its own footer with page numbers: used as they are
  // 1 Jan 2027: the fixed-weight print font is used only in print, so load it before printing (otherwise the PDF could fall back to the variable font)
  await page.emulateMediaType('print').catch(() => null);
  await page.evaluate(() => Promise.all([400, 500, 600, 700].flatMap(w => [document.fonts.load(`${w} 12px "Inter Print"`), document.fonts.load(`${w} 12px "Inter"`)])).catch(() => null));
  mark('print-ready'); const pdf = await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }); mark('pdf');
  const results = await collectResults(page, summary, { health, pkg: prep.job && prep.job.case ? prep.job.case.package : null, monitor: monitorPage }).catch(e => ({ v: 1, error: String(e && e.message || e).slice(0, 160) })); // the customer's results pages (lib/results.js)
  await page.close();
  mark('results'); summary.pageErrors = errors.slice(0, 5); summary.timings = T;
  return { pdf: pdf instanceof Uint8Array ? pdf : new Uint8Array(pdf), summary, results };
}
