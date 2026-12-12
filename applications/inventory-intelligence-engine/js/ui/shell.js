/* Stage 3B (23 Nov 2026): the application shell for the approved navigation (SCIE-NAVIGATION-AND-SCREEN-SPEC-v1).
 * - Builds the sidebar (six primary areas, then Reports, Data Management, Settings, then the Advanced view), the top bar
 *   and the screen area AFTER the original #app in the page, so the original 17 tabs (#nav, #v) stay exactly as they were.
 * - New screens are the principal view. Choosing an original tab (#nav), a "See original tab" link or the Advanced view
 *   switches to the original tab; choosing an area switches back.
 * - Filters belong to one primary area: kept between its subsections, reset when the area changes, never global (§10.7).
 * - Production is listed only when the business has production data (§10.8).
 * - The item panel only presents existing engine values (§10.6). Nothing in this file calculates.
 * Engine state is read only through CGVM.source() → CGEngine.current() (A1 rule). */
(function (G) {
  'use strict';
  const d = G.document, V = G.CGVM, U = G.CGUI, F = G.CGFmt, esc = F.esc;
  if (!d || !V || !U || !G.CGScreens) return;
  const st = { area: 'overview', sub: 'dashboard', mode: 'new', filters: {}, open: {}, last: null };
  let side, top, view, panel;

  const ICONS = { overview: 'overview', inventory: 'inventory', planning: 'planning', procurement: 'procurement', production: 'production', scenarios: 'scenarios', reports: 'reports', data: 'data', settings: 'settings' };
  const LOGO = '<svg width="40" height="40" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#2f8f4e"/><path d="M13 20a7 7 0 0 1 7-7h5M27 20a7 7 0 0 1-7 7h-5" stroke="#fff" stroke-width="3.2" fill="none" stroke-linecap="round"/><circle cx="25" cy="13" r="2.2" fill="#fff"/><circle cx="15" cy="27" r="2.2" fill="#fff"/></svg>';
  const WAVE = '<svg class="scie-wave" viewBox="0 0 200 26" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20 C40 4 80 4 120 14 S180 26 200 8" stroke="#2f8f4e" stroke-width="2" fill="none"/><path d="M0 24 C50 12 90 14 130 20 S180 24 200 16" stroke="#436c47" stroke-width="1.5" fill="none" opacity=".7"/></svg>';

  function source() { try { return V.source(); } catch (e) { return null; } }
  const allAreas = S => V.primary(S).concat(V.NAV.utility);
  const findArea = (S, id) => allAreas(S).find(a => a.id === id);

  function build() {
    if (d.getElementById('scie-side')) return;
    const main = d.querySelector('main'), app = d.getElementById('app');
    if (!main || !app) return;
    side = d.createElement('div'); side.id = 'scie-side-wrap';
    side.innerHTML = '';
    const nav = d.createElement('nav'); nav.id = 'scie-side'; nav.setAttribute('aria-label', 'Main navigation');
    top = d.createElement('div'); top.id = 'scie-top';
    view = d.createElement('div'); view.id = 'scie-view'; view.setAttribute('role', 'region'); view.setAttribute('aria-live', 'polite');
    panel = d.createElement('aside'); panel.id = 'scie-item'; panel.setAttribute('aria-label', 'Item detail');
    const advHead = d.createElement('div'); advHead.id = 'scie-advhead';
    advHead.innerHTML = '<b>Advanced view</b><span>The original 17 analyses, unchanged. Choose one to open it; choose an area on the left to return.</span>';
    app.insertBefore(advHead, app.firstChild);
    main.appendChild(top); main.appendChild(view); main.appendChild(nav); main.appendChild(panel);
    side = nav;
    d.addEventListener('click', onClick);
    /* redraw when the screen area crosses a chart-label width threshold (rotation, resized window), so long labels are
       re-wrapped for the new width; ordinary resizes are left to Chart.js */
    let rt = null;
    G.addEventListener && G.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { const v = d.getElementById('scie-view'); if (!v || !d.body.classList.contains('scie-on') || d.body.classList.contains('scie-adv')) return; if (String(U.wrapAt(v.clientWidth)) !== st.wrapKey) draw(); }, 200); });
    /* Capture phase: the original click handler re-renders #nav, which detaches the clicked button before a bubbling
       listener sees it. Choosing one of the original 17 tabs always opens the Advanced view (the original screen). */
    d.addEventListener('click', e => { if (e.target.closest && e.target.closest('#nav [data-t]')) enterAdv(); }, true);
    d.addEventListener('input', onInput);
    d.addEventListener('change', onInput);
    d.addEventListener('keydown', e => { if (e.key === 'Escape') closeItem(); if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('tr[data-item]')) { e.preventDefault(); openItem(e.target.closest('tr[data-item]').dataset.item); } });
  }

  function drawSide(S) {
    const sub = a => (a.direct ? '' : `<ul class="scie-subs"${st.area === a.id ? '' : ' hidden'}>${a.subs.map(s => `<li><button type="button" data-go="${a.id}/${s.id}"${st.mode === 'new' && st.area === a.id && st.sub === s.id ? ' aria-current="true"' : ''}>${esc(s.label)}</button></li>`).join('')}</ul>`);
    const btn = a => `<li><button type="button" class="scie-area" data-go="${a.id}/${a.subs[0].id}"${st.mode === 'new' && st.area === a.id ? ' aria-current="page"' : ''}>${U.icon(ICONS[a.id])}<span>${esc(a.area)}</span>${a.direct ? '' : '<span class="scie-chev" aria-hidden="true">›</span>'}</button>${sub(a)}</li>`;
    side.innerHTML = `<div class="scie-brand">${LOGO}<div><b>Chain Genius</b><span>SCIE</span></div></div>
      <ul class="scie-group">${V.primary(S).map(btn).join('')}</ul><div class="scie-sep" role="separator"></div>
      <ul class="scie-group">${V.NAV.utility.map(btn).join('')}<li><button type="button" class="scie-area" data-adv="1"${st.mode === 'adv' ? ' aria-current="page"' : ''}>${U.icon('advanced')}<span>Advanced view</span></button></li></ul>
      <div class="scie-sidefoot"><b>SCIE v0.7 · pre-release</b>Chain Genius Consulting${WAVE}</div>`;
  }
  function drawTop(S) {
    const demo = V.at(S, 'R.demo'), snap = V.at(S, 'R.snap');
    top.innerHTML = `<div><h1>SCIE – Supply Chain Intelligence Engine</h1><p>Runs in your browser. Your file never leaves your device. All figures are calculated, not AI-generated.</p></div>
      <span class="scie-pill${demo ? ' scie-demo' : ''}">${demo ? 'Demonstration data · ' : ''}Snapshot ${esc(snap instanceof Date ? snap.toISOString().slice(0, 10) : '')}</span>`;
  }
  function draw() {
    const S = source();
    if (!S) return;
    if (S.R !== st.last) { st.actions = restoreActions(S); keepRecord(S); }
    st.last = S.R;
    if (!findArea(S, st.area)) { st.area = 'overview'; st.sub = 'dashboard'; }
    const a = findArea(S, st.area), s = a.subs.find(x => x.id === st.sub) || a.subs[0];
    st.sub = s.id;
    d.body.classList.toggle('scie-load', st.mode === 'new' && a.id === 'data' && s.id === 'load');
    drawSide(S); drawTop(S);
    if (st.mode !== 'new') return;
    const f = st.filters[a.id] || (st.filters[a.id] = {});
    if (a.id === 'reports') { f.records = Rec.list(); f.actions = st.actions || {}; }
    const tabs = a.direct ? '' : `<ul class="scie-tabs" aria-label="${esc(a.area)} sections">${a.subs.map(x => `<li><button type="button" data-go="${a.id}/${x.id}"${x.id === s.id ? ' aria-current="true"' : ''}>${esc(x.label)}</button></li>`).join('')}</ul>`;
    let html;
    try { html = G.CGScreens.render({ S, area: a, sub: s, filters: f }); }
    catch (e) { html = `<div class="scie-wip"><b>This screen could not be drawn.</b><p>${esc(e.message)}</p><p>The original analyses are available in the Advanced view.</p></div>`; if (G.console) G.console.error(e); }
    /* read the width before the new content is written: reading it afterwards would force an extra page layout per draw */
    st.wrapKey = String(U.wrapAt(view.clientWidth));
    view.innerHTML = `${tabs}${html}`;
    U.mount(view);
    if (!(V.at(S, 'R.rm') || []).length) retailWords(view);
  }

  /* Quarterly re-check records (11 Dec 2026). Each analysis keeps a short record in this browser (the latest 30; browser
     storage can be unavailable or cleared, so files are the durable copy). Records hold headline figures, findings and risk
     classes only: no workbook rows. Built and compared engine-side (CGShared.recheckRecord / recheckCompare). */
  const Rec = (() => {
    const KEY = 'scie.records.v1', MAX = 30;
    const read = () => { try { const a = JSON.parse(G.localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } };
    const write = a => { try { G.localStorage.setItem(KEY, JSON.stringify(a.slice(0, MAX))); } catch (e) { /* storage full or blocked: files still work */ } };
    const keyOf = r => `${r.title}|${r.snapshot}|${r.made}`;
    return {
      list: () => read().map(r => Object.assign({ key: keyOf(r) }, r)),
      get: k => read().find(r => keyOf(r) === k) || null,
      keep(r) { const a = read().filter(x => !(x.title === r.title && x.snapshot === r.snapshot)); a.unshift(r); write(a); },
      download(S) { if (!S) return; const r = withActions(S), b = new G.Blob([JSON.stringify(r, null, 1)], { type: 'application/json' }), u = G.URL.createObjectURL(b), x = d.createElement('a');
        x.href = u; x.download = `scie-analysis-record-${String(r.title).replace(/[^A-Za-z0-9_-]+/g, '-').slice(0, 40)}-${r.snapshot || 'undated'}.json`; d.body.appendChild(x); x.click(); x.remove(); G.setTimeout(() => G.URL.revokeObjectURL(u), 1000); },
      load(file, S, ok, bad) { const rd = new G.FileReader(); rd.onload = () => { let r = null; try { r = JSON.parse(String(rd.result)); } catch (e) { r = null; }
        if (!S || !S.shared.recheckValid(r)) { bad('This file is not a SCIE analysis record (or it is damaged), so nothing was compared.'); return; } ok(r); }; rd.onerror = () => bad('The file could not be read.'); rd.readAsText(file); }
    };
  })();
  /* the record of this analysis, with the actions agreed at the review meeting (consultant entries, kept as typed) */
  function withActions(S) { const r = S.shared.recheckRecord(), acts = st.actions || {};
    r.actions = S.shared.findingsModel().rows.filter(f => acts[f.id] && (acts[f.id].action || acts[f.id].owner || acts[f.id].due)).map(f => ({ findingId: f.id, title: f.title, tier: f.tier, action: acts[f.id].action || '', owner: acts[f.id].owner || '', due: acts[f.id].due || '' }));
    return r; }
  /* the same workbook analysed again (same title and stock date) keeps the actions already agreed for it, instead of
     overwriting them with an empty list (end-to-end review, 11 Dec 2026) */
  function restoreActions(S) { const out = {}; try { const cur = S.shared.recheckRecord(), prev = Rec.list().find(r => r.title === cur.title && r.snapshot === cur.snapshot);
      (prev && Array.isArray(prev.actions) ? prev.actions : []).forEach(a => { if (a && a.findingId) out[a.findingId] = { action: a.action || '', owner: a.owner || '', due: a.due || '' }; }); } catch (e) { /* none */ } return out; }
  function keepRecord(S) { try { if (S.shared && S.shared.recheckRecord) Rec.keep(withActions(S)); } catch (e) { if (G.console) G.console.error(e); } }
  /* Sector wording (11 Dec 2026): a business that buys and sells finished products (no materials) reads "products", not the
     manufacturing term "finished goods". Visible text only: never attributes, ids or data values such as Finished_Good. */
  const SECTOR = [[/\bFinished goods\b/g, 'Products'], [/\bfinished goods\b/g, 'products'], [/\bFinished good\b/g, 'Product'], [/\bfinished good\b/g, 'product']];
  function retailWords(root) {
    const w = d.createTreeWalker(root, 4); // text nodes
    for (let n = w.nextNode(); n; n = w.nextNode()) { let t = n.nodeValue; for (const [re, s] of SECTOR) t = t.replace(re, s); if (t !== n.nodeValue) n.nodeValue = t; }
  }
  /* agreed actions: typed into the Reports screen; kept in memory for this analysis and saved with its record shortly after
     typing stops (no redraw, so typing is not interrupted) */
  let agreeTimer = null;
  d.addEventListener('input', e => { const el = e.target; if (!el || !el.matches || !el.matches('input[data-agree]')) return;
    const id = el.dataset.agree, k = el.dataset.field; st.actions = st.actions || {}; (st.actions[id] || (st.actions[id] = {}))[k] = String(el.value || '').slice(0, 300);
    G.clearTimeout(agreeTimer); agreeTimer = G.setTimeout(() => { const S = source(); if (S) keepRecord(S); const m = d.querySelector('[data-agree-status]'); if (m) m.textContent = 'Saved with this analysis.'; }, 400); });
  /* first-customer readiness (12 Dec 2026): the customer's name for the report cover, typed by the consultant. Kept in this
     browser per workbook title; the cover updates as it is typed. Text only: nothing is calculated. */
  d.addEventListener('input', e => { const el = e.target; if (!el || !el.matches || !el.matches('input[data-report-for]')) return;
    const v = String(el.value || '').slice(0, 120), t = el.dataset.reportFor || '';
    try { const m = JSON.parse(G.localStorage.getItem('scie.reportFor.v1') || '{}'); if (v) m[t] = v; else delete m[t]; G.localStorage.setItem('scie.reportFor.v1', JSON.stringify(m)); } catch (x) { /* storage unavailable: the cover still updates */ }
    d.querySelectorAll('[data-cover-for]').forEach(c => { c.textContent = v ? `Prepared for ${v}` : c.dataset.coverFile; }); });
  function go(areaId, subId) {
    if (areaId === 'settings') { st.area = 'settings'; st.sub = 'thresholds'; openOriginal('Settings', true); return; }
    if (areaId !== st.area) { st.filters = {}; U.resetRows(); } // filters and 'show all rows' reset between areas (never global)
    st.area = areaId; st.sub = subId; st.mode = 'new';
    d.body.classList.remove('scie-adv');
    closeItem(); draw();
    if (view.scrollIntoView && G.matchMedia && G.matchMedia('(max-width:820px)').matches) view.scrollIntoView({ block: 'start' });
  }
  function openOriginal(tab, keepArea) {
    const b = d.querySelector(`#nav [data-t="${tab}"]`);
    st.mode = 'adv'; d.body.classList.add('scie-adv');
    if (!keepArea) st.area = st.area; // the area stays highlighted only for Settings, which uses the original form
    if (b) b.click();
    drawSide(source() || { R: {} });
  }
  function closeItem() { if (panel) { panel.classList.remove('scie-open'); panel.innerHTML = ''; } }

  /* Item detail: existing values of one item, grouped; presentation only. */
  function openItem(id) {
    const S = source(); if (!S) return;
    const x = S.R.fg.find(i => i.id === id) || S.R.rm.find(i => i.id === id);
    if (!x) return;
    const isFG = S.R.fg.includes(x), m = S.mrp.find(r => r.x && r.x.id === id), fc = S.fc[id], cr = S.cred && S.cred[id], sup = x.sup ? S.R.sup.find(s => s.id === x.sup) : null;
    const row = (l, v, f) => `<dt>${esc(l)}</dt><dd>${v === undefined ? '–' : F.show(v, f)}</dd>`;
    const sec = (t, ...rows) => (rows.length ? `<h4>${esc(t)}</h4><dl>${rows.join('')}</dl>` : '');
    panel.innerHTML = `<button type="button" class="scie-btn scie-ghost" data-close-item="1">Close</button>
      <h3>${esc(x.id)} · ${esc(x.name || '')}</h3><p>${F.risk(x.sev)} ${x.why ? esc(x.why) : ''}</p>
      ${sec('Stock position', row('Available', x.av, 'n0'), row('Position', x.pos, 'n0'), row('Physical on hand', x.oh, 'n0'), row('Allocated', x.al, 'n0'), row('Cover (days)', x.cover, 'n1'), row('Value', x.val, '£'), row('Health score', x.score, 'n0'), row('Health category', x.cat))}
      ${sec('Reorder policy', row('Lead time (days)', x.lt, 'n1'), row('Lead-time source', x.ltSrc), row('Safety stock (workbook)', x.ss, 'n0'), row('Safety stock (recommended)', x.ssR, 'n0'), row('ROP (workbook)', x.rop, 'n0'), row('ROP (recommended)', x.ropR, 'n0'), row('Policy check', x.verdict), row('ABC / XYZ', `${x.abc || '–'} / ${x.xyz || '–'}`))}
      ${isFG && fc ? sec('Demand forecast', row('Method', fc.meth), row('Next 3 months', fc.s3, 'n0'), row('Next 6 months', fc.s6, 'n0'), row('Next 12 months', fc.s12, 'n0'), row('Trend', fc.trend)) : ''}
      ${isFG && cr ? sec('Forecast accuracy', row('Accuracy %', cr.acc, 'n1'), row('Bias %', cr.bias, 'n1'), row('Verdict', cr.verdict), row('Confidence', cr.conf)) : ''}
      ${m ? sec('What to buy (MRP)', row('Status', m.st), row('Net requirement', m.net, 'n0'), row('Suggested quantity', m.qty, 'n0'), row('Value', m.val, '£'), row('Order by', m.by)) : ''}
      ${sup ? sec('Supplier', row('Supplier', `${sup.id} · ${sup.name}`), row('Score', sup.score, 'n0'), row('Risk class', sup.cat), row('On-time %', sup.otd, 'n1'), row('Fill %', sup.fill, 'n1')) : ''}
      ${sec('Excess stock', row('Stock class', CGShared.clsText(x)), row('Uncommitted', x.uncomm, 'n0'), row('Potential excess value', x.exVal, '£'))}
      ${sec('Confidence', row('Confidence', x.conf), row('Basis', x.confWhy), row('Suggested action', x.act))}
      <p class="scie-note">All values come from the engine for this item; nothing here is recalculated. Unknown values are shown as "Unavailable".</p>`;
    panel.classList.add('scie-open');
    const c = panel.querySelector('[data-close-item]'); if (c && c.focus) c.focus();
  }

  function onClick(e) {
    const t = e.target.closest ? e.target : null; if (!t) return;
    const navT = t.closest('#nav [data-t]');
    if (navT) { enterAdv(); return; }
    const goEl = t.closest('[data-go]'); if (goEl) { const [a, s] = goEl.dataset.go.split('/'); go(a, s); return; }
    if (t.closest('[data-adv]')) { openOriginal((d.querySelector('#nav .on') || {}).dataset ? d.querySelector('#nav .on').dataset.t : 'Overview'); return; }
    const orig = t.closest('[data-orig]'); if (orig) { openOriginal(orig.dataset.orig); return; }
    const kp = t.closest('[data-drill]'); if (kp) { try { const dr = JSON.parse(kp.dataset.drill), a = (allAreas(source()).find(x => x.area === dr.area) || {}); if (a.id) { go(a.id, dr.view || a.subs[0].id); if (dr.filter) { const f = st.filters[a.id] || (st.filters[a.id] = {}); if (dr.filter.type) f.type = dr.filter.type; draw(); } } } catch (err) { /* ignore malformed drill */ } return; }
    /* Stage 3B Phase 3: a duplicate-month decision. Saved by the engine wrapper; the analysis is re-run here (app.js run(), as for a new workbook) so every screen and the Advanced view use it. */
    /* saved decisions: use a related workbook's matching decisions; download all decisions as a file */
    const dm = msg => { (st.filters[st.area] || (st.filters[st.area] = {})).dgMsg = msg; };
    const ad = t.closest('[data-dup-adopt]'); if (ad && typeof CGEngine !== 'undefined' && CGEngine.duplicates) { try { const r = CGEngine.duplicates.adopt(ad.dataset.dupAdopt); dm(`${r.adopted} earlier decision(s) now apply to this workbook${r.saved ? '' : ' for this session only (this browser cannot save them)'}.`); if (typeof G.run === 'function') G.run(); } catch (err) { dm(`Those decisions could not be used: ${(err && err.message) || err}`); } draw(); return; }
    if (t.closest('[data-dup-export]') && typeof CGEngine !== 'undefined' && CGEngine.duplicates) { try { const b = new G.Blob([CGEngine.duplicates.exportText()], { type: 'application/json' }), u = G.URL.createObjectURL(b), a = G.document.createElement('a'); a.href = u; a.download = `scie-duplicate-decisions-${new Date().toISOString().slice(0, 10)}.json`; G.document.body.appendChild(a); a.click(); a.remove(); G.setTimeout(() => G.URL.revokeObjectURL(u), 1000); dm('Decisions file downloaded. Keep it to restore your decisions in another browser or after this browser\'s data is cleared.'); } catch (err) { dm(`The decisions file could not be made: ${(err && err.message) || err}`); } draw(); return; }
    const dup = t.closest('[data-dup]'); if (dup && typeof CGEngine !== 'undefined' && CGEngine.duplicates) { const q = dup.dataset; try { if (q.choice === 'forget') CGEngine.duplicates.forget(q.dup); else CGEngine.duplicates.decide(q.dup, q.choice, q.fp); if (typeof G.run === 'function') G.run(); } catch (err) { if (G.console) G.console.error(err); } draw(); return; }
    /* Stage 3C Phase 1 D: the blank-month answer and per-product overrides (preview: demand profiles only; nothing is re-run) */
    const bm = msg => { (st.filters[st.area] || (st.filters[st.area] = {})).blMsg = msg; };
    const ba = t.closest('[data-blank-answer]'); if (ba && typeof CGEngine !== 'undefined' && CGEngine.blanks) { try { const c = ba.dataset.blankAnswer, r = CGEngine.blanks.answer(c === 'clear' ? null : c); bm(`${c === 'clear' ? 'Answer cleared: blank months are treated as unknown.' : 'Answer recorded.'}${r.saved ? '' : ' This browser cannot save it: it lasts until the page is closed.'}`); } catch (err) { bm(`The answer could not be recorded: ${(err && err.message) || err}`); } draw(); return; }
    const bad = t.closest('[data-blank-adopt]'); if (bad && typeof CGEngine !== 'undefined' && CGEngine.blanks) { try { const r = CGEngine.blanks.adopt(bad.dataset.blankAdopt); bm(`Earlier answers used: ${r.general ? 'the general answer and ' : ''}${r.overrides} product answer(s). Answers you had already given here were kept.${r.saved ? '' : ' This browser cannot save them: they last until the page is closed.'}`); } catch (err) { bm(`The answers could not be used: ${(err && err.message) || err}`); } draw(); return; }
    const bo = t.closest('[data-blank-override]'); if (bo && typeof CGEngine !== 'undefined' && CGEngine.blanks) { try { const c = bo.dataset.choice, r = CGEngine.blanks.override(bo.dataset.blankOverride, c === 'follow' ? null : c); bm(`${c === 'follow' ? 'This product now follows your general answer.' : 'Answer recorded for this product.'}${r.saved ? '' : ' This browser cannot save it: it lasts until the page is closed.'}`); } catch (err) { bm(`The answer could not be recorded: ${(err && err.message) || err}`); } draw(); return; }
    if (t.closest('[data-p3c-capture]') && typeof CGEngine !== 'undefined' && CGEngine.history) { const f = st.filters[st.area] || (st.filters[st.area] = {}); try { f.p3cMsg = H3.capture(); } catch (err) { f.p3cMsg = `Could not add to the history: ${(err && err.message) || err}`; } draw(); return; }
    if (t.closest('[data-p3c-download-v1]') && H3.file) { const f = st.filters[st.area] || (st.filters[st.area] = {}); H3.download(true).then(m => { f.p3cMsg = `Copy for older SCIE versions: ${m} It holds the forecast history only (no status signals or statements).`; draw(); }, err => { f.p3cMsg = `Download failed: ${(err && err.message) || err}`; draw(); }); return; }
    if (t.closest('[data-p3c-download]') && H3.file) { const f = st.filters[st.area] || (st.filters[st.area] = {}); H3.download().then(m => { f.p3cMsg = m; draw(); }, err => { f.p3cMsg = `Download failed: ${(err && err.message) || err}`; draw(); }); return; }
    const set = t.closest('[data-set]'); if (set) { const [k, v] = set.dataset.set.split('='); (st.filters[st.area] || (st.filters[st.area] = {}))[k] = v; draw(); return; }
    const ra = t.closest('[data-rows-all]');
    if (ra) { U.showAllRows(ra.dataset.rowsAll); draw(); return; }
    if (t.closest('[data-filter-clear]')) { const f = st.filters[st.area] || {}; const keep = f.type; st.filters[st.area] = keep ? { type: keep } : {}; draw(); return; }
    if (t.closest('[data-close-item]')) { closeItem(); return; }
    const tr = t.closest('#scie-view tr[data-item]'); if (tr) { openItem(tr.dataset.item); return; }
    const act = t.closest('[data-act]');
    if (act && act.dataset.act === 'print-overview') { d.body.classList.add('scie-print-findings', 'scie-print-overview'); const done = () => { d.body.classList.remove('scie-print-findings', 'scie-print-overview'); G.removeEventListener('afterprint', done); }; G.addEventListener('afterprint', done); G.setTimeout(() => G.print(), 50); return; }
    if (act && act.dataset.act === 'recheck') { const r = Rec.get(act.dataset.rec), f = st.filters[st.area] || (st.filters[st.area] = {}); if (r) { f.recheck = r; f.doc = 'compare'; f.recMsg = ''; } else f.recMsg = 'That record is no longer stored in this browser.'; draw(); G.scrollTo && G.scrollTo(0, 0); return; }
    if (act && act.dataset.act === 'recheck-demo') { const f = st.filters[st.area] || (st.filters[st.area] = {}), S0 = source(); const use = r => { if (!S0 || !S0.shared.recheckValid(r)) { f.recMsg = 'The demonstration record could not be loaded.'; draw(); return; } f.recheck = r; f.doc = 'compare'; f.recMsg = ''; draw(); G.scrollTo && G.scrollTo(0, 0); };
      /* loaded as a script, not fetched: a fetch did not complete inside the artifact viewer on a phone, and browsers block it for a local file */
      if (G.SCIE_DEMO_EARLIER) { use(G.SCIE_DEMO_EARLIER); return; } const e = d.createElement('script'); e.src = 'assets/demo/northstar-earlier-record-fictional.js'; e.onload = () => use(G.SCIE_DEMO_EARLIER); e.onerror = () => use(null); d.head.appendChild(e); return; }
    if (act && act.dataset.act === 'record-save') { Rec.download(source()); return; }
    if (act && (act.dataset.act === 'doc-diagnostic' || act.dataset.act === 'doc-close')) { const f0 = st.filters[st.area] || (st.filters[st.area] = {}); if (act.dataset.keep !== '1') f0.recheck = null; /* a comparison applies only when the report is opened from it */ f0.doc = act.dataset.act === 'doc-diagnostic' ? 'diagnostic' : ''; draw(); G.scrollTo && G.scrollTo(0, 0); return; }
    if (act && act.dataset.act === 'print-diagnostic') { view.querySelectorAll('.scie-finding details').forEach(e => { e.open = true; }); d.body.classList.add('scie-print-findings', 'scie-print-diagnostic'); const done = () => { d.body.classList.remove('scie-print-findings', 'scie-print-diagnostic'); G.removeEventListener('afterprint', done); }; G.addEventListener('afterprint', done); G.setTimeout(() => G.print(), 50); return; }
    if (act && act.dataset.act === 'print-findings') { view.querySelectorAll('.scie-finding details').forEach(e => { e.open = true; }); d.body.classList.add('scie-print-findings'); const done = () => { d.body.classList.remove('scie-print-findings'); G.removeEventListener('afterprint', done); }; G.addEventListener('afterprint', done); G.setTimeout(() => G.print(), 50); return; }
    if (act && act.dataset.act === 'print') { openOriginal('Summary'); G.setTimeout(() => G.print(), 50); return; }
    if (act && act.dataset.act === 'export') { if (typeof G.exportWorkbook === 'function') { G.exportWorkbook(); const s = view.querySelector('[data-export-status]'), m = d.getElementById('st'); if (s && m) s.textContent = m.textContent; } return; }
  }
  /* load a decisions file (Duplicates & gaps). The file is read here, in the screen layer; the engine call itself is synchronous. */
  function onDupFile(el) {
    const file = el.files && el.files[0], f = st.filters[st.area] || (st.filters[st.area] = {}); if (!file) return;
    file.text().then(text => { try { const r = CGEngine.duplicates.importText(text); f.dgMsg = `Decisions file loaded: ${r.added} decision(s) added or updated, ${r.kept} already up to date${r.saved ? '' : ' (this browser cannot save them: they last until the page is closed)'}. Decisions apply only where the records match exactly.`; if (typeof G.run === 'function') G.run(); } catch (err) { f.dgMsg = `Nothing was loaded: ${(err && err.message) || err}`; } draw(); }, () => { f.dgMsg = 'The file could not be read.'; draw(); });
  }
  /* Stage 3C preview: forecast history files (FORECAST_HISTORY_SPEC.md rule 13). The engine builds, evaluates and verifies the
     history synchronously (CGEngine.history); here, in the screen layer, the file is compressed with gzip (CompressionStream) and
     read back (DecompressionStream, recognised by its first two bytes), with plain JSON when a browser cannot compress. */
  const H3 = (() => { let file = null; const E = () => CGEngine.history;
    /* History V2 (Round 8): capture also records the upload's status signals (the file becomes version 2); a V1 copy can be
       downloaded for older SCIE versions, which refuse version-2 files rather than overwrite them */
    const v2line = m => (m.version === 2 ? `History format 2: ${m.signalSnapshots} signal snapshot(s), ${m.statusStatements} customer status statement(s). Older SCIE versions cannot read this file: use "Download a copy for older SCIE versions" if you need one.` : null);
    const state = () => { if (!file) return null; const m = E().summary(file); return { summary: `History: ${m.snapshots} snapshot(s), ${m.archived} archived, ${m.evaluations} evaluation record(s). Monitoring (advisory): ${m.biasAlerts} bias alert(s), ${m.deteriorating} product(s) with worsening accuracy.`, v2: v2line(m) }; };
    const capture = () => { const r = E().capture(file); file = r.file; let sg = ''; try { const g = E().v2.recordSignals(file); sg = g.added ? '; status signals recorded' : ''; } catch (err) { sg = `; status signals not recorded (${(err && err.message) || err})`; } const v = E().evaluate(file), a = E().archive(file, 12); return `${r.added ? 'Snapshot added' : 'This analysis is already in the history'}${sg}; ${v.added} new evaluation record(s)${v.superseded ? `, ${v.superseded} corrected` : ''}${a.archived ? `; ${a.archived} older snapshot(s) archived` : ''}.`; };
    const download = async (v1) => { const text = E().exportText(v1 ? E().v2.toV1(file) : file), name = `scie-forecast-history-${new Date().toISOString().slice(0, 10)}${v1 ? '-for-older-versions' : ''}`; let blob, ext;
      if (typeof G.CompressionStream === 'function') { blob = await new G.Response(new G.Blob([text]).stream().pipeThrough(new G.CompressionStream('gzip'))).blob(); ext = '.json.gz'; } else { blob = new G.Blob([text], { type: 'application/json' }); ext = '.json'; }
      const u = G.URL.createObjectURL(blob), a = G.document.createElement('a'); a.href = u; a.download = `${name}${ext}`; G.document.body.appendChild(a); a.click(); a.remove(); G.setTimeout(() => G.URL.revokeObjectURL(u), 1000);
      return ext === '.json' ? 'Downloaded as plain JSON: this browser cannot compress files.' : 'Downloaded (compressed with gzip).'; };
    const load = async fl => { const buf = new G.Uint8Array(await fl.arrayBuffer()); let text;
      if (buf[0] === 0x1f && buf[1] === 0x8b) { if (typeof G.DecompressionStream !== 'function') throw new Error('this browser cannot read compressed files; load the plain JSON version'); text = await new G.Response(new G.Blob([buf]).stream().pipeThrough(new G.DecompressionStream('gzip'))).text(); } else text = new G.TextDecoder().decode(buf);
      const r = E().importText(text); file = r.file; const w = r.verify2 || { signals: { verified: 0, unverified: [] }, events: { verified: 0, unverified: [], chainOK: true } }, v2 = file.version === 2 ? ` Format 2: ${w.signals.verified} signal snapshot(s) and ${w.events.verified} status statement(s) verified${w.signals.unverified.length || w.events.unverified.length || !w.events.chainOK ? '; SOME V2 RECORDS DO NOT VERIFY (they are not used)' : ''}.` : '';
      return `History loaded: ${r.verify.verified} record(s) verified${r.verify.unverified.length ? `, ${r.verify.unverified.length} UNVERIFIED (excluded from reports)` : ''}.${v2}`; };
    return { state, capture, download, load, get file() { return file; } }; })();
  G.CG3CHistory = Object.freeze({ state: () => H3.state() });
  function onInput(e) {
    const el = e.target;
    if (el && el.matches && el.matches('input[data-p3c-load]') && e.type === 'change' && el.files && el.files[0]) { const f = st.filters[st.area] || (st.filters[st.area] = {}); H3.load(el.files[0]).then(m => { f.p3cMsg = m; draw(); }, err => { f.p3cMsg = `The history file could not be loaded: ${(err && err.message) || err}`; draw(); }); try { el.value = ''; } catch (x) { /* ignore */ } return; }
    if (el && el.matches && el.matches('input[data-record-load]') && e.type === 'change' && el.files && el.files[0]) { const f = st.filters[st.area] || (st.filters[st.area] = {}); Rec.load(el.files[0], source(), r => { f.recheck = r; f.doc = 'compare'; f.recMsg = ''; draw(); }, m => { f.recMsg = m; draw(); }); return; }
    if (el && el.matches && el.matches('input[data-dup-import]') && e.type === 'change' && typeof CGEngine !== 'undefined' && CGEngine.duplicates) { onDupFile(el); return; } if (!el || !el.dataset || !el.dataset.filter || !el.closest('#scie-view')) return;
    if (e.type === 'input' && el.tagName === 'SELECT') return;
    const f = st.filters[st.area] || (st.filters[st.area] = {});
    f[el.dataset.filter] = el.value;
    const pos = el.selectionStart, key = el.dataset.filter;
    draw();
    const again = view.querySelector(`[data-filter="${key}"]`); if (again && again.tagName === 'INPUT') { again.focus(); if (again.setSelectionRange && pos !== null) again.setSelectionRange(pos, pos); }
  }

  /* Start when an analysis exists; redraw when a new analysis replaces it (recalculation or a new workbook). */
  function enterAdv() { st.mode = 'adv'; d.body.classList.add('scie-adv'); closeItem(); if (side) drawSide(source() || { R: {} }); }
  function sync() {
    /* CGEngine is a top-level const (engine-api.js), so it is a global name but not a window property */
    const r = typeof CGEngine !== 'undefined' && CGEngine.currentResult ? CGEngine.currentResult() : null;
    if (!r) return;
    if (!d.body.classList.contains('scie-on')) { build(); d.body.classList.add('scie-on'); draw(); return; }
    if (r !== st.last) draw();
  }
  /* Welcome screen (7 Dec 2026): the demonstration workbook (fictional, bundled with the app) goes through the same import path
     as a chosen file; the blank template is written here with SheetJS from the column list on the page. Nothing leaves the device. */
  const TPL = { 'Products': 'SKU,Product_Name,Product_Family,Unit_of_Measure,Standard_Cost_GBP,Selling_Price_GBP,Active_YN', 'Materials': 'Material_ID,Material_Name,Unit_of_Measure,Standard_Cost_GBP,Default_Supplier_ID,Lead_Time_Days,Minimum_Order_Qty,Active_YN', 'BOM': 'SKU,Material_ID,Qty_Per_Finished_Unit,Scrap_Factor_Pct', 'Demand History': 'Month_Start,SKU,Units_Sold,Customer_Orders,Forecast_Units', 'Inventory': 'Snapshot_Date,Item_Type,Item_ID,On_Hand_Qty,Allocated_Qty,On_Order_Qty,Reorder_Point_Qty,Safety_Stock_Qty,Unit_Cost_GBP,Location', 'Suppliers': 'Supplier_ID,Supplier_Name,Country,Standard_Lead_Time_Days,Payment_Terms,Active_YN', 'Purchase Orders': 'PO_ID,Supplier_ID,Material_ID,Order_Date,Promised_Date,Received_Date,Ordered_Qty,Received_Qty,Unit_Cost_GBP,PO_Status', 'Production Orders': 'Production_Order_ID,SKU,Planned_Start_Date,Planned_Finish_Date,Actual_Start_Date,Actual_Finish_Date,Planned_Qty,Completed_Qty,Production_Line_ID,Order_Status' };
  function welcome() {
    const demo = d.getElementById('demo'), tpl = d.getElementById('tpl'), inp = d.getElementById('f'), msg = d.getElementById('st');
    if (demo && inp) demo.addEventListener('click', () => {
      if (G.location && G.location.protocol === 'file:') { if (msg) msg.textContent = 'The demonstration needs the app to be opened from a web address. Choose the file assets/demo/northstar-demonstration-fictional.xlsx with "Load a workbook" instead.'; return; }
      if (msg) msg.textContent = 'Loading the demonstration business…'; demo.disabled = true;
      G.fetch('assets/demo/northstar-demonstration-fictional.xlsx').then(r => { if (!r.ok) throw new Error(String(r.status)); return r.blob(); })
        .then(b => { const file = new G.File([b], 'Northstar demonstration (fictional).xlsx'); return inp.onchange({ target: { files: [file] } }); })
        .catch(() => { if (msg) msg.textContent = 'The demonstration workbook could not be loaded. Choose it with "Load a workbook" instead (assets/demo).'; })
        .then(() => { demo.disabled = false; });
    });
    if (tpl) tpl.addEventListener('click', () => {
      const X = G.XLSX; if (!X) return; const wb = X.utils.book_new();
      Object.entries(TPL).forEach(([n, h]) => X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([h.split(',')]), n));
      X.writeFile(wb, 'SCIE-data-template.xlsx');
    });
  }
  /* Customer column matching (8 Dec 2026) lives with the import code: js/import/customer-matching.js, loaded here after the page */
  function loadMatching() { if (G.CGMap) return; const e = d.createElement('script'); e.src = 'js/import/customer-matching.js?v=3b-1'; e.async = false; d.head.appendChild(e); }
  /* Customer Resources, Stage 1 (12 Dec 2026): the template with instructions and the data requirements guide, both built from the
     matching screen's field list (js/resources/customer-resources.js, loaded after it so the field list is there first). */
  function loadResources() { if (G.CGResources) return; const e = d.createElement('script'); e.src = 'js/resources/customer-resources.js?v=s1-1'; e.async = false; d.head.appendChild(e); }
  const ready = () => G.CGResources && G.CGMap && G.CGMap.SPEC;
  function resources() {
    const box = d.getElementById('scie-req'), guide = d.querySelector('.scie-guide'), full = d.getElementById('tplFull'), msg = d.getElementById('st');
    const render = () => { if (!box || box.dataset.done || !ready()) return; const h = G.CGResources.guideHTML(G.CGMap.SPEC); if (h) { box.innerHTML = h; box.dataset.done = '1'; } };
    if (guide) guide.addEventListener('toggle', () => { if (guide.open) render(); });
    G.addEventListener && G.addEventListener('load', render);
    if (full) full.addEventListener('click', () => {
      if (!ready() || !G.XLSX) { if (msg) msg.textContent = 'The template is still loading. Please try again in a moment.'; return; }
      try { G.XLSX.writeFile(G.CGResources.buildTemplate(G.XLSX, G.CGMap.SPEC), 'SCIE-data-template.xlsx'); }
      catch (e) { if (msg) msg.textContent = 'The template could not be created in this browser. Use "Headings only" instead.'; }
    });
  }
  /* Hosted demonstration (8 Dec 2026): a copy published inside the Claude artifact viewer carries <meta name="scie-hosted-demo">.
     That viewer blocks printing and downloads, so those buttons are hidden there and a note says why. Nothing else changes. */
  function hosted() { if (d.querySelector('meta[name="scie-hosted-demo"]')) d.body.classList.add('scie-hosted'); }
  /* Customer cases, Stage 2 (owner approval 12 Dec 2026). With ?case=<id> in the address, every SCIE browser-storage key ("scie.*")
     is kept under that case ("scie.case.<id>.*"), so matching, decisions, record files and the report name never mix between
     customers. Installed before anything reads storage. Off outside the consultant workspace addresses (js/cases/cases.js). */
  function scopeStorage() {
    let id = '';
    try { id = new G.URLSearchParams(G.location.search).get('case') || ''; } catch (e) { id = ''; }
    if (!/^CG-[0-9]{8}-[A-Z0-9]{4}$/.test(id)) return;
    let ls; try { ls = G.localStorage; } catch (e) { return; }
    const P = Object.getPrototypeOf(ls), get = P.getItem, set = P.setItem, rem = P.removeItem;
    const map = k => (typeof k === 'string' && k.indexOf('scie.') === 0 && k.indexOf('scie.case.') !== 0 && k.indexOf('scie.ws.') !== 0 ? `scie.case.${id}.${k.slice(5)}` : k);
    P.getItem = function (k) { return get.call(this, this === ls ? map(k) : k); };
    P.setItem = function (k, v) { return set.call(this, this === ls ? map(k) : k, v); };
    P.removeItem = function (k) { return rem.call(this, this === ls ? map(k) : k); };
    G.CGCaseScope = Object.freeze({ id });
  }
  function loadCases() { if (G.CGCases) return; const e = d.createElement('script'); e.src = 'js/cases/cases.js?v=s2-1'; e.async = false; d.head.appendChild(e); }
  function start() {
    hosted();
    loadCases();
    loadMatching();
    loadResources();
    welcome();
    resources();
    build();
    const app = d.getElementById('app');
    const nav = d.getElementById('nav');
    if (G.MutationObserver) { if (app) new G.MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['hidden'] }); if (nav) new G.MutationObserver(sync).observe(nav, { childList: true }); }
    sync();
  }
  G.CGShell = Object.freeze({ go, state: () => JSON.parse(JSON.stringify({ area: st.area, sub: st.sub, mode: st.mode, filters: st.filters })), openItem });
  scopeStorage();
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
})(typeof window !== 'undefined' ? window : globalThis);
