// Packages, payments and subscriptions (owner brief 13 Dec 2026, sections 6 and 7). See lib/stripe.js and lib/entitlements.js.
import { json, readJson } from '../lib/http.js';
import { now, id, bad, forbidden, notFound, HttpError, oneOf } from '../lib/util.js';
import { requireCustomer, requireAdmin } from '../lib/auth.js';
import { orgIdsOf, caseFor } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { sendMail } from '../lib/mail.js';
import { CATALOG, catalogFor, priceId, paymentsOn, FEATURES } from '../lib/catalog.js';
import { stripe, verifyWebhook } from '../lib/stripe.js';
import { grant } from '../lib/entitlements.js';
import { TERMS_VERSION } from './auth.js';

const appUrl = ctx => (ctx.env.APP_URL || new URL(ctx.req.url).origin).replace(/\/$/, '');
const iso = sec => sec ? new Date(sec * 1000).toISOString() : null;
const money = (p, cur) => p == null ? 'the amount shown on your receipt' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: (cur || 'gbp').toUpperCase() }).format(p / 100);
async function membersEmail(env, orgId, subject, body) {
  const ms = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(orgId).all()).results;
  for (const m of ms) await sendMail(env, m.email, subject, `Hello ${m.name},\n\n${body}\n\nChain Genius Consulting`);
}
async function paidOrder(env, o, extra) { // an order is paid: what it buys becomes available
  if (o.status === 'paid') return; const p = CATALOG[o.product] || {}, t = now();
  await env.DB.prepare("UPDATE orders SET status='paid', paid_at=?, updated_at=?, amount_pence=COALESCE(?,amount_pence), currency=COALESCE(?,currency), provider_payment=COALESCE(?,provider_payment), provider_customer=COALESCE(?,provider_customer), provider_subscription=COALESCE(?,provider_subscription), provider_invoice=COALESCE(?,provider_invoice) WHERE id=?")
    .bind(t, t, extra.amount ?? null, extra.currency ?? null, extra.payment ?? null, extra.customer ?? null, extra.subscription ?? null, extra.invoice ?? null, o.id).run();
  if (extra.customer) await env.DB.prepare('UPDATE orgs SET provider_customer=COALESCE(provider_customer,?) WHERE id=?').bind(extra.customer, o.org_id).run();
  if (p.mode !== 'subscription') await grant(env, { org: o.org_id, order: o.id, product: o.product, uses: p.uses || 1 }); // subscriptions: granted per paid invoice
  if (o.product === 'consultant-review' && extra.caseId) await env.DB.prepare("UPDATE cases SET review_mode='consultant', updated_at=? WHERE id=? AND org_id=?").bind(t, extra.caseId, o.org_id).run();
  if (p.kind === 'service') { const user = o.user_id || (await env.DB.prepare('SELECT user_id FROM memberships WHERE org_id=? LIMIT 1').bind(o.org_id).first() || {}).user_id;
    if (user) await env.DB.prepare("INSERT INTO requests (id,org_id,case_id,user_id,type,message,created_at) VALUES (?,?,?,?,'follow-up',?,?)").bind(id('r_'), o.org_id, extra.caseId || null, user, `Purchased: ${p.name}. Please contact us to arrange it.`, t).run();
    if (env.ADMIN_EMAIL) await sendMail(env, env.ADMIN_EMAIL, `Purchased: ${p.name}`, `Order ${o.id} for business ${o.org_id} is paid. Arrange the ${p.name} with the customer.`); }
  await audit(env, null, 'order.paid', { org: o.org_id, case: extra.caseId || null, detail: `${o.product} (${o.id})` });
  await membersEmail(env, o.org_id, `Payment received: ${p.name}`, `Thank you. Your payment for ${p.name} has been received. Your receipt and invoice come from our payment provider, Stripe, and are also under Billing in the portal.\n\n${p.kind === 'assessment' ? 'You can now upload your data and send the assessment.' : p.kind === 'addon' ? 'Your consultant will review your report and add commentary before it is released.' : 'We will contact you to arrange it.'}`);
}

export function billingRoutes(r) {
  r.on('GET', '/api/catalog', async ctx => { // with the owner's prices (admin › Prices); products the owner has stopped offering are left out
    const set = Object.fromEntries((await ctx.env.DB.prepare('SELECT product, amount_pence, available, note FROM prices').all()).results.map(x => [x.product, x]));
    return json({ payments: paymentsOn(ctx.env) ? 'online' : 'agreed in writing', features: FEATURES, products: catalogFor(ctx.env).filter(p => !set[p.key] || set[p.key].available)
      .map(p => ({ ...p, price: p.free ? 0 : set[p.key] && set[p.key].amount_pence != null ? set[p.key].amount_pence / 100 : null, priceNote: (set[p.key] || {}).note || '' })) }); });
  r.on('GET', '/api/billing', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ orders: [], entitlements: [], subscriptions: [] });
    const q = sql => ctx.env.DB.prepare(sql.replace('?ORGS', orgs.map(() => '?').join(','))).bind(...orgs).all();
    const org = await ctx.env.DB.prepare('SELECT provider_customer FROM orgs WHERE id=?').bind(orgs[0]).first();
    const sc = await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(orgs[0]).first();
    return json({ payments: paymentsOn(ctx.env), showcase: !!sc, manage: !!(org && org.provider_customer && paymentsOn(ctx.env)),
      orders: (await q('SELECT id,product,mode,status,amount_pence,refunded_pence,currency,created_at,paid_at,invoice_url,receipt_url FROM orders WHERE org_id IN (?ORGS) ORDER BY created_at DESC LIMIT 100')).results.map(o => ({ ...o, name: (CATALOG[o.product] || {}).name || o.product })),
      entitlements: (await q("SELECT id,product,uses_total,uses_left,valid_until,status,created_at FROM entitlements WHERE org_id IN (?ORGS) ORDER BY created_at DESC LIMIT 100")).results.map(e => ({ ...e, name: (CATALOG[e.product] || {}).name || e.product })),
      subscriptions: (await q('SELECT id,product,status,current_period_end,cancel_at_period_end FROM subscriptions WHERE org_id IN (?ORGS)')).results.map(s => ({ ...s, name: (CATALOG[s.product] || {}).name || s.product })) });
  });
  r.on('POST', '/api/billing/checkout', async ctx => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), key = oneOf(b.product, Object.keys(CATALOG), 'Product'), p = CATALOG[key];
    if (!paymentsOn(ctx.env)) throw bad('Online payment is not available yet. Prices are confirmed in writing: send us a message.', 'payments_off');
    if (!priceId(ctx.env, key) || p.free || p.quote) throw bad(`${p.name} is arranged with us directly: send a message and we will reply.`, 'not_online');
    if (!u.email_verified_at || u.terms_version !== TERMS_VERSION) throw forbidden('Confirm your email address and accept the engagement terms before buying.');
    const orgs = await orgIdsOf(ctx.env, u), orgId = orgs[0]; if (!orgId) throw notFound('Business not found.');
    if (await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(orgId).first()) throw bad('This is the showcase account: every service is already included, so nothing is bought or charged.', 'showcase');
    const pr = await ctx.env.DB.prepare('SELECT available FROM prices WHERE product=?').bind(key).first(); if (pr && !pr.available) throw bad(`${p.name} is not offered at the moment.`, 'unavailable');
    let caseId = null; if (b.caseId) { const c = await caseFor(ctx.env, u, String(b.caseId)); caseId = c.id; }
    if (p.kind === 'addon' && !caseId) throw bad('Choose the assessment this is for.');
    // Quarterly Reviews renew (owner brief 19 Dec 2026): optional, and only with the customer's explicit agreement to the renewal terms
    if (p.mode === 'subscription' && b.agreeRenewal !== true) throw bad(`${p.name} renews each quarter until you cancel. Please confirm you agree to the renewal before continuing.`, 'renewal_agreement_required');
    // a second click, or a second tab, within 30 minutes returns the same payment page: never two payments for one purchase
    const open = await ctx.env.DB.prepare("SELECT id, checkout_url FROM orders WHERE org_id=? AND product=? AND status='pending' AND checkout_url IS NOT NULL AND created_at>? AND COALESCE(case_id,'')=? ORDER BY created_at DESC LIMIT 1")
      .bind(orgId, key, new Date(Date.now() - 30 * 60000).toISOString(), caseId || '').first();
    if (open) return json({ order: open.id, url: open.checkout_url, reused: true });
    if (caseId && p.kind === 'addon' && await ctx.env.DB.prepare("SELECT 1 FROM orders WHERE case_id=? AND product=? AND status='paid'").bind(caseId, key).first()) throw bad('This has already been bought for this assessment.');
    const org = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(orgId).first(), oid = id('ord_'), t = now(), url = appUrl(ctx);
    await ctx.env.DB.prepare("INSERT INTO orders (id,org_id,user_id,product,mode,status,provider,created_at,updated_at,case_id) VALUES (?,?,?,?,?,'pending','stripe',?,?,?)").bind(oid, orgId, u.id, key, p.mode, t, t, caseId).run();
    const meta = { order: oid, org: orgId, product: key, case: caseId || undefined };
    const s = await stripe(ctx.env, 'POST', '/v1/checkout/sessions', {
      mode: p.mode, client_reference_id: oid, line_items: { 0: { price: priceId(ctx.env, key), quantity: 1 } },
      success_url: `${url}/dashboard.html#/billing?paid=${oid}`, cancel_url: `${url}/dashboard.html#/billing?cancelled=${oid}`,
      customer: org.provider_customer || undefined, customer_email: org.provider_customer ? undefined : u.email,
      metadata: meta, ...(p.mode === 'subscription' ? { subscription_data: { metadata: meta } } : { invoice_creation: { enabled: 'true' }, payment_intent_data: { metadata: meta } }),
      ...(ctx.env.STRIPE_TAX === 'on' ? { automatic_tax: { enabled: 'true' } } : {}) }, oid);
    await ctx.env.DB.prepare('UPDATE orders SET provider_session=?, checkout_url=? WHERE id=?').bind(s.id, s.url, oid).run();
    await audit(ctx.env, ctx, 'order.started', { org: orgId, case: caseId, detail: key });
    return json({ order: oid, url: s.url });
  });
  // a payment's receipt and invoice, from the provider (fetched when first asked for, then kept): links to Stripe's own pages
  r.on('GET', '/api/billing/orders/:id/documents', async (ctx, prm) => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u), o = await ctx.env.DB.prepare('SELECT * FROM orders WHERE id=?').bind(prm.id).first();
    if (!o || !orgs.includes(o.org_id)) throw notFound('Payment not found.');
    let invoice = o.invoice_url, receipt = o.receipt_url;
    if (paymentsOn(ctx.env) && o.provider === 'stripe' && o.status !== 'pending') {
      if (!invoice && o.provider_invoice) { const i = await stripe(ctx.env, 'GET', '/v1/invoices/' + encodeURIComponent(o.provider_invoice)); invoice = i.hosted_invoice_url || null; }
      if (!receipt && o.provider_payment) { const pi = await stripe(ctx.env, 'GET', '/v1/payment_intents/' + encodeURIComponent(o.provider_payment) + '?expand[]=latest_charge'); receipt = (pi.latest_charge && pi.latest_charge.receipt_url) || null; }
      if (invoice !== o.invoice_url || receipt !== o.receipt_url) await ctx.env.DB.prepare('UPDATE orders SET invoice_url=?, receipt_url=? WHERE id=?').bind(invoice, receipt, o.id).run();
    }
    return json({ invoice, receipt, note: invoice || receipt ? null : o.provider === 'manual' ? 'Paid by invoice: your invoice was sent to you directly.' : 'No receipt is available for this payment yet.' });
  });
  r.on('POST', '/api/billing/portal', async ctx => { // cards, invoices, receipts and cancellations, in Stripe's own pages
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u), org = orgs[0] && await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(orgs[0]).first();
    if (!paymentsOn(ctx.env) || !org || !org.provider_customer) throw bad('There is nothing to manage yet.');
    const s = await stripe(ctx.env, 'POST', '/v1/billing_portal/sessions', { customer: org.provider_customer, return_url: appUrl(ctx) + '/dashboard.html#/billing' });
    return json({ url: s.url });
  });
  // Stripe webhooks: signed; each event handled once; the only way an order becomes paid
  r.on('POST', '/api/payments/webhook', async ctx => {
    if (!paymentsOn(ctx.env)) throw new HttpError(404, 'Not found.', 'not_found');
    const body = await ctx.req.text(); if (body.length > 256 * 1024) throw bad('Too large.');
    if (!await verifyWebhook(ctx.env, body, ctx.req.headers.get('Stripe-Signature'))) throw new HttpError(400, 'Signature check failed.', 'signature');
    const ev = JSON.parse(body), D = ctx.env.DB;
    if (await D.prepare('SELECT 1 FROM payment_events WHERE id=?').bind(ev.id).first()) return json({ received: true, duplicate: true });
    await D.prepare('INSERT INTO payment_events (id,type,received_at) VALUES (?,?,?)').bind(ev.id, ev.type, now()).run();
    const o = ev.data && ev.data.object || {}, meta = o.metadata || {}; let handled = 'ignored';
    if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
      const ord = await D.prepare('SELECT * FROM orders WHERE id=? OR provider_session=?').bind(o.client_reference_id || '', o.id || '').first();
      if (ord && ['paid', 'no_payment_required'].includes(o.payment_status)) { await paidOrder(ctx.env, ord, { amount: o.amount_total, currency: o.currency, payment: o.payment_intent, customer: o.customer, subscription: o.subscription, invoice: o.invoice, caseId: meta.case }); handled = 'paid'; }
      else if (ord) handled = 'awaiting payment';
    } else if (ev.type === 'checkout.session.expired' || ev.type === 'checkout.session.async_payment_failed') {
      await D.prepare("UPDATE orders SET status=?, updated_at=? WHERE provider_session=? AND status='pending'").bind(ev.type.endsWith('expired') ? 'cancelled' : 'failed', now(), o.id).run(); handled = 'closed';
    } else if (ev.type === 'charge.succeeded' && o.payment_intent) { // the provider's receipt for a payment
      await D.prepare('UPDATE orders SET receipt_url=COALESCE(?,receipt_url), updated_at=? WHERE provider_payment=?').bind(o.receipt_url || null, now(), o.payment_intent).run(); handled = 'receipt recorded';
    } else if (ev.type === 'invoice.paid' && !o.subscription) { // the invoice for a one-off purchase
      await D.prepare('UPDATE orders SET invoice_url=COALESCE(?,invoice_url), updated_at=? WHERE provider_invoice=?').bind(o.hosted_invoice_url || null, now(), o.id).run(); handled = 'invoice recorded';
    } else if (ev.type === 'invoice.paid' && o.subscription) { // each paid period of a subscription adds one use, and is a payment record
      const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first(), sm = (o.subscription_details && o.subscription_details.metadata) || (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || {};
      const org = sm.org || (sub && sub.org_id), product = sm.product || (sub && sub.product), line = ((o.lines && o.lines.data) || [])[0] || {}, end = line.period && line.period.end;
      if (org && product) { await grant(ctx.env, { org, product, uses: (CATALOG[product] || {}).uses || 1, until: iso(end) });
        await D.prepare("INSERT INTO subscriptions (id,org_id,product,status,current_period_end,provider_customer,updated_at) VALUES (?,?,?,'active',?,?,?) ON CONFLICT(id) DO UPDATE SET status='active', current_period_end=excluded.current_period_end, updated_at=excluded.updated_at").bind(o.subscription, org, product, iso(end), o.customer || null, now()).run();
        await audit(ctx.env, null, 'subscription.period_paid', { org, detail: `${product} until ${iso(end)}` }); handled = 'period granted';
        // the payment record: the first period's order (from checkout) gets its invoice; each renewal is a new paid order
        const known = await D.prepare('SELECT id FROM orders WHERE provider_invoice=? OR (provider_subscription=? AND provider_invoice IS NULL) ORDER BY created_at LIMIT 1').bind(o.id, o.subscription).first();
        if (known && o.billing_reason !== 'subscription_cycle') await D.prepare('UPDATE orders SET provider_invoice=?, invoice_url=COALESCE(?,invoice_url), updated_at=? WHERE id=?').bind(o.id, o.hosted_invoice_url || null, now(), known.id).run();
        else if (o.billing_reason === 'subscription_cycle' && !await D.prepare('SELECT 1 FROM orders WHERE provider_invoice=?').bind(o.id).first()) { const t = now();
          await D.prepare("INSERT INTO orders (id,org_id,product,mode,status,provider,amount_pence,currency,provider_customer,provider_subscription,provider_invoice,provider_payment,invoice_url,created_at,paid_at,updated_at) VALUES (?,?,?,'subscription','paid','stripe',?,?,?,?,?,?,?,?,?,?)")
            .bind(id('ord_'), org, product, o.amount_paid ?? null, o.currency || null, o.customer || null, o.subscription, o.id, o.payment_intent || null, o.hosted_invoice_url || null, t, t, t).run();
          await membersEmail(ctx.env, org, `Payment received: ${(CATALOG[product] || {}).name || product}`, `Thank you. Your subscription payment of ${money(o.amount_paid, o.currency)} for ${(CATALOG[product] || {}).name || product} has been received, and your next review is available. Start it from Your assessments when you are ready. The invoice is under Billing in the portal.`); } }
    } else if (ev.type === 'invoice.payment_failed' && o.subscription) { // a Quarterly Review renewal that could not be charged (20 Dec 2026)
      const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first(), sm = (o.subscription_details && o.subscription_details.metadata) || (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || {};
      const org = sm.org || (sub && sub.org_id), product = sm.product || (sub && sub.product), name = (CATALOG[product] || {}).name || product;
      if (org && product) { const t = now(), had = await D.prepare('SELECT id, status FROM orders WHERE provider_invoice=?').bind(o.id).first();
        if (!had) await D.prepare("INSERT INTO orders (id,org_id,product,mode,status,provider,amount_pence,currency,provider_customer,provider_subscription,provider_invoice,invoice_url,created_at,updated_at) VALUES (?,?,?,'subscription','failed','stripe',?,?,?,?,?,?,?,?)")
          .bind(id('ord_'), org, product, o.amount_due ?? null, o.currency || null, o.customer || null, o.subscription, o.id, o.hosted_invoice_url || null, t, t).run();
        else if (had.status !== 'paid') await D.prepare("UPDATE orders SET status='failed', updated_at=? WHERE id=?").bind(t, had.id).run();
        await audit(ctx.env, null, 'subscription.payment_failed', { org, detail: `${product}: attempt ${o.attempt_count || 1}` });
        if ((o.attempt_count || 1) === 1) await membersEmail(ctx.env, org, `Payment not taken: ${name}`, `We could not take the payment of ${money(o.amount_due, o.currency)} for your ${name} renewal. Your payment provider will try again over the next few days. To avoid your next review being delayed, please check your payment details: open Billing in your account and choose "Manage subscription, cards and invoices".\n\nIf you would rather stop the renewal, you can cancel it there as well.`);
        handled = 'renewal payment failed'; }
    } else if (ev.type === 'invoice.upcoming' && o.subscription) { // a reminder before each renewal is charged: optional renewals, clearly agreed (20 Dec 2026)
      const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first(), sm = (o.subscription_details && o.subscription_details.metadata) || (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || {};
      const org = sm.org || (sub && sub.org_id), product = sm.product || (sub && sub.product), name = (CATALOG[product] || {}).name || product, when = iso(o.next_payment_attempt || o.period_end);
      if (org && product && !(sub && sub.cancel_at_period_end)) { await membersEmail(ctx.env, org, `Renewal reminder: ${name}`, `Your ${name} renews${when ? ' on ' + when.slice(0, 10) : ' soon'} for ${money(o.amount_due, o.currency)}. Nothing is needed if you want to continue: your next review will be ready to start.\n\nTo stop the renewal, open Billing in your account and choose "Manage subscription, cards and invoices" before that date. The review you have already paid for stays available.`);
        await audit(ctx.env, null, 'subscription.renewal_reminder', { org, detail: `${product} ${when || ''}` }); handled = 'renewal reminder sent'; }
      else handled = 'no reminder (cancelling or unknown)';
    } else if (ev.type === 'customer.subscription.updated' || ev.type === 'customer.subscription.deleted') {
      if (ev.type.endsWith('deleted')) { const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.id).first();
        if (sub && sub.status !== 'cancelled') await membersEmail(ctx.env, sub.org_id, `Subscription ended: ${(CATALOG[sub.product] || {}).name || sub.product}`, `Your subscription to ${(CATALOG[sub.product] || {}).name || sub.product} has ended. Reviews you have already paid for stay available until they are used or expire, and your reports stay in the portal for the period set out in the terms. You can subscribe again at any time under Billing.`); }
      await D.prepare('UPDATE subscriptions SET status=?, current_period_end=COALESCE(?,current_period_end), cancel_at_period_end=?, updated_at=? WHERE id=?').bind(ev.type.endsWith('deleted') ? 'cancelled' : o.status, iso(o.current_period_end), o.cancel_at_period_end ? 1 : 0, now(), o.id).run(); handled = 'subscription ' + (ev.type.endsWith('deleted') ? 'cancelled' : o.status);
    } else if (ev.type === 'charge.refunded' && o.payment_intent) { // in full: the order is refunded and unused uses end; in part: recorded
      const ord = await D.prepare('SELECT * FROM orders WHERE provider_payment=?').bind(o.payment_intent).first();
      if (ord) { const full = o.refunded === true || (o.amount_refunded || 0) >= (o.amount || Infinity), p = CATALOG[ord.product] || {};
        await D.prepare(`UPDATE orders SET ${full ? "status='refunded', " : ''}refunded_pence=?, updated_at=? WHERE id=?`).bind(o.amount_refunded || null, now(), ord.id).run();
        if (full) await D.prepare("UPDATE entitlements SET status='cancelled' WHERE order_id=? AND uses_left=uses_total").bind(ord.id).run();
        await audit(ctx.env, null, full ? 'order.refunded' : 'order.refunded_in_part', { org: ord.org_id, detail: `${ord.product} (${ord.id}): ${o.amount_refunded} ${o.currency || ''}` });
        await membersEmail(ctx.env, ord.org_id, `Refund issued: ${p.name || ord.product}`, `A ${full ? '' : 'partial '}refund of ${money(o.amount_refunded, o.currency)} for ${p.name || ord.product} has been issued to your original payment method. Banks usually take 5 to 10 working days to show it.${full ? ' Any part of this purchase you had not used has been cancelled.' : ''}`);
        handled = full ? 'refunded' : 'refunded in part'; }
    }
    await D.prepare('UPDATE payment_events SET handled=? WHERE id=?').bind(handled, ev.id).run();
    return json({ received: true, handled });
  });
  r.on('POST', '/api/admin/orgs/:id/entitlements', async (ctx, p) => { // paid another way (an invoice settled by bank transfer)
    requireAdmin(ctx); const b = await readJson(ctx.req), key = oneOf(b.product, Object.keys(CATALOG), 'Product'), uses = Math.max(1, Math.min(52, +b.uses || 1));
    if (!await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=?').bind(p.id).first()) throw notFound();
    const oid = id('ord_'), t = now(); await ctx.env.DB.prepare("INSERT INTO orders (id,org_id,product,mode,status,provider,created_at,paid_at,updated_at) VALUES (?,?,?,'manual','paid','manual',?,?,?)").bind(oid, p.id, key, t, t, t).run();
    const e = await grant(ctx.env, { org: p.id, order: oid, product: key, uses, until: b.until || null }); await audit(ctx.env, ctx, 'entitlement.granted', { org: p.id, detail: `${key} x${uses}` });
    return json({ order: oid, entitlement: e }, 201);
  });
}
