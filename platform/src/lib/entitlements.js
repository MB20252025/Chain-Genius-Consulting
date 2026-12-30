// What a customer has paid for and can still use. An assessment of a paid package uses one entitlement when the customer
// sends it; subscriptions add one per paid period. Free Health Check: one per business, no purchase needed.
// A paid assessment needs a purchase before it is sent (Stripe only, 22 Dec 2026). Formerly used only when online payments were on;
// the consultant can grant an entitlement by hand (an invoice paid offline).
import { now, id } from './util.js';
import { CATALOG } from './catalog.js';
import { reconcileOrg, consumeMonitor } from './monitor.js';
export async function grant(env, { org, order = null, product, uses, until = null }) {
  const eid = id('e_'), t = now();
  await env.DB.prepare("INSERT INTO entitlements (id,org_id,order_id,product,uses_total,uses_left,valid_from,valid_until,status,created_at) VALUES (?,?,?,?,?,?,?,?,'active',?)")
    .bind(eid, org, order, product, uses, uses, t, until, t).run();
  return eid;
}
export async function available(env, org, product) {
  return (await env.DB.prepare("SELECT * FROM entitlements WHERE org_id=? AND product=? AND status='active' AND uses_left>0 AND (valid_until IS NULL OR valid_until>?) ORDER BY valid_until IS NULL, valid_until, created_at").bind(org, product, now()).all()).results;
}
// One use, taken atomically (two sends at once cannot both use the last one). Returns the entitlement id, or null.
export async function consume(env, org, product) {
  const row = await env.DB.prepare("UPDATE entitlements SET uses_left=uses_left-1, status=CASE WHEN uses_left-1<=0 THEN 'used' ELSE status END WHERE id=(SELECT id FROM entitlements WHERE org_id=? AND product=? AND status='active' AND uses_left>0 AND (valid_until IS NULL OR valid_until>?) ORDER BY valid_until IS NULL, valid_until, created_at LIMIT 1) AND uses_left>0 RETURNING id")
    .bind(org, product, now()).first();
  return row ? row.id : null;
}
export async function refundUse(env, eid) { if (eid) await env.DB.prepare("UPDATE entitlements SET uses_left=uses_left+1, status='active' WHERE id=? AND uses_left<uses_total").bind(eid).run(); }
// May this business send an assessment of this package? { ok, entitlement, reason }
export async function canSend(env, c, paymentsOn) {
  const p = CATALOG[c.package] || {};
  if (c.example) return { ok: true };
  // the owner's showcase business: full-price entitlements without payments, never counted as revenue or a customer
  if (await env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(c.org_id).first()) return { ok: true, showcase: true };
  if (p.free) { // the Test Centre business only: the owner's reset starts its free allowance again (earlier test cases are kept)
    const reset = (await env.DB.prepare("SELECT s.value FROM settings s JOIN orgs o ON o.id=? AND o.test=1 WHERE s.name='test_free_reset'").bind(c.org_id).first() || {}).value || '0';
    const used = await env.DB.prepare("SELECT count(*) n FROM cases WHERE org_id=? AND package=? AND submitted_at IS NOT NULL AND submitted_at>? AND id<>?").bind(c.org_id, c.package, reset, c.id).first();
    return used.n < (p.limit || 1) ? { ok: true } : { ok: false, reason: `The ${p.name} is one per business. Choose a full package for another assessment.` }; }
  // a SCIE Monitor refresh needs the subscription's refresh for this monthly period, whether or not other payments are online
  if (c.package === 'monitor') { if (c.entitlement_id) return { ok: true, entitlement: c.entitlement_id };
    await reconcileOrg(env, c.org_id); const m = await consumeMonitor(env, c.org_id);
    return m ? { ok: true, entitlement: m, consumed: true } : { ok: false, reason: 'There is no SCIE Monitor refresh available to use: this month\'s refresh has been used, or your subscription is not active. Your next refresh is shown under Billing.', buy: null }; }
  if (c.entitlement_id) return { ok: true, entitlement: c.entitlement_id };
  // Stripe only (owner decision 22 Dec 2026): a paid assessment is sent only with a purchase already made (online, or one the
  // owner granted free of charge); never on a promise to pay later.
  const e = await consume(env, c.org_id, c.package);
  if (e) return { ok: true, entitlement: e, consumed: true };
  return paymentsOn ? { ok: false, reason: `Buy the ${p.name || c.package} before sending this assessment. You pay online, then send.`, buy: c.package }
    : { ok: false, reason: `The ${p.name || c.package} is paid for online before it is sent, and online payment is not open yet. The Free Health Check is available now.`, buy: null };
}

// SCIE Monitor follows a SCIE Diagnostic (30 Dec 2026, owner decision): the Diagnostic is the full first analysis, Monitor keeps
// watching. A Diagnostic bought (paid) or granted by the owner counts, used or not; one cancelled or refunded does not.
export const DIAGNOSTICS = ['diagnostic-stock', 'diagnostic-manufacturing'];
export async function hadDiagnostic(env, orgId) {
  if (!orgId) return false;
  return !!(await env.DB.prepare(`SELECT 1 FROM entitlements WHERE org_id=? AND product IN ('diagnostic-stock','diagnostic-manufacturing') AND status IN ('active','used')
    UNION SELECT 1 FROM orders WHERE org_id=? AND product IN ('diagnostic-stock','diagnostic-manufacturing') AND status='paid' LIMIT 1`).bind(orgId, orgId).first());
}
export const DIAGNOSTIC_FIRST = 'SCIE Monitor follows a SCIE Diagnostic: the Diagnostic is the full first analysis of your stock, and SCIE Monitor keeps it up to date each month. Start with the Stock or Manufacturing Diagnostic, then subscribe.';
