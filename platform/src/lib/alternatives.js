// Alternative suppliers the consultant has approved for a customer (20 Dec 2026, owner's decision). No new table: each approval
// or withdrawal is an audit entry ('alt.approve' / 'alt.revoke', organisation and case recorded, detail { sku, supplier, note }),
// so every change is auditable by design, and the current state is the latest entry for each product and supplier. Approvals
// belong to the customer (organisation), so they carry from a Health Check to the Diagnostic and to Quarterly Reviews.
// They reach the analysis only when the report is next built (resale-ordering.js, opts.consultantApproved).
export const ALT_ACTIONS = ['alt.approve', 'alt.revoke'];
const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export async function alternativeEvents(env, orgId) {
  const rows = (await env.DB.prepare("SELECT a.id, a.at, a.action, a.detail, a.case_id, u.name who FROM audit a LEFT JOIN users u ON u.id=a.user_id WHERE a.org_id=? AND a.action IN ('alt.approve','alt.revoke') ORDER BY a.id").bind(orgId).all()).results;
  return rows.map(r => { let d = {}; try { d = JSON.parse(r.detail || '{}'); } catch (e) { d = {}; } return { id: r.id, at: r.at, action: r.action, caseId: r.case_id, by: r.who || null, sku: d.sku, supplier: d.supplier, note: d.note || null }; }).filter(e => e.sku && e.supplier);
}

// { sku: { supplier: { by, at, note, caseId } } }: the approvals in force (the latest entry for each pair is an approval)
export async function approvedAlternatives(env, orgId) {
  const cur = {};
  for (const e of await alternativeEvents(env, orgId)) {
    const k = e.sku + '\u0000' + e.supplier;
    if (e.action === 'alt.approve') cur[k] = e; else delete cur[k];
  }
  const out = {};
  Object.values(cur).forEach(e => { (out[e.sku] || (out[e.sku] = {}))[e.supplier] = { by: e.by, at: e.at, note: e.note, caseId: e.caseId }; });
  return out;
}

// Checks one request to approve or withdraw against the latest analysis of this assessment (the report's list of candidates).
// The customer's own data decides what can never be approved: a supplier it marks inactive or not approved, or one SCIE cannot
// find. An often-late supplier can be approved only with a written reason. Returns { ok, error, detail }.
export function checkAlternativeRequest(body, candidates) {
  const action = body && body.action, sku = clean(body && body.sku, 80), supplier = clean(body && body.supplier, 80), note = clean(body && body.note, 300);
  if (!['approve', 'revoke'].includes(action)) return { error: 'Choose approve or withdraw.' };
  if (!sku || !supplier) return { error: 'A product and a supplier are needed.' };
  if (action === 'revoke') return { ok: true, detail: { sku, supplier, note: note || null } };
  const prod = (candidates || []).find(c => c.sku === sku), alt = prod && (prod.alts || []).find(a => a.id === supplier);
  if (!prod || !alt) return { error: 'That supplier is not an alternative for that product in the latest analysis. Rebuild the report after the customer\'s data lists it.' };
  if (alt.status === 'not usable' && !/often late/.test(alt.reason || '')) return { error: `It cannot be approved: ${alt.reason}. The customer's own data has to change first.` };
  if (note.length < 5) return { error: 'Add a short reason for the approval (for example, who confirmed the supplier can deliver this product).' };
  return { ok: true, detail: { sku, supplier, note, lateOverride: alt.status === 'not usable' ? true : undefined } };
}
