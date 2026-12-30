// What customers can buy (owner brief 13 Dec 2026, section 6). Two offerings side by side:
//   STANDARD: automated SCIE analysis, findings and report. Released automatically when the quality rules pass (lib/qc.js) and
//             the portal allows it; otherwise checked first. Never depends on the consultant's time for routine work.
//   PREMIUM:  consultant time: review and commentary on a report, findings reviews, investigations, bespoke analysis.
// Prices are never in the code: each buyable product has a price set up with the payment provider, named in the environment
// (STRIPE_PRICE_<KEY>, for example STRIPE_PRICE_DIAGNOSTIC_STOCK). A product with no price set up is "ask us" (a request).
export const CATALOG = {
  'health-check':            { name: 'Free Health Check', offer: 'standard', kind: 'assessment', review: 'auto', free: true, limit: 1, uses: 1,
                               what: 'A basic overview of one data set: stock health, the largest risks and what better data would add.' },
  'diagnostic-stock':        { name: 'SCIE Diagnostic: Stock', offer: 'standard', kind: 'assessment', review: 'auto', mode: 'payment', uses: 1,
                               what: 'Full automated analysis for shops, wholesalers and e-commerce: stock health, excess, forecasts, reordering, suppliers and the written report.' },
  'diagnostic-manufacturing':{ name: 'SCIE Diagnostic: Manufacturing', offer: 'standard', kind: 'assessment', review: 'auto', mode: 'payment', uses: 1,
                               what: 'As the Stock Diagnostic, plus materials, bills of materials, production and material ordering.' },
  // SCIE Monitor (owner decisions 20 Dec 2026): a self-service subscription, monthly or annual, identical service either way: one
  // refreshed STOCK analysis per monthly entitlement period, from updated data the customer uploads (lib/monitor.js). The two
  // plans are what is bought; "monitor" is the assessment a refresh is sent as. Stock only: manufacturing analysis stays in the
  // Manufacturing Diagnostic. No consultant time included (consultant services stay separate and optional).
  'monitor-monthly':         { name: 'SCIE Monitor (monthly)', offer: 'standard', kind: 'plan', review: 'auto', mode: 'subscription', grants: 'monitor', interval: 'month', months: 1,
                               what: 'One refreshed SCIE stock analysis each month, from updated data you upload. Renews monthly until you cancel.' },
  'monitor-annual':          { name: 'SCIE Monitor (annual)', offer: 'standard', kind: 'plan', review: 'auto', mode: 'subscription', grants: 'monitor', interval: 'year', months: 12,
                               what: 'The same service paid yearly: 12 monthly refreshes over the subscription year, each available at the start of its month. Renews yearly until you cancel.' },
  'monitor':                 { name: 'SCIE Monitor refresh', offer: 'standard', kind: 'assessment', review: 'auto', mode: 'subscription', plans: ['monitor-monthly', 'monitor-annual'], uses: 1, analysis: 'diagnostic-stock',
                               what: 'A refreshed stock analysis from your updated data, included in your SCIE Monitor subscription.' },
  // Quarterly Stock Review: Stock stays offered alongside SCIE Monitor (owner decision 23 Dec 2026: "retain the full offering";
  // this reverses the 20 Dec plan to retire it when Monitor went on sale). Nothing is retired automatically any more.
  'quarterly-stock':         { name: 'Quarterly Stock Review: Stock', offer: 'standard', kind: 'assessment', review: 'auto', mode: 'subscription', uses: 1,
                               what: 'A repeat analysis each quarter with your saved matching: what changed, and progress on agreed actions.' },
  'quarterly-manufacturing': { name: 'Quarterly Stock Review: Manufacturing', offer: 'standard', kind: 'assessment', review: 'auto', mode: 'subscription', uses: 1,
                               what: 'The quarterly review for manufacturers.' },
  'consultant-review':       { name: 'Consultant review and commentary', offer: 'premium', kind: 'addon', review: 'consultant', mode: 'payment', uses: 1,
                               what: 'Your consultant checks the findings and adds written commentary before your report is released.' },
  'findings-review':         { name: 'Findings Review', offer: 'premium', kind: 'service', review: 'consultant', mode: 'payment', uses: 1,
                               what: 'A call of up to 90 minutes to walk through your report, answer questions and agree actions.' },
  'problem-investigation':   { name: 'Problem Investigation', offer: 'premium', kind: 'service', review: 'consultant', quote: true,
                               what: 'One issue traced to its cause, with a written result.' },
  'bespoke-analysis':        { name: 'Bespoke Analysis', offer: 'premium', kind: 'service', review: 'consultant', quote: true,
                               what: 'Analysis to an agreed written scope.' },
  'improvement-support':     { name: 'Improvement Support', offer: 'premium', kind: 'service', review: 'consultant', quote: true,
                               what: 'Hands-on help, for example resetting reorder points with your team.' },
  'custom':                  { name: 'Custom Support', offer: 'premium', kind: 'assessment', review: 'consultant', quote: true,
                               what: 'Work agreed with your consultant.' }
};
/* What each service includes (19 Dec 2026, roadmap items 3 and 6): ONE definition for the customer's comparison, the
   locked/available lists in the portal, the Health Check upgrade and the owner's Prices page. It describes what the software
   actually produces for each service, so it changes with the software, not as a setting. Values: true (included), false (not
   included), 'addon' (available at extra cost), or a short phrase. */
export const FEATURES = [
  ['headline', 'Headline figures and stock health'], ['findings', 'Priority findings'], ['risk', 'Highest-risk products'],
  ['forecast', 'Forecasts and when to reorder'], ['excess', 'Excess and slow-moving stock, with its value'],
  ['suppliers', 'Supplier lead times and reliability'], ['manufacturing', 'Materials, bills of materials and production'],
  ['quality', 'Data-quality review and action plan'], ['report', 'Written report'], ['pages', 'Results pages in the portal (charts and forecasts)'], ['repeat', 'Repeated, showing what changed since the last report'],
  ['consultant', 'Consultant review and written commentary'], ['call', 'Findings call with your consultant (up to 90 minutes)']];
const DIAG = { headline: true, findings: 'All, with evidence', risk: true, forecast: true, excess: true, suppliers: true, manufacturing: false, quality: true, report: 'Full report', pages: 'Every area, item by item, with Excel download', repeat: false, consultant: 'addon', call: 'addon' };
const MON = { ...DIAG, pages: 'Every area, with Excel, plus changes over time', repeat: 'Every month', consultant: false, call: false };
export const INCLUDES = {
  'health-check': { headline: true, findings: 'Top 5', risk: true, forecast: false, excess: false, suppliers: false, manufacturing: false, quality: 'Confidence only', report: 'Short summary', pages: 'Overview, with previews of the other areas', repeat: false, consultant: false, call: 'addon' },
  'diagnostic-stock': DIAG,
  'diagnostic-manufacturing': { ...DIAG, manufacturing: true, pages: 'Every area, with Excel, plus materials and production' },
  'quarterly-stock': { ...DIAG, pages: 'Every area, with Excel, plus changes over time', repeat: 'Each quarter, with progress on actions' },
  'quarterly-manufacturing': { ...DIAG, manufacturing: true, pages: 'Every area, with Excel, plus materials, production and changes over time', repeat: 'Each quarter, with progress on actions' },
  // SCIE Monitor: the automated stock service, refreshed monthly; no consultant services of any kind (agreed terms)
  'monitor-monthly': MON, 'monitor-annual': MON, 'monitor': MON,
  'consultant-review': { consultant: true }, 'findings-review': { call: true } };
export const MONITOR_PLANS = ['monitor-monthly', 'monitor-annual'];
export const isMonitorPlan = k => MONITOR_PLANS.includes(k);
// SCIE Monitor can be bought once online payments are on and both plans have a linked Stripe price
export const monitorReady = env => paymentsOn(env) && MONITOR_PLANS.every(k => !!priceId(env, k));
// a product that has been replaced and is no longer offered for NEW purchases (its replacement is ready)
export const retired = (env, key) => (CATALOG[key] || {}).replacedBy === 'monitor' && monitorReady(env);
// the plan a Stripe price belongs to (prices are linked by the owner, never assumed)
export const productForPrice = (env, price) => price ? Object.keys(CATALOG).find(k => priceId(env, k) === price) || null : null;
// the analysis a package runs: a Monitor refresh is analysed exactly as a Stock Diagnostic
export const analysisOf = pkg => (CATALOG[pkg] || {}).analysis || pkg;
export const PACKAGES = Object.fromEntries(Object.entries(CATALOG).filter(([, p]) => p.kind === 'assessment').map(([k, p]) => [k, p.name]));
export const priceId = (env, key) => env['STRIPE_PRICE_' + key.toUpperCase().replace(/-/g, '_')] || null;
export const paymentsOn = env => !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET);
export function catalogFor(env) { // what the portal shows: no prices (the provider shows the price at checkout)
  // SCIE Monitor exists only as an online subscription: hidden until it can be bought. A retired product is hidden from new
  // customers. The Monitor refresh itself is not sold (it comes with the subscription).
  return Object.entries(CATALOG).filter(([key, p]) => !(p.kind === 'plan' && !monitorReady(env)) && !retired(env, key) && key !== 'monitor')
    .map(([key, p]) => ({ key, name: p.name, offer: p.offer, kind: p.kind, review: p.review, what: p.what, free: !!p.free,
      subscription: p.mode === 'subscription', interval: p.interval || (p.mode === 'subscription' ? 'quarter' : null), quote: !!p.quote, includes: INCLUDES[key] || null,
      buy: p.free ? 'free' : paymentsOn(env) && priceId(env, key) ? 'online' : 'ask' }));
}
