// Automatic quality control before a report is released (owner brief 13 Dec 2026, section 3). Pure: facts in, a decision out.
// A report is never released just because the software ran. It is checked against independent rules about the data behind it,
// how far its findings are supported, and whether its limitations are stated:
//   RED    never released automatically. Something is broken or the data cannot support the main analyses. Where the customer can
//          fix it (missing sales history, incomplete matching), they are told exactly what to send; otherwise the consultant acts.
//   AMBER  held for the consultant: the report may be right, but a finding or figure needs a person to check it first.
//   GREEN  every rule passed: the findings are supported, the figures are valid, the limitations are in the report. Released
//          automatically when the package and the portal's release setting allow it; otherwise it waits for approval.
// Each rule has an id, so a held report says exactly why, and the rules can be tightened without touching anything else.
export const RULES_VERSION = '2026-12-13b'; // recorded with every decision, so each can be traced to the rules that made it
export const RULES = {
  'R-BUILD': { level: 'red', who: 'consultant', text: 'The report did not build cleanly (a page error, or a section could not be added).' },
  'R-MATCHING': { level: 'red', who: 'customer', text: 'The column matching is not complete.' },
  'R-READINESS': { level: 'red', who: 'customer', text: 'The data cannot support the main analyses (SCIE says more information is required).' },
  'R-HISTORY': { level: 'red', who: 'customer', text: 'Fewer than 6 months of sales history: forecasts and stock cover cannot be relied on.' },
  'R-FACTS': { level: 'red', who: 'consultant', text: 'The figures the quality rules need could not be read from SCIE, so the report cannot be checked.' },
  'R-EMPTY': { level: 'red', who: 'consultant', text: 'No products or materials were analysed.' },
  'A-LIMITED': { level: 'amber', who: 'consultant', text: 'Some analyses are limited by the data supplied (readiness: ready with limitations).' },
  'A-LOW-URGENT': { level: 'amber', who: 'consultant', text: 'An "Act now" finding rests on low-confidence data.' },
  'A-VERIFY': { level: 'amber', who: 'consultant', text: 'A finding is marked "Verify first": two of the customer\'s records disagree.' },
  'A-DQ-HIGH': { level: 'amber', who: 'consultant', text: 'High-severity data-quality issues were found in the data supplied.' },
  'A-VALUE': { level: 'amber', who: 'consultant', text: 'More than 20% of stocked items have no cost, so money figures are incomplete.' },
  'A-LEADTIME': { level: 'amber', who: 'consultant', text: 'More than half of the ordering advice uses an assumed lead time.' },
  'A-WITHHELD': { level: 'amber', who: 'consultant', text: 'A safeguard withheld figures (for example, material quantities with incomplete bills of materials).' },
  'A-STALE': { level: 'amber', who: 'consultant', text: 'The stock count is more than 60 days old, or more than 60 days apart from the latest sales month: stock and reorder advice may be out of date.' },
  'A-RESALE': { level: 'amber', who: 'consultant', text: 'More than 20% of products bought in could not be assessed for reordering.' },
  'P-CONSULTANT': { level: 'amber', who: 'consultant', text: 'This package includes consultant review and commentary.' },
  'P-FIRST': { level: 'amber', who: 'consultant', text: 'First report for this customer: the portal is set to review first reports.' }
};
const NOT_APPLICABLE = /^Sheet is empty$/i;

// facts: { buildErrors[], notes[], mapping: { status }, readiness: { overall }, months, items, unknownCostShare,
//          findings: [{ tier, confidence, status, title }], dqHigh: [{ sheet, msg }], ltAssumedShare, withheld, resale, productOnly }
// policy: { review: 'auto'|'consultant', firstReport: bool, reviewFirstReports: bool }
export function assess(facts, policy = {}) {
  const hit = [], f = facts || {}, today = policy.today ? Date.parse(policy.today) : Date.now(), DAY = 864e5;
  const add = id => { if (!hit.includes(id)) hit.push(id); };
  if ((f.buildErrors || []).length || (f.notes || []).length) add('R-BUILD');
  if (!f.mapping || f.mapping.status !== 'complete') add('R-MATCHING');
  if (f.readiness && f.readiness.overall === 'more-info') add('R-READINESS');
  // fail safe: without the engine's own figures nothing below can be judged, so the report is never released
  if (typeof f.months !== 'number' || typeof f.items !== 'number' || !Array.isArray(f.findings)) add('R-FACTS');
  if (typeof f.months === 'number' && f.months < 6) add('R-HISTORY');
  if (typeof f.items === 'number' && !f.items) add('R-EMPTY');
  const snap = f.snapshot ? Date.parse(f.snapshot) : NaN, last = f.lastMonth ? Date.parse(f.lastMonth) : NaN;
  if ((!isNaN(snap) && !policy.example && today - snap > 60 * DAY) || (!isNaN(snap) && !isNaN(last) && Math.abs(snap - (last + 30 * DAY)) > 60 * DAY)) add('A-STALE');
  if (f.readiness && f.readiness.overall === 'limited') add('A-LIMITED');
  const fs = f.findings || [];
  if (fs.some(x => /^Act now/.test(x.tier) && /^Low/.test(x.confidence || ''))) add('A-LOW-URGENT');
  if (fs.some(x => /Verify first/i.test(x.status || ''))) add('A-VERIFY');
  // for a business that buys and sells finished products, empty material, bill-of-materials, purchase-order (read separately)
  // and production sheets, and products without a bill of materials, are expected: they are not data problems
  const notApplicable = d => f.productOnly && ((NOT_APPLICABLE.test(d.msg || '') && /^(Materials|BOM|Purchase Orders|Production Orders)$/.test(d.sheet || '')) || (/^BOM$/.test(d.sheet || '') && /no BOM/i.test(d.msg || '')));
  if ((f.dqHigh || []).some(d => !notApplicable(d))) add('A-DQ-HIGH');
  if ((f.unknownCostShare || 0) > 0.2) add('A-VALUE');
  if ((f.ltAssumedShare || 0) > 0.5) add('A-LEADTIME');
  if (f.withheld || fs.some(x => /withheld/i.test((x.title || '') + ' ' + (x.impact || '')))) add('A-WITHHELD');
  if (f.resale && f.resale.products && f.resale.notAssessed / f.resale.products > 0.2) add('A-RESALE');
  if (policy.review === 'consultant') add('P-CONSULTANT');
  if (policy.reviewFirstReports && policy.firstReport) add('P-FIRST');
  const level = hit.some(id => RULES[id].level === 'red') ? 'red' : hit.length ? 'amber' : 'green';
  // the evidence: the figures each rule looked at, kept with the decision
  const pct = x => typeof x === 'number' ? Math.round(x * 100) : null;
  const evidence = { months: f.months ?? null, items: f.items ?? null, mapping: f.mapping ? f.mapping.status : null, readiness: f.readiness ? f.readiness.overall : null,
    findings: (f.findings || []).length, actNowLowConfidence: (f.findings || []).filter(x => /^Act now/.test(x.tier) && /^Low/.test(x.confidence || '')).length,
    verifyFirst: (f.findings || []).filter(x => /Verify first/i.test(x.status || '')).length, dataQualityHigh: (f.dqHigh || []).filter(d => !notApplicable(d)).length,
    noCostPct: pct(f.unknownCostShare), assumedLeadTimePct: pct(f.ltAssumedShare), stockCount: f.snapshot || null, latestSalesMonth: f.lastMonth || null,
    resaleNotAssessed: f.resale ? f.resale.notAssessed : null, buildProblems: [...(f.buildErrors || []), ...(f.notes || [])].slice(0, 5) };
  return { level, rules: hit.map(id => ({ id, ...RULES[id] })), customerCanFix: level === 'red' && hit.filter(id => RULES[id].level === 'red').every(id => RULES[id].who === 'customer'), evidence, version: RULES_VERSION, checkedAt: new Date().toISOString() };
}
// Whether a GREEN report may go to the customer without a person: AUTO_RELEASE = "green" (release Green reports of automated
// packages), anything else or unset = every report waits for approval. Premium packages always wait (P-CONSULTANT is Amber).
export const autoRelease = (env, qc) => qc.level === 'green' && String(env.AUTO_RELEASE || 'off').toLowerCase() === 'green';
