// Quoted work paid through Stripe (owner decision 23 Dec 2026). The enquiry route stays ("Ask us"): the owner then writes a quote
// for the business (what, price, valid until); the customer sees it in Billing, agrees to it, and pays that exact amount on Stripe's
// own page. Payment is the only way a quote is accepted: there is no invoice, bank transfer or manual payment. The paid order then
// works like any purchase (lib: billing.js paidOrder): a service opens a follow-up request and tells the owner; Custom Support gives
// one use to send an assessment. A quote can be withdrawn by the owner until it is paid, and cannot be paid after its date.
import { json, readJson } from '../lib/http.js';
import { now, id, bad, notFound, forbidden, str } from '../lib/util.js';
import { requireCustomer, requireAdmin } from '../lib/auth.js';
import { orgIdsOf } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { sendMail } from '../lib/mail.js';
import { CATALOG, paymentsOn } from '../lib/catalog.js';
import { stripe } from '../lib/stripe.js';
import { TERMS_VERSION } from './auth.js';

// the Quarterly Stock Review is quoted consultancy too (30 Dec 2026, owner approval): one quotation pays for one quarter's review
export const QUARTERLY = ['quarterly-stock', 'quarterly-manufacturing'];
export const QUOTABLE = Object.keys(CATALOG).filter(k => CATALOG[k].quote || CATALOG[k].offer === 'premium' || QUARTERLY.includes(k));
const appUrl = ctx => (ctx.env.APP_URL || new URL(ctx.req.url).origin).replace(/\/$/, '');
const pounds = p => '£' + (p / 100).toLocaleString('en-GB', { minimumFractionDigits: p % 100 ? 2 : 0 });
const state = (q, t = Date.now()) => q.status === 'offered' && Date.parse(q.valid_until) < t ? 'expired' : q.status;
const out = q => ({ id: q.id, product: q.product, productName: (CATALOG[q.product] || {}).name || q.product, title: q.title, description: q.description || '',
  amountPence: q.amount_pence, price: pounds(q.amount_pence), currency: q.currency, status: state(q), validUntil: q.valid_until, caseId: q.case_id || null,
  createdAt: q.created_at, paidAt: q.paid_at || null });

export function quoteRoutes(r) {
  // --- the owner
  r.on('POST', '/api/admin/orgs/:id/quotes', async (ctx, p) => {
    const u = requireAdmin(ctx), b = await readJson(ctx.req), E = ctx.env;
    const org = await E.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(p.id).first(); if (!org) throw notFound('Business not found.');
    if (org.showcase) throw bad('The showcase account is not charged: no quote is needed.');
    const product = String(b.product || ''); if (!QUOTABLE.includes(product)) throw bad('Choose one of the quoted services.');
    const title = str(b.title, 'What the quote is for', { max: 150 }), description = String(b.description || '').slice(0, 2000);
    const amount = Math.round(Number(b.amount) * 100); if (!Number.isFinite(amount) || amount < 100 || amount > 5000000) throw bad('Enter a price between £1 and £50,000.');
    const days = Math.max(1, Math.min(90, Math.round(Number(b.validDays) || 30))), t = now(), until = new Date(Date.now() + days * 864e5).toISOString(), qid = id('q_');
    await E.DB.prepare('INSERT INTO quotes (id,org_id,product,title,description,amount_pence,currency,status,valid_until,case_id,created_by,created_at) VALUES (?,?,?,?,?,?,\'gbp\',\'offered\',?,?,?,?)')
      .bind(qid, org.id, product, title, description, amount, until, b.caseId ? String(b.caseId) : null, u.id, t).run();
    await audit(E, ctx, 'quote.offered', { org: org.id, detail: `${product}: ${pounds(amount)}, valid until ${until.slice(0, 10)} (${qid})` });
    const ms = (await E.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(org.id).all()).results;
    for (const m of ms) await sendMail(E, m.email, `Your quote: ${title}`, `Hello ${m.name},\n\nThank you for your enquiry. Here is our quote:\n\n${title}\nPrice: ${pounds(amount)} (no VAT: we are not VAT-registered)\nValid until: ${until.slice(0, 10)}\n${description ? '\n' + description + '\n' : ''}\nTo go ahead, open Billing in the portal, agree to the quote and pay online through our payment provider, Stripe. Nothing is charged until you do, and the work is arranged once payment is received.\n\n${appUrl(ctx)}/dashboard.html#/billing\n\nChain Genius Consulting`);
    return json({ quote: out(await E.DB.prepare('SELECT * FROM quotes WHERE id=?').bind(qid).first()) }, 201);
  });
  r.on('GET', '/api/admin/quotes', async ctx => {
    requireAdmin(ctx); const org = new URL(ctx.req.url).searchParams.get('org');
    const rows = (await (org ? ctx.env.DB.prepare('SELECT * FROM quotes WHERE org_id=? ORDER BY created_at DESC').bind(org) : ctx.env.DB.prepare('SELECT * FROM quotes ORDER BY created_at DESC LIMIT 200')).all()).results;
    return json({ quotes: rows.map(q => ({ ...out(q), orgId: q.org_id })) });
  });
  r.on('POST', '/api/admin/quotes/:id/withdraw', async (ctx, p) => {
    requireAdmin(ctx); const q = await ctx.env.DB.prepare('SELECT * FROM quotes WHERE id=?').bind(p.id).first(); if (!q) throw notFound('Quote not found.');
    if (q.status !== 'offered') throw bad(q.status === 'paid' ? 'This quote has been paid: refund it from Payments instead.' : 'This quote is no longer open.');
    const t = now(); await ctx.env.DB.prepare("UPDATE quotes SET status='withdrawn', withdrawn_at=? WHERE id=? AND status='offered'").bind(t, q.id).run();
    await audit(ctx.env, ctx, 'quote.withdrawn', { org: q.org_id, detail: q.id }); return json({ ok: true });
  });
  // --- the customer
  r.on('GET', '/api/quotes', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ quotes: [] });
    const rows = (await ctx.env.DB.prepare(`SELECT * FROM quotes WHERE org_id IN (${orgs.map(() => '?').join(',')}) AND status<>'withdrawn' ORDER BY created_at DESC`).bind(...orgs).all()).results;
    return json({ quotes: rows.map(q => out(q)), payments: paymentsOn(ctx.env) ? 'online' : 'not open' });
  });
  r.on('POST', '/api/quotes/:id/checkout', async (ctx, p) => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), E = ctx.env, orgs = await orgIdsOf(E, u);
    const q = await E.DB.prepare('SELECT * FROM quotes WHERE id=?').bind(p.id).first(); if (!q || !orgs.includes(q.org_id)) throw notFound('Quote not found.');
    const st = state(q); if (st !== 'offered') throw bad(st === 'paid' ? 'This quote has already been paid.' : st === 'expired' ? 'This quote has expired: send us a message and we will renew it.' : 'This quote is no longer open.', 'quote_' + st);
    if (!paymentsOn(E)) throw bad('Online payment is not open yet: we will tell you as soon as you can pay this quote.', 'payments_off');
    if (!u.email_verified_at || u.terms_version !== TERMS_VERSION) throw forbidden('Confirm your email address and accept the engagement terms before paying.');
    if (b.agree !== true) throw bad(`Please confirm that you agree to the quote: ${q.title}, ${pounds(q.amount_pence)}.`, 'quote_agreement_required');
    const open = await E.DB.prepare("SELECT id, checkout_url FROM orders WHERE quote_id=? AND status='pending' AND checkout_url IS NOT NULL AND created_at>? ORDER BY created_at DESC LIMIT 1").bind(q.id, new Date(Date.now() - 30 * 60000).toISOString()).first();
    if (open) return json({ order: open.id, url: open.checkout_url, reused: true });
    const org = await E.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(q.org_id).first(), oid = id('ord_'), t = now(), url = appUrl(ctx), P = CATALOG[q.product] || {};
    await E.DB.prepare("INSERT INTO orders (id,org_id,user_id,product,mode,status,amount_pence,currency,provider,created_at,updated_at,case_id,quote_id) VALUES (?,?,?,?,'payment','pending',?,?,'stripe',?,?,?,?)")
      .bind(oid, q.org_id, u.id, q.product, q.amount_pence, q.currency, t, t, q.case_id, q.id).run();
    await E.DB.prepare('UPDATE quotes SET agreed_at=COALESCE(agreed_at,?) WHERE id=?').bind(t, q.id).run();
    const meta = { order: oid, org: q.org_id, product: q.product, quote: q.id, case: q.case_id || undefined };
    const s = await stripe(E, 'POST', '/v1/checkout/sessions', {
      mode: 'payment', client_reference_id: oid,
      line_items: { 0: { quantity: 1, price_data: { currency: q.currency, unit_amount: q.amount_pence, product_data: { name: `${P.name || q.product}: ${q.title}`.slice(0, 250) } } } },
      success_url: `${url}/dashboard.html#/billing?paid=${oid}`, cancel_url: `${url}/dashboard.html#/billing?cancelled=${oid}`,
      customer: org.provider_customer || undefined, customer_email: org.provider_customer ? undefined : u.email, adaptive_pricing: { enabled: 'false' },
      payment_method_types: { 0: 'card', 1: 'link' }, metadata: meta, payment_intent_data: { metadata: meta } }, oid);
    await E.DB.prepare('UPDATE orders SET provider_session=?, checkout_url=? WHERE id=?').bind(s.id, s.url, oid).run();
    await audit(E, ctx, 'quote.agreed', { org: q.org_id, detail: `${q.id}: ${pounds(q.amount_pence)}, order ${oid}` });
    return json({ order: oid, url: s.url });
  });
}
// a paid order that came from a quote: the quote is paid (called from billing.js paidOrder)
export async function quotePaid(env, o, t) { if (o.quote_id) await env.DB.prepare("UPDATE quotes SET status='paid', paid_at=?, order_id=? WHERE id=?").bind(t, o.id, o.quote_id).run(); }
