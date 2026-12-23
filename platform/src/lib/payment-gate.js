// STRIPE ONLY (owner decision 22 Dec 2026): paid assessments are paid online through Stripe BEFORE they are sent
// (lib/entitlements.js canSend); there is no invoice or bank-transfer route any more. What remains here is the hold for an
// assessment that was SENT, unpaid, under the earlier invoice terms (20-22 Dec 2026, e.g. the live verification case): its
// report is never released, automatically or by hand, until the owner records the payment - whether or not online payments
// are on (before 22 Dec this hold lifted silently once payments were switched on).
// Not affected: the Free Health Check, the built-in examples, the owner's showcase business, and assessments already linked to
// a purchase. No new table or column.
import { now, id } from './util.js';
import { CATALOG } from './catalog.js';

export async function paymentHold(env, c) {
  const p = CATALOG[c.package] || {};
  if (p.free || c.example || c.entitlement_id || !c.submitted_at || p.kind !== 'assessment' || c.package === 'monitor') return null; // only an assessment already sent unpaid; Monitor: subscription only
  if (await env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(c.org_id).first()) return null;
  const pr = await env.DB.prepare('SELECT amount_pence FROM prices WHERE product=?').bind(c.package).first();
  return { product: c.package, name: p.name || c.package, pricePence: pr && pr.amount_pence != null ? pr.amount_pence : null, quote: !!p.quote };
}
export const priceText = h => h.pricePence != null ? '£' + (h.pricePence / 100).toLocaleString('en-GB', { minimumFractionDigits: h.pricePence % 100 ? 2 : 0 }) : 'the price agreed with us';

// The owner records the payment of an assessment sent under the earlier invoice terms: a manual order and a used entitlement.
export async function recordPayment(env, c, hold) {
  const t = now(), oid = id('ord_'), eid = id('e_'), amt = hold && hold.pricePence != null ? hold.pricePence : null; // the agreed price, so the business figures include it
  await env.DB.batch([
    env.DB.prepare("INSERT INTO orders (id,org_id,product,mode,status,amount_pence,currency,provider,created_at,paid_at,updated_at) VALUES (?,?,?,'manual','paid',?,'gbp','manual',?,?,?)").bind(oid, c.org_id, c.package, amt, t, t, t),
    env.DB.prepare("INSERT INTO entitlements (id,org_id,order_id,product,uses_total,uses_left,valid_from,valid_until,status,created_at) VALUES (?,?,?,?,1,0,?,NULL,'used',?)").bind(eid, c.org_id, oid, c.package, t, t),
    env.DB.prepare('UPDATE cases SET entitlement_id=?, updated_at=? WHERE id=?').bind(eid, t, c.id)]);
  return { order: oid, entitlement: eid };
}
