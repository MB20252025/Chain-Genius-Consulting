// Paid assessments while online payments are off (20 Dec 2026, customer-journey audit): until now a paid Diagnostic could be
// sent, analysed and released with no price confirmed and no payment recorded. The rule, using what already exists:
//   - sending: the customer sees the price (the owner's price, or "price on request") and confirms they will pay by invoice;
//   - the analysis runs at once (it costs nothing), but the report is NOT released, automatically or by hand, until the owner
//     records the payment (a manual order and a used entitlement, as "paid another way" already does);
//   - with online payments on, nothing changes: the purchase is taken at sending (lib/entitlements.js canSend).
// Not affected: the Free Health Check, the built-in examples, the owner's showcase business, and assessments already linked to
// a purchase. No new table or column.
import { now, id } from './util.js';
import { CATALOG, paymentsOn } from './catalog.js';

export async function paymentHold(env, c) {
  const p = CATALOG[c.package] || {};
  if (p.free || c.example || c.entitlement_id || paymentsOn(env) || p.kind !== 'assessment' || c.package === 'monitor') return null; // Monitor: subscription only, never by invoice
  if (await env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(c.org_id).first()) return null;
  const pr = await env.DB.prepare('SELECT amount_pence FROM prices WHERE product=?').bind(c.package).first();
  return { product: c.package, name: p.name || c.package, pricePence: pr && pr.amount_pence != null ? pr.amount_pence : null, quote: !!p.quote };
}
export const priceText = h => h.pricePence != null ? '£' + (h.pricePence / 100).toLocaleString('en-GB', { minimumFractionDigits: h.pricePence % 100 ? 2 : 0 }) : 'the price agreed with us';

// The owner records the invoice as paid: a manual order and an entitlement used by this assessment.
export async function recordPayment(env, c, hold) {
  const t = now(), oid = id('ord_'), eid = id('e_'), amt = hold && hold.pricePence != null ? hold.pricePence : null; // the agreed price, so the business figures include it
  await env.DB.batch([
    env.DB.prepare("INSERT INTO orders (id,org_id,product,mode,status,amount_pence,currency,provider,created_at,paid_at,updated_at) VALUES (?,?,?,'manual','paid',?,'gbp','manual',?,?,?)").bind(oid, c.org_id, c.package, amt, t, t, t),
    env.DB.prepare("INSERT INTO entitlements (id,org_id,order_id,product,uses_total,uses_left,valid_from,valid_until,status,created_at) VALUES (?,?,?,?,1,0,?,NULL,'used',?)").bind(eid, c.org_id, oid, c.package, t, t),
    env.DB.prepare('UPDATE cases SET entitlement_id=?, updated_at=? WHERE id=?').bind(eid, t, c.id)]);
  return { order: oid, entitlement: eid };
}
