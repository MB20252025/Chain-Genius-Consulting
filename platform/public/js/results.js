/* "Your results" (29 Dec 2026, owner decision): the customer's own results pages for a released report, alongside the PDF.
   Five pages: Overview, Stock & risk, Forecasts, What to buy, Suppliers (Materials & suppliers for a manufacturer).
   Every figure is SCIE's own, stored with the report when it was built (GET /api/cases/:id/files/:fid/results). A free Health Check
   shows the Overview; the other pages are locked and show the fictional demonstration business instead (no customer data). */
(function (G) {
  const { api, esc, date } = G.CG;
  const n0 = v => (v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('en-GB'));
  const n1 = v => (v == null || !isFinite(v) ? '–' : (Math.round(v * 10) / 10).toLocaleString('en-GB'));
  const gbp = v => (v == null || !isFinite(v) ? '–' : '£' + (Math.abs(v) >= 100000 ? (Math.round(v / 1000)).toLocaleString('en-GB') + 'k' : Math.round(v).toLocaleString('en-GB')));
  const pct = (v, max) => Math.max(0, Math.min(100, max ? (v / max) * 100 : 0));
  const tierCls = t => (/now/i.test(t || '') ? 'now' : /week/i.test(t || '') ? 'week' : 'mon');
  const monthLabel = ym => { const [y, m] = String(ym).split('-'); return new Date(Date.UTC(+y, +m - 1, 1)).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' }); };
  const addMonths = (ym, k) => { const [y, m] = String(ym).split('-').map(Number), d = new Date(Date.UTC(y, m - 1 + k, 1)); return d.toISOString().slice(0, 7); };
  // ---------------------------------------------------------------- small chart pieces (widths are set after insertion: strict CSP)
  const card = (title, body, note, wide) => `<section class="rs-card${wide ? ' rs-wide' : ''}"><h3>${esc(title)}</h3>${body}${note ? `<p class="rs-note">${note}</p>` : ''}</section>`;
  const empty = what => `<p class="rs-empty">${esc(what)}</p>`;
  function bars(rows, { max, unit = '', marker, markerLabel = '', fmt = n1 } = {}) {
    if (!rows.length) return empty('Not enough data for this chart.');
    const M = max || Math.max(...rows.map(r => Math.max(r.v || 0, marker ? marker(r) || 0 : 0)), 1);
    return `<div class="rs-bars">${rows.map(r => { const mk = marker ? marker(r) : null;
      return `<div class="rs-row"><div class="rs-lab">${r.label}</div><div class="rs-track"><span class="rs-bar ${r.tone || ''}" data-w="${pct(r.v || 0, M)}"></span>${mk != null ? `<span class="rs-mark" data-l="${pct(mk, M)}"></span>` : ''}</div><div class="rs-val">${r.text != null ? esc(r.text) : fmt(r.v) + unit}${mk != null ? `<small>${esc(markerLabel)} ${fmt(mk)}${unit}</small>` : ''}</div></div>`; }).join('')}</div>`;
  }
  function stack(parts, unit = '') {
    const tot = parts.reduce((t, p) => t + (p.v || 0), 0); if (!tot) return empty('Nothing to show.');
    return `<div class="rs-stack">${parts.filter(p => p.v).map(p => `<span class="${p.tone}" data-w="${pct(p.v, tot)}" title="${esc(p.label)}"></span>`).join('')}</div><ul class="rs-legend">${parts.map(p => `<li><i class="${p.tone}"></i><b>${n0(p.v)}${p.v === 1 ? unit.replace(/s$/, '') : unit}</b> ${esc(p.label)}</li>`).join('')}</ul>`;
  }
  const TONES = ['t-bad', 't-warn', 't-mid', 't-ok', 't-grey', 't-navy'];
  const barData = (b, names) => (b && b.labels ? b.labels.map((l, i) => ({ label: names && names[l] ? `<b>${esc(l)}</b> ${esc(names[l])}` : b.names && b.names[i] ? `<b>${esc(l)}</b> ${esc(b.names[i])}` : esc(l), v: (b.series[0].values || [])[i] })) : []);
  const supNames = R => { const t = R.suppliers && R.suppliers.rows, o = {}; if (t && t.columns) { const a = t.columns.indexOf('Supplier'), b = t.columns.indexOf('Name'); if (a >= 0 && b >= 0) t.rows.forEach(r => { o[r[a]] = r[b]; }); } return o; };
  function ring(score) {
    const v = Math.max(0, Math.min(100, score || 0)), r = 46, c = 2 * Math.PI * r, tone = v >= 80 ? '#7FB687' : v >= 60 ? '#E2B04A' : '#E07A5F';
    return `<svg class="rs-ring" viewBox="0 0 120 120" role="img" aria-label="Stock health score ${n0(v)} out of 100"><circle cx="60" cy="60" r="${r}" fill="none" stroke="rgba(255,255,255,.14)" stroke-width="12"/><circle cx="60" cy="60" r="${r}" fill="none" stroke="${tone}" stroke-width="12" stroke-linecap="round" stroke-dasharray="${(c * v / 100).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/><text x="60" y="58" text-anchor="middle" class="rs-ring-v">${n0(v)}</text><text x="60" y="78" text-anchor="middle" class="rs-ring-l">out of 100</text></svg>`;
  }
  function lineSvg(p, months) {
    const W = CHART_W, H = W < 500 ? 240 : 260, L = 44, R = 12, T = 14, B = 30, hist = p.hist || [], f = p.f || [], hi = p.hi || [], lo = p.lo || [], n = hist.length + f.length;
    if (!hist.length || !f.length) return empty('No forecast for this product.');
    const all = [...hist, ...hi, ...lo, ...f].filter(v => v != null), top = Math.max(1, Math.ceil(Math.max(...all) * 1.1)), x = i => L + (i / Math.max(1, n - 1)) * (W - L - R), y = v => T + (1 - v / top) * (H - T - B);
    const path = (arr, off) => arr.map((v, i) => (v == null ? null : `${x(i + off).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean).join(' ');
    const o = hist.length, band = f.map((_, i) => `${x(o + i).toFixed(1)},${y(hi[i] ?? f[i]).toFixed(1)}`).join(' ') + ' ' + f.map((_, i) => `${x(o + f.length - 1 - i).toFixed(1)},${y(lo[f.length - 1 - i] ?? f[f.length - 1 - i]).toFixed(1)}`).join(' ');
    const lastH = [...hist].reverse().find(v => v != null), first = months && months[0], ticks = [];
    for (let i = 0; i < n; i += Math.max(1, Math.round(n / 6))) ticks.push(i);
    const lab = i => (first ? monthLabel(addMonths(first, i)) : String(i + 1)), grid = [0, top / 2, top].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="rs-gl"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" class="rs-tk">${n0(v)}</text>`).join('');
    return `<svg class="rs-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${p.name || p.id}: monthly demand and SCIE forecast of about ${n0(f[0])} a month`)}">${grid}<polygon points="${band}" class="rs-band"/><line x1="${x(o - .5)}" x2="${x(o - .5)}" y1="${T}" y2="${H - B}" class="rs-split"/><polyline points="${path(hist, 0)}" class="rs-hist"/><polyline points="${lastH != null ? `${x(o - 1).toFixed(1)},${y(lastH).toFixed(1)} ` : ''}${path(f, o)}" class="rs-fc"/>${ticks.map(i => `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" class="rs-tk">${esc(lab(i))}</text>`).join('')}<text x="${x(o) + 4}" y="${T + 12}" class="rs-tk rs-tk-fc">Forecast</text></svg>`;
  }
  function table(t, max = 30) {
    if (!t || !t.rows || !t.rows.length) return empty('Nothing to list.');
    return `<div class="rs-tw"><table class="cg-table rs-table"><thead><tr>${t.columns.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${t.rows.slice(0, max).map(r => `<tr>${r.map((c, i) => `<td data-label="${esc(t.columns[i] || '')}">${esc(c == null ? '–' : typeof c === 'number' ? n1(c) : c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${t.total > max ? `<p class="rs-note">The first ${max} of ${t.total} are shown; the report lists them all.</p>` : ''}`;
  }
  const anyVm = (v, n = 12) => (v == null ? '' : v.items ? `<ol class="rs-steps">${v.items.slice(0, n).map(x => `<li>${esc(x)}</li>`).join('')}</ol>` : typeof v === 'number' ? `<p class="rs-big">${n1(v)}</p>` : v.rows ? table(v, n) : v.labels ? bars(barData(v).slice(0, n)) : v.text ? `<p class="rs-text">${esc(v.text)}</p>` : '');
  const tilesRow = (list, light) => `<div class="rs-tiles${light ? ' rs-tiles-light' : ''}">${list.filter(([, v]) => v != null && v !== '–').map(([l, v]) => `<div class="rs-tile"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
  let CHART_W = 640; // drawn at the width it is shown, so its labels stay readable on a phone
  // ---------------------------------------------------------------- pages
  function overview(R) {
    const o = R.overview || {}, mfg = R.kind === 'manufacturing';
    const tiles = [['Stock value', gbp(o.stockValue)], [mfg ? 'Products and materials' : 'Products analysed', n0(o.items)], ['High or critical risk', n0(o.highRisk)], ['Above 90 days of need', gbp(o.excess)]].concat(mfg ? [['Materials to order now', n0(o.orderNow)]] : []);
    const free = (o.exposure || []).length && (o.exposure || []).every(e => !('value' in e)), exp = (o.exposure || []).filter(e => e && (free || e.value != null)), fam = mfg ? (o.group || o.family) : o.family, mix = o.riskMix;
    return `<div class="rs-hero"><div>${ring(o.health)}</div><div class="rs-tiles">${tiles.map(([l, v]) => `<div class="rs-tile"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div></div>
    <div class="rs-grid">
      ${card('What needs doing first', o.findings && o.findings.length ? `<ol class="rs-find">${o.findings.map(f => `<li><span class="rs-tier rs-${tierCls(f.tier)}">${esc(f.tier || '')}</span><div><b>${esc(f.title)}</b><span>${esc(f.impact || '')}</span></div></li>`).join('')}</ol>` : empty('No findings.'), 'The same findings as your report, in the same order. Open the report for the evidence behind each one.')}
      ${exp.length ? card('Where the business is exposed', `<ul class="rs-exp">${exp.map(e => `<li><span class="rs-tier rs-${tierCls(e.tier)}">${esc(e.tier)}</span><span class="rs-exp-l">${esc(EXPO[e.key] || e.key)}</span><b>${free ? n0(e.products) + '<small class="rs-u"> product' + (e.products === 1 ? '' : 's') + '</small>' : gbp(e.value)}</b><small>${free ? '' : esc(e.basis || '')}${!free && e.products ? ' · ' + e.products + ' product' + (e.products === 1 ? '' : 's') : ''}</small></li>`).join('')}</ul>`, free ? 'The SCIE Diagnostic puts a value on each area, and shows the products and orders behind it.' : 'Amounts measure exposure (sales at risk, money tied up or purchases needed), not losses.') : ''}
      ${whyTeaser(R)}
      ${mix ? card('Risk across your range', stack(mix.labels.map((l, i) => ({ label: l, v: mix.series[0].values[i], tone: TONES[i % TONES.length] }))), 'How many items fall in each risk band.') : ''}
      ${R.recs ? card('Recommended next steps', anyVm(R.recs, 8), 'From the findings above: the first things a business in your position would usually do.') : ''}
      ${R.reliance ? card('How far you can rely on these results', anyVm(R.reliance, 12), 'SCIE says where your data is strong and where it is thin, so you know which figures to act on and which to check first.', true) : ''}
      ${(R.locked || []).length ? card('What the SCIE Diagnostic adds', `<ul class="rs-unlock">${(R.locked || []).map(k => `<li><a href="#/results/${esc(R._case)}/${esc(R._file)}/${k}"><b>${esc(LOCK[k][0])}</b><span>${esc(LOCK[k][1])}</span><small class="rs-pkg">${esc(inPkg(k))}</small></a></li>`).join('')}</ul>`, 'Open any of them to see what it shows, on a fictional business. Upgrading analyses the files you have already sent.', true) : ''}
    </div>`;
  }
  // how sure the ordering decisions are (31 Dec 2026): the report's decision check, in the same words
  function sensitivity(v) {
    const head = `<p class="rs-text">${n0(v.checked)} ordering decisions checked: ${v.changed ? `${n0(v.changed)} could change${v.more ? `; the ${v.items.length} that matter most are below` : ''}.` : 'none would change, whichever way the lead times, sales and late orders in your records go.'}</p>`;
    return head + (v.items.length ? `<ul class="rs-chg">${v.items.map(i => `<li><b>${esc(i.name || i.id)}</b> <span class="rs-tier ${i.now === 'Act now' || i.now === 'ORDER NOW' ? 'rs-now' : i.now === 'Act this week' || i.now === 'Order soon' ? 'rs-week' : 'rs-mon'}">${esc(i.now)}</span> could be <b>${esc(i.could)}</b>: ${esc(i.text)}. <small>${esc(i.check)}.</small></li>`).join('')}</ul>` : '');
  }
  // why the urgent problems are happening (31 Dec 2026): the investigation SCIE's report makes, in the same words
  const KIND = { cause: ['Confirmed cause', 'rs-k-cause'], contributing: ['Contributing factor', 'rs-k-contrib'], risk: ['Possible risk', 'rs-k-risk'] };
  function investigation(v) {
    return `<div class="rs-inv">${v.problems.map(p => `<div class="rs-inv-p"><div class="rs-inv-h"><span class="rs-tier rs-${tierCls(p.tier)}">${esc(p.tier)}</span><b>${esc(p.title)}</b></div>${p.names && p.names.length > 1 ? `<small class="rs-inv-names">${esc(p.names.join(', '))}</small>` : ''}
      <ul class="rs-inv-f">${p.factors.map(f => `<li><span class="rs-k ${KIND[f.kind] ? KIND[f.kind][1] : ''}">${esc(KIND[f.kind] ? KIND[f.kind][0] : f.kind)}</span>${esc(f.text)}</li>`).join('')}</ul>
      <p class="rs-inv-c"><b>If nothing is done:</b> ${esc(p.consequence.text)}${p.consequence.value != null ? ` <small>${esc(gbp(p.consequence.value))}: ${esc(p.consequence.measure || '')} (${esc(String(p.consequence.basis || '').toLowerCase())})</small>` : ''}</p></div>`).join('')}
      ${(v.connections || []).length ? `<p class="rs-inv-link"><b>How these connect:</b> ${v.connections.map(c => `${esc(c.name)} is behind ${c.problems.length}: ${esc(c.problems.join('; '))}.`).join(' ')}</p>` : ''}
      <small class="rs-note">Amounts are the ones shown elsewhere in your results, each with its own measure; they are not added together.</small></div>`;
  }
  // the same fixed wording as SCIE's exposure section (analysis/exposure.js MEANS)
  const EXPO = { stockout: 'Stock running out before the next delivery', critical: 'Stock already critically low', overdue: 'Supplier orders past their due date', purchases: 'Purchases needed now or this week', 'old-orders': 'Old open orders that may not be coming', dependency: 'Sales depending on a single, often-late supplier', 'orders-into-excess': 'Open orders for products already in excess', falling: 'Stock and orders for products whose sales have fallen', excess: 'Stock beyond 90 days of cover', forecast: 'Forecasts that differ from actual sales' };
  function stock(R) {
    const s = R.stock || {}, mfg = R.kind === 'manufacturing', cl = b => (b && b.labels ? b.labels.map((l, i) => ({ label: `<b>${esc(l)}</b> ${esc((b.names || [])[i] || '')}`, v: b.series[0].values[i], lead: (b.series[1] || { values: [] }).values[i] })) : []);
    const coverRows = cl(s.fgCoverLt).map(r => ({ ...r, tone: r.lead != null && r.v < r.lead ? 't-bad' : '' }));
    const arr = (s.arrival || []).filter(a => a.daysLeft != null).slice(0, 8);
    return `<div class="rs-grid">
      ${arr.length ? card('When stock runs out', `<ul class="rs-run">${arr.map(a => `<li class="${a.leadTimeDays != null && a.daysLeft < a.leadTimeDays ? 'is-bad' : ''}"><div><b>${esc(a.name || a.id)}</b><span>${esc(a.why || '')}</span></div><div class="rs-run-n"><b>${n0(a.daysLeft)}</b><small>days left</small></div><div class="rs-run-n"><b>${n0(a.leadTimeDays)}</b><small>day lead time on record</small></div></li>`).join('')}</ul>`, 'Red: stock runs out before a new order could arrive. Each of these is a sale you could lose, and a customer who may go elsewhere, unless an order goes in now.') : ''}
      ${card(mfg ? 'Finished products: cover against lead time' : 'Stock cover against lead time', bars(coverRows, { unit: ' d', marker: r => r.lead, markerLabel: 'lead' }), 'Days of stock left for the products with the least cover; the line is the lead time on record.')}
      ${mfg && s.rmCoverLt ? card('Materials: cover against lead time', bars(cl(s.rmCoverLt).map(r => ({ ...r, tone: r.lead != null && r.v < r.lead ? 't-bad' : '' })), { unit: ' d', marker: r => r.lead, markerLabel: 'lead' }), 'Materials with the least cover; the line is the supplier lead time adjusted for lateness.') : ''}
    </div>`;
  }
  function forecast(R, sel) {
    const F = R.forecast || {}, ps = F.products || [], p = ps.find(x => x.id === sel) || ps[0];
    if (!p) return card('Forecasts', empty('Your data did not have enough sales history to forecast (at least 3 months are needed).'));
    const next12 = (p.f || []).slice(0, 12).reduce((t, v) => t + (v || 0), 0);
    return `<div class="rs-tiles rs-tiles-light">${[['Units sold, last 12 months', n0(F.act12)], ['Forecast, next 12 months', n0(F.s12)], ['Rising trends', n0(F.rising)], ['Falling trends', n0(F.falling)]].map(([l, v]) => `<div class="rs-tile"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>
    ${card('Demand and forecast, product by product', `<label class="rs-pick">Product <select id="rs-fc">${ps.map(x => `<option value="${esc(x.id)}"${x.id === p.id ? ' selected' : ''}>${esc(x.id)} ${esc(x.name || '')}</option>`).join('')}</select></label>${lineSvg(p, F.months)}
      <ul class="rs-legend"><li><i class="t-navy"></i>Units sold each month</li><li><i class="t-ok"></i>SCIE forecast</li><li><i class="t-band"></i>Likely range (80%)</li></ul>
      <dl class="rs-dl"><div><dt>Next 12 months</dt><dd>${n0(next12)} units</dd></div><div><dt>Method SCIE chose</dt><dd>${esc(p.method || '–')}</dd></div><div><dt>Confidence</dt><dd>${esc(p.conf || '–')}</dd></div><div><dt>Trend</dt><dd>${esc(p.trend || '–')}</dd></div></dl>`,
      'SCIE tests several forecasting methods against your own history and uses the one that would have been most accurate. The shaded range is its 80% range: if the past pattern holds, demand should fall inside it about eight months in ten. A forecast is shown only where SCIE judged the history good enough.')}
    ${acc(R)}
    ${F.confidence ? card('How far the forecasts can be relied on', stack(F.confidence.labels.map((l, i) => ({ label: l + ' confidence', v: F.confidence.series[0].values[i], tone: ['t-ok', 't-warn', 't-bad'][i] || 't-grey' })), ' products')) : ''}`;
  }
  function buy(R) {
    const b = R.buy || {}, mfg = R.kind === 'manufacturing', m = b.mrp || {};
    const rf = (b.resaleFindings || []).length ? card('Buying findings', `<ol class="rs-find">${b.resaleFindings.map(f => `<li><span class="rs-tier rs-${tierCls(f.tier)}">${esc(f.tier)}</span><div><b>${esc(f.title)}</b><span>${esc(f.impact || '')}</span></div></li>`).join('')}</ol>`) : '';
    if (mfg || (m.urgent && m.urgent.total)) {
      const st = m.status;
      return `<div class="rs-grid">${st ? card('Materials: what needs ordering', stack(st.labels.map((l, i) => ({ label: l.toLowerCase(), v: st.series[0].values[i], tone: TONES[i] })).filter((x, i) => i > 0 || x.v), ' materials'), 'SCIE works out material needs from your bills of materials, stock, open orders and lead times.') : ''}
        ${m.bySupplier ? card('Materials to order, by supplier', bars(barData(m.bySupplier, supNames(R)).map(r => ({ ...r, text: n0(r.v) })), { fmt: n0 })) : ''}</div>
        ${R.v >= 3 ? full(m.urgent, { title: 'Order now', filter: 'Supplier', note: 'Check what is already on order before buying: the report says where stock records and purchase orders disagree.' }) : card('Order now', table(m.urgent, 20), 'Check what is already on order before buying: the report says where stock records and purchase orders disagree.', true)}${rf}`;
    }
    const rows = b.reorder || [];
    return `${rows.length ? card('What to reorder, and by when', `<div class="rs-tw"><table class="cg-table rs-table"><thead><tr><th>Product</th><th>Status</th><th>Act by</th><th>Available</th><th>On order</th><th>Lead time</th><th>Suggested</th><th>Value</th></tr></thead><tbody>${rows.map(r => `<tr><td><b>${esc(r.id)}</b> ${esc(r.name || '')}${r.supplier ? `<br><span class="cg-hint">${esc(r.supplier)}</span>` : ''}</td><td data-label="Status"><span class="rs-tier rs-${tierCls(r.tier)}">${esc(r.status || r.tier)}</span></td><td data-label="Act by">${esc(r.actBy ? date(r.actBy) : '–')}</td><td data-label="Available">${n0(r.available)}</td><td data-label="On order">${n0(r.onOrder)}</td><td data-label="Lead time">${n0(r.lead)} days${r.leadAssumed ? ' (assumed)' : ''}${r.leadFrom ? `<br><span class="cg-hint">${esc(r.leadFrom)}</span>` : ''}</td><td data-label="Suggested"><b>${n0(r.qty)}</b></td><td data-label="Value">${gbp(r.value)}</td></tr>`).join('')}</tbody></table></div>`, 'SCIE suggests; you decide and place the orders. Suggested quantity: one month of demand plus safety stock, less the stock available and already on order. Products SCIE could not assess (for example with no lead time) are not listed; the report says why. Lead times here are measured from your own deliveries where there are enough of them, so they can be longer than the lead time on record.') : card('What to reorder', empty('Nothing needs reordering at the stock date.'))}${rf}`;
  }
  // the scorecard lists only suppliers SCIE could score: a row saying "no purchase orders" beside delivery charts reads as a contradiction
  const scored = t => { if (!t || !t.rows) return null; const k = t.columns.indexOf('POs scored'); const rows = k < 0 ? t.rows : t.rows.filter(r => +r[k] > 0); return rows.length ? { ...t, rows, total: rows.length } : null; };
  function suppliers(R) {
    const s = R.suppliers || {}, mfg = R.kind === 'manufacturing';
    const sc = (s.scorecard || []).filter(x => x.orders);
    const SN = supNames(R), lt = s.lead ? s.lead.labels.map((l, i) => ({ label: `<b>${esc(l)}</b>${SN[l] ? ' ' + esc(SN[l]) : ''}`, v: s.lead.series[1] ? s.lead.series[1].values[i] : null, stated: s.lead.series[0].values[i] })) : [];
    return `<div class="rs-grid">
      ${sc.length ? card('Delivery performance', bars(sc.map(x => ({ label: `<b>${esc(x.name || x.id)}</b><br><span class="cg-hint">${x.orders} orders</span>`, v: x.onTimePct, tone: x.onTimePct < 60 ? 't-bad' : x.onTimePct < 80 ? 't-warn' : 't-ok' })), { max: 100, unit: '%' }), 'Share of orders delivered on time, from your purchase orders. Suppliers without delivery history are not scored.') : ''}
      ${sc.length ? card('Lead times: promised and actual', bars(sc.filter(x => x.medianLeadDays != null).map(x => ({ label: `<b>${esc(x.name || x.id)}</b>`, v: x.medianLeadDays, stated: x.statedLeadDays })), { unit: ' d', marker: r => r.stated, markerLabel: 'stated' }), 'Typical days from order to delivery; the line is the lead time you have on record.') : ''}
      ${s.onTime ? card('On-time delivery by supplier', bars(barData(s.onTime, SN).map(r => ({ ...r, tone: r.v < 40 ? 't-bad' : r.v < 60 ? 't-warn' : 't-ok' })), { max: 100, unit: '%' }), 'Lowest first.') : ''}
      ${lt.length ? card('Lead times: stated and observed', bars(lt.map(r => ({ ...r, tone: r.v != null && r.v > r.stated + 2 ? 't-warn' : '' })), { unit: ' d', marker: r => r.stated, markerLabel: 'stated' }), 'Planning on the promised lead time understates how early to order: the gap is stock you will be short of while you wait.') : ''}
    </div>${R.v < 3 && scored(s.rows) ? card('Supplier scorecard', table(scored(s.rows), 20), 'Suppliers with purchase orders SCIE could score.', true) : ''}`;
  }
  function acc(R) {
    const A = R.accuracy || {}; if (A.avg == null && !A.chart) return '';
    return card('How well SCIE\'s forecasts would have done', `${tilesRow([['Average accuracy', A.avg != null ? n1(A.avg) + '%' : null], ['Products tested', A.products != null ? n0(A.products) : null]], true)}${A.chart ? bars(barData(A.chart).map(r => ({ ...r, tone: r.v < 50 ? 't-bad' : r.v < 70 ? 't-warn' : 't-ok' })), { max: 100, unit: '%' }) : ''}`,
      'SCIE hides the most recent months, forecasts them from the months before, and compares the result with what you actually sold. The chart shows the products it forecast least well, where planning needs the most care.', true);
  }
  const purchases = o => { const e = (o.exposure || []).find(x => x && x.key === 'purchases' && x.value != null); return e ? e.value : null; };
  // a table with only the columns that matter for a decision (the report keeps them all)
  const cols = (t, keep) => { if (!t || !t.columns) return t; const ix = keep.map(k => t.columns.indexOf(k)).filter(i => i >= 0); return ix.length < 2 ? t : { ...t, columns: ix.map(i => t.columns[i]), rows: t.rows.map(r => ix.map(i => r[i])) }; };
  function money(R) {
    const M = R.money || {}, o = R.overview || {}, s = R.stock || {}, mfg = R.kind === 'manufacturing', fam = mfg ? (o.group || o.family) : o.family, split = o.valueSplit;
    const abc = M.abcFg || null;
    return `${tilesRow([['Stock value', gbp(o.stockValue)], [mfg ? 'In finished products' : null, mfg ? gbp(M.fgValue) : null], [mfg ? 'In materials' : null, mfg ? gbp(M.rmValue) : null], ['Above 90 days of need (upper bound)', gbp(o.excess)], [mfg ? 'Suggested purchasing value (materials)' : 'Suggested purchasing now or this week', mfg ? (M.spend ? gbp(M.spend) : null) : (purchases(o) != null ? gbp(purchases(o)) : null)], ['Monthly sales at risk', M.shortage != null ? gbp(M.shortage) : null]].filter(([l]) => l), true)}
    <div class="rs-grid">
      ${split && split.labels && split.series[0].values.filter(v => v > 0).length > 1 ? card('Where the money sits', stack(split.labels.map((l, i) => ({ label: l, v: split.series[0].values[i], tone: ['t-navy', 't-ok', 't-mid', 't-grey'][i % 4] })), ''), 'Stock value by type, at your recorded cost.') : ''}
      ${fam ? card(mfg ? 'Stock value by material group' : 'Stock value by product family', bars(barData(fam).map(r => ({ ...r, text: gbp(r.v) })).slice(0, 8)), 'Where most of your money is tied up: the place to start when cash is tight.') : ''}
      ${s.abc && s.abc.rows ? card('Where the sales value comes from', `<div class="rs-abc">${s.abc.rows.map(r => `<div><b>${esc(r[0])}</b><span class="rs-big">${n1(+r[2])}%</span><span>of yearly sales value from ${n0(+r[1])} items</span></div>`).join('')}</div>`, 'ABC: a few A items earn most of the money. They deserve the closest watch and the most reliable supply; C items can often run leaner.') : ''}
      ${mfg && M.abcRmTable && M.abcRmTable.rows ? card('Where material spend goes', `<div class="rs-abc">${M.abcRmTable.rows.map(r => `<div><b>${esc(r[0])}</b><span class="rs-big">${n1(+r[2])}%</span><span>of yearly material value from ${n0(+r[1])} materials</span></div>`).join('')}</div>`, 'The same view for what you buy and use: the A materials are the ones whose price, availability and stock matter most.') : ''}
      ${s.excessClasses ? card('Excess and slow stock', bars(barData(s.excessClasses).map(r => ({ ...r, text: n0(r.v) + ' items' })), { fmt: n0 }), 'Items by how far their stock exceeds need: money that could be working elsewhere in the business.') : ''}
      ${s.dead && s.dead.length ? card('Still being bought, but not selling', `<ul class="rs-plain">${s.dead.map(d => `<li><b>${esc(d.name || d.id)}</b> ${n0(d.onHand)} in stock, ${gbp(d.valueGBP)}. ${esc(d.why || '')}</li>`).join('')}</ul>`, 'Stopping these orders is often the quickest way to free cash.') : ''}
    </div>
    ${s.excessItems ? card('Largest excess', table(cols(s.excessItems, ['Item', 'Description', 'Class', 'Usable', 'Value (£)', 'Months since demand']), 10), 'The excess value is an upper bound at recorded cost, not a saving: check for planned promotions, seasonal stock and minimum order quantities before acting.', true) : ''}
    <p class="rs-note">Three kinds of money figure appear here and are never added together: sales at risk (what affected products sell in an average month, not a loss), suggested purchasing (the value of suggested orders) and potential excess (an upper bound on stock above need). None of them is a saving.</p>`;
  }
  const illus = P => !!(P.orders && P.orders.rows && P.orders.rows.length && P.orders.rows.every(r => /illustrative order/i.test(String(r[r.length - 1] || ''))));
  function make(R) {
    const P = R.production || {}, m = (R.buy || {}).mrp || {};
    return `${tilesRow([['Materials analysed', P.rmCount != null ? n0(P.rmCount) : null], ['Materials at high or critical risk', P.rmHighRisk != null ? n0(P.rmHighRisk) : null], ['Materials to order now', m.orderNow != null ? n0(m.orderNow) : null], ['Materials with a net requirement', P.mrpNet != null ? n0(P.mrpNet) : null], ['Completed production orders analysed', P.attainOrders != null ? n0(P.attainOrders) : null], ['Schedule attainment (weighted)', P.weighted != null ? n1(P.weighted) + '%' : null]], true)}
    <div class="rs-grid">
      ${P.feasibility ? card(illus(P) ? 'Could you make a typical order of each product today?' : 'Can the planned production be built?', P.feasibility.labels ? stack(P.feasibility.labels.map((l, i) => ({ label: l.toLowerCase(), v: P.feasibility.series[0].values[i], tone: ['t-ok', 't-warn', 't-bad', 't-grey'][i % 4] })), ' orders') : anyVm(P.feasibility), illus(P) ? 'Your data had no open production orders, so SCIE tested one typical order of each product against the materials in stock and on order, through your bills of materials. A shortage here means you could not make a normal batch today without buying materials first.' : 'SCIE checks each open production order against the materials in stock and on order, through your bills of materials.') : ''}
      ${P.attainment ? card('Production against plan', bars(barData(P.attainment).map(r => ({ ...r, tone: r.v < 90 ? 't-warn' : 't-ok' })), { max: 100, unit: '%' }), 'Completed orders against what was planned, for the products furthest below plan. Persistent shortfalls usually point to a material, capacity or planning problem.') : ''}
      ${P.topRm ? card('Highest-risk materials', anyVm(P.topRm, 10), 'A material at risk can stop several products at once: these are the ones to secure first.', true) : ''}
    </div>
    ${R.v < 3 && P.orders && P.orders.rows ? card(illus(P) ? 'Typical orders tested, product by product' : 'Production orders and their materials', table(P.orders, 25), illus(P) ? 'These are illustrative orders SCIE created at each product\'s typical quantity, not orders from your system. Send your open and planned production orders for a check of your real schedule.' : 'Orders SCIE could not confirm as buildable name the material that is short.', true) : ''}
    ${P.gapLargest ? card('Where stock records and purchase orders disagree', `${P.gapValue != null ? `<p class="rs-big">${gbp(P.gapValue)}</p>` : ''}${anyVm(P.gapLargest, 10)}`, 'The value of material your stock records show as on order but no open purchase order supports, at standard cost. Check these before ordering: either the record is out of date, or an order is missing.', true) : ''}`;
  }
  // why it changed (31 Dec 2026): each figure or finding with the causes traced from the two reports
  const WHY = { demand: 'Demand', stock: 'Stock', supply: 'Supply', 'on-order': 'Orders', data: 'Data', other: 'Other' };
  function whyChanged(W) {
    const li = d => `<li><span class="rs-k rs-k-${esc(d.cause)}">${esc(WHY[d.cause] || d.cause)}</span> ${esc(d.text)}</li>`, list = a => `<ul class="rs-chg">${a.map(li).join('')}</ul>`;
    return (W.figures || []).map(f => `<p class="rs-text"><b>${esc(f.label)}: ${Math.round(f.change || 0) === 0 ? 'no change' : (f.change > 0 ? 'up ' : 'down ') + gbp(Math.abs(f.change))}</b></p>${f.drivers.length ? list(f.drivers) : '<p class="rs-text">No single cause stands out in the records.</p>'}`).join('')
      + (W.findings || []).map(f => `<p class="rs-text"><b>${esc(f.title)}</b></p>${list(f.reasons)}`).join('')
      + ((W.suppliers || []).length ? `<p class="rs-text"><b>Suppliers</b></p>${list(W.suppliers)}` : '') + ((W.data || []).length ? `<p class="rs-text"><b>Your data</b></p>${list(W.data)}` : '');
  }
  const CH = { new: ['New', 'rs-now'], back: ['Back again', 'rs-now'], continuing: ['Still open', 'rs-week'], gone: ['Resolved', 'rs-ok'] };
  function since(R) {
    const M = R.monitor || {}, c = M.counts || {}, pos = M.position || [];
    const dir = d => `<span class="rs-tier ${d === 'improving' ? 'rs-ok' : d === 'getting worse' ? 'rs-now' : 'rs-mon'}">${esc(d || '')}</span>`;
    return `${tilesRow([['New findings', n0(c.new)], ['Back again', n0(c.back)], ['Still open', n0(c.continuing)], ['Resolved', n0(c.gone)]], true)}
    ${M.next ? card('Look at this first', `<p class="rs-text"><b>${esc(M.next.title)}</b>: ${esc(M.next.why)}.</p>`, '') : ''}
    ${pos.length ? card('Your stock position', `<div class="rs-tw"><table class="cg-table rs-table"><thead><tr><th>Measure</th><th>Last report</th><th>This report</th><th>Change</th></tr></thead><tbody>${pos.map(r => `<tr><td data-label="Measure">${esc(r.label)}</td><td data-label="Last report">${r.money ? gbp(r.prev) : n0(r.prev)}</td><td data-label="This report">${r.money ? gbp(r.cur) : n0(r.cur)}</td><td data-label="Change">${dir(r.direction)}</td></tr>`).join('')}</tbody></table></div>`, 'Money values are only compared when both reports value the same items. Stock value and sales are higher or lower: neither is good or bad on its own.', true) : ''}
    ${card('What changed since ' + (M.prevDate ? date(M.prevDate) : 'your last report'), (M.rows || []).length ? `<ul class="rs-exp">${M.rows.map(r => `<li><span class="rs-tier ${(CH[r.change] || [])[1] || ''}">${esc((CH[r.change] || [r.change])[0])}</span><span class="rs-exp-l">${esc(r.title)}</span><b></b><small>${r.change === 'continuing' ? `${r.streak > 1 ? 'open ' + r.streak + ' reports running' : ''}${r.urgency && r.urgency !== 'same' ? ' · ' + r.urgency : ''}` : r.change === 'back' && r.lastSeen ? 'last seen ' + date(r.lastSeen) : r.tier ? r.tier : ''}</small></li>`).join('')}</ul>` : empty(M.unchanged ? 'Nothing changed since your last report.' : 'No findings to compare.'), 'This is the value of monitoring: problems that are new, that came back, or that are still waiting, month by month.', true)}
    ${M.why ? card('Why it changed', whyChanged(M.why), M.why.note || '') : ''}`;
  }
  // ---------------------------------------------------------------- investigations (1 Jan 2027): SCIE's root-cause investigation and its check of
  // the ordering decisions, on a page of their own (they were at the bottom of the overview); the overview keeps a short pointer
  const INV_NOTE = 'For the most urgent problems: what is driving each one and what happens if nothing is done. A confirmed cause is shown directly by your records; a contributing factor is a recorded pattern that makes it worse; a possible risk could make it worse but has not happened, or rests on an assumption.';
  const hasWhy = R => { const o = R.overview || {}; return !!((o.investigation && (o.investigation.problems || []).length) || (o.sensitivity && o.sensitivity.checked)); };
  function whyPage(R) {
    const o = R.overview || {};
    return `<div class="rs-grid">${o.investigation && (o.investigation.problems || []).length ? card('Why these problems are happening', investigation(o.investigation), INV_NOTE) : ''}
      ${o.sensitivity && o.sensitivity.checked ? card('How sure are the ordering decisions?', sensitivity(o.sensitivity), 'The most important ordering decisions, checked against the uncertainties in your own records. A decision that could change is not wrong: it is the one worth confirming before acting.') : ''}</div>`;
  }
  function whyTeaser(R) {
    if (!hasWhy(R)) return '';
    const o = R.overview || {}, ps = ((o.investigation || {}).problems || []).slice(0, 3), sv = o.sensitivity;
    return card('What SCIE investigated', `${ps.length ? `<ul class="rs-teaser">${ps.map(p => `<li><span class="rs-tier rs-${tierCls(p.tier)}">${esc(p.tier || '')}</span><b>${esc(p.title)}</b><span class="rs-hint2">${esc((p.factors || []).filter(f => f.kind === 'cause').length)} confirmed cause${(p.factors || []).filter(f => f.kind === 'cause').length === 1 ? '' : 's'}</span></li>`).join('')}</ul>` : ''}
      ${sv && sv.checked ? `<p class="rs-text">${n0(sv.checked)} ordering decisions checked: ${sv.changed ? `${n0(sv.changed)} could change with the uncertainties in your records.` : 'none would change.'}</p>` : ''}
      <p><a class="rs-more" href="#/results/${esc(R._case)}/${esc(R._file)}/why">See the full investigation</a></p>`, 'Why the urgent problems are happening, what happens if nothing is done, and how sure each ordering decision is.');
  }
  // which package includes an area (shown beside areas this package does not include)
  const inPkg = k => (k === 'make' ? 'Included with the Manufacturing Diagnostic' : 'Included with the Stock Diagnostic');
  // ---------------------------------------------------------------- locked pages (free Health Check): the fictional demonstration
  const LOCK = {
    stock: ['Stock health & risk', 'When each product runs out against its lead time, and which products have the least cover.', 'resources/img/demo/locked-stock.webp', ['Days of stock left for every product, against its supplier lead time', 'The products that could run out before a new order arrives', 'Why each one is at risk, in plain words'], 'Spot shortages while there is still time to order, instead of finding out from an empty shelf.'],
    money: ['Money in stock', 'Where your cash is tied up: by family, by ABC class, in excess and in stock that is not selling.', 'resources/img/demo/locked-money.webp', ['Stock value by family and type', 'ABC: the items that earn most of your sales value', 'Excess and slow stock, with the largest items', 'Products still being bought but not selling'], 'See how much cash is sitting on shelves, and where to free it.'],
    forecast: ['Forecasts & accuracy', 'Two years of demand and a 12-month forecast for every product, with the likely range and how far to rely on it.', 'resources/img/demo/locked-forecast.webp', ['A 12-month forecast and 80% range per product', 'Which method SCIE chose, and its confidence', 'How accurate the forecasts would have been on your own history'], 'Plan buying and cash for the months ahead from your own sales, not guesswork.'],
    buy: ['What to buy', 'What to order, how much and by when, with the purchase value: SCIE suggests, you decide.', 'resources/img/demo/locked-buy.webp', ['Every product that needs ordering, with an act-by date', 'Suggested quantities, allowing for what is already on order', 'The purchase value, and the supplier'], 'Order the right amount at the right time: fewer shortages, less excess.'],
    suppliers: ['Suppliers', 'On-time delivery, real against promised lead times, and products relying on a single supplier.', 'resources/img/demo/locked-suppliers.webp', ['On-time delivery for each supplier, from your purchase orders', 'Promised against actual lead times', 'Sales depending on one often-late supplier'], 'Know which suppliers you can rely on, and plan around the ones you cannot.'],
    data: ['Your data', 'Every data issue SCIE found, the questions it would ask you, how far to rely on each area and the assumptions it used.', 'resources/img/demo/locked-data.webp', ['Data issues to fix, by severity', 'Questions for the business, with the evidence behind each', 'The assumptions the analysis used'], 'Fix the data once and every later analysis is more reliable.'],
    why: ['Investigations', 'Why the urgent problems are happening, what happens if nothing is done, and how sure each ordering decision is.', 'resources/img/demo/locked-why.webp', ['The causes behind each urgent problem, traced to your own records', 'What happens if nothing is done, with the money at stake', 'Ordering decisions checked against your lead times, sales swings and late orders'], 'Fix the cause, not the symptom: know why a shortage or surplus is building before it costs you.'],
    make: ['Materials & production', 'Every material, what to buy and when, whether production can be built, attainment against plan and stock records against purchase orders.', 'resources/img/demo/locked-make.webp', ['Material requirements for every material', 'Whether each product can be made today', 'Stock records against open purchase orders'], 'One missing material can stop a whole product: see it before it happens.'],
  };
  // one line from the customer's own data for each locked area (counts only: the items themselves are never sent)
  const COUNT = { stock: c => c.products != null && `SCIE assessed ${n0(c.products)} of your products${c.reorderPointsToReview ? `, and ${n0(c.reorderPointsToReview)} reorder points look too low` : ''}.`,
    money: c => c.excessItems != null && `${n0(c.excessItems)} of your items hold stock above what they need.`, forecast: c => c.forecastable != null && `SCIE can forecast ${n0(c.forecastable)} of your products.`,
    buy: c => c.orderNow != null && `${n0(c.orderNow)} of your items need ordering now.`, suppliers: c => c.suppliers != null && `SCIE scored ${n0(c.suppliers)} of your suppliers.`,
    data: c => c.dataIssues != null && `SCIE found ${n0(c.dataIssues)} data issues and ${n0(c.questions || 0)} questions about your data.`, make: c => c.materials != null && `SCIE analysed ${n0(c.materials)} of your materials${c.materialsToOrder ? `; ${n0(c.materialsToOrder)} need ordering now` : ''}.` };
  const locked = (k, caseId, counts) => `<div class="rs-locked"><div class="rs-locked-img"><img src="${LOCK[k][2]}" alt="" width="1200" height="760"><span class="rs-demo-tag">Sample business (fictional)</span></div>
    <div class="rs-locked-box"><p class="rs-pkg">${esc(inPkg(k))}</p><h3>${esc(LOCK[k][0])}</h3>${counts && COUNT[k] && COUNT[k](counts) ? `<p class="rs-yours"><b>From your data:</b> ${esc(COUNT[k](counts))}</p>` : ''}<p>${esc(LOCK[k][1])}</p><ul class="rs-check">${LOCK[k][3].map(x => `<li>${esc(x)}</li>`).join('')}</ul><p class="rs-why"><b>Why it matters:</b> ${esc(LOCK[k][4])}</p><p>The picture shows a fictional business, not your data. Upgrade and SCIE analyses <b>your</b> files in full: no need to upload again.</p>
    <a class="cg-btn" href="#/case/${esc(caseId)}">Upgrade to the SCIE Diagnostic</a> <a class="rs-link" href="stock-diagnostic.html" target="_blank" rel="noopener">See the full demonstration</a></div></div>`;
  // ---------------------------------------------------------------- complete results (30 Dec 2026, results version 3)
  // Each area's complete tables are loaded when the page is opened (GET …/results/<area>), already cut to the package by the server.
  // A table: search, a filter on one column, 25 rows a page; on a phone each row becomes a labelled card.
  const TBL = {}; let tblN = 0;
  function full(t, { title, note, filter, start, wide = true } = {}) {
    if (!t || !t.columns || !t.rows || !t.rows.length) return ''; // nothing to list: no card (an empty list says nothing)
    const id = 'ft' + (++tblN), fi = filter ? t.columns.indexOf(filter) : -1, opts = fi >= 0 ? [...new Set(t.rows.map(r => r[fi]).filter(v => v != null && v !== ''))].sort() : [];
    TBL[id] = { t, fi, q: '', f: start && opts.includes(start) ? start : '', page: 0 };
    const body = `<div class="rs-ft" data-ft="${id}"><div class="rs-ft-bar"><input type="search" class="rs-ft-q" placeholder="Search ${esc(String(t.rows.length))} rows" aria-label="Search ${esc(title || 'table')}">${fi >= 0 ? `<select class="rs-ft-f" aria-label="Filter by ${esc(filter)}"><option value="">All: ${esc(filter)}</option>${opts.map(o => `<option${o === TBL[id].f ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>` : ''}</div><div class="rs-ft-body"></div></div>`;
    return card(title || t.title || 'All results', body, note, wide);
  }
  const PAGE = 25;
  function drawTable(root, id) {
    const S = TBL[id], box = root.querySelector(`[data-ft="${id}"] .rs-ft-body`); if (!S || !box) return;
    const q = S.q.trim().toLowerCase(), rows = S.t.rows.filter(r => (!S.f || r[S.fi] === S.f) && (!q || r.some(c => c != null && String(c).toLowerCase().includes(q))));
    const pages = Math.max(1, Math.ceil(rows.length / PAGE)); S.page = Math.min(S.page, pages - 1); const from = S.page * PAGE, list = rows.slice(from, from + PAGE), cols = S.t.columns;
    const cell = c => (c == null || c === '' ? '–' : typeof c === 'number' ? (Number.isInteger(c) ? c.toLocaleString('en-GB') : n1(c)) : esc(c));
    box.innerHTML = rows.length ? `<div class="rs-tw"><table class="cg-table rs-table cg-stack"><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${list.map(r => `<tr>${r.map((c, i) => `<td data-label="${esc(cols[i] || '')}"${typeof c === 'string' && c.length > 60 ? ' class="rs-tl"' : typeof c === 'string' && c.length > 12 ? ' class="rs-tt"' : ''}>${cell(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="rs-ft-nav"><span>${from + 1}–${from + list.length} of ${rows.length.toLocaleString('en-GB')}${rows.length !== S.t.rows.length ? ` (${S.t.rows.length.toLocaleString('en-GB')} in all)` : ''}</span>${pages > 1 ? `<button type="button" class="cg-btn cg-ghost cg-small" data-ft-p="-1"${S.page ? '' : ' disabled'}>Previous</button><button type="button" class="cg-btn cg-ghost cg-small" data-ft-p="1"${S.page < pages - 1 ? '' : ' disabled'}>Next</button>` : ''}</div>`
      : empty('Nothing matches.');
  }
  function wireTables(root) {
    root.querySelectorAll('[data-ft]').forEach(el => { const id = el.dataset.ft; drawTable(root, id);
      const q = el.querySelector('.rs-ft-q'), f = el.querySelector('.rs-ft-f');
      if (q) q.oninput = () => { TBL[id].q = q.value; TBL[id].page = 0; drawTable(root, id); };
      if (f) f.onchange = () => { TBL[id].f = f.value; TBL[id].page = 0; drawTable(root, id); };
      el.onclick = e => { const b = e.target.closest('[data-ft-p]'); if (!b) return; TBL[id].page += +b.dataset.ftP; drawTable(root, id); el.scrollIntoView({ block: 'nearest' }); }; });
  }
  // what each area adds below its summary charts
  const MORE = {
    stock: A => full(A.products, { title: 'Every product', filter: 'Risk', note: 'All products SCIE assessed, with cover, lead time, reorder point and risk. Search by code or name.' }) +
      full(A.health, { title: 'Stock health, product by product', filter: 'Category' }) +
      full(A.materials, { title: 'Every material', filter: 'Risk' }) + full(A.healthMaterials, { title: 'Stock health, material by material', filter: 'Category' }),
    money: A => full(A.excess, { title: 'Every item with excess or slow stock', filter: 'Class', note: 'The excess value is an upper bound at recorded cost, not a saving: check what is already committed before acting.' }),
    forecast: A => full(A.attention, { title: 'Forecasts that need attention' }) + full(A.rows, { title: 'Every forecast', filter: 'Confidence', note: 'Every product SCIE could forecast, with its method, the next 3, 6 and 12 months and the likely 3-month range.' }) +
      full(A.accuracy, { title: 'Forecast accuracy, product by product', filter: 'Verdict' }),
    buy: A => full(A.policy, { title: 'Reorder points to review', filter: 'Verdict', start: 'Existing ROP insufficient', note: 'Your recorded reorder point against the one SCIE works out from your demand and lead times. "Insufficient" means it looks too low: stock may run out before new stock arrives.' }) +
      full(A.mrp, { title: 'Every material: what to buy', filter: 'Status' }) + full(A.policyMaterials, { title: 'Material reorder points to review', filter: 'Verdict', start: 'Existing ROP insufficient' }),
    suppliers: A => full(A.scorecard, { title: 'Full supplier scorecard', filter: 'Risk class' }),
    make: A => full(A.mrp, { title: 'Material requirements (MRP)', filter: 'Status' }) + full(A.feasibility, { title: 'Production orders', filter: 'Status' }) + full(A.attainment, { title: 'Schedule attainment by product' }) +
      full(A.reconciliation, { title: 'On-order reconciliation, material by material', note: 'Stock records against open purchase orders: a gap means the two records disagree, not that stock is lost.' }) + full(A.materials, { title: 'Every material', filter: 'Risk' }),
  };
  function data(R, A) {
    const as = (A.assumptions || []).filter(a => a && a.setting);
    return `${R.reliance ? card('How far you can rely on these results', anyVm(R.reliance, 12), '', true) : ''}
      ${full(A.issues, { title: 'Data issues to fix', filter: 'Severity', note: 'Problems SCIE found in the files you sent. Fixing them at source makes the next analysis more reliable.' })}
      ${full(A.questions, { title: 'Questions for the business', filter: 'Priority', note: 'What SCIE could not tell from the data. Answers usually change a finding: reply in Messages if you like.' })}
      ${full(A.confidence, { title: 'Data confidence by area' })}${full(A.gaps, { title: 'Missing months in the sales history' })}${full(A.duplicates, { title: 'Months with more than one sales row' })}
      ${as.length ? card('Assumptions used', `<div class="rs-tw"><table class="cg-table rs-table cg-stack"><thead><tr><th>Setting</th><th>Value used</th><th>What it does</th></tr></thead><tbody>${as.map(a => `<tr><td data-label="Setting">${esc(a.setting)}</td><td data-label="Value used">${esc(String(a.value == null ? '–' : a.value))}</td><td data-label="What it does">${esc(a.what || '')}</td></tr>`).join('')}</tbody></table></div>`, 'The settings SCIE used for this report. They are fixed for the report your consultant checked: to discuss them, send a message.', true) : ''}`;
  }
  // changes over time: SCIE Monitor's comparison with the last report, then every released report side by side
  function trend(H) {
    const R = ((H && H.reports) || []).filter(r => r.metrics).slice().reverse(); if (R.length < 2) return '';
    const dt = d => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
    const row = (label, k, f) => `<tr><th scope="row">${esc(label)}</th>${R.map(r => `<td data-label="${esc(r.metrics.snap ? dt(r.metrics.snap) : dt(r.releasedAt))}">${f(r.metrics[k] != null ? r.metrics[k] : r[k])}</td>`).join('')}</tr>`;
    return card('Over time, report by report', `<div class="rs-trend-w"><table class="cg-table rs-trend"><thead><tr><th>Stock date</th>${R.map(r => `<th>${esc(r.metrics.snap ? dt(r.metrics.snap) : dt(r.releasedAt))}</th>`).join('')}</tr></thead><tbody>
      ${row('Stock value', 'stockValue', gbp)}${row('Excess stock value', 'excessValue', gbp)}${row('Products at critical risk', 'criticalProducts', n0)}${row('Findings to act on now', 'actNow', n0)}${row('All findings', 'findings', n0)}</tbody></table></div>`,
      'Every released report for your business, oldest first. Values are only compared where reports valued the same items.', true);
  }
  // the complete results as an Excel workbook: SCIE's engine output, cut to the package by the server, built here in the browser
  async function excel(caseId, fileId, title) {
    const A = await api(`/api/cases/${encodeURIComponent(caseId)}/files/${encodeURIComponent(fileId)}/results/excel`), X = G.XLSX, wb = X.utils.book_new();
    const intro = [['SCIE results: ' + (title || 'your assessment')], ['Every figure is SCIE\'s own, calculated from the data you sent. SCIE suggests; decisions stay with you.'], [''], ['Sheet', 'Rows']].concat((A.sheets || []).map(s => [s.name, s.rows.length]));
    X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(intro), 'Read me');
    for (const sh of A.sheets || []) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([sh.columns, ...sh.rows]), sh.name.slice(0, 31));
    if ((A.assumptions || []).length) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Setting', 'Value used', 'Section', 'What it does'], ...A.assumptions.map(a => [a.setting, a.value, a.section, a.what])]), 'Assumptions');
    X.writeFile(wb, `SCIE results - ${String(title || 'assessment').replace(/[\\/:*?"<>|]/g, ' ').slice(0, 60)}.xlsx`);
  }
  // ---------------------------------------------------------------- the page
  // pages by package (30 Dec 2026): Production & materials only where SCIE analysed manufacturing data; Since your last report only for a
  // Monitor report that has an earlier one to compare with
  const PKG = { 'health-check': 'Free Health Check', 'diagnostic-stock': 'SCIE Diagnostic: Stock', 'diagnostic-manufacturing': 'SCIE Diagnostic: Manufacturing', monitor: 'SCIE Monitor', 'quarterly-stock': 'Quarterly Stock Review', 'quarterly-manufacturing': 'Quarterly Stock Review' };
  // version 3 (30 Dec 2026): the nine customer areas; an area appears when the package includes it, or locked for the free Health Check
  const PAGES3 = R => { const on = new Set([...(R.areas || []), ...(R.locked || []), ...(hasWhy(R) || (R.locked || []).length ? ['why'] : [])]); return [['overview', 'Overview'], ...(R.monitor ? [['since', 'Changes over time']] : []), ['why', 'Investigations'], ['stock', 'Stock health & risk'], ['money', 'Money in stock'], ['forecast', 'Forecasts & accuracy'], ['buy', 'What to buy'], ['suppliers', 'Suppliers'], ['make', 'Materials & production'], ['data', 'Your data']].filter(([k]) => k === 'overview' || k === 'since' || on.has(k)); };
  const PAGES = R => R.v >= 3 ? PAGES3(R) : [['overview', 'Overview'], ...(R.monitor ? [['since', /^quarterly/.test(R.pkg || '') ? 'Since last review' : 'Since last report']] : []), ['stock', 'Stock & risk'], ['money', 'Money in stock'], ['forecast', 'Forecasts'], ['buy', 'What to buy'], ['suppliers', 'Suppliers'], ...(R.kind === 'manufacturing' && !(R.locked || []).length ? [['make', 'Production & materials']] : [])];
  async function show(view, caseId, fileId, tab) {
    view.innerHTML = '<p class="cg-hint">Loading your results…</p>'; CHART_W = Math.max(320, Math.min(760, (view.clientWidth || 640) - 50));
    const [R, cd] = await Promise.all([api(`/api/cases/${encodeURIComponent(caseId)}/files/${encodeURIComponent(fileId)}/results`), api(`/api/cases/${encodeURIComponent(caseId)}`).catch(() => null)]);
    R._case = caseId; R._file = fileId; const c = cd && (cd.case || cd), lockedSet = new Set([...(R.locked || []), ...((R.locked || []).length ? ['why'] : [])]), pages = PAGES(R), cur = pages.some(p => p[0] === tab) ? tab : 'overview';
    let A = {}, H = null; // the open area's complete results; the report history for changes over time
    if (R.v >= 3 && !lockedSet.has(cur) && (R.areas || []).includes(cur)) A = await api(`/api/cases/${encodeURIComponent(caseId)}/files/${encodeURIComponent(fileId)}/results/${cur}`).catch(() => ({}));
    if (cur === 'forecast' && A.products && A.products.length) R.forecast = { ...(R.forecast || {}), products: A.products, months: A.months || (R.forecast || {}).months };
    if (cur === 'since' && R.v >= 3) H = await api('/api/history').catch(() => null);
    const body = () => (cur === 'data' && !lockedSet.has(cur) ? data(R, A) : body0()) + (MORE[cur] && !lockedSet.has(cur) && R.v >= 3 ? MORE[cur](A) : '') + (cur === 'since' ? trend(H) : '');
    const body0 = () => { if (lockedSet.has(cur)) return locked(cur, caseId, R.counts); if (cur === 'stock') return stock(R); if (cur === 'forecast') return forecast(R); if (cur === 'buy') return buy(R); if (cur === 'suppliers') return suppliers(R); if (cur === 'money') return money(R); if (cur === 'make') return make(R); if (cur === 'since') return since(R); if (cur === 'why') return whyPage(R); return overview(R); };
    /* 1 Jan 2027: the results pages are a bar of their own (class rs-nav: rs-bar is the bar charts'), directly under the portal's header and kept in view while scrolling, so every
       area can be seen as soon as the results open; on a phone the bar scrolls sideways. Areas this package does not include are muted and
       say which package includes them (no padlocks). */
    const nav = `<nav class="rs-nav" aria-label="Results pages"><div class="rs-nav-in"><a class="rs-nav-home" href="#/case/${esc(caseId)}" title="Back to the assessment">Results</a><div class="rs-nav-tabs">${pages.map(([k, l]) => `<a href="#/results/${esc(caseId)}/${esc(fileId)}/${k}"${k === cur ? ' aria-current="page" class="is-on"' : lockedSet.has(k) ? ' class="is-more"' : ''}>${esc(l)}${lockedSet.has(k) ? `<small class="rs-nav-pkg">${k === 'make' ? 'Manufacturing' : 'Diagnostic'}</small><span class="cg-sr"> (${esc(inPkg(k))})</span>` : ''}</a>`).join('')}</div></div></nav>`;
    view.innerHTML = `${nav}<div class="rs"><header class="rs-head"><div><p class="rs-kicker">Your results</p><h1>${esc(c && c.title ? c.title : 'Your assessment')}</h1><p class="rs-sub">${esc(PKG[R.pkg] || (lockedSet.size ? 'Free Health Check' : R.kind === 'manufacturing' ? 'SCIE Diagnostic: Manufacturing' : 'SCIE Diagnostic: Stock'))}${R.snap ? ' · stock at ' + esc(date(R.snap)) : ''} · the same figures as your report, to explore</p></div>
      <div class="rs-dl-btns"><a class="cg-btn rs-pdf" href="/api/cases/${esc(caseId)}/files/${esc(fileId)}/download">Download the PDF report</a>${(R.areas || []).includes('excel') ? '<button type="button" class="cg-btn cg-ghost rs-xl" id="rs-xl">Download all results (Excel)</button>' : ''}</div></header>
      <div class="rs-body">${body()}</div>
      ${R.keptUntil ? `<p class="rs-kept">Kept until <b>${esc(date(R.keptUntil))}</b>: 12 months after your last service. Download the PDF${(R.areas || []).includes('excel') ? ' and the Excel results' : ''} to keep your own copy; any new assessment or refresh keeps it for a further 12 months.</p>` : ''}
      <p class="rs-foot"><a href="#/case/${esc(caseId)}">Back to the assessment</a> · Figures are SCIE's own for the data you sent. SCIE suggests; decisions stay with you.</p></div>`;
    document.body.classList.add('rs-open'); if (!G.__rsHook) { G.__rsHook = 1; G.addEventListener('hashchange', () => { if (!/^#\/results\//.test(location.hash)) document.body.classList.remove('rs-open'); }); }
    const on = view.querySelector('.rs-nav a.is-on'); if (on && on.scrollIntoView) on.scrollIntoView({ block: 'nearest', inline: 'center' });
    paint(view); wireTables(view);
    const xl = view.querySelector('#rs-xl'); if (xl) xl.onclick = async () => { xl.disabled = true; xl.textContent = 'Preparing…'; try { await excel(caseId, fileId, c && c.title); xl.textContent = 'Download all results (Excel)'; } catch (e) { xl.textContent = 'Download failed: try again'; } xl.disabled = false; };
    const sel = view.querySelector('#rs-fc'); if (sel) sel.onchange = () => { view.querySelector('.rs-body').innerHTML = forecast(R, sel.value); paint(view); const s2 = view.querySelector('#rs-fc'); if (s2) { s2.onchange = sel.onchange; s2.focus(); } };
  }
  function paint(root) { root.querySelectorAll('[data-w]').forEach(e => { e.style.width = e.dataset.w + '%'; }); root.querySelectorAll('[data-l]').forEach(e => { e.style.left = e.dataset.l + '%'; }); }
  G.CGResults = { show };
})(window);
