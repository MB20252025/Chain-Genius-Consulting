// What makes each paid report its own product (owner brief 30 Dec 2026, section 3). Both run inside the SCIE page before printing.
// Nothing is calculated here: every figure is one SCIE already shows on its own Materials, MRP and Production tabs.
//   coverInPage: the cover names the package (Stock Diagnostic, Manufacturing Diagnostic, SCIE Monitor report); it keeps the words
//     "Supply Chain Diagnostic" as its description.
//   mfgSectionInPage: Manufacturing Diagnostic only: a "Materials and production" section before "Scope and method": what the
//     materials need, whether a typical batch (or the open orders) can be made from them, how production has kept to plan, and where
//     the material value sits.

export const COVER = {
  'diagnostic-stock': ['Stock Diagnostic', 'A Supply Chain Diagnostic for businesses that buy in and sell stock: what will run out, what to reorder, where cash is tied up, and which suppliers to rely on.'],
  'diagnostic-manufacturing': ['Manufacturing Diagnostic', 'A Supply Chain Diagnostic for manufacturers: finished products and the materials behind them, what to buy through your bills of materials, and whether production can be supplied.'],
  'quarterly-stock': ['Quarterly Stock Review', 'A Supply Chain Diagnostic repeated each quarter with your saved matching: what has changed since your last review, and what needs attention now.'],
  'quarterly-manufacturing': ['Quarterly Stock Review', 'A Supply Chain Diagnostic for manufacturers, repeated each quarter: what has changed since your last review, including materials, and what needs attention now.'],
  monitor: ['SCIE Monitor report', 'A Supply Chain Diagnostic of your stock, refreshed with your latest data: what has changed since your last report, and what needs attention now.'],
};

export function coverInPage(c) {
  const h = document.querySelector('.scie-report-cover h1'); if (!h || !c || /Quarterly/.test(h.textContent)) return false;
  h.textContent = c[0]; const p = document.createElement('p'); p.className = 'scie-report-for scie-cover-what'; p.textContent = c[1]; h.after(p); return true;
}

export function mfgSectionInPage() {
  const V = window.CGVM, rep = document.querySelector('.scie-report'); if (!V || !rep) return { added: false, why: 'no report' };
  const S = V.source(), by = {}; for (const a of V.primary(S)) for (const s of a.subs || []) for (const vm of V.forSub(S, a.id, s.id)) by[vm.id] = vm;
  const esc = x => String(x == null ? '–' : x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => (typeof v === 'number' && isFinite(v) ? v : null), kpi = id => (by[id] && by[id].kind === 'kpi' ? num(by[id].value) : null);
  const n0 = v => (v == null ? '–' : Math.round(v).toLocaleString('en-GB')), pct = v => (v == null ? '–' : (Math.round(v * 10) / 10) + '%');
  const gbp = v => (v == null ? '–' : '£' + Math.round(v).toLocaleString('en-GB'));
  const tbl = (cols, rows) => `<div class="w"><table class="scie-table"><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const rmCount = kpi('rm-count'); if (!rmCount) return { added: false, why: 'no materials' };
  const names = {}; for (const id of ['fg-items', 'rm-items']) { const t = by[id]; if (t && t.rows) for (const r of t.rows) names[r.cells[0]] = r.cells[1]; }
  const parts = [];
  // 1. materials
  parts.push(`<h3>What your materials need</h3><p>SCIE follows demand for each finished product through its bill of materials to the materials it uses, then compares that with stock, open purchase orders and supplier lead times.</p>
    ${tbl(['Measure', 'Value'], [['Materials analysed', n0(rmCount)], ['Materials at high or critical risk', n0(kpi('rm-high-risk'))], ['Materials needing action now', n0(kpi('mrp-order-now'))], ['Materials needing action soon', n0(kpi('mrp-soon'))],
      ['Materials with a net requirement', n0(kpi('mrp-net'))], ['Raw-material value', gbp(kpi('rm-value'))]])}
    <p class="scie-note">The materials to order are listed, with suppliers and act-by dates, in the priority findings above.</p>`);
  // 2. can production be supplied?
  const pf = by['pf-status'], pr = by['pf-rows'];
  if (pf && pf.kind === 'bar' && pf.labels && pf.series && pf.series[0]) {
    const vals = pf.series[0].values || pf.series[0].data || [], lab = pf.labels.map(l => (typeof l === 'object' && l ? l.label : String(l)));
    const illus = pr && pr.rows && pr.rows.length && pr.rows.every(r => /illustrative order/i.test(String((r.cells || [])[r.cells.length - 1] || '')));
    parts.push(`<h3>${illus ? 'Could you make a typical order of each product today?' : 'Can the open production orders be supplied?'}</h3>
      <p>${illus ? 'Your data had no open production orders, so SCIE tested one typical order of each product, at its usual quantity, against the materials in stock and on order. A shortage means a normal batch could not be made today without buying materials first.' : 'SCIE checked each open production order against the materials in stock and on order, through your bills of materials.'}</p>
      ${tbl(['Status', 'Orders'], lab.map((l, i) => [l, n0(num(vals[i]))]))}
      <p class="scie-note">Materials only: SCIE has no capacity or routing data, so machine time and labour are not tested.${illus ? ' Send your open and planned production orders to test your real schedule.' : ''}</p>`);
  }
  // 3. production against plan
  const pa = by['pa-chart'], w = kpi('pa-weighted'), orders = kpi('pa-orders');
  if (w != null) {
    const rows = pa && pa.labels ? pa.labels.slice(0, 8).map((l, i) => { const id = typeof l === 'object' && l ? l.label : String(l); return [id + (names[id] ? ' ' + names[id] : ''), pct(num((pa.series[0].values || pa.series[0].data || [])[i]))]; }) : [];
    parts.push(`<h3>Production against plan</h3><p>Across ${n0(orders)} completed production orders, ${pct(w)} of the planned quantity was made (weighted by quantity). The products furthest below plan:</p>
      ${rows.length ? tbl(['Product', 'Attainment'], rows) : ''}<p class="scie-note">Persistent shortfalls usually point to a material, capacity or planning problem; the materials above are the first place to look.</p>`);
  }
  // 4. where the material value sits (ABC)
  const abc = by['he-abc-rm'];
  if (abc && abc.rows && abc.rows.length) parts.push(`<h3>Where material spend goes</h3><p>ABC classification of materials by annual value: the A materials are the ones whose price, availability and stock matter most.</p>
    ${tbl((abc.columns || []).map(c => c.label), abc.rows.slice(0, 3).map(r => (r.cells || []).map(c => (typeof c === 'number' ? Math.round(c * 10) / 10 : c))))}`);
  // 5. records against purchase orders
  const gap = kpi('rc-gap-value');
  if (gap) parts.push(`<h3>Stock records against purchase orders</h3><p>Your stock records show ${gbp(gap)} more material on order (at standard cost) than your open purchase orders support. Until this is checked, SCIE counts only the purchase orders as incoming supply, so some suggested orders may be larger than needed: the findings marked "Verify before ordering" say which.</p>`);
  const secs = [...rep.querySelectorAll('.scie-report-sec')], scope = secs.find(s => /Scope and method/.test((s.querySelector('h2') || {}).textContent || ''));
  const n = scope ? +((scope.querySelector('h2').textContent.match(/^(\d+)/) || [])[1]) : secs.length + 1;
  const sec = document.createElement('section'); sec.className = 'scie-report-sec scie-mfg-sec';
  sec.innerHTML = `<h2 class="scie-report-h">${n}. Materials and production</h2><p>This section is part of the Manufacturing Diagnostic. It looks behind your finished products at the materials and production that supply them.</p>${parts.join('')}`;
  if (scope) { scope.before(sec); secs.slice(secs.indexOf(scope)).forEach(s => { const h = s.querySelector('h2'); h.textContent = h.textContent.replace(/^(\d+)/, d => String(+d + 1)); }); } else rep.appendChild(sec);
  const toc = rep.querySelector('.scie-report-toc'); if (toc) { const li = document.createElement('li'); li.textContent = 'Materials and production'; const at = [...toc.children].find(x => /Scope and method/.test(x.textContent)); at ? at.before(li) : toc.appendChild(li); }
  return { added: true, parts: parts.length };
}

// a Stock package sent data with materials or production (30 Dec 2026): SCIE analysed products only (render.js, CGIntake.stockScope),
// so the report says why materials and production are absent, where SCIE's own wording says "not supplied"
export const STOCK_SCOPE_NOTE = 'This is a Stock Diagnostic, so SCIE analysed products only. The materials, bills of materials and production records in your data were set aside and not used; where this report says they were not supplied, that is why. The SCIE Diagnostic: Manufacturing covers them.';
export function stockScopeNoteInPage(text) {
  const h = [...document.querySelectorAll('.scie-report h2')].find(x => /Scope and method/i.test(x.textContent)); if (!h) return false;
  const p = document.createElement('p'); p.className = 'scie-stock-scope'; p.textContent = text; h.insertAdjacentElement('afterend', p); return true;
}
