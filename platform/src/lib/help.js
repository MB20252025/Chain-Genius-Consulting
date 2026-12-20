// Customers who may need the consultant's help (20 Dec 2026). Read only from the platform's own records: the case, its saved
// matching (status and the matching screen's result) and the customer's open requests. Shown on the consultant's work list and
// case page; never shown to the customer. Each signal says what was seen and what the consultant could do; none changes anything.
const DAY = 864e5;
const days = (a, b) => (a && b ? Math.floor((Date.parse(b) - Date.parse(a)) / DAY) : null);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export function helpSignals({ c, mstatus, mupdated, result, dataFiles = 0, lastUpload = null, requests = [], now = new Date().toISOString() }) {
  const out = [], add = (code, text, action) => out.push({ code, text, action });
  const r = result || {}, ol = (r.opts && r.opts.oldLines) || null, active = c.status !== 'closed' && !c.example;
  if (!active) return out;
  // 1. the customer asked: an open support request or question about this assessment
  requests.filter(q => q.status === 'open' && ['support', 'question'].includes(q.type)).forEach(q => add('asked',
    `The customer asked for help ${(d => d === 1 ? 'yesterday' : d ? d + ' days ago' : 'today')(days(q.created_at, now))}: "${String(q.message || '').replace(/\s+/g, ' ').slice(0, 120)}${String(q.message || '').length > 120 ? '…' : ''}"`, 'Answer the request'));
  // 2. old open orders: unsure answers, or no answers for a while
  const unsure = ol && Array.isArray(ol.unsure) ? ol.unsure.length : 0;
  if (unsure) add('old-unsure', `The customer is unsure whether ${plural(unsure, 'old open order line is', 'old open order lines are')} still coming. They are kept as on order, and the report asks the customer to check.`, 'Offer to go through them with the customer');
  const lastMatch = mupdated || c.updated_at, idle = days(lastMatch, now), waiting = Array.isArray(r.waiting) ? r.waiting.map(String) : [];
  const oldMsg = waiting.find(w => /old open order line/.test(w)), oldLeft = oldMsg ? +((oldMsg.match(/(\d+) old open order line/) || [])[1] || 0) : 0;
  if (mstatus === 'needs-confirmation' && oldLeft && idle >= 2) add('old-waiting', `${plural(oldLeft, 'old open order line', 'old open order lines')} (over 60 days past due) still ${oldLeft === 1 ? 'needs' : 'need'} the customer's answer, ${idle} days after the matching was last saved.`, 'Contact the customer');
  // 3. the matching: an unfamiliar export (many matches to confirm), or problems the customer has to fix in the file
  const cols = Math.max(0, (r.toConfirm || 0) - (oldMsg ? 1 : 0));
  if (mstatus && mstatus !== 'complete' && cols >= 15) add('many-to-confirm', `${plural(cols, 'column match waits', 'column matches wait')} for the customer's confirmation: probably an export SCIE has not seen before.`, 'Offer to do the matching with the customer');
  const errs = Array.isArray(r.errors) ? r.errors : [];
  if (mstatus && mstatus !== 'complete' && errs.length) add('file-problems', `SCIE found ${plural(errs.length, 'problem', 'problems')} in the files that the customer has to fix, for example: ${String(errs[0]).replace(/\s+/g, ' ').slice(0, 140)}`, 'Explain what to change, or ask for another export');
  // 4. stalled: files uploaded but not sent, or more data asked for and not received
  if (c.status === 'draft' && dataFiles > 0) { const d = days([lastUpload, lastMatch, c.updated_at].filter(Boolean).sort().pop(), now);
    if (d >= 3) add('stalled', `Files were uploaded, but the assessment has not been sent: no activity for ${d} days.`, 'Contact the customer'); }
  if (c.status === 'more-data') { const d = days(c.updated_at, now); if (d >= 5) add('stalled', `More data was asked for ${d} days ago and has not arrived.`, 'Follow up with the customer'); }
  return out;
}
