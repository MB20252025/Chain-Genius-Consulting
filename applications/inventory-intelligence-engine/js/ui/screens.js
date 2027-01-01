/* Stage 3B (23 Nov 2026): the screens of the approved navigation (SCIE-NAVIGATION-AND-SCREEN-SPEC-v1).
 * Each screen is drawn from view-models (CGVM) with the shared components (CGUI). Screens select, filter and lay out;
 * they never calculate (tests/test-view-contract.js). Bespoke layouts: Overview, Inventory. Every other subsection uses
 * the generic layout (its KPIs, charts, tables and recommendations) until its bespoke layout is built.
 * ctx: { S, area, sub, filters (this area's filters only), set(key, value) }. */
(function (G) {
  'use strict';
  const V = G.CGVM, U = G.CGUI, F = G.CGFmt, esc = F.esc;
  const pick = (vms, id) => vms.find(v => v.id === id);
  /* What this workbook does not contain (11 Dec 2026). Selection only: whether a list is empty or the engine's reconciliation
     status says there were no purchase orders. A business that buys and sells finished products (retail, wholesale, a pet shop)
     has no materials, so material screens explain that instead of showing empty charts and tables. */
  const noMaterials = S => !(V.at(S, 'R.rm') || []).length;
  const noProdOrders = S => !(V.at(S, 'R.pr') || []).length;
  const noPOs = S => /no purchase orders/.test(String(V.at(S, 'R.po.status') || ''));
  const scopeNote = (title, text) => `<div class="scie-warn scie-scope" role="note"><b>${esc(title)}</b> ${esc(text)}</div>`;
  const head = (title, intro, orig) => `<div class="scie-head"><div><h2>${esc(title)}</h2>${intro ? `<p>${esc(intro)}</p>` : ''}</div>${orig && orig.length ? `<div class="scie-orig">${orig.map(t => `<button type="button" class="scie-btn scie-ghost" data-orig="${esc(t)}">See original tab: ${esc(t)}</button>`).join(' ')}</div>` : ''}</div>`;
  const grid = (...parts) => `<div class="scie-grid">${parts.join('')}</div>`;
  const kpis = list => `<div class="scie-kpis">${list.join('')}</div>`;
  const FMT_EX = { unc: 'n0', oh: 'n0', alShown: 'n0', usable: 'n0', valShown: '£', msl: 'n0', cover: 'n1', exVal: '£', name: 'text', cls: 'text', act: 'text', id: 'text' };
  const FMT_ITEM = { av: 'n0', pos: 'n0', cover: 'n1', lt: 'n1', ss: 'n0', rop: 'n0', ssR: 'n0', ropR: 'n0', m: 'n1', exposed: '£', val: '£', exVal: '£', oh: 'n0', al: 'n0', uncomm: 'n0', score: 'n0', n: 'n0', p: 'n1', c: 'n1', pv: 'n1', inv: 'n0', po: 'n0', gap: 'n0', net: 'n0', qty: 'n0', d: 'n2', planned: 'n0', actual: 'n0', att: 'n1', wAtt: 'n1', exQ: 'n0', lateN: 'n0', late: 'n1', slip: 'n1', nQ: 'n0', otd: 'n1', fill: 'n1', risk: 'n0', mats: 'n0' };
  const TONES = ['navy', 'green', 'blue', 'orange', 'purple', 'teal'];

  /* Filters (spec v1 §10.7): rows are kept or dropped by existing fields only. */
  function applyFilters(vm, f) {
    if (!vm) return [];
    return vm.rows.filter(r => {
      const x = r.ref || {};
      if (f.sev === 'na' && !(x.sev === null || x.sev === undefined)) return false;
      if (f.sev && f.sev !== 'na' && String(x.sev) !== f.sev) return false;
      if (f.grp && x.grp !== f.grp) return false;
      if (f.q && !`${x.id || ''} ${x.name || ''}`.toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    });
  }
  const groups = vm => (vm ? [...new Set(vm.rows.map(r => r.ref && r.ref.grp).filter(Boolean))].sort() : []);
  function filterBar(f, vm, extra) {
    const opt = (v, l, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`;
    return `<div class="scie-filters" role="group" aria-label="Filters">${extra || ''}
      <label>Risk <select data-filter="sev">${opt('', 'All', f.sev || '')}${opt('3', 'Critical', f.sev)}${opt('2', 'High', f.sev)}${opt('1', 'Medium', f.sev)}${opt('0', 'Low', f.sev)}${opt('na', 'Not Assessed', f.sev)}</select></label>
      <label>Group <select data-filter="grp">${opt('', 'All', f.grp || '')}${groups(vm).map(g => opt(g, g, f.grp)).join('')}</select></label>
      <label>Search <input type="search" data-filter="q" value="${esc(f.q || '')}" placeholder="Item code or name" size="16"></label>
      <button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>`;
  }

  /* ---- generic layout: every view-model of a subsection, in contract order ----------------------------------------- */
  function generic(ctx, vms, intro) {
    const k = vms.filter(v => v.kind === 'kpi');
    const charts = vms.filter(v => v.kind === 'bar' || v.kind === 'line');
    const tables = vms.filter(v => v.kind === 'table');
    const rec = vms.filter(v => v.kind === 'recommendation');
    const tone = new Map(k.map((v, i) => [v.id, TONES[i] || 'navy']));
    return `${head(ctx.sub.label, intro, ctx.sub.original)}
      ${k.length ? kpis(k.map(v => U.kpi(v, tone.get(v.id), 'chart'))) : ''}
      ${grid(charts.map(v => U.panel({ id: v.id, title: v.title, q: v.question, icon: 'chart', span: charts.length > 1 ? 'scie-span-6' : 'scie-span-12', body: U.chart(v, { horizontal: v.labels.length > 8, band: v.kind === 'line' ? 1 : 0 }), badges: U.badges(v) })).join('')
,
        rec.map(v => U.panel({ id: v.id, title: v.title, q: v.question, icon: 'bulb', body: U.recs(v), badges: U.badges(v) })).join(''),
        tables.map(v => U.panel({ id: v.id, title: v.title, q: v.question, icon: 'table', body: U.table(v, { fmt: FMT_ITEM, items: true }), badges: U.badges(v) })).join(''))}`;
  }

  /* Financial safeguards (owner approval 12 Dec 2026, KNOWN-LIMITATIONS 32a-c): the headline tiles take the safeguarded figures from
     CGShared.safeguards() (computed there, never here), and a visible note says what is qualified or withheld and why. */
  const SGd = S => (S.shared && typeof S.shared.safeguards === 'function' ? S.shared.safeguards() : null);
  function guardKpi(S, vm) {
    const G = SGd(S);
    if (!vm || !G) return vm;
    if (vm.id === 'ov-excess' && G.excess.changed) return Object.assign({}, vm, {
      value: G.excess.valued ? G.excess.value : null,
      title: G.excess.excludedRM ? 'Potential excess value (products only)' : 'Potential excess value',
      completeness: G.excess.lowerBound && G.excess.valued ? { status: 'partial', included: G.excess.valued, of: G.excess.ofAll, reasons: G.notes } : (G.excess.valued ? vm.completeness : { status: 'unavailable', reasons: ['no unit costs were supplied for the items with excess stock'] }) });
    if (vm.id === 'ov-order-now' && (G.bom.level === 'warn' || G.bom.level === 'withhold')) return Object.assign({}, vm, { title: 'Materials needing action now (may be understated)' });
    if (vm.id === 'ov-order-now' && G.bom.level === 'nobom') return Object.assign({}, vm, { value: null, title: 'Materials needing action now (not assessed: no bill of materials)', completeness: { status: 'unavailable', reasons: ['no bill of materials was supplied'] } });
    return vm;
  }
  const guardNote = S => { const G = SGd(S); return G && G.notes.length ? `<div class="scie-safeguard-note"><b>Read these figures with care:</b><ul>${G.notes.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''; };

  /* ---- Overview: executive dashboard ----------------------------------------------------------------------------------- */
  function overview(ctx) {
    const S = ctx.S, vms = V.forSub(S, 'overview', 'dashboard'), v = id => pick(vms, id);
    const demo = V.at(S, 'R.demo'), title = String(V.at(S, 'R.title') || 'Loaded workbook');
    /* first-customer readiness (12 Dec 2026): the Health Check names the customer (the same name the consultant types for the
       Diagnostic cover) and its date of issue */
    const forName = (() => { try { return (JSON.parse(G.localStorage.getItem('scie.reportFor.v1') || '{}'))[title] || ''; } catch (e) { return ''; } })(), issued = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    return `${head('Executive dashboard', `Snapshot analysis of the loaded workbook${demo ? ' (demonstration data: simulated, not a real client)' : ''}. Every figure is calculated by the engine; select a card to see the detail behind it.`, ['Overview'])}
      <div class="scie-actions"><button type="button" class="scie-btn" data-act="print-overview">Print Health Check (PDF)</button> <label class="scie-report-for-input">Customer name for the Health Check <input type="text" data-report-for="${esc(title)}" value="${esc(forName)}" maxlength="120" placeholder="for example Smith Engineering Ltd"></label></div><p class="scie-hosted-note">This online demonstration runs inside a viewer that blocks printing and downloads. The Health Check prints from SCIE itself.</p>
      <div class="scie-printonly"><h2>SCIE Health Check</h2><p class="scie-report-for" data-cover-for data-cover-file="${esc(title)}">${forName ? `Prepared for ${esc(forName)}` : esc(title)}</p><p>Issued: ${esc(issued)} · Prepared by Chain Genius Consulting</p><p>A short summary of the loaded workbook${demo ? ' (demonstration data: simulated, not a real client)' : ''}: inventory position, the findings that need attention first, and the money involved. Money figures are exposure, purchasing value or an upper bound, never losses or savings. SCIE suggests; the business decides.</p></div>
      ${kpis([U.kpi(v('ov-value'), 'navy', 'value'), U.kpi(v('ov-high-risk'), 'orange', 'alert'), U.kpi(guardKpi(S, v('ov-excess')), 'purple', 'box'), noMaterials(S) ? '' : U.kpi(guardKpi(S, v('ov-order-now')), 'blue', 'cart'), U.kpi(v('ov-sup-high'), 'red', 'handshake'), U.kpi(v('ov-dq-high'), 'teal', 'db')])}${guardNote(S)}
      ${grid(U.panel({ id: 'ov-findings', title: 'What needs attention first', q: 'The top five priority findings, most urgent first.', icon: 'bulb', body: `${findingCards(v('ov-findings'), 0, false, true)}<button type="button" class="scie-btn" data-go="scenarios/recommendations">All priority findings</button>` }))}
      ${grid(
        U.panel({ id: 'ov-health', title: 'Overall stock health', q: v('ov-health').question, icon: 'heart', span: 'scie-span-4', body: `${U.ring(v('ov-health'), 'health score')}<p class="scie-note">${esc(v('ov-health').provenance.basis)}</p><button type="button" class="scie-link" data-go="inventory/health">Stock health &amp; ABC →</button>`, badges: U.badges(v('ov-health')) }),
        U.panel({ id: 'ov-risk-mix', title: 'Items by risk class', q: v('ov-risk-mix').question, icon: 'alert', span: 'scie-span-4', body: U.chart(v('ov-risk-mix'), { type: 'doughnut', riskColours: true }) }),
        U.panel({ id: 'ov-value-split', title: 'Inventory value by type', q: v('ov-value-split').question, icon: 'value', span: 'scie-span-4', body: `${U.chart(v('ov-value-split'))}<p class="scie-note">Shortage value: ${F.show(v('ov-shortage').value, '£')} · Items analysed: ${F.show(v('ov-items').value)}</p>` })
      )}
      ${grid(
        U.panel({ id: 'ov-top-fg', title: 'Highest-risk products', q: 'Ranked as on the original Overview: risk, then lowest cover.', icon: 'alert', span: 'scie-span-6', body: U.table(v('ov-top-fg'), { fmt: FMT_ITEM, items: true }) }),
        (noMaterials(S) ? '' : U.panel({ id: 'ov-top-rm', title: 'Highest-risk materials', q: 'Ranked as on the original Overview: risk, then lowest cover.', icon: 'alert', span: 'scie-span-6', body: U.table(v('ov-top-rm'), { fmt: FMT_ITEM, items: true }) }))
      )}
      ${grid(
        U.panel({ id: 'ov-recs', title: 'Recommended actions', q: 'The first three of the management summary\'s prioritised recommendations.', icon: 'bulb', span: 'scie-span-8', body: `${U.recs(v('ov-recs'))}<button type="button" class="scie-btn" data-go="scenarios/recommendations">All recommendations</button>` }),
        U.panel({ id: 'ov-confidence', title: 'How much can you rely on this?', q: 'Confidence by area of the analysis.', icon: 'db', span: 'scie-span-4', body: `${U.confList(v('ov-confidence'))}<button type="button" class="scie-link" data-go="data/confidence">What would raise confidence →</button>` })
      )}
      ${grid(
        U.panel({ id: 'ov-family', title: 'Value by product family', icon: 'value', span: 'scie-span-6', body: U.chart(v('ov-family'), { horizontal: true }) }),
        (noMaterials(S) ? '' : U.panel({ id: 'ov-group', title: 'Value by material group', icon: 'value', span: 'scie-span-6', body: U.chart(v('ov-group'), { horizontal: true }) })),
        U.panel({ id: 'ov-cover-fg', title: 'Stock cover: finished goods', q: 'Products by days of cover (available ÷ daily demand).', icon: 'chart', span: 'scie-span-6', body: U.chart(v('ov-cover-fg')) }),
        (noMaterials(S) ? '' : U.panel({ id: 'ov-cover-rm', title: 'Stock cover: raw materials', q: 'Materials by days of cover.', icon: 'chart', span: 'scie-span-6', body: U.chart(v('ov-cover-rm')) })),
        U.panel({ id: 'ov-sup-risk', title: 'Supplier risk', q: v('ov-sup-risk').question, icon: 'handshake', span: 'scie-span-12', body: noPOs(S) ? scopeNote('No purchase orders supplied.', 'Supplier delivery performance is measured from purchase orders, so suppliers cannot be scored. Ask for open and recent purchase orders (see Data Management › Client questions).') : U.table(v('ov-sup-risk'), { fmt: FMT_ITEM }) })
      )}
      <div class="scie-strip"><b>${F.show(v('ov-high-risk').value)} item${v('ov-high-risk').value === 1 ? '' : 's'} at high or critical risk${noMaterials(S) ? '' : ` · ${F.show(v('ov-order-now').value)} materials to order now`}</b><span>Stock snapshot ${esc(String(V.at(S, 'R.snap') instanceof Date ? V.at(S, 'R.snap').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : ''))} · calculated in your browser; your file never leaves this device.</span>${RACK}</div>`;
  }
  const RACK = '<svg class="scie-rack" viewBox="0 0 260 80" aria-hidden="true" fill="none" stroke="#436c47" stroke-width="2"><path d="M20 78V8M90 78V8M160 78V8M230 78V8M20 28h70M20 52h70M90 28h70M90 52h70M160 28h70M160 52h70"/><rect x="28" y="12" width="22" height="14"/><rect x="56" y="34" width="26" height="16"/><rect x="98" y="12" width="18" height="14"/><rect x="122" y="34" width="30" height="16"/><rect x="168" y="12" width="26" height="14"/><rect x="200" y="56" width="22" height="20"/><rect x="34" y="58" width="20" height="18"/></svg>';

  /* ---- Inventory ---------------------------------------------------------------------------------------------------------- */
  function stock(ctx) {
    const S = ctx.S, f = ctx.filters, type = f.type === 'RM' ? 'RM' : 'FG', vms = V.forSub(S, 'inventory', 'stock'), v = id => pick(vms, id);
    const P = type === 'FG' ? 'fg' : 'rm', items = v(`${P}-items`), rows = applyFilters(items, f);
    const seg = `<span class="scie-seg" role="group" aria-label="Item type"><button type="button" data-set="type=FG" aria-pressed="${type === 'FG'}">Products</button><button type="button" data-set="type=RM" aria-pressed="${type === 'RM'}">Materials</button></span>`;
    return `${head('Stock position', 'What each product or material holds, how long it lasts and whether it will run short. Risk is driven by the policy selected in Settings; both policies are on Safety stock & reorder points.', [type === 'FG' ? 'Finished goods' : 'Materials'])}
      ${kpis([U.kpi(v(`${P}-count`), 'navy', 'box'), U.kpi(v(`${P}-high-risk`), 'orange', 'alert'), U.kpi(v(`${P}-value`), 'green', 'value')])}
      ${grid(U.panel({ id: `${P}-cover-lt`, title: v(`${P}-cover-lt`).title, q: v(`${P}-cover-lt`).question, icon: 'chart', body: U.chart(v(`${P}-cover-lt`), { horizontal: true, xtall: true }), badges: U.badges(v(`${P}-cover-lt`)) }))}
      ${grid(U.panel({ id: `${P}-items`, title: type === 'FG' ? 'Products' : 'Materials', q: `Showing ${F.show(rows.length)} of ${F.show(items.rows.length)}. Select a row for the item's full detail.`, icon: 'table', body: `${filterBar(f, items, seg)}${U.table(items, { rows, fmt: FMT_ITEM, items: true, empty: 'No items match these filters.' })}`, badges: U.badges(items) }))}`;
  }
  function health(ctx) {
    const S = ctx.S, vms = V.forSub(S, 'inventory', 'health'), v = id => pick(vms, id);
    return `${head('Stock health & ABC', 'How healthy each item\'s stock position is (100 minus penalty points), and where annual value concentrates.', ['Health'])}
      ${grid(
        U.panel({ id: 'he-overall', title: 'Overall health', q: v('he-overall').question, icon: 'heart', span: 'scie-span-4', body: `${U.ring(v('he-overall'), 'average score')}<p class="scie-note">Items without a score: ${F.show(v('he-not-assessed').value)}</p>`, badges: U.badges(v('he-overall')) }),
        U.panel({ id: 'he-categories', title: 'Items by health category', q: v('he-categories').question, icon: 'chart', span: 'scie-span-8', body: U.chart(v('he-categories')) })
      )}
      ${grid(
        U.panel({ id: 'he-abc-fg-chart', title: 'ABC: products', q: v('he-abc-fg').provenance.basis, icon: 'chart', span: 'scie-span-6', body: `${U.chart(v('he-abc-fg-chart'))}${U.table(v('he-abc-fg'), { fmt: FMT_ITEM })}` }),
        U.panel({ id: 'he-abc-rm-chart', title: 'ABC: materials', q: v('he-abc-rm').provenance.basis, icon: 'chart', span: 'scie-span-6', body: `${U.chart(v('he-abc-rm-chart'))}${U.table(v('he-abc-rm'), { fmt: FMT_ITEM })}` })
      )}
      ${grid(
        U.panel({ id: 'he-items', title: 'Lowest-scoring products', icon: 'table', span: 'scie-span-6', body: U.table(v('he-items'), { rows: v('he-items').rows.slice(0, 12), fmt: FMT_ITEM, items: true }) }),
        U.panel({ id: 'he-items-rm', title: 'Lowest-scoring materials', icon: 'table', span: 'scie-span-6', body: U.table(v('he-items-rm'), { rows: v('he-items-rm').rows.slice(0, 12), fmt: FMT_ITEM, items: true }) })
      )}`;
  }
  function excess(ctx) {
    const S = ctx.S, vms = V.forSub(S, 'inventory', 'excess'), v = id => pick(vms, id);
    return `${head('Excess & dead stock', 'Capital tied up in stock the business does not need. Potential excess is an upper bound, not a saving.', ['Excess & dead stock'])}
      ${kpis([U.kpi(v('ex-listed-value'), 'purple', 'box'), U.kpi(v('ex-uncommitted'), 'navy', 'value'), U.kpi(v('ex-physical'), 'teal', 'db'), U.kpi(v('ex-listed'), 'blue', 'table'), U.kpi(v('ex-negative'), 'orange', 'alert')])}
      <p class="scie-note">Only stock not committed to orders can be dead stock. Uncommitted = the larger of physical and usable on-hand, minus allocated; it is shown only when the allocation is known. Negative on-hand is a flag to check the stock record, never a negative £ value.</p>
      ${grid(U.panel({ id: 'ex-classes', title: 'Listed items by stock class', q: v('ex-classes').question, icon: 'chart', span: 'scie-span-4', body: U.chart(v('ex-classes')) }),
        U.panel({ id: 'ex-items', title: 'Items listed', q: 'Not Assessed first, then highest stock value, as on the original tab.', icon: 'table', span: 'scie-span-8', body: U.table(v('ex-items'), { fmt: FMT_EX, items: true, empty: 'No item is listed as excess or dead stock.' }) }))}`;
  }


  /* ---- utility areas ------------------------------------------------------------------------------------------------------- */
  function reportScreen(ctx) {
    if ((ctx.filters || {}).doc === 'diagnostic') return diagnostic(ctx);
    if ((ctx.filters || {}).doc === 'compare' && (ctx.filters || {}).recheck) return compareDoc(ctx);
    const vms = V.forSub(ctx.S, 'scenarios', 'recommendations');
    /* P3 (owner, 11 Dec 2026): the Diagnostic report is the customer document. The older management summary stays available,
       unchanged, for internal use only. */
    return `${head('Reports', 'The Diagnostic report is the document for the customer. The older management summary remains available below for internal use.', ['Summary'])}
      ${grid(U.panel({ title: 'Diagnostic report (for the customer)', icon: 'reports', body: '<p class="scie-note">The paid SCIE analysis as one document for the customer: cover, headline figures, every priority finding in full, how far to rely on the results, questions for the business, and scope and method. Built from the same results as the screens.</p><button type="button" class="scie-btn" data-act="doc-diagnostic">Open the diagnostic report</button>' }))}
      ${grid(U.panel({ title: 'Quarterly re-check: compare with an earlier analysis', icon: 'reports', body: recheckPanel(ctx) }))}
      ${grid(U.panel({ title: 'Agreed actions (recorded with the business, by email or at a review call)', icon: 'reports', body: actionsPanel(ctx) }))}
      ${grid(U.panel({ title: 'Internal: older management summary', icon: 'reports', body: '<p class="scie-note"><b>For internal use, not for customers.</b> The older Summary printed in full, as before. Its counts and recommendations are worded differently from the priority findings, so give customers the Diagnostic report instead.</p><button type="button" class="scie-btn scie-ghost" data-act="print">Print internal management summary</button><p class="scie-hosted-note">This online demonstration runs inside a viewer that blocks printing and downloads. Printing, PDF and Excel export work in SCIE itself.</p>' }))}
      ${grid(U.panel({ title: 'Priority findings report', icon: 'bulb', body: '<p class="scie-note">The weekly action list: each finding with affected items, why it matters, impact, action, evidence, confidence and limitations. Open it, then use "Print or save as PDF" there; every finding is printed in full.</p><button type="button" class="scie-btn" data-go="scenarios/recommendations">Open priority findings</button>' }))}
      ${generic(Object.assign({}, ctx, { sub: { label: 'Contents of the internal management summary', original: [] } }), vms.filter(x => x.kind !== 'table' && !x.id.startsWith('fi-')), '')}`;
  }
  /* ---- Reports › Diagnostic report (11 Dec 2026) --------------------------------------------------------------------------
   * The paid SCIE analysis as one document: cover, the headline figures, every priority finding in full, how far to rely on
   * the results, what was not supplied, the questions for the business, and how SCIE works. Composed only from screens that
   * already exist (nothing is recalculated here), so the report and the screens always agree. Prints with one button. */
  function diagnostic(ctx) {
    const S = ctx.S, demo = V.at(S, 'R.demo'), title = String(V.at(S, 'R.title') || 'Loaded workbook'), snap = V.at(S, 'R.snap') instanceof Date ? V.at(S, 'R.snap').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
    const ovv = id => pick(V.forSub(S, 'overview', 'dashboard'), id), sub = (area, id) => Object.assign({}, ctx, { sub: { id, label: '', original: [] }, area: { id: area } });
    const missing = [noMaterials(S) ? 'materials and bill of materials' : '', noPOs(S) ? 'purchase orders' : '', noProdOrders(S) && !noMaterials(S) ? 'production orders' : ''].filter(Boolean);
    const cmp = (ctx.filters || {}).recheck ? S.shared.recheckCompare(ctx.filters.recheck, S.shared.recheckRecord()) : null;
    const NUM = cmp ? ['', '2', '3', '4', '5', '6', '7'] : ['', '1', '2', '3', '4', '5', '6'], n = k => NUM[k], agreed = agreedList(ctx);
    const sec = (n, t, body) => `<section class="scie-report-sec"><h2 class="scie-report-h">${n}. ${esc(t)}</h2>${body}</section>`;
    /* first-customer readiness (12 Dec 2026): the cover names the customer (typed by the consultant) and the date of issue,
       instead of only the file name of the export */
    const forName = (() => { try { return (JSON.parse(G.localStorage.getItem('scie.reportFor.v1') || '{}'))[title] || ''; } catch (e) { return ''; } })(), fileLine = `${title}${demo ? ' (demonstration data: simulated, not a real client)' : ''}`;
    const issued = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    /* customer-readiness review (12 Dec 2026): an executive summary a customer can read in two minutes, before the detail.
       Selection and wording only (CGShared.execSummary); the full findings follow unchanged. */
    const X = S.shared.execSummary(), li = a => a.map(t => `<li>${esc(t)}</li>`).join('');
    const tone = st => (st === 'Verify first' ? 'verify' : st === 'Monitor' || st === 'For information' ? 'monitor' : 'act');
    const exec = `<section class="scie-report-sec scie-report-exec"><h2 class="scie-report-h">Executive summary</h2><div class="scie-panel scie-span-12">
        ${X.lead.map(p => `<p>${esc(p)}</p>`).join('')}
        ${X.stale ? `<div class="scie-warn" role="note">These stock figures are from ${esc(X.snapshot)}, ${esc(String(X.ageDays))} days before this report was issued. Dates to act by are measured from ${esc(X.snapshot)}, so some may have passed since. Check current stock before acting on urgent items.</div>` : ''}
        <h3 class="scie-subhead">What needs doing first</h3>
        <div class="w"><table class="scie-table scie-exec-top"><thead><tr><th>#</th><th>Status</th><th>Finding</th><th>What it means</th><th>What to do first</th></tr></thead><tbody>${X.top.map(t => `<tr><td>${esc(String(t.rank))}</td><td><span class="scie-fstatus" data-status="${esc(tone(t.status))}">${esc(t.status)}</span>${t.status === 'Verify first' && t.tier !== 'Monitor' ? `<br><span class="scie-note">urgency: ${esc(t.tier)}</span>` : ''}</td><td><b>${esc(t.title)}</b><br><span class="scie-note">${esc(t.impact)}</span></td><td>${esc(t.why)}</td><td>${esc(t.step)}</td></tr>`).join('')}</tbody></table></div>
        <h3 class="scie-subhead">All findings by status</h3>
        <div class="w"><table class="scie-table"><thead><tr><th>Status</th><th>Findings</th><th>Which findings (number in the report)</th></tr></thead><tbody>${X.groups.map(g => `<tr><td><span class="scie-fstatus" data-status="${esc(tone(g.status))}">${esc(g.status)}</span></td><td class="num">${esc(String(g.findings.length))}</td><td>${g.findings.map(x => `${esc(String(x.rank))}. ${esc(x.title)}`).join('<br>')}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${esc(String(X.counts.findings))}</b></td><td></td></tr></tbody></table></div>
        <p class="scie-note"><b>How the status is set.</b> Act now and Act this week come from the dates to act by. Verify first means two of your records disagree, or the data needs correcting, so check the figures named before acting; it keeps its urgency, shown beneath it. Monitor means no action is needed yet.</p>
        <h3 class="scie-subhead">Recommended next steps</h3><ol class="scie-report-list">${li(X.steps)}</ol>
        <h3 class="scie-subhead">How to read this report</h3>
        <div class="scie-exec-grid"><div><h4>What SCIE knows (from your data)</h4><ul class="scie-report-list">${li(X.known)}</ul></div><div><h4>What SCIE works out</h4><ul class="scie-report-list">${li(X.estimated)}</ul></div>
        <div><h4>What is missing</h4><ul class="scie-report-list">${X.missing.length ? li(X.missing.map(m => `${m}: not supplied, so the results that need it are left out, never guessed`)) : '<li>Nothing: every part of the data request was supplied.</li>'}</ul></div><div><h4>What needs checking</h4><ul class="scie-report-list">${X.check.length ? li(X.check) : '<li>No conflicting records were found.</li>'}</ul></div></div>
        <p><b>Money figures</b> come in three kinds that are never added together: sales at risk (what affected products sell in an average month, not a loss), suggested purchasing (the value of suggested orders at your recorded cost) and potential excess (an upper bound on stock above need). None of them is a saving.</p>
        <h4>Key terms</h4><dl class="scie-glossary">${X.glossary.map(([t, d]) => `<div><dt>${esc(t)}</dt><dd>${esc(d)}</dd></div>`).join('')}</dl></div></section>`;
    return `<div class="scie-report">
      <div class="scie-actions"><button type="button" class="scie-btn" data-act="print-diagnostic">Print or save as PDF</button> <button type="button" class="scie-btn scie-ghost" data-act="doc-close">Back to reports</button> <label class="scie-report-for-input">Customer name for the cover <input type="text" data-report-for="${esc(title)}" value="${esc(forName)}" maxlength="120" placeholder="for example Smith Engineering Ltd"></label></div><p class="scie-hosted-note">This online demonstration runs inside a viewer that blocks printing. The report prints from SCIE itself.</p>
      <section class="scie-report-cover"><p class="scie-report-kicker">Chain Genius Consulting · SCIE</p><h1>${cmp ? 'Quarterly Stock Review' : 'Supply Chain Diagnostic'}</h1>
        ${cmp ? `<p class="scie-report-for">Quarterly Stock Review · ${esc(cmp.prev.snapshot || '–')} to ${esc(cmp.cur.snapshot || '–')}</p>` : ''}<p class="scie-report-for" data-cover-for data-cover-file="${esc(fileLine)}">${forName ? `Prepared for ${esc(forName)}` : esc(fileLine)}</p>${forName ? `<p class="scie-note">Data: ${esc(fileLine)}</p>` : ''}${snap ? `<p>Stock snapshot: ${esc(snap)}</p>` : ''}<p>Issued: ${esc(issued)} · Prepared by Chain Genius Consulting</p>
        <p>This report shows where stock and supply need attention, how urgent each point is, and how far the data supports it. SCIE suggests; the business decides. It places no orders, and its money figures are exposure, purchasing value or an upper bound, never losses or savings.</p>
        ${cmp ? `<p><b>Since the last review:</b> ${F.show(cmp.items.riskResolved.length, 'n0')} items no longer at high or critical risk, ${F.show(cmp.items.newRisk.length, 'n0')} new, ${F.show(cmp.findings.resolved.length, 'n0')} findings resolved and ${F.show(cmp.findings.added.length, 'n0')} new.</p>` : ''}
        <p>Start with the summaries at the front (what needs attention, why, and the executive summary); the numbered sections hold the full detail and evidence.</p><ol class="scie-report-toc">${cmp ? '<li>Changes since the last review</li>' : ''}<li>Headline figures</li><li>Priority findings</li><li>How far to rely on the results</li><li>Questions for the business</li><li>Scope and method</li>${agreed ? '<li>Agreed actions</li>' : ''}</ol></section>
      ${exec}
      ${cmp ? sec(1, 'Changes since the last review', compareBody(cmp)) : ''}
      ${sec(n(1), 'Headline figures', `${kpis([U.kpi(ovv('ov-value'), 'navy', 'value'), U.kpi(ovv('ov-high-risk'), 'orange', 'alert'), U.kpi(guardKpi(S, ovv('ov-excess')), 'purple', 'box'), noMaterials(S) ? '' : U.kpi(guardKpi(S, ovv('ov-order-now')), 'blue', 'cart'), U.kpi(ovv('ov-sup-high'), 'red', 'handshake'), U.kpi(ovv('ov-dq-high'), 'teal', 'db')])}${guardNote(S)}`)}
      ${sec(n(2), 'Priority findings', findings(sub('scenarios', 'recommendations')))}
      ${sec(n(3), 'How far to rely on the results', generic(sub('data', 'confidence'), V.forSub(S, 'data', 'confidence'), ''))}
      ${sec(n(4), 'Questions for the business', generic(sub('data', 'questions'), V.forSub(S, 'data', 'questions'), ''))}
      ${sec(n(5), 'Scope and method', `<div class="scie-panel scie-span-12"><ul class="scie-report-list">
        <li>Calculated in the browser from the workbook supplied; the file did not leave the device.</li>
        <li>${missing.length ? esc(`Not supplied: ${missing.join(', ')}. The findings that need them are left out or marked, never estimated.`) : 'All eight parts of the data were supplied.'}</li>
        <li>Urgency (Act now, Act this week, Monitor) comes from act-by dates; data confidence (High, Medium, Low) from how complete the information is. They are separate.</li>
        <li>Monthly sales of products affected is exposure, not a loss. Suggested purchasing value is spend, not a saving. Potential excess stock value is an upper bound. They are never added together.</li>
        <li>The supporting detail for every figure is in SCIE's screens and in the engine output workbook (Reports › Engine output workbook).</li></ul></div>`)}
      ${agreed ? sec(n(6), 'Agreed actions', agreed) : ''}
    </div>`;
  }
  /* ---- Quarterly re-check (owner approval 11 Dec 2026) --------------------------------------------------------------------
   * Each analysis is kept as a small record (headline figures, findings, risk class per item) in this browser and can be saved
   * as a file for the customer's folder. Choosing an earlier record shows what improved, what was resolved and what is new.
   * Comparison figures come from CGShared.recheckCompare (engine side); this screen only lays them out. */
  const recDate = r => esc(r.snapshot || 'no stock date');
  function recheckPanel(ctx) {
    const list = (ctx.filters || {}).records || [], cur = ctx.S.shared.recheckRecord();
    const others = list.filter(r => !(r.title === cur.title && r.snapshot === cur.snapshot));
    const rows = others.map(r => `<li><button type="button" class="scie-btn scie-ghost" data-act="recheck" data-rec="${esc(r.key)}">Compare with ${esc(r.title)} (stock date ${recDate(r)})${r.demo ? ' · demonstration data' : ''}</button></li>`).join('');
    const msg = (ctx.filters || {}).recMsg ? `<p class="scie-note" role="status">${esc(ctx.filters.recMsg)}</p>` : '';
    const demoBtn = V.at(ctx.S, 'R.demo') ? '<p><button type="button" class="scie-btn" data-act="recheck-demo">Demonstration: compare with an analysis three months earlier (fictional)</button></p>' : '';
    return `<p class="scie-note">See what has improved, what has been resolved and what is new since an earlier analysis of the same business. Every analysis is kept as a short record in this browser (the latest 30). Save the record as a file to keep it with the customer's papers, or load a record file from an earlier engagement.</p>
      ${msg}${demoBtn}${rows ? `<ul class="scie-reclist">${rows}</ul>` : '<p class="scie-note">No earlier analysis is stored in this browser yet. Load a record file, or come back after the next analysis.</p>'}
      <div class="scie-actions"><button type="button" class="scie-btn" data-act="record-save">Save this analysis as a record file</button> <label class="scie-btn scie-ghost">Load a record file<input type="file" accept=".json,application/json" data-record-load hidden></label></div>`;
  }
  const cell = (v, unit) => (unit === '£' ? (v === null ? 'Value not available' : F.show(v, '£c')) : F.show(v, 'n0'));
  const chg = k => (k.change === null ? '–' : `${k.sign}${k.unit === '£' ? F.show(k.change, '£c') : F.show(k.change, 'n0')}`);
  const DIR = { better: 'Better', worse: 'Worse', same: 'No change' };
  const itemList = (a, empty) => (a.length ? `<div class="w"><table class="scie-table"><thead><tr><th>Item</th><th>Before</th><th>Now</th></tr></thead><tbody>${a.slice(0, 25).map(x => `<tr><td>${esc(x.id)}${x.name ? ` ${esc(x.name)}` : ''}</td><td>${esc(x.before)}</td><td>${esc(x.now)}</td></tr>`).join('')}</tbody></table></div>${a.slice(25).length ? `<p class="scie-note">${F.show(a.slice(25).length, 'n0')} more not shown.</p>` : ''}` : `<p class="scie-note">${esc(empty)}</p>`);
  const fList = (a, empty, f) => (a.length ? `<ul class="scie-report-list">${a.map(f).join('')}</ul>` : `<p class="scie-note">${esc(empty)}</p>`);
  /* Agreed actions (owner request 11 Dec 2026): what the business agreed to do about each finding, recorded at the review
     meeting, kept with the analysis record and checked at the next review. Inputs only: nothing is calculated here. */
  function actionsPanel(ctx) {
    const acts = (ctx.filters || {}).actions || {}, rows = ctx.S.shared.findingsModel().rows;
    if (!rows.length) return '<p class="scie-note">No priority findings in this analysis.</p>';
    return `<p class="scie-note">Record what the business agreed to do about each finding, who will do it and by when. It is kept with this analysis (in this browser and in the record file) and printed in the report, and the next Quarterly Stock Review shows whether each finding is still raised. Leave a finding blank if nothing was agreed.</p>
      <div class="scie-agree">${rows.map(f => { const a = acts[f.id] || {}; return `<fieldset class="scie-agree-row"><legend>${esc(f.tier)}: ${esc(f.title)}</legend>
        <label>Agreed action<input type="text" data-agree="${esc(f.id)}" data-field="action" value="${esc(a.action || '')}" maxlength="300"></label>
        <label>Who<input type="text" data-agree="${esc(f.id)}" data-field="owner" value="${esc(a.owner || '')}" maxlength="80"></label>
        <label>By when<input type="date" data-agree="${esc(f.id)}" data-field="due" value="${esc(a.due || '')}"></label></fieldset>`; }).join('')}</div>
      <p class="scie-note" data-agree-status role="status"></p>`;
  }
  const agreedList = (ctx) => { const acts = (ctx.filters || {}).actions || {}, rows = ctx.S.shared.findingsModel().rows.filter(f => acts[f.id] && (acts[f.id].action || acts[f.id].owner || acts[f.id].due));
    return rows.length ? `<div class="scie-panel scie-span-12"><div class="w"><table class="scie-table"><thead><tr><th>Finding</th><th>Agreed action</th><th>Who</th><th>By when</th></tr></thead><tbody>${rows.map(f => `<tr><td>${esc(f.tier)}: ${esc(f.title)}</td><td>${esc(acts[f.id].action || '')}</td><td>${esc(acts[f.id].owner || '')}</td><td>${esc(acts[f.id].due || '')}</td></tr>`).join('')}</tbody></table></div><p class="scie-note">The next Quarterly Stock Review shows whether each of these findings is still raised.</p></div>` : ''; };
  const progressList = c => (c.actions.length ? `<h3 class="scie-subhead">Progress on the actions agreed last time</h3><div class="w"><table class="scie-table"><thead><tr><th>Finding last time</th><th>Agreed action</th><th>Who</th><th>By when</th><th>What this analysis shows</th></tr></thead><tbody>${c.actions.map(x => `<tr><td>${esc(x.title)}</td><td>${esc(x.action)}</td><td>${esc(x.owner)}</td><td>${esc(x.due)}</td><td><span class="scie-dir" data-dir="${x.resolved ? 'better' : 'same'}">${esc(x.evidence)}</span></td></tr>`).join('')}</tbody></table></div><p class="scie-note">This shows whether each finding is still raised, not whether the action itself was carried out: discuss each one at the meeting.</p>` : '');
  function compareBody(c) {
    const I = c.items, Fd = c.findings;
    return `<div class="scie-panel scie-span-12"><p class="scie-note">Earlier analysis: ${esc(c.prev.title)} (stock date ${esc(c.prev.snapshot || '–')}). This analysis: ${esc(c.cur.title)} (stock date ${esc(c.cur.snapshot || '–')}).${c.cur.demo ? ' Demonstration data: simulated, not a real client.' : ''}</p>
        ${c.notes.length ? `<div class="scie-warn" role="note">${c.notes.map(esc).join(' ')}</div>` : ''}
        <p class="scie-recheck-sum"><b>${F.show(I.riskResolved.length, 'n0')}</b> items no longer at high or critical risk · <b>${F.show(I.newRisk.length, 'n0')}</b> new items at high or critical risk · <b>${F.show(Fd.resolved.length, 'n0')}</b> findings resolved · <b>${F.show(Fd.added.length, 'n0')}</b> new findings</p>
        ${progressList(c)}
        <h3 class="scie-subhead">Headline figures</h3>
        <div class="w"><table class="scie-table"><thead><tr><th>Measure</th><th>Earlier</th><th>Now</th><th>Change</th><th></th></tr></thead><tbody>${c.kpis.map(k => `<tr><td>${esc(k.label)}</td><td>${cell(k.prev, k.unit)}</td><td>${cell(k.cur, k.unit)}</td><td>${chg(k)}</td><td>${k.direction ? `<span class="scie-dir" data-dir="${esc(k.direction)}">${DIR[k.direction]}</span>` : ''}</td></tr>`).join('')}</tbody></table></div>
        <p class="scie-note">Money figures keep their meaning: exposure is not a loss, purchasing value is spend, excess is an upper bound. A change is a difference between two analyses, not a saving.</p>
        <h3 class="scie-subhead">What has improved</h3>${itemList(I.riskResolved, 'No item has moved out of high or critical risk.')}
        <h3 class="scie-subhead">New risks</h3>${itemList(I.newRisk, 'No new item at high or critical risk.')}
        <h3 class="scie-subhead">Findings resolved</h3>${fList(Fd.resolved, 'No earlier finding has been resolved.', x => `<li>${esc(x.title)} <span class="scie-note">(was ${esc(x.tier)})</span></li>`)}
        <h3 class="scie-subhead">New findings</h3>${fList(Fd.added, 'No new finding.', x => `<li>${esc(x.tier)}: ${esc(x.title)}</li>`)}
        <h3 class="scie-subhead">Findings still open</h3>${fList(Fd.continuing, 'None.', x => `<li>${esc(x.tier)}: ${esc(x.title)} <span class="scie-note">(earlier: ${esc(x.prevTitle)}; ${esc(x.change)})</span></li>`)}
        <h3 class="scie-subhead">Other changes in risk class</h3>${itemList(I.worsened, 'No other item has a worse risk class.')}
        ${(I.discontinued || []).length ? `<h3 class="scie-subhead">Discontinued items (not in the risk comparison)</h3>${itemList(I.discontinued, '')}` : ''}
        <p class="scie-note">Compared: ${F.show(I.compared, 'n0')} items in both analyses. ${F.show(I.improved.length, 'n0')} items have a better risk class and ${F.show(I.worsened.length, 'n0')} a worse one.</p></div>`;
  }
  function compareDoc(ctx) {
    const c = ctx.S.shared.recheckCompare(ctx.filters.recheck, ctx.S.shared.recheckRecord());
    return `<div class="scie-report">
      <div class="scie-actions"><button type="button" class="scie-btn" data-act="print-diagnostic">Print or save as PDF</button> <button type="button" class="scie-btn" data-act="doc-diagnostic" data-keep="1">Quarterly Stock Review report</button> <button type="button" class="scie-btn scie-ghost" data-act="doc-close">Back to reports</button></div>
      <h2 class="scie-report-h">Re-check: what has changed since the last analysis</h2>${compareBody(c)}</div>`;
  }
  function workbookScreen(ctx) {
    return `${head('Engine output workbook', 'A copy of your workbook with ten ENG_ result sheets added. Unknown values are left empty, never written as 0 or NaN.', [])}
      ${grid(U.panel({ title: 'Export to Excel', icon: 'table', body: '<p class="scie-note">Sheets: ENG_Assumptions, ENG_Attainment, ENG_Confidence, ENG_DataQuality, ENG_FG, ENG_Forecast, ENG_ForecastCredibility, ENG_POReconciliation, ENG_RM, ENG_Suppliers. The file is created in your browser.</p><button type="button" class="scie-btn" data-act="export">Export engine output workbook</button><p class="scie-hosted-note">This online demonstration runs inside a viewer that blocks printing and downloads. Printing, PDF and Excel export work in SCIE itself.</p><p class="scie-note" data-export-status></p>' }))}`;
  }
  function loadScreen() {
    return `${head('Load workbook', 'Choose a workbook to analyse. It is read in your browser and never uploaded.', [])}<p class="scie-note">The file picker is shown above this text.</p>`;
  }

  /* ---- Demand & Planning (Phase 2) -------------------------------------------------------------------------------- */
  const FMT_FC = { 'f.act12': 'n0', 'f.s3': 'n0', 'f.s6': 'n0', next: 'n0', 'range.lo': 'n0', 'range.hi': 'n0', 'f.wb': 'pct', 'f.wbBest': 'pct', id: 'text', method: 'text', 'f.trend': 'text', 'f.unc': 'text', 'f.conf': 'text', 'f.rec': 'text', 'f.confWhy': 'text' };
  const sel = (key, label, cur, opts) => `<label>${esc(label)} <select data-filter="${key}">${opts.map(([v, l]) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const unavailableScreen = (title, intro, orig, vm) => `${head(title, intro, orig)}${grid(U.panel({ id: vm.id, title: vm.title, icon: 'alert', body: `<p class="scie-unavail">${esc(vm.completeness.reasons[0])}</p>` }))}`;
  function forecast(ctx) {
    const S = ctx.S, f = ctx.filters, vms = V.forSub(S, 'planning', 'forecast'), v = id => pick(vms, id);
    if (v('df-unavailable')) return unavailableScreen('Demand forecast', '', ['Demand forecast'], v('df-unavailable'));
    const rows = v('df-rows'), ids = rows.rows.map(r => r.ref.id), cur = ids.includes(f.sku) ? f.sku : ids[0];
    const one = V.forecastFor(S, cur), o = id => pick(one, id), F1 = rows.rows.find(r => r.ref.id === cur).ref;
    const conf = f.conf || '', list = conf ? rows.rows.filter(r => r.ref.f.conf === conf) : rows.rows;
    const chooser = `<div class="scie-filters" role="group" aria-label="Product">${sel('sku', 'Product', cur, ids.map(i => [i, `${i} ${(rows.rows.find(r => r.ref.id === i).ref.x.name || '')}`]))}</div>`;
    return `${head('Demand forecast', 'What demand to plan for, product by product, and how sure that is. Estimates from statistical methods; accuracy is measured only by back-testing on past months, never assumed.', ['Demand forecast'])}
      ${kpis([U.kpi(v('df-act12'), 'navy', 'chart'), U.kpi(v('df-s3'), 'green', 'chart'), U.kpi(v('df-s6'), 'teal', 'chart'), U.kpi(v('df-s12tot'), 'blue', 'chart'), U.kpi(v('df-rising'), 'purple', 'chart'), U.kpi(v('df-falling'), 'orange', 'alert')])}
      <p class="scie-note">${esc(F.show(v('df-skus').value))} products forecast · ${esc(F.show(v('df-limited').value))} of limited reliability (tested on fewer than 3 earlier months, or not at all) · ${esc(F.show(v('df-short').value))} with under 3 usable months, not forecast. These are estimates, not guaranteed demand; the 80% range assumes roughly normal, independent errors.</p>
      ${grid(U.panel({ id: 'df-chart', title: o('df-chart').title, q: `Trend: ${F1.f.trend} · Seasonality: ${F1.f.seas ? (F1.f.seas.det ? 'detected' : 'not detected') : 'not testable'} · Confidence: ${F1.f.conf} · Reliability: ${F1.f.tierWhy || ''}`, icon: 'chart', body: `${chooser}${U.chart(o('df-chart'), { tall: true })}`, badges: U.badges(o('df-chart')) }))}
      ${grid(U.panel({ id: 'df-methods', title: 'Which method fits best', q: o('df-methods').question, icon: 'chart', span: 'scie-span-7', body: `${U.chart(o('df-methods'), { horizontal: true })}<p class="scie-note">${esc(F1.f.rec)}</p>`, badges: U.badges(o('df-methods')) }),
        U.panel({ id: 'df-confidence', title: v('df-confidence').title, q: v('df-confidence').question, icon: 'chart', span: 'scie-span-5', body: U.chart(v('df-confidence')) }))}
      ${grid(U.panel({ id: 'df-attention', title: v('df-attention').title, q: 'Low confidence, highest relative error first. Select a row for the product’s full detail.', icon: 'alert', body: U.table(v('df-attention'), { fmt: FMT_FC, items: true, empty: 'No forecast has Low confidence.' }) }))}
      ${grid(U.panel({ id: 'df-rows', title: 'All forecast products', q: `Showing ${F.show(list.length)} of ${F.show(rows.rows.length)}. The 3-month range is indicative (80%): it assumes roughly normal, independent monthly errors.`, icon: 'table', body: `<div class="scie-filters" role="group" aria-label="Filters">${sel('conf', 'Confidence', conf, [['', 'All'], ['High', 'High'], ['Medium', 'Medium'], ['Low', 'Low']])}<button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>${U.table(rows, { rows: list, fmt: FMT_FC, items: true })}`, badges: U.badges(rows) }))}`;
  }
  const FMT_FA = { 'c.acc': 'n1', 'x.wape': 'pct', 'c.bias': 'n1', 'x.fcu': 'n0', biasGBP: '£', 'c.wb': 'pct', 'c.wbBest': 'pct', 'c.nV': 'n0', 'c.expected': 'n0', 'c.missing': 'n0', 'c.zeros': 'n0', 'c.out': 'n0', 'c.fcMiss': 'n0' };
  function accuracy(ctx) {
    const S = ctx.S, f = ctx.filters, vms = V.forSub(S, 'planning', 'accuracy'), v = id => pick(vms, id);
    if (v('fa-unavailable')) return unavailableScreen('Forecast accuracy', 'Whether the business’s existing forecasts can be trusted.', ['Forecast accuracy'], v('fa-unavailable'));
    const t = v('fa-items'), dir = f.dir || '', dq = f.dq || '', list = t.rows.filter(r => (!dir || r.ref.c.dir === dir) && (!dq || r.ref.c.dq === dq));
    const chart = (id, span) => (v(id) ? U.panel({ id, title: v(id).title, q: v(id).question, icon: 'chart', span, body: U.chart(v(id), { horizontal: true, tall: true }), badges: U.badges(v(id)) }) : '');
    return `${head('Forecast accuracy', 'How close the workbook’s recorded forecasts came to actual sales. Forecast performance, data quality and confidence in the information are kept apart: strong accuracy on thin or unusually consistent data is not reported as excellent forecasting.', ['Forecast accuracy'])}
      ${kpis([U.kpi(v('fa-avg'), 'green', 'chart'), U.kpi(v('fa-assessable'), 'navy', 'table'), U.kpi(v('fa-over'), 'orange', 'alert'), U.kpi(v('fa-under'), 'red', 'alert'), U.kpi(v('fa-balanced'), 'teal', 'chart'), U.kpi(v('fa-high-acc'), 'purple', 'chart')])}
      ${v('fa-consistency').status === 'warning' ? `<div class="scie-warn" role="note"><b>Unusually consistent accuracy.</b> ${esc(F.show(v('fa-high-acc').value))} of ${esc(F.show(v('fa-assessable').value))} assessable products (${esc(F.show(v('fa-consistency').value, 'n0'))}%) are at ${esc(String(V.at(S, 'CFG.fcHighAcc')))}% accuracy or more. Not treated as a problem, but not evidence of strong forecasting on its own: check whether the forecasts were recorded before each period or derived from actual sales.</div>` : ''}
      <p class="scie-note">${esc(F.show(v('fa-beats').value))} existing forecasts were more than twice as accurate as the best simple statistical method on the same months: verify how they were recorded before relying on them. Workbook notes are read, not used in any calculation.</p>
      ${grid(chart('fa-acc-chart', 'scie-span-4'), chart('fa-bias-over', 'scie-span-4'), chart('fa-bias-under', 'scie-span-4'))}
      ${grid(U.panel({ id: 'fa-dq', title: v('fa-dq').title, q: v('fa-dq').question, icon: 'chart', span: 'scie-span-6', body: U.chart(v('fa-dq')) }), U.panel({ id: 'fa-conf', title: v('fa-conf').title, q: v('fa-conf').question, icon: 'chart', span: 'scie-span-6', body: U.chart(v('fa-conf')) }))}
      ${grid(U.panel({ id: 'fa-items', title: t.title, q: `Showing ${F.show(list.length)} of ${F.show(t.rows.length)}. Bias £ at cost = bias units × unit cost; positive means forecasts ran above actual sales.`, icon: 'table', body: `<div class="scie-filters" role="group" aria-label="Filters">${sel('dir', 'Bias', dir, [['', 'All'], ['Over-forecast', 'Over-forecast'], ['Under-forecast', 'Under-forecast'], ['Balanced', 'Balanced']])}${sel('dq', 'Data quality', dq, [['', 'All'], ['Adequate', 'Adequate'], ['Limited', 'Limited'], ['Insufficient', 'Insufficient']])}<button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>${U.table(t, { rows: list, fmt: FMT_FA, items: true })}`, badges: U.badges(t) }))}`;
  }
  const FMT_RP = { d: 'n1', sg: 'n1', lt: 'n1', ltS: 'n1', ss: 'n0', ssR: 'n0', rop: 'n0', ropR: 'n0', ropGap: 'pct' };
  function policy(ctx) {
    const S = ctx.S, f = ctx.filters, type = f.type === 'RM' ? 'RM' : 'FG', vms = V.forSub(S, 'planning', 'policy'), v = id => pick(vms, id);
    const t = v(type === 'FG' ? 'rp-items' : 'rp-items-rm'), vd = f.verdict || '', list = vd ? t.rows.filter(r => r.ref.verdict === vd) : t.rows;
    const seg = `<span class="scie-seg" role="group" aria-label="Item type"><button type="button" data-set="type=FG" aria-pressed="${type === 'FG'}">Products</button><button type="button" data-set="type=RM" aria-pressed="${type === 'RM'}">Materials</button></span>`;
    const low = v(type === 'FG' ? 'rp-low-chart' : 'rp-low-chart-rm');
    return `${head('Safety stock & reorder points', `Whether each item’s reorder point and safety stock are right. ${v('rp-verdicts').provenance.basis}. Indicative, not a recommendation; the service level is set in Settings.`, ['Reorder policy'])}
      ${p3cNoDataNotice(f)}
      ${kpis([U.kpi(v('rp-insufficient'), 'red', 'alert'), U.kpi(v('rp-excessive'), 'orange', 'box'), U.kpi(v('rp-aligned'), 'green', 'chart'), U.kpi(v('rp-no-rop'), 'navy', 'table'), U.kpi(v('rp-not-assessed'), 'teal', 'db')])}
      ${grid(U.panel({ id: 'rp-verdicts', title: v('rp-verdicts').title, q: v('rp-verdicts').question, icon: 'chart', span: low ? 'scie-span-5' : 'scie-span-12', body: U.chart(v('rp-verdicts')), badges: U.badges(v('rp-verdicts')) }),
        low ? U.panel({ id: low.id, title: low.title, q: low.question, icon: 'chart', span: 'scie-span-7', body: U.chart(low, { horizontal: true }), badges: U.badges(low) }) : '')}
      ${grid(U.panel({ id: t.id, title: t.title, q: `Showing ${F.show(list.length)} of ${F.show(t.rows.length)}.`, icon: 'table', body: `<div class="scie-filters" role="group" aria-label="Filters">${seg}${sel('verdict', 'Verdict', vd, [['', 'All'], ['Existing ROP insufficient', 'Insufficient'], ['Existing ROP possibly excessive', 'Possibly excessive'], ['Broadly aligned', 'Aligned'], ['No reorder point configured', 'No reorder point']])}<button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>${U.table(t, { rows: list, fmt: FMT_RP, items: true })}`, badges: U.badges(t) }))}
      ${preview3c(f)}`;
  }

  /* ---- Stage 3C preview (owner instruction 28 Nov 2026): SHADOW recommendations, hidden unless the preview is switched on
     (browser storage scie.preview3c = '1'; Settings is unchanged). Not approved, synthetic-tested only: every figure here is labelled
     a preview and nothing changes any approved figure. No arithmetic here: totals and differences come from the engine. */
  const P3C_LEVELS = [['0.9', '90%'], ['0.95', '95% (held)'], ['0.98', '98%'], ['0.99', '99%']];
  /* Round 7 (owner instruction 30 Nov 2026, "Mobile usability"): with the preview switched on, a one-line notice at the top of this
     screen when products have no recent data, linking down to the Data review block in the preview panel. Preview only; no layout
     change otherwise. The engine's shadow result is memoised, so this adds no calculation. */
  function p3cNoDataNotice(f) {
    let on = false; try { on = G.localStorage && G.localStorage.getItem('scie.preview3c') === '1'; } catch (e) { on = false; }
    if (!on || typeof CGEngine === 'undefined' || !CGEngine.shadow) return '';
    const lv = P3C_LEVELS.some(l => l[0] === f.p3cSvc) ? f.p3cSvc : '0.95';
    let S; try { S = CGEngine.shadow(lv); } catch (e) { return ''; }
    if (!S.dataReview || !S.dataReview.count) return '';
    return `<p class="scie-warn" role="note" data-p3c-nodata-notice><b>${F.show(S.dataReview.count, 'n0')} product(s) have no recent data</b> (preview): missing months are treated as not known, never as zero. <a href="#p3c-nodata">See the list</a></p>`;
  }
  function preview3c(f) {
    let on = false; try { on = G.localStorage && G.localStorage.getItem('scie.preview3c') === '1'; } catch (e) { on = false; }
    if (!on || typeof CGEngine === 'undefined' || !CGEngine.shadow) return '';
    const lv = P3C_LEVELS.some(l => l[0] === f.p3cSvc) ? f.p3cSvc : '0.95';
    let S; try { S = CGEngine.shadow(lv); } catch (e) { return `<p class="scie-note">Preview unavailable: ${esc(String(e && e.message || e))}</p>`; }
    const T = S.totals, items = S.items, top = S.ranking.slice(0, 20), mon = G.CG3CHistory ? G.CG3CHistory.state() : null;
    const card = r => { const p = items[r.id]; return `<tr><td>${esc(String(r.id))}</td><td>${esc(p.segment || '')}</td><td>${r.shortRisk ? '<b>shortage risk</b>' : 'no'}</td><td>${F.show(r.cashRelease, '£')}</td><td>${F.show(r.orderValue, '£')}</td>
      <td><details><summary>Why</summary><ul>${p.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul><p class="scie-note">Reorder point ${F.show(p.rop, 'n1')}, safety stock ${F.show(p.ss, 'n1')}, lead-time demand ${F.show(p.ltDemand, 'n1')} (${esc(p.measure || '')}${p.estimated ? '; estimated' : ''}).</p></details></td></tr>`; };
    return `<div class="scie-dup-saved" data-p3c-panel><h4>Stage 3C preview: shadow recommendations <span class="scie-note">(not approved; for review only)</span></h4>
      <p class="scie-note">These figures come from new methods still under test on synthetic data. They do not change any approved figure on this screen and must not be used for purchasing decisions yet.</p>
      ${S.dataReview && S.dataReview.count ? `<div id="p3c-nodata" data-p3c-nodata-block><h4>Data review: products with no recent data <span class="scie-note">(preview)</span></h4>
      <p><b>${F.show(S.dataReview.count, 'n0')} product(s) have had no rows in the latest month(s) of the workbook.</b> Please check whether they are still being sent.</p>
      <p class="scie-note">Months after a product's last recorded month are treated as <b>not known</b>, never as zero sales${S.dataReview.list.some(d => d.blankAnswer === 'zero') ? ', even where you answered that blank months mean zero: that answer covers only gaps between months that have figures' : ''}. They do not mark a product as fading and do not change any figure on this screen. The warning clears when the product's rows arrive again.</p>
      <div class="w"><table class="scie-table" data-p3c-nodata><thead><tr><th>Product</th><th>Months missing</th><th>Last data</th></tr></thead><tbody>${S.dataReview.list.slice(0, 50).map(d => `<tr title="${esc(d.text)}"><td>${esc(String(d.id))}</td><td>${F.show(d.months, 'n0')}</td><td>${d.lastWithData ? esc(d.lastWithData) : 'none'}</td></tr>`).join('')}</tbody></table></div>${S.dataReview.count > 50 ? `<p class="scie-note">Showing the 50 longest of ${F.show(S.dataReview.count, 'n0')}.</p>` : ''}</div>` : ''}
      <p><span class="scie-seg" role="group" aria-label="Service level (what-if)">${P3C_LEVELS.map(l => `<button type="button" data-set="p3cSvc=${l[0]}" aria-pressed="${l[0] === lv}">${esc(l[1])}</button>`).join('')}</span> <span class="scie-note">what-if share of demand served; 95% is the level under evaluation</span></p>
      <div class="w"><table class="scie-table"><thead><tr><th>Cash and working capital (preview)</th><th>Approved</th><th>Shadow</th><th>Difference</th></tr></thead><tbody>
        <tr><td>Safety stock, products</td><td>${F.show(T.ssApproved, '£')}</td><td>${F.show(T.ss, '£')}</td><td>${F.show(T.ssChange, '£')}</td></tr>
        <tr><td>Excess stock, products</td><td>${F.show(T.exApproved, '£')}</td><td>${F.show(T.ex, '£')}</td><td>${F.show(T.exChange, '£')}</td></tr>
        <tr><td>Suggested orders, products</td><td>–</td><td>${F.show(T.order, '£')}</td><td>–</td></tr>
        <tr><td>Safety stock / suggested orders, materials</td><td>–</td><td>${F.show(T.rmSs, '£')} / ${F.show(T.rmOrder, '£')}</td><td>–</td></tr>
        <tr><td>Products at shortage risk (stock below lead-time demand)</td><td>–</td><td>${F.show(T.shortRisk, 'n0')}</td><td>–</td></tr></tbody></table></div>
      <p class="scie-note">${F.show(T.policies, 'n0')} product policies (${F.show(T.estimated, 'n0')} estimated), ${F.show(T.rmPolicies, 'n0')} material policies. Ranked: shortage risks first, then the largest cash release.</p>
      <div class="w"><table class="scie-table"><thead><tr><th>Product</th><th>Segment</th><th>Shortage risk</th><th>Cash released</th><th>Suggested order</th><th>Evidence</th></tr></thead><tbody>${top.map(card).join('')}</tbody></table></div>
      <h4>Forecast history <span class="scie-note">(preview)</span></h4>
      <p>${f.p3cMsg ? `<span class="scie-dup-msg" role="status">${esc(f.p3cMsg)}</span> ` : ''}${mon ? esc(mon.summary) : 'No history loaded: start one with this analysis, or load a saved history file.'}</p>
      <p><button type="button" class="scie-btn" data-p3c-capture>Add this analysis to the history</button> <button type="button" class="scie-btn scie-ghost" data-p3c-download${mon ? '' : ' disabled'}>Download history (.json.gz)</button>
        <label class="scie-btn scie-ghost">Load history file<input type="file" accept=".gz,.json,application/gzip,application/json" data-p3c-load hidden></label>${mon && mon.v2 ? ` <button type="button" class="scie-btn scie-ghost" data-p3c-download-v1>Download a copy for older SCIE versions</button>` : ''}</p>${mon && mon.v2 ? `<p class="scie-note">${esc(mon.v2)}</p>` : ''}</div>`;
  }
  /* ---- Procurement & Suppliers (Phase 2) ---------------------------------------------------------------------------- */
  const FMT_MRP = { 'x.av': 'n0', rq: 'n0', gross: 'n0', 'x.ssU': 'n0', net: 'n0', 'x.moq': 'n0', qty: 'n0', val: '£', netU: 'n0' };
  function buy(ctx) {
    const S = ctx.S, f = ctx.filters, vms = V.forSub(S, 'procurement', 'buy'), v = id => pick(vms, id);
    const t = v('mrp-rows'), stF = f.st || '', sup = f.sup || '', list = t.rows.filter(r => (!stF || r.ref.st === stF) && (!sup || r.ref.x.sup === sup));
    const sups = [...new Set(t.rows.map(r => r.ref.x.sup).filter(Boolean))].sort();
    const avail = pick(V.forTab(S, 'Materials'), 'rm-cover-lt');
    if (noMaterials(S)) return `${head('What to buy', 'What must be ordered, how much and by when.', ['MRP'])}
      ${scopeNote('No materials in this workbook.', 'This purchase plan works out materials from a bill of materials, and this business buys and sells finished products, so there is nothing to plan here. For finished products, Inventory › Stock health & ABC shows which products are short or running short, and the priority findings give the action. SCIE does not yet give buy-by dates for finished products.')}
      <button type="button" class="scie-btn" data-go="inventory/health">Open stock health</button> <button type="button" class="scie-btn" data-go="scenarios/recommendations">Priority findings</button>`;
    return `${head('What to buy', `What must be ordered, how much and by when. ${v('mrp-order-now').provenance.basis}. Confirm supplier terms before ordering.`, ['MRP'])}
      ${kpis([U.kpi(v('mrp-order-now'), 'red', 'cart'), U.kpi(v('mrp-soon'), 'orange', 'cart'), U.kpi(v('mrp-net'), 'blue', 'table'), U.kpi(v('mrp-value'), 'navy', 'value'), U.kpi(v('mrp-na'), 'teal', 'db')])}
      ${grid(U.panel({ id: 'mrp-urgent', title: 'Order now', q: v('mrp-urgent').question, icon: 'cart', body: U.table(v('mrp-urgent'), { fmt: FMT_MRP, items: true, empty: 'Nothing has to be ordered now.' }), badges: U.badges(v('mrp-urgent')) }))}
      ${grid(U.panel({ id: 'mrp-status', title: v('mrp-status').title, q: v('mrp-status').question, icon: 'chart', span: 'scie-span-6', body: U.chart(v('mrp-status')) }),
        U.panel({ id: 'mrp-by-supplier', title: v('mrp-by-supplier').title, q: v('mrp-by-supplier').question, icon: 'chart', span: 'scie-span-6', body: U.chart(v('mrp-by-supplier'), { horizontal: true, tall: true }) }))}
      ${avail ? grid(U.panel({ id: avail.id, title: 'Material availability: cover against lead time', q: 'The 20 materials with the least cover: days of stock against the days a replenishment takes.', icon: 'chart', body: U.chart(avail, { horizontal: true, xtall: true }), badges: U.badges(avail) })) : ''}
      ${grid(U.panel({ id: 'mrp-rows', title: 'All materials', q: `Showing ${F.show(list.length)} of ${F.show(t.rows.length)}, by status then value.`, icon: 'table', body: `<div class="scie-filters" role="group" aria-label="Filters">${sel('st', 'Status', stF, [['', 'All'], ['ORDER NOW', 'Order now'], ['Order soon', 'Order soon'], ['Plan', 'Plan'], ['Covered', 'Covered'], ['Not Assessed', 'Not Assessed']])}${sel('sup', 'Supplier', sup, [['', 'All']].concat(sups.map(x => [x, x])))}<button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>${U.table(t, { rows: list, fmt: FMT_MRP, items: true })}`, badges: U.badges(t) }))}`;
  }
  const FMT_SU = { score: 'n1', n: 'n0', otd: 'n1', delayed: 'n0', shortN: 'n0', excl: 'n0', late: 'n1', stated: 'n0', ltA: 'n1', ltS: 'n1', fill: 'n1', over: 'n0', overN: 'n0', mats: 'n0', risk: 'n0' };
  function suppliers(ctx) {
    const S = ctx.S, f = ctx.filters, vms = V.forSub(S, 'procurement', 'suppliers'), v = id => pick(vms, id);
    const t = v('su-rows'), cat = f.cat || '', list = cat ? t.rows.filter(r => r.ref.cat === cat || (cat === 'na' && /^Not Assessed/.test(r.ref.cat))) : t.rows;
    const ch = (id, span, o) => (v(id) ? U.panel({ id, title: v(id).title, q: v(id).question, icon: 'chart', span, body: U.chart(v(id), o || {}), badges: U.badges(v(id)) }) : '');
    return `${head('Supplier performance', `Which suppliers put supply at risk, and on what evidence. ${v('su-high').provenance.basis}. A supplier without enough valid lines is Not Assessed — Insufficient Evidence, not scored.`, ['Suppliers'])}
      ${noPOs(S) ? scopeNote('No purchase orders supplied.', 'Delivery performance, lead times and fill rates are measured from purchase orders, so every supplier is Not Assessed and those columns are unavailable. The list still shows which suppliers the at-risk materials depend on.') : ''}
      ${kpis([U.kpi(v('su-high'), 'red', 'handshake'), U.kpi(v('su-medium'), 'orange', 'handshake'), U.kpi(v('su-at-risk'), 'purple', 'alert'), U.kpi(v('su-limited'), 'navy', 'table'), U.kpi(v('su-na'), 'teal', 'db')])}
      ${grid(ch('su-score', 'scie-span-6', { horizontal: true, tall: true }), ch('su-otd-fill', 'scie-span-6', { horizontal: true, tall: true }))}
      ${grid(ch('su-lt', 'scie-span-7', { horizontal: true, tall: true }), U.panel({ id: 'su-recs', title: v('su-recs').title, q: v('su-recs').question, icon: 'bulb', span: 'scie-span-5', body: U.recs(v('su-recs')) }))}
      ${grid(U.panel({ id: 'su-rows', title: t.title, q: `Showing ${F.show(list.length)} of ${F.show(t.rows.length)}, ordered by at-risk materials then score.`, icon: 'table', body: `<div class="scie-filters" role="group" aria-label="Filters">${sel('cat', 'Risk class', cat, [['', 'All'], ['High risk', 'High'], ['Medium risk', 'Medium'], ['Low risk', 'Low'], ['na', 'Not Assessed']])}<button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>${U.table(t, { rows: list, fmt: FMT_SU })}`, badges: U.badges(t) }))}`;
  }
  const FMT_RC = { inv: 'n0', po: 'n0', gap: 'n0', val: '£', n: 'n0' };
  function reconciliation(ctx) {
    const S = ctx.S, f = ctx.filters, vms = V.forSub(S, 'procurement', 'reconciliation'), v = id => pick(vms, id);
    const t = v('rc-rows'), sign = f.gap || '', list = t.rows.filter(r => !sign || (sign === 'over' ? r.ref.gap > 0 : r.ref.gap < 0));
    if (noPOs(S)) return `${head('On-order reconciliation', 'Whether the “on order” quantities in the inventory record are backed by real purchase orders at the snapshot date.', ['Data quality'])}
      ${scopeNote('No purchase orders supplied.', 'The on-order quantities in the stock record are used as recorded and cannot be checked. Supplying open and recent purchase orders would allow this check, measured lead times and supplier delivery reliability.')}`;
    return `${head('On-order reconciliation', 'Whether the “on order” quantities in the inventory record are backed by real purchase orders at the snapshot date. A difference is a data-reconciliation finding, not by itself lost stock or a purchasing error.', ['Data quality'])}
      ${kpis([U.kpi(v('rc-gap-n'), 'orange', 'alert'), U.kpi(v('rc-gap-value'), 'navy', 'value'), U.kpi(v('rc-top10'), 'purple', 'chart')])}
      ${v('rc-largest') ? grid(U.panel({ id: 'rc-largest', title: v('rc-largest').title, q: v('rc-largest').question, icon: 'chart', body: U.chart(v('rc-largest'), { horizontal: true, tall: true }), badges: U.badges(v('rc-largest')) })) : ''}
      ${grid(U.panel({ id: 'rc-rows', title: t.title, q: `Showing ${F.show(list.length)} of ${F.show(t.rows.length)}.`, icon: 'table', body: `<div class="scie-filters" role="group" aria-label="Filters">${sel('gap', 'Gap', sign, [['', 'All'], ['over', 'More on order than POs'], ['under', 'Fewer on order than POs']])}<button type="button" class="scie-link" data-filter-clear="1">Clear filters</button></div>${U.table(t, { rows: list, fmt: FMT_RC, items: true })}`, badges: U.badges(t) }))}`;
  }

  /* ---- Data Management › Duplicates & gaps (Stage 3B Phase 3, owner rules A–F, 25 Nov 2026) ----------------------------
   * One card per product-month recorded on more than one row: every competing record side by side, the one in use marked,
   * and the three choices (owner rule B). The decision is saved by CGEngine.duplicates (shell click handler) and the analysis
   * re-runs, so every screen uses it. Nothing here calculates: status, the record in use and row numbers come from the engine. */
  const DUP_STATUS = { unreviewed: 'Needs review: the first row is used for now', invalidated: 'Decision no longer applies: needs review again', accepted: 'Resolved: first row confirmed', chosen: 'Resolved: another row chosen', excluded: 'Resolved: month excluded' };
  const DUP_SHOW = 30;
  function cellOf(v) { return v instanceof Date ? (isFinite(v) ? v.toISOString().slice(0, 10) : 'Invalid date') : v === null || v === undefined || v === '' ? '–' : typeof v === 'number' ? F.show(v) : String(v); }
  function dupCard(g) {
    /* columns whose values differ between the rows first (what the customer is choosing between), then the rest; the product
       and an identical month are already in the card's heading. Comparison of displayed text only, no calculation. */
    const all = [...new Set(g.rows.flatMap(r => Object.keys(r.rec)))], differs = c => new Set(g.rows.map(r => cellOf(r.rec[c]))).size > 1;
    const dc = all.filter(differs), rest = all.filter(c => !differs(c) && c !== 'SKU' && c !== 'Month_Start'), td = (r, c) => `<td${differs(c) ? ' class="scie-dup-diff"' : ''}>${esc(cellOf(r.rec[c]))}</td>`, th = c => `<th${differs(c) ? ' class="scie-dup-diff"' : ''}>${esc(c)}${differs(c) ? ' (differs)' : ''}</th>`;
    const open = g.status === 'unreviewed' || g.status === 'invalidated';
    const btn = (choice, label, fp, ghost) => `<button type="button" class="scie-btn${ghost ? ' scie-ghost' : ''}" data-dup="${esc(g.key)}" data-choice="${choice}"${fp ? ` data-fp="${esc(fp)}"` : ''}>${esc(label)}</button>`;
    const rows = g.rows.map((r, j) => `<tr${j === g.used ? ' class="scie-dup-used"' : ''}><td>${esc(String(r.row))}${j === g.used ? '<br><b>in use</b>' : ''}${j === 0 ? '<br><span class="scie-note">first row</span>' : ''}<br>${j === 0 ? btn('accept', 'Use first row', null, g.status === 'accepted') : btn('row', 'Use this row', r.fp, g.status === 'chosen' && j === g.used)}</td>${dc.map(c => td(r, c)).join('')}${rest.map(c => td(r, c)).join('')}</tr>`).join('');
    return `<div class="scie-dup" data-dup-card="${esc(g.key)}"><h4>${esc(String(g.sku))} · ${esc(F.month(g.month))} <span class="scie-dup-st scie-dup-${esc(g.status)}">${esc(DUP_STATUS[g.status] || g.status)}</span></h4>
      ${g.why ? `<p class="scie-note">Returned for review because ${esc(g.why)}.</p>` : ''}
      <div class="w"><table class="scie-table"><thead><tr><th>Sheet row and choice</th>${dc.map(th).join('')}${rest.map(th).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
      <p>${btn('exclude', 'Exclude this month', null, g.status !== 'excluded')}${open ? '' : ` ${btn('forget', 'Clear my decision', null, true)}`}</p></div>`;
  }
  /* saved decisions: related workbook, download and load (Phase 3 follow-up, owner decision 27 Nov 2026) */
  function savedPanel(f, store) {
    const D = typeof CGEngine !== 'undefined' && CGEngine.duplicates ? CGEngine.duplicates : null; if (!D) return '';
    let rel = []; try { rel = D.related(); } catch (e) { rel = []; }
    const n = D.count();
    return `<div class="scie-dup-saved"><h4>Your saved decisions</h4>
      ${f.dgMsg ? `<p class="scie-dup-msg" role="status">${esc(f.dgMsg)}</p>` : ''}
      ${rel.map(r => `<p>${esc(F.show(r.matches))} earlier decision(s)${r.label ? ` made for <b>${esc(r.label)}</b>` : ''}${r.saved ? ` (saved ${esc(r.saved)})` : ''} match these exact records. That workbook's products or suppliers differ from this one, so they are not used unless you choose. <button type="button" class="scie-btn" data-dup-adopt="${esc(r.dataset)}">Use them here</button></p>`).join('')}
      <p>${store ? 'Decisions are saved in this browser. Renaming a product, material or supplier keeps them. To keep them safe if this browser\'s data is cleared, or to use them in another browser, download them as a file.' : 'This browser cannot save decisions: they last only until this page is closed. Download them as a file to keep them.'}</p>
      <p><button type="button" class="scie-btn scie-ghost" data-dup-export${n ? '' : ' disabled'}>Download my decisions (${esc(F.show(n))})</button>
      <label class="scie-btn scie-ghost scie-file">Load a decisions file<input type="file" accept=".json,application/json" data-dup-import hidden></label></p></div>`;
  }
  /* blank months (Stage 3C Phase 1 D, ROADMAP.md frozen 28 Nov 2026): ask the customer what a blank month means; per-product
     overrides. Saved by CGEngine.blanks (shell click handler). Preview only: the answer changes the new demand profiles (shadow),
     never a figure on these screens. Nothing here calculates: counts and answers come from the engine. */
  const BL_SHOW = 30, BL_TXT = { zero: 'no sales (zero)', unknown: 'not known' };
  function blankPanel(f) {
    const B = typeof CGEngine !== 'undefined' && CGEngine.blanks ? CGEngine.blanks : null; if (!B) return '';
    let st0; try { st0 = B.status(); } catch (e) { return ''; }
    if (!st0.products && !st0.answer && !st0.overrides.length) return '';
    const ov = {}; st0.overrides.forEach(o => { ov[o.id] = o.c; });
    const btn = (attr, val, label, on) => `<button type="button" class="scie-btn${on ? '' : ' scie-ghost'}" ${attr}="${esc(val)}">${esc(label)}</button>`;
    const shown = f.blAll === '1' ? st0.list : st0.list.slice(0, BL_SHOW);
    const row = x => `<tr><td>${esc(String(x.id))}</td><td>${esc(F.show(x.interior))}</td><td>${esc(F.show(x.trailing))}</td><td>${esc(ov[x.id] ? `${BL_TXT[ov[x.id]]} (this product only)` : st0.answer ? `${BL_TXT[st0.answer]} (your general answer)` : 'not answered: unknown')}</td>
      <td><button type="button" class="scie-btn scie-ghost" data-blank-override="${esc(String(x.id))}" data-choice="zero">Zero</button> <button type="button" class="scie-btn scie-ghost" data-blank-override="${esc(String(x.id))}" data-choice="unknown">Not known</button>${ov[x.id] ? ` <button type="button" class="scie-link" data-blank-override="${esc(String(x.id))}" data-choice="follow">Use general answer</button>` : ''}</td></tr>`;
    return `<div class="scie-dup-saved" data-blank-panel><h4>What does a blank month mean? <span class="scie-note">(preview)</span></h4>
      ${f.blMsg ? `<p class="scie-dup-msg" role="status">${esc(f.blMsg)}</p>` : ''}
      ${(() => { let rel = []; try { rel = B.related(); } catch (e) { rel = []; } return rel.map(x => `<p>Earlier answers${x.label ? ` for <b>${esc(x.label)}</b>` : ''}${x.at ? ` (${esc(x.at)})` : ''}: ${x.answer ? `blank means ${esc(BL_TXT[x.answer])}` : 'no general answer'}${x.matching ? `; ${esc(F.show(x.matching))} product answer(s) match this workbook` : ''}. That workbook's product list differs from this one, so they are not used until you choose. <button type="button" class="scie-btn scie-ghost" data-blank-adopt="${esc(x.dataset)}">Use these answers</button></p>`).join(''); })()}
      <p>${esc(F.show(st0.products))} product(s) have ${esc(F.show(st0.blankMonths))} blank month(s) after their first recorded month. Does a blank month in your workbook mean the product sold nothing that month, or that the figure is not known?</p>
      <p>Your answer is used only by the new demand profiles being tested (a preview), and only for blank months <b>between</b> months that have figures. Months after a product's last recorded month (rows that stopped arriving) are always treated as not known, whatever you answer. Every figure on these screens still treats a blank month as unknown, and nothing is filled in. You can give a different answer for single products below.</p>
      <p>${btn('data-blank-answer', 'zero', 'Blank means no sales (zero)', st0.answer === 'zero')} ${btn('data-blank-answer', 'unknown', 'Blank means not known', st0.answer === 'unknown')}${st0.answer ? ` ${btn('data-blank-answer', 'clear', 'Clear my answer', false)}` : ''}</p>
      <p class="scie-note">${st0.answer ? `Your answer (${esc(st0.answeredAt)}): blank means ${esc(BL_TXT[st0.answer])}.` : 'Not answered yet: blank months are treated as unknown.'} ${st0.storageOK ? 'Saved in this browser.' : 'This browser cannot save answers: they last until the page is closed.'}</p>
      ${st0.list.length ? `<div class="w"><table class="scie-table"><thead><tr><th>Product</th><th>Blank months inside</th><th>Blank months at the end</th><th>Answer used</th><th>This product only</th></tr></thead><tbody>${shown.map(row).join('')}</tbody></table></div>` : ''}
      ${shown.length < st0.list.length ? `<p>Showing ${esc(F.show(shown.length))} of ${esc(F.show(st0.list.length))}. <button type="button" class="scie-link" data-set="blAll=1">Show all</button></p>` : ''}</div>`;
  }
  function duplicates(ctx) {
    const S = ctx.S, vms = V.forSub(S, 'data', 'duplicates'), v = id => pick(vms, id), f = ctx.filters, gt = v('dg-groups'), gp = v('dg-gap-rows');
    const which = f.dg || 'open', all = gt.rows.map(r => r.ref), list = which === 'all' ? all : all.filter(g => (which === 'open') === (g.status === 'unreviewed' || g.status === 'invalidated'));
    const shown = f.dgAll === '1' ? list : list.slice(0, DUP_SHOW), store = typeof CGEngine !== 'undefined' && CGEngine.duplicates ? CGEngine.duplicates.storageOK() : false;
    return `${head('Duplicates & gaps', 'Months your workbook records more than once, and months it does not record at all. Nothing is deleted, added together or filled in: you decide which value counts.', ['Data quality'])}
      ${kpis([U.kpi(v('dg-open'), 'orange', 'alert'), U.kpi(v('dg-invalid'), 'red', 'alert'), U.kpi(v('dg-done'), 'green', 'table'), U.kpi(v('dg-gaps'), 'blue', 'db'), U.kpi(v('dg-trail'), 'purple', 'db')])}
      ${grid(U.panel({ id: 'dg-groups', title: gt.title, q: 'Every row is kept and nothing is added together. Until you decide, the first row in the file is used for the month: a temporary default, not a confirmed value. Choose "Use first row" to confirm it, "Use this row" to use another row, or "Exclude this month" to treat the month as missing. Your decision applies only while the rows stay exactly the same; if their values or number change, the month comes back here for review.', icon: 'table',
        body: `<div class="scie-filters" role="group" aria-label="Filters">${['open', 'done', 'all'].map(k => `<button type="button" class="scie-btn${which === k ? '' : ' scie-ghost'}" data-set="dg=${k}">${{ open: 'Needs review', done: 'Resolved', all: 'All' }[k]}</button>`).join(' ')}</div>
          ${all.length ? '' : '<p>No product-month is recorded on more than one row.</p>'}
          ${all.length && !list.length ? '<p>Nothing in this list.</p>' : ''}
          ${shown.map(dupCard).join('')}
          ${shown.length < list.length ? `<p>Showing ${F.show(shown.length)} of ${F.show(list.length)}. <button type="button" class="scie-link" data-set="dgAll=1">Show all</button></p>` : ''}
          ${savedPanel(f, store)}` }))}
      ${grid(U.panel({ id: 'dg-gap-rows', title: gp.title, q: 'A missing month is unknown, never zero, and is never filled in. Charts show it as a gap. Every forecast starts the month after the last month in the workbook; a product whose latest months are missing is still forecast, with a warning that it is less reliable.', icon: 'table', body: U.table(gp, { fmt: { 'gap.interior': 'n0', 'gap.trailing': 'n0', 'gap.observed': 'n0', 'gap.excluded': 'n0' }, items: true, empty: 'No product has a missing month.' }) }))}
      ${blankPanel(f)}`;
  }

  /* Priority findings (7 Dec 2026): cards from the engine's findings list. Display only: every text and figure is the finding's own. */
  const TIER_TONE = { 'Act now': 'red', 'Act this week': 'amber', 'Monitor': 'blue' };
  const TIER_NOTE = { 'Act now': 'Act-by date today or already passed, or a product at critical risk.', 'Act this week': 'Act-by date within the next 7 days, and serious data problems to fix before relying on the results.', 'Monitor': 'Act-by date in 8 to 14 days, supplier reliability, excess stock and policy reviews.' };
  const CONF_KEY = { High: 'high', Medium: 'medium', Low: 'low' };
  function itemTable(x) {
    if (!x.items || !x.items.length) return '';
    const anyV = x.items.some(i => i.verify);
    return `<div class="scie-ftable"><table><caption>Every material in this finding, most important first (by the sales of the products that use it).${anyV ? ' Where the two on-order figures differ the action is "Verify before ordering": the quantity is indicative until the open orders are checked.' : ''} Act-by dates are counted from the stock snapshot and rounded to the nearest day.</caption><thead><tr><th scope="col">Material</th><th scope="col">Supplier</th><th scope="col">Used in</th><th scope="col">Action</th>${anyV ? '<th scope="col" title="Verify first where the two differ">On order: records / POs</th>' : ''}<th scope="col">${anyV ? 'Indicative qty' : 'Suggested qty'}</th><th scope="col">${anyV ? 'Indicative value' : 'Purchasing value'}</th><th scope="col">Act by</th><th scope="col">Products' monthly sales</th><th scope="col">Data confidence</th></tr></thead><tbody>${x.items.map(i => `<tr><td>${esc(i.id)} ${esc(i.name)}</td><td>${esc(i.supName)}</td><td>${esc(i.products.join(', '))}</td><td>${esc(i.actText || i.act)}</td>${anyV ? `<td class="num">${i.verify ? `${F.show(i.verify.inv)} / ${F.show(i.verify.po)}` : 'agree'}</td>` : ''}<td class="num">${F.show(i.qty)}</td><td class="num">${F.show(i.valGBP, '£')}</td><td>${esc(i.byText || i.by)}</td><td class="num">${F.show(i.salesGBP, '£')}</td><td>${esc(i.conf)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function findingCards(vm, open, sections, brief) {
    if (!vm || !vm.rows.length) return '<p class="scie-note">No findings: nothing needs action from the loaded data.</p>';
    let last = '';
    return `<ol class="scie-findings">${vm.rows.map((r, i) => { const x = r.ref;
      const row = (l, v) => (v ? `<div><dt>${esc(l)}</dt><dd>${esc(v)}</dd></div>` : '');
      const hd = sections && x.tier !== last ? `<li class="scie-ftierhead" data-tier="${esc(TIER_TONE[x.tier] || 'blue')}"><h3>${esc(x.tier)}</h3><p>${esc(TIER_NOTE[x.tier] || '')}</p></li>` : ''; last = x.tier;
      return `${hd}<li class="scie-finding" data-tier="${esc(TIER_TONE[x.tier] || 'blue')}"><details${open && i < open ? ' open' : ''}><summary><span class="scie-frank">${esc(String(x.rank))}</span><span class="scie-ftier">${esc(x.tier)}</span>${x.status ? `<span class="scie-fstatus" data-status="verify" title="The figures behind this finding disagree; check them before acting.">${esc(x.status)}</span>` : ''}<span class="scie-fconf" data-conf="${esc(CONF_KEY[x.confidence] || 'na')}" title="Data confidence is the quality of the evidence behind this finding: how complete and reliable the data is. It is not a rating of a supplier, product or team, and it does not change how urgent the finding is.">Data confidence: ${esc(x.confidence)}</span><span class="scie-ftitle">${esc(x.title)}</span><span class="scie-fimpact">${esc(x.impact)}</span></summary>
        <dl class="scie-fdl">${row('Affected', x.affected)}${row('Why it matters', x.why)}${row('What to do', x.action)}${row('Evidence', x.evidence)}${row('Data confidence (evidence)', x.confWhy ? `${x.confidence} – ${x.confWhy}` : x.confidence)}${row('Limitations', x.limits)}${row('Why this position', x.rankWhy)}</dl>
        ${brief ? (x.items && x.items.length ? `<p class="scie-note">The full list of ${esc(String(x.items.length))} materials is on the Priority findings screen.</p>` : '') : itemTable(x)}
        ${x.drillArea ? `<button type="button" class="scie-link" data-go="${esc(`${x.drillArea}/${x.drillView}`)}">See the detail →</button>` : ''}</details></li>`; }).join('')}</ol>`;
  }
  function findings(ctx) {
    const S = ctx.S, all = V.forSub(S, 'scenarios', 'recommendations'), vms = all.filter(m => m.id.startsWith('fi-')), v = id => pick(vms, id), demo = V.at(S, 'R.demo'), sum = all.filter(m => !m.id.startsWith('fi-'))
    // 27 Dec 2026: with no materials supplied (a business buying finished products), the material ordering tiles always read 0 or £0;
    // they are left out so they cannot be read against the reordering of products bought in (shown separately in the report)
    const noMats = !((V.at(S, 'R.rm') || []).length);
    return `${head('Priority findings', `The action list, most urgent first${demo ? ' (demonstration data: simulated, not a real client)' : ''}. Built only from results SCIE has already calculated; it suggests, you decide. Money figures of different kinds are never added together.`, ['Summary'])}
      ${noMats ? kpis([U.kpi(v('fi-sales'), 'orange', 'value', '£'), U.kpi(v('fi-excess'), 'purple', 'box', '£')]) : kpis([U.kpi(v('fi-actnow'), 'red', 'alert'), U.kpi(v('fi-actweek'), 'orange', 'alert'), U.kpi(v('fi-sales'), 'orange', 'value', '£'), U.kpi(v('fi-spend'), 'blue', 'cart', '£'), U.kpi(v('fi-excess'), 'purple', 'box', '£')])}
      ${noMats ? '<p class="scie-note">No materials were supplied, so the material ordering figures (materials to order now or this week, and their suggested purchasing value) are not shown. A business that buys finished products has no materials; any reordering of products bought in is shown separately where included.</p>' : ''}
      <p class="scie-note">Three different money measures, never added together. <b>Monthly sales of products affected</b>: average monthly sales value over the last 12 months (recorded units × selling price) of ${F.show(V.at(S, 'findingsTotals.uniqueProducts'))} of ${F.show(V.at(S, 'findingsTotals.productsWithSales'))} products (${F.show(V.at(S, 'findingsTotals.salesSharePct'), 'n1')}% of monthly sales), each product counted once: sales at risk if supply runs short, not a loss. <b>Suggested purchasing value</b>: SCIE's suggested new-order quantities × recorded unit cost. <b>Potential excess stock value</b>: an upper bound, not a saving.</p>
      <p class="scie-note"><b>Two separate labels on every finding.</b> <b>When</b> (Act now, Act this week, Monitor) says how soon to act, from the act-by dates. <b>Data confidence</b> (High, Medium, Low) is the quality of the evidence: how complete and reliable the data behind the finding is. It is not a rating of a supplier, product or team: a supplier can deliver badly with High data confidence. A finding with Low data confidence is still as urgent as its label says: check the underlying data as you act. Some findings also say <b>Verify before ordering</b>: two of your records disagree, so check the figures named before placing orders.</p>
      <p class="scie-note"><b>How the list is ordered.</b> First by when to act (Act now, Act this week, Monitor; from the act-by dates). Within each group, findings with High or Medium confidence come before Low; then the larger money figure (for materials, the sales of products using the single most important material, so a long list of small problems does not outrank one serious problem); then the most overdue.</p>
      <div class="scie-actions"><button type="button" class="scie-btn" data-act="print-findings">Print or save as PDF</button></div>
      <p class="scie-hosted-note">This online demonstration runs inside a viewer that blocks printing and downloads. Printing, PDF and Excel export work in SCIE itself.</p>
      ${grid(U.panel({ id: 'fi-list', title: 'Findings', q: 'Select a finding to see affected items, evidence, confidence and limitations.', icon: 'bulb', body: findingCards(v('fi-list'), 1, true) }))}
      <div class="scie-mgmt-counts"><h3 class="scie-subhead">Management summary counts</h3>${kpis(sum.filter(m => m.kind === 'kpi').map((m, i) => U.kpi(m, TONES[i] || 'navy')))}
      ${sum.filter(m => m.kind === 'recommendation').map(m => grid(U.panel({ id: m.id, title: m.title, q: m.question, icon: 'bulb', body: U.recs(m) }))).join('')}</div>`;
  }
  const BESPOKE = { 'data/duplicates': duplicates, 'planning/forecast': forecast, 'planning/accuracy': accuracy, 'planning/policy': policy, 'procurement/buy': buy, 'procurement/suppliers': suppliers, 'procurement/reconciliation': reconciliation, 'scenarios/recommendations': findings, 'overview/dashboard': overview, 'inventory/stock': stock, 'inventory/health': health, 'inventory/excess': excess, 'reports/report': reportScreen, 'reports/workbook': workbookScreen, 'data/load': loadScreen };
  function render(ctx) {
    return draw(ctx);
  }
  function draw(ctx) {
    U.begin();
    const key = `${ctx.area.id}/${ctx.sub.id}`;
    if (BESPOKE[key]) return BESPOKE[key](ctx);
    /* screens whose data this workbook does not contain say so, in place of empty charts and tables */
    const missing = key === 'scenarios/comparison' && noMaterials(ctx.S) ? ['No materials in this workbook.', 'This comparison covers material reorder policies and supply sources, so it has nothing to compare for a business that buys and sells finished products.']
      : key === 'production/attainment' && noProdOrders(ctx.S) ? ['No production orders supplied.', 'Schedule attainment compares planned with completed production orders. Supplying open and recently completed production orders would allow it, and would let production feasibility use your real orders instead of illustrative ones.']
      : null;
    if (missing) return `${head(ctx.sub.label, '', ctx.sub.original)}${scopeNote(missing[0], missing[1])}`;
    return generic(ctx, V.forSub(ctx.S, ctx.area.id, ctx.sub.id), '');
  }
  G.CGScreens = Object.freeze({ render, BESPOKE });
})(typeof window !== 'undefined' ? window : globalThis);
