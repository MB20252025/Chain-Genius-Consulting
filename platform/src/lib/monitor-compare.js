// SCIE Monitor: "Since your last report" (28 Dec 2026). Compares this month's findings with the business's previous released report,
// using only what both reports recorded: SCIE's finding types (stable ids such as FG-CRITICAL, EXCESS, SUP-RELIABILITY), their
// urgency, their one money measure and the products named. Nothing is estimated and no change is made up: a month with the same
// findings says so. A finding that no longer appears is "no longer found", not claimed as fixed: the data sent may have changed.
const RANK = { 'Act now': 0, 'Act this week': 1, 'Verify first': 1, Monitor: 2, 'For information': 3 };
const INFO = id => /^DATA-NOTSUPPLIED$/.test(id); // the scope of the data supplied, not a business problem
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const gbp = v => '£' + Math.round(v).toLocaleString('en-GB');

// history (28 Dec 2026): earlier released reports, newest first ([{ findings, date }], the first being the previous one). For each
// finding still open: how many reports in a row it has appeared in, counting this one, and the date of the first of them; a new
// finding that appeared in an older report (but not the previous one) is "back again".
export function withHistory(diff, history) {
  const H = (history || []).filter(h => h && Array.isArray(h.findings)), has = (h, id) => h.findings.some(f => f && f.id === id);
  for (const r of diff.rows) {
    if (r.change === 'continuing') { let n = 1, since = null; for (const h of H) { if (!has(h, r.id)) break; n++; since = h.date || since; } r.streak = n; r.since = since; }
    if (r.change === 'new') { const back = H.slice(1).find(h => has(h, r.id)); if (back) { r.change = 'back'; r.lastSeen = back.date || null; } }
  }
  diff.backCount = diff.rows.filter(r => r.change === 'back').length; diff.newCount = diff.rows.filter(r => r.change === 'new').length;
  return diff;
}
export function compareFindings(prev, cur) {
  const P = new Map((prev || []).filter(f => f && f.id && !INFO(f.id)).map(f => [f.id, f])), C = new Map((cur || []).filter(f => f && f.id && !INFO(f.id)).map(f => [f.id, f]));
  const rows = [];
  for (const [id, f] of C) {
    const p = P.get(id);
    if (!p) { rows.push({ change: 'new', id, title: f.title, tier: f.tier }); continue; }
    const r = { change: 'continuing', id, title: f.title, tier: f.tier, wasTier: p.tier };
    const tp = RANK[f.tier] ?? 9, tq = RANK[p.tier] ?? 9;
    r.urgency = tp < tq ? 'more urgent' : tp > tq ? 'less urgent' : 'same';
    if (typeof f.stake === 'number' && typeof p.stake === 'number' && (f.kind || '') === (p.kind || '')) { r.stake = f.stake; r.wasStake = p.stake; }
    const pp = new Set(p.products || []), cp = new Set(f.products || []);
    r.productsAdded = [...cp].filter(x => !pp.has(x)); r.productsGone = [...pp].filter(x => !cp.has(x));
    rows.push(r);
  }
  for (const [id, p] of P) if (!C.has(id)) rows.push({ change: 'gone', id, title: p.title, wasTier: p.tier });
  const order = { new: 0, back: 0, continuing: 1, gone: 2 };
  rows.sort((a, b) => order[a.change] - order[b.change] || (RANK[a.tier || a.wasTier] ?? 9) - (RANK[b.tier || b.wasTier] ?? 9));
  const n = k => rows.filter(r => r.change === k).length;
  return { rows, newCount: n('new'), continuingCount: n('continuing'), goneCount: n('gone'),
    unchanged: rows.every(r => r.change === 'continuing' && r.urgency === 'same' && !r.productsAdded.length && !r.productsGone.length && (r.stake === undefined || Math.round(r.stake) === Math.round(r.wasStake))) };
}

/* 28 Dec 2026: how the stock position moved between two reports, from figures SCIE already calculates. A figure is compared only when
   both reports have it on the same basis (the same number of items valued); otherwise it is shown as not comparable. Stock value and
   demand are reported as higher or lower (neither is good or bad in itself); excess stock and products at critical risk falling is
   "improving". Nothing is estimated. */
export function stockPosition(prev, cur) {
  if (!prev || !cur) return null;
  const sameBasis = prev.valued != null && cur.valued != null && prev.items === prev.valued && cur.items === cur.valued;
  const row = (label, p, c, goodWhenDown, money, comparable = true) => {
    if (p == null || c == null || !comparable) return { label, prev: p, cur: c, change: null, direction: 'not comparable', money };
    const d = c - p, small = money ? Math.abs(d) < Math.max(50, Math.abs(p) * 0.02) : Math.abs(d) < Math.max(1, Math.abs(p) * 0.02);
    return { label, prev: p, cur: c, change: d, money, direction: small ? 'steady' : goodWhenDown == null ? (d > 0 ? 'higher' : 'lower') : (d < 0) === goodWhenDown ? 'improving' : 'getting worse' };
  };
  const dm = x => x.demandLast3 != null ? x.demandLast3 : null;
  return [row('Stock value', prev.stockValue, cur.stockValue, null, true, sameBasis), row('Excess stock value', prev.excessValue, cur.excessValue, true, true, sameBasis),
    row('Products at critical risk of running out', prev.criticalProducts, cur.criticalProducts, true, false), row('Units sold in the last 3 months', dm(prev), dm(cur), null, false)];
}
export function attentionNext(diff) {
  const rows = (diff && diff.rows) || [], act = r => r.tier === 'Act now';
  const pick = rows.find(r => r.change === 'back' && act(r)) || rows.find(r => r.change === 'new' && act(r)) || rows.find(r => r.urgency === 'more urgent')
    || rows.filter(r => r.change === 'continuing' && act(r)).sort((a, b) => (b.streak || 1) - (a.streak || 1))[0];
  if (!pick) return null;
  const why = pick.change === 'back' ? 'it has come back after being resolved' : pick.change === 'new' ? 'it is new and needs action now' : pick.urgency === 'more urgent' ? 'it has become more urgent' : `it is still open${pick.streak > 1 ? ` after ${pick.streak} reports in a row` : ''}`;
  return { id: pick.id, title: pick.title, why };
}
function positionHtml(P) {
  if (!P) return '';
  const v = (x, m) => x == null ? '\u2013' : m ? gbp(x) : Number(x).toLocaleString('en-GB'), ch = r => r.change == null ? '\u2013' : (r.change > 0 ? '+' : r.change < 0 ? '\u2212' : '') + v(Math.abs(r.change), r.money);
  return `<h3>Your stock position</h3><div class="w"><table class="scie-table"><thead><tr><th></th><th>Last report</th><th>This report</th><th>Change</th><th></th></tr></thead><tbody>
    ${P.map(r => `<tr><td>${esc(r.label)}</td><td>${v(r.prev, r.money)}</td><td>${v(r.cur, r.money)}</td><td>${ch(r)}</td><td>${esc(r.direction)}</td></tr>`).join('')}</tbody></table></div>
    <p class="scie-note">Money values are only compared when both reports value the same items. Stock value and sales are shown as higher or lower: neither is good or bad on its own.</p>`;
}
export function sinceLastHtml(diff, prevDate, prevMetrics, curMetrics) {
  if (!diff) return '';
  const P = stockPosition(prevMetrics, curMetrics), A = attentionNext(diff);
  const when = prevDate ? new Date(prevDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'your last report';
  // 28 Dec 2026 (found on staging): with no findings in either report the section used to be left out entirely, so a healthy business
  // got no comparison at all; it now says so plainly and still shows the stock position
  if (!diff.rows.length) return `<section class="scie-report-sec scie-since-last"><h2>Since your last report</h2><p>No findings in this report or in ${prevDate ? 'your report of ' + esc(when) : 'your last report'}: nothing new needs your attention.</p>${positionHtml(P)}</section>`;
  const lead = diff.unchanged ? `The same ${diff.continuingCount} finding${diff.continuingCount === 1 ? '' : 's'} as in your report of ${esc(when)}, with no change in urgency, products or amounts.`
    : `Compared with your report of ${esc(when)}: ${diff.newCount} new finding${diff.newCount === 1 ? '' : 's'}${diff.backCount ? `, ${diff.backCount} back again` : ''}, ${diff.continuingCount} still open, ${diff.goneCount} no longer found.`;
  const detail = r => {
    const fmt = d => d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
    if (r.change === 'new') return 'New this month';
    if (r.change === 'back') return `Back again (last seen ${esc(fmt(r.lastSeen))}, not in the report before this one)`;
    if (r.change === 'gone') return 'No longer found in this month\u2019s data';
    const bits = [];
    if (r.urgency !== 'same') bits.push(`${r.urgency} (was ${esc(r.wasTier)})`);
    if (r.stake !== undefined && Math.round(r.stake) !== Math.round(r.wasStake)) bits.push(`${gbp(r.wasStake)} \u2192 ${gbp(r.stake)}`);
    if (r.productsAdded.length) bits.push(`now also ${r.productsAdded.slice(0, 4).map(esc).join(', ')}${r.productsAdded.length > 4 ? ` and ${r.productsAdded.length - 4} more` : ''}`);
    if (r.productsGone.length) bits.push(`no longer ${r.productsGone.slice(0, 4).map(esc).join(', ')}${r.productsGone.length > 4 ? ` and ${r.productsGone.length - 4} more` : ''}`);
    const run = r.streak > 2 && r.since ? ` (open in ${r.streak} reports in a row, since ${esc(fmt(r.since))})` : '';
    return (bits.length ? 'Still open: ' + bits.join('; ') : 'Still open, unchanged') + run;
  };
  return `<section class="scie-report-sec scie-since-last"><h2>Since your last report</h2><p>${lead}</p>${A ? `<p><strong>Needs attention next:</strong> ${esc(A.title)}, because ${esc(A.why)}.</p>` : ''}${positionHtml(P)}
    <div class="w"><table class="scie-table"><thead><tr><th>Finding</th><th>Now</th><th>What changed</th></tr></thead><tbody>
    ${diff.rows.map(r => `<tr><td>${esc(r.title)}</td><td>${esc(r.tier || '\u2013')}</td><td>${detail(r)}</td></tr>`).join('')}
    </tbody></table></div><p class="scie-note">Findings are matched by type between the two reports. "No longer found" means the finding does not appear in this month's data: check it reflects action you took rather than a change in the files sent. Products are matched by their code: a product whose code changed between your files shows as one code no longer listed and one newly listed. Money figures keep their kind (exposure, purchase value or upper bound) and are never savings.</p></section>`;
}
