// Writes the charts and ranked findings on the public demonstration pages (stock-diagnostic.html, manufacturing-diagnostic.html)
// and the homepage demonstration cards from resources/demo/stock.json and manufacturing.json: figures SCIE itself calculated for
// its fictional demonstration businesses (each block names the SCIE view it comes from). Nothing is calculated or rounded
// differently here; charts only draw the figures. Plain HTML and one small SVG: readable on a phone, no script, no library.
// Run: node platform/scripts/site-demo.mjs   (re-run after the demonstration data is extracted again)
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url).pathname, J = f => JSON.parse(fs.readFileSync(ROOT + 'resources/demo/' + f, 'utf8'));
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const gbp = v => '£' + Math.round(v).toLocaleString('en-GB'), pct = (v, m) => Math.max(0, Math.min(100, Math.round((v / m) * 1000) / 10));
const nf = v => (Math.round(v * 10) / 10).toLocaleString('en-GB');
const fig = (title, chart, what, why, src) => `<figure class="dc-fig"><figcaption class="dc-head"><h3>${esc(title)}</h3></figcaption>${chart}<div class="dc-cap"><p><b>What it shows.</b> ${what}</p><p><b>Why it matters.</b> ${why}</p><p class="dc-src">${esc(src)}</p></div></figure>`;
// horizontal bars with an optional marker (e.g. lead time); tone: 'bad' when the bar falls short of its marker
function bars(rows, { max, unit = '', marker, markerLabel, tone = r => '', label = r => r.label }) {
  return `<div class="dc-bars" role="list">${rows.map(r => { const m = marker ? marker(r) : null;
    return `<div class="dc-row" role="listitem"><div class="dc-lab">${label(r)}</div><div class="dc-track"><span class="dc-bar ${tone(r)}" style="width:${pct(r.value, max)}%"></span>${m != null ? `<span class="dc-mark" style="left:${pct(m, max)}%" aria-hidden="true"></span>` : ''}</div><div class="dc-val">${esc(r.text ?? (nf(r.value) + unit))}${m != null ? `<small>${esc(markerLabel)} ${nf(m)}${unit}</small>` : ''}</div></div>`; }).join('')}</div>`;
}
// one stacked bar with a legend that carries the numbers
function stack(parts, total, unit) {
  return `<div class="dc-stack" role="img" aria-label="${esc(parts.map(p => `${p.label}: ${p.value} ${unit}`).join('; '))}">${parts.filter(p => p.value).map(p => `<span class="dc-seg ${p.tone}" style="width:${pct(p.value, total)}%"></span>`).join('')}</div>
<ul class="dc-legend">${parts.map(p => `<li><i class="${p.tone}" aria-hidden="true"></i><b>${p.value.toLocaleString('en-GB')}</b> ${esc(p.label)}</li>`).join('')}</ul>`;
}
// demand history and forecast: one SVG line chart with the forecast range shaded
function forecastSvg(f0) {
  const rd = a => a.map(v => v == null ? null : Math.round(v)), f = { ...f0, forecast: rd(f0.forecast), high: rd(f0.high), low: rd(f0.low) }; // whole units, as in SCIE's report
  const W = 360, H = 190, L = 30, R = 8, T = 12, B = 26, all = [...f.actual, ...f.high, ...f.low].filter(v => v != null), hi = Math.ceil(Math.max(...all) / 10) * 10, lo = 0, n = f.actual.length + f.forecast.length;
  const x = i => L + (i / (n - 1)) * (W - L - R), y = v => T + (1 - (v - lo) / (hi - lo)) * (H - T - B), pts = (arr, off) => arr.map((v, i) => `${x(i + off).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const off = f.actual.length, band = `${pts(f.high, off)} ${f.low.map((v, i) => [x(off + f.low.length - 1 - i), y(f.low[f.low.length - 1 - i])]).map(([a, b]) => `${a.toFixed(1)},${b.toFixed(1)}`).join(' ')}`;
  const grid = [0, hi / 2, hi].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="dc-gl"/><text x="${L - 5}" y="${y(v) + 3.5}" class="dc-tick" text-anchor="end">${v}</text>`).join('');
  const ticks = [[0, f.months[0]], [12, f.months[12]], [off, f.forecastFrom]].map(([i, t]) => `<text x="${x(i)}" y="${H - 8}" class="dc-tick" text-anchor="${i === 0 ? 'start' : 'middle'}">${esc(t)}</text>`).join('');
  const lastA = f.actual.at(-1);
  return `<svg class="dc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`${f.name}: monthly demand ${f.months[0]} to ${f.months.at(-1)} between ${Math.min(...f.actual)} and ${Math.max(...f.actual)} units; SCIE's forecast ${f.forecast[0]} units a month from ${f.forecastFrom}, 80% range ${f.low[0]} to ${f.high[0]}`)}">
${grid}<polygon points="${band}" class="dc-band"/><line x1="${x(off - 0.5)}" x2="${x(off - 0.5)}" y1="${T}" y2="${H - B}" class="dc-split"/>
<polyline points="${pts(f.actual, 0)}" class="dc-line"/><polyline points="${x(off - 1).toFixed(1)},${y(lastA).toFixed(1)} ${pts(f.forecast, off)}" class="dc-line dc-fc"/>${ticks}</svg>
<ul class="dc-legend"><li><i class="dc-k-line" aria-hidden="true"></i>Units sold each month</li><li><i class="dc-k-fc" aria-hidden="true"></i>SCIE forecast: <b>${f.forecast[0]}</b> a month</li><li><i class="dc-k-band" aria-hidden="true"></i>80% range ${f.low[0]}–${f.high[0]}</li></ul>`;
}
const tierCls = t => /now/i.test(t) ? 'tier-now' : /week/i.test(t) ? 'tier-week' : 'tier-mon';

// ---------------------------------------------------------------------------------------------------- Stock (Paws & Claws)
export function stockCharts() {
  const S = J('stock.json'), C = S.coverVsLeadTime.rows, maxC = 70;
  const cover = bars(C.map(r => ({ ...r, value: r.cover })), { max: maxC, unit: ' d', marker: r => r.lead, markerLabel: 'lead time', tone: r => r.cover < r.lead ? 'dc-bad' : '', label: r => `<b>${esc(r.id)}</b> ${esc(r.name)}` });
  const fam = S.valueByFamily, maxF = Math.max(...fam.values);
  const famBars = bars(fam.labels.map((l, i) => ({ label: esc(l), value: fam.values[i], text: gbp(fam.values[i]) })), { max: maxF });
  const abc = S.abc.rows, sup = S.supplier, ro = S.reorder.rows[0];
  return [
    fig('Stock cover against supplier lead time', cover,
      `Days of stock left for the eight products with the least cover, against the days a new order takes to arrive (the line). <b>Grain-free dog food 12kg</b> has about ${nf(C[0].cover)} days of stock and a ${nf(C[0].lead)}-day lead time: it will run short before a new order can arrive.`,
      'This is the shortage SCIE puts first: an order placed today still arrives too late, so the shop has to act now, not at the next stock check.', `SCIE view ${S.coverVsLeadTime.view}; stock at ${S.stockDate}.`),
    fig(`Demand and forecast: ${S.forecast.name}`, forecastSvg(S.forecast),
      `Two years of monthly sales for the best-selling product, and SCIE's forecast for the next twelve months with the range it expects demand to fall within eight times out of ten.`,
      'Reorder points and order quantities are built on this forecast; the range shows how much safety stock the uncertainty calls for.', `SCIE view ${S.forecast.view}; forecast from ${S.forecast.forecastFrom}.`),
    fig('Where the money sits in stock', famBars + `<p class="dc-note"><b>${gbp(S.excess.total)}</b> of the ${gbp(S.headline.stockValue)} is above 90 days of need, almost all of it <b>${esc(S.excess.largest[0][0])}</b> (${gbp(S.excess.largest[0][1])}).</p>`,
      `Stock value at cost by product family, and the part SCIE classes as excess.`,
      'Cash in slow stock cannot be spent elsewhere. SCIE shows which lines tie it up, so buying can be held back on those first.', `SCIE views ${S.valueByFamily.view} and ${S.excess.view}.`),
    fig('A few products carry most of the value', `<div class="dc-abc">${abc.map(r => `<div class="dc-abc-c"><b>${esc(r.cls)}</b><span class="dc-big">${nf(r.pctValue)}%</span><span>of yearly sales value from <b>${r.items}</b> products</span></div>`).join('')}</div>`,
      `SCIE's ABC classification: ${abc[0].items} of the 25 products bring ${nf(abc[0].pctValue)}% of the yearly sales value.`,
      'These are the products to watch most closely: a shortage on an A product costs far more than on a C product.', `SCIE view ${S.abc.view}.`),
    fig('Supplier reliability', `<div class="dc-sup"><div class="dc-sup-name">${esc(sup.name)}</div>${stack([{ label: `of ${sup.orders} orders on time or within 3 days`, value: 100 - sup.lateShare, tone: 'dc-ok' }, { label: `${sup.lateRule}`, value: sup.lateShare, tone: 'dc-bad' }], 100, '%').replace(/<b>(\d+)<\/b>/g, '<b>$1%</b>')}
<dl class="dc-dl"><div><dt>Lead time</dt><dd>typically ${sup.leadTypical} days; the slowest 1 in 10 took ${sup.leadSlow10} or more</dd></div><div><dt>Share of purchase spend</dt><dd>${nf(sup.spendShare)}%</dd></div><div><dt>Only source for</dt><dd>${sup.soleSourceProducts} products, ${gbp(sup.salesRelying)} of yearly sales</dd></div></dl><p class="dc-note">The other ${sup.notAssessed} suppliers have no delivery history in the data, so SCIE marks them <i>not assessed</i> rather than guessing.</p></div>`,
      `How often the main supplier delivers more than 3 days late, measured from the shop's own purchase orders.`,
      'Late deliveries eat into safety stock. SCIE allows for this supplier\'s delay in its reorder dates and suggests a second source for the products that depend on it.', 'Sample Diagnostic, findings R4 and R5 (reseller analysis of the purchase orders).'),
    fig('What to reorder, and when', `<div class="dc-table-wrap"><table class="dc-table"><thead><tr><th scope="col">Product</th><th scope="col">Status</th><th scope="col">Act by</th><th scope="col">Available</th><th scope="col">Lead time</th><th scope="col">Suggested</th><th scope="col">Value</th></tr></thead><tbody><tr><th scope="row">${esc(ro.product)}</th><td data-label="Status"><span class="tier tier-now">${esc(ro.status)}</span></td><td data-label="Act by">${esc(ro.actBy)}</td><td data-label="Available">${ro.available}</td><td data-label="Lead time">${ro.leadTime} days</td><td data-label="Suggested">${ro.suggested}</td><td data-label="Value">${gbp(ro.value)}</td></tr></tbody></table></div>`,
      'SCIE\'s suggested order for the products the shop buys in: the latest date to order, how much, and the purchase value. Lead time here is measured from the shop\'s own orders.',
      'It turns the shortage into a decision: what to order, by when and roughly what it costs. SCIE suggests; the business decides and places the order.', 'Sample Diagnostic, section 5 (Reordering products you buy in).'),
  ].join('\n');
}
export function stockFindings() {
  const S = J('stock.json');
  return `<ol class="dc-findings">${S.findings.map(f => `<li><span class="tier ${tierCls(f.tier)}">${esc(f.tier)}</span><div class="dc-f-main"><b>${esc(f.title)}</b><span>${esc(f.what)} · ${esc(f.basis)} · ${f.products} product${f.products === 1 ? '' : 's'}</span></div><div class="dc-f-amt">${esc(f.amount)}</div></li>`).join('')}</ol>`;
}
// ---------------------------------------------------------------------------------------------------- Manufacturing (Northstar)
export function mfgCharts() {
  const M = J('manufacturing.json'), st = M.materialStatus, toneOf = ['dc-bad', 'dc-warn', 'dc-mid', 'dc-ok'];
  const status = stack(st.labels.map((l, i) => ({ label: l === 'ORDER NOW' ? 'order now' : l.toLowerCase(), value: st.values[i], tone: toneOf[i] })), st.values.reduce((a, b) => a + b, 0), 'materials');
  const mc = M.materialCover.rows, cover = bars(mc.map(r => ({ ...r, value: r.cover })), { max: 40, unit: ' d', marker: r => r.lead, markerLabel: 'lead time', tone: r => r.cover < r.lead ? 'dc-bad' : '', label: r => `<b>${esc(r.id)}</b> ${esc(r.name)}` });
  const ot = M.supplierOnTime.rows.slice(0, 8), otd = bars(ot.map(r => ({ ...r, value: r.onTime })), { max: 100, unit: '%', tone: r => r.onTime < 40 ? 'dc-bad' : r.onTime < 60 ? 'dc-warn' : '', label: r => `<b>${esc(r.name)}</b>` });
  const lt = M.supplierLeadTime.rows, ltb = bars(lt.map(r => ({ ...r, value: r.observed })), { max: 40, unit: ' d', marker: r => r.stated, markerLabel: 'stated', tone: r => r.observed > r.stated + 2 ? 'dc-warn' : '', label: r => `<b>${esc(r.name)}</b>` });
  const H = M.headline, grp = M.valueByMaterialGroup, gb = bars(grp.labels.map((l, i) => ({ label: esc(l), value: grp.values[i], text: gbp(grp.values[i]) })), { max: Math.max(...grp.values) });
  const att = M.attainment, ab = bars(att.labels.map((l, i) => ({ label: `<b>${esc(l)}</b>`, value: att.values[i] })), { max: 100, unit: '%', tone: v => v.value < 90 ? 'dc-warn' : '' });
  return [
    fig('Materials to buy: what needs ordering, and when', status,
      `SCIE explodes the bills of materials into material needs and checks each of the 100 materials against stock, open orders and lead time: ${st.values[0]} need ordering now and ${st.values[1]} soon.`,
      'A finished product cannot be made if one of its materials is missing. This is the purchasing list a manufacturer needs, with urgency attached. SCIE also flags when stock records and purchase orders disagree about what is already on order, so the list is checked before buying.', `SCIE view ${st.view}; stock at ${M.stockDate}.`),
    fig('Material cover against lead time', cover,
      `Days of stock for the eight materials with the least cover, against the supplier's lead time adjusted for its usual lateness (the line). Several are already at zero.`,
      'Where cover is shorter than lead time, production of the products that use the material is at risk before a new delivery can arrive.', `SCIE view ${M.materialCover.view}.`),
    fig('Supplier delivery: on time', otd,
      `The share of each supplier's orders delivered on time, lowest first, from ${M.supplierOnTime.rows.length} suppliers' purchase-order history. Fill rates stay between 97% and 100%: the problem is timing, not quantity.`,
      'Unreliable suppliers make every act-by date less dependable. SCIE scores each one from on-time rate, lead-time stability and fill rate, and names the products that depend on them.', `SCIE view ${M.supplierOnTime.view}.`),
    fig('Promised lead time against what actually happens', ltb,
      'Each supplier\'s stated lead time (the line) against the average time its deliveries really took.',
      'Planning on the promised lead time understates how early to order. SCIE uses the observed lead time, adjusted for lateness, in its material act-by dates.', `SCIE view ${M.supplierLeadTime.view}.`),
    fig('Where the money sits', `<div class="dc-kpis"><div><span class="dc-big">${gbp(H.rmValue)}</span><span>in materials</span></div><div><span class="dc-big">${gbp(H.fgValue)}</span><span>in finished products</span></div><div><span class="dc-big">${gbp(H.excess)}</span><span>above 90 days of need</span></div></div>` + gb,
      'Stock value at cost, split between materials and finished products, and the six material groups holding the most.',
      'For a manufacturer most of the cash is often in materials, not finished goods. Seeing it by group shows where purchasing discipline pays off.', `SCIE views ov-value-split, ${grp.view} and the excess finding.`),
    fig('Production against plan', ab,
      'Weighted schedule attainment for the eight products furthest below plan, from the completed production orders in the data.',
      'Consistent shortfalls point to material, capacity or planning problems; SCIE connects them with the material findings above.', `SCIE view ${att.view}.`),
  ].join('\n');
}
export function mfgFindings() {
  const M = J('manufacturing.json');
  return `<ol class="dc-findings">${M.findings.map(f => `<li><span class="tier ${tierCls(f.tier)}">${esc(f.tier)}</span><div class="dc-f-main"><b>${esc(f.title)}</b><span>${esc(f.impact)}</span></div><div class="dc-f-amt dc-f-conf">${esc(f.confidence)} confidence</div></li>`).join('')}</ol>`;
}
// homepage cards: one headline figure each
// homepage cards (owner brief 30 Dec 2026, section 2): what each fictional business would face without acting, in SCIE's own
// figures and SCIE's own wording about what a figure is (sales at risk, not a loss; an upper bound, not a saving)
export function homeCards() {
  const S = J('stock.json'), M = J('manufacturing.json'), c0 = S.coverVsLeadTime.rows[0], st = M.materialStatus, sup = S.supplier;
  const f1 = M.findings[0].impact.match(/about (£[\d,]+) a month/), worst = [...M.supplierOnTime.rows].sort((a, b) => a.onTime - b.onTime)[0];
  const mini = (rows, max) => `<div class="dc-mini" aria-hidden="true">${rows.map(r => `<span class="${r.bad ? 'dc-bad' : ''}" style="height:${pct(r.v, max)}%"></span>`).join('')}</div>`;
  const cons = items => `<ul class="demo-cons">${items.map(([b, t]) => `<li><b>${b}</b> ${t}</li>`).join('')}</ul>`;
  return `<div class="demo-cards">
<a class="demo-card" href="stock-diagnostic.html"><span class="demo-kicker">SCIE Diagnostic: Stock</span><h3>${esc(S.business)} <small>(fictional pet shop)</small></h3>${mini(S.coverVsLeadTime.rows.map(r => ({ v: r.cover, bad: r.cover < r.lead })), 70)}<p class="demo-if">What they would face without acting:</p>${cons([
    ['Runs out first:', `${esc(c0.name)} has ${nf(c0.cover)} days of stock but new stock takes ${nf(c0.lead)} days. Order now or its sales are at risk.`],
    [`${gbp(sup.salesRelying)} of yearly sales`, `rely on one supplier that is ${esc(sup.lateRule)} on ${sup.lateShare}% of orders.`],
    [`${gbp(S.headline.excess)} of cash`, 'sits in stock beyond 90 days of need: hold back on buying more of it.']])}<span class="demo-go">See the Stock demonstration <span aria-hidden="true">→</span></span></a>
<a class="demo-card" href="manufacturing-diagnostic.html"><span class="demo-kicker">SCIE Diagnostic: Manufacturing</span><h3>${esc(M.business)} <small>(fictional manufacturer)</small></h3>${mini(M.materialCover.rows.map(r => ({ v: Math.max(r.cover, .6), bad: r.cover < r.lead })), 40)}<p class="demo-if">What they would face without acting:</p>${cons([
    [`${st.values[0]} of 100 materials`, `need ordering now.${f1 ? ` Products using them sell about ${f1[1]} a month: sales at risk if supply runs short.` : ''}`],
    [`${nf(worst.onTime)}% on time:`, `${esc(worst.name)}, the least reliable supplier, so its lead times need a buffer.`],
    [`${gbp(M.headline.excess)} of stock`, 'is above need (an upper bound, not a saving).']])}<span class="demo-go">See the Manufacturing demonstration <span aria-hidden="true">→</span></span></a>
</div>`;
}
export const BLOCKS = { 'stock-charts': stockCharts, 'stock-findings': stockFindings, 'mfg-charts': mfgCharts, 'mfg-findings': mfgFindings, 'home-cards': homeCards };
export const START = n => `<!-- demo:${n}:start (generated by platform/scripts/site-demo.mjs from resources/demo: do not edit by hand) -->`, END = n => `<!-- demo:${n}:end -->`;
if (process.argv[1] && process.argv[1].endsWith('site-demo.mjs')) {
  for (const f of ['index.html', 'stock-diagnostic.html', 'manufacturing-diagnostic.html']) {
    const p = ROOT + f; if (!fs.existsSync(p)) continue; let s = fs.readFileSync(p, 'utf8'), n = 0;
    for (const [k, fn] of Object.entries(BLOCKS)) { const i = s.indexOf(START(k)), j = s.indexOf(END(k)); if (i < 0 || j < 0) continue; s = s.slice(0, i + START(k).length) + '\n' + fn() + '\n' + s.slice(j); n++; }
    fs.writeFileSync(p, s); console.log(f, n, 'blocks');
  }
}
