// Internal report-quality score (28 Dec 2026, owner only; designed 28 Dec, built on the owner's instruction). How well the evidence supports
// this report, 0-100. It is NOT the health of the business, and it does not decide release: the automatic quality check (qc.js) stays the
// gate. It reads the same facts the quality check reads, so nothing is calculated twice. Each part scores 0-100; a part with no data is left
// out and the weights of the rest are rescaled (and the report says which were left out). Bands: 85+ strong, 70-84 good, 50-69 limited,
// under 50 weak.
//   Data completeness (20)   readiness of the analyses this business can have: ready 100, limited 50, more information needed 0
//   History and dates (15)   months of sales (24+ = 100, 6 = 25, fewer = 0); less 40 if the stock date and latest sales month are 60+ days apart
//   Valuation (10)           share of items with a cost
//   Lead times (10)          share of reordering advice on measured rather than assumed lead times (businesses that buy in)
//   Confidence (20)          findings' data confidence: High 100, Medium 60, Low 20 (average); not scored with no findings
//   Data problems (15)       serious data-quality problems that apply to this business: 100 less 20 for each
//   Calculations (10)        a clean build (no page errors or build notes) 100, otherwise 0; less 10 for each finding marked "verify first"
// Held back by safeguards (informational, not scored): dead-stock items not shown (Low confidence or possibly seasonal).
const NOT_APPLICABLE = /Sheet is empty|empty in every row|not supplied/i;
const W = { completeness: 20, dates: 15, valuation: 10, leadTimes: 10, confidence: 20, dataProblems: 15, calculations: 10 };
const LABEL = { completeness: 'Data completeness', dates: 'History and dates', valuation: 'Valuation', leadTimes: 'Lead times', confidence: 'Confidence of findings', dataProblems: 'Data problems', calculations: 'Calculations' };
const clamp = v => Math.max(0, Math.min(100, Math.round(v)));
export function reportQuality(f, extra = {}) {
  f = f || {}; const parts = {}, basis = {}, DAY = 864e5;
  const items = (f.readiness && f.readiness.items || []).filter(i => i && i.status !== 'not-supported');
  if (items.length) { parts.completeness = clamp(items.reduce((a, i) => a + (i.status === 'ready' ? 100 : i.status === 'limited' ? 50 : 0), 0) / items.length);
    basis.completeness = `${items.filter(i => i.status === 'ready').length} of ${items.length} analyses ready`; }
  if (typeof f.months === 'number') { let v = f.months >= 24 ? 100 : f.months >= 6 ? 25 + (f.months - 6) / 18 * 75 : 0; const s = Date.parse(f.snapshot || ''), l = Date.parse(f.lastMonth || '');
    const gap = !isNaN(s) && !isNaN(l) && Math.abs(s - (l + 30 * DAY)) > 60 * DAY; if (gap) v -= 40; parts.dates = clamp(v);
    basis.dates = `${f.months} months of sales${gap ? '; stock date and latest sales month far apart' : ''}`; }
  if (typeof f.unknownCostShare === 'number') { parts.valuation = clamp((1 - f.unknownCostShare) * 100); basis.valuation = `${Math.round(f.unknownCostShare * 100)}% of items without a cost`; }
  if (typeof f.ltAssumedShare === 'number') { parts.leadTimes = clamp((1 - f.ltAssumedShare) * 100); basis.leadTimes = `${Math.round(f.ltAssumedShare * 100)}% of lead times assumed`; }
  const fs = (f.findings || []).filter(x => x && x.confidence), cv = c => /^High/.test(c) ? 100 : /^Medium/.test(c) ? 60 : /^Low/.test(c) ? 20 : null, cs = fs.map(x => cv(x.confidence)).filter(v => v != null);
  if (cs.length) { parts.confidence = clamp(cs.reduce((a, b) => a + b, 0) / cs.length); basis.confidence = ['High', 'Medium', 'Low'].map(k => `${fs.filter(x => new RegExp('^' + k).test(x.confidence)).length} ${k}`).join(', '); }
  if (Array.isArray(f.dqHigh)) { const n = f.dqHigh.filter(d => !(f.productOnly && ((NOT_APPLICABLE.test(d.msg || '') && /^(Materials|BOM|Purchase Orders|Production Orders)$/.test(d.sheet || '')) || (/^BOM$/.test(d.sheet || '') && /no BOM/i.test(d.msg || ''))))).length;
    parts.dataProblems = clamp(100 - 20 * n); basis.dataProblems = `${n} serious data problem${n === 1 ? '' : 's'}`; }
  { const errs = (f.buildErrors || []).length + (f.notes || []).length, vf = (f.findings || []).filter(x => /Verify first/i.test(x.status || '')).length;
    parts.calculations = clamp((errs ? 0 : 100) - 10 * vf); basis.calculations = `${errs ? errs + ' build problem(s)' : 'clean build'}${vf ? `, ${vf} to verify first` : ''}`; }
  const used = Object.keys(parts), wsum = used.reduce((a, k) => a + W[k], 0), score = wsum ? clamp(used.reduce((a, k) => a + parts[k] * W[k], 0) / wsum) : null;
  const band = score == null ? 'not scored' : score >= 85 ? 'strong' : score >= 70 ? 'good' : score >= 50 ? 'limited' : 'weak';
  const weakest = used.slice().sort((a, b) => parts[a] - parts[b])[0];
  return { score, band, parts: used.map(k => ({ id: k, label: LABEL[k], score: parts[k], weight: W[k], basis: basis[k] })), leftOut: Object.keys(W).filter(k => !used.includes(k)).map(k => LABEL[k]),
    heldBack: { deadStock: extra.heldBackDead ?? null }, weakest: weakest ? LABEL[weakest] : null, note: 'How well the evidence supports this report; not the health of the business. Internal only; release is decided by the quality check.' };
}
