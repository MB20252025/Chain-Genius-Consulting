// Packages, payments and subscriptions (owner brief 13 Dec 2026, sections 6 and 7). See lib/stripe.js and lib/entitlements.js.
import { json, readJson } from '../lib/http.js';
import { now, id, bad, forbidden, notFound, HttpError, oneOf } from '../lib/util.js';
import { requireCustomer, requireAdmin } from '../lib/auth.js';
import { orgIdsOf, caseFor } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { isTestOrg, TEST_PACKAGES } from './testcentre.js';
import { sendMail } from '../lib/mail.js';
import { CATALOG, catalogFor, priceId, paymentsOn, FEATURES, isMonitorPlan, productForPrice, retired, monitorReady, MONITOR_PLANS } from '../lib/catalog.js';
import { monitorOf, monitorState, reconcile, GRACE_DAYS, graceEnds } from '../lib/monitor.js';
import { forgetSettings } from '../lib/settings.js';
import { stripe, verifyWebhook } from '../lib/stripe.js';
import { grant, hadDiagnostic, DIAGNOSTIC_FIRST } from '../lib/entitlements.js';
import { TERMS_VERSION } from './auth.js';
import { quotePaid } from './quotes.js';

const appUrl = ctx => (ctx.env.APP_URL || new URL(ctx.req.url).origin).replace(/\/$/, '');
const iso = sec => sec ? new Date(sec * 1000).toISOString() : null;
const money = (p, cur) => p == null ? 'the amount shown on your receipt' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: (cur || 'gbp').toUpperCase() }).format(p / 100);
async function membersEmail(env, orgId, subject, body) {
  const ms = (await env.DB.prepare('SELECT u.email, u.name FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.disabled_at IS NULL').bind(orgId).all()).results;
  for (const m of ms) await sendMail(env, m.email, subject, `Hello ${m.name},\n\n${body}\n\nChain Genius Consulting`);
}
export async function paidOrder(env, o, extra) { // an order is paid: what it buys becomes available
  if (o.status === 'paid') return; const p = CATALOG[o.product] || {}, t = now();
  await env.DB.prepare("UPDATE orders SET status='paid', paid_at=?, updated_at=?, amount_pence=COALESCE(?,amount_pence), currency=COALESCE(?,currency), provider_payment=COALESCE(?,provider_payment), provider_customer=COALESCE(?,provider_customer), provider_subscription=COALESCE(?,provider_subscription), provider_invoice=COALESCE(?,provider_invoice) WHERE id=?")
    .bind(t, t, extra.amount ?? null, extra.currency ?? null, extra.payment ?? null, extra.customer ?? null, extra.subscription ?? null, extra.invoice ?? null, o.id).run();
  if (extra.customer) await env.DB.prepare('UPDATE orgs SET provider_customer=COALESCE(provider_customer,?) WHERE id=?').bind(extra.customer, o.org_id).run();
  await quotePaid(env, o, t);
  // subscriptions: granted per paid invoice; a quoted Quarterly Stock Review (30 Dec 2026) is paid once per quotation: one review
  if (p.mode !== 'subscription' || (o.quote_id && o.mode === 'payment')) await grant(env, { org: o.org_id, order: o.id, product: o.product, uses: p.uses || 1 });
  if (o.product === 'consultant-review' && extra.caseId) await env.DB.prepare("UPDATE cases SET review_mode='consultant', updated_at=? WHERE id=? AND org_id=?").bind(t, extra.caseId, o.org_id).run();
  if (p.kind === 'service') { const user = o.user_id || (await env.DB.prepare('SELECT user_id FROM memberships WHERE org_id=? LIMIT 1').bind(o.org_id).first() || {}).user_id;
    if (user) await env.DB.prepare("INSERT INTO requests (id,org_id,case_id,user_id,type,message,created_at) VALUES (?,?,?,?,'follow-up',?,?)").bind(id('r_'), o.org_id, extra.caseId || null, user, `Purchased: ${p.name}. Please contact us to arrange it.`, t).run();
    if (env.ADMIN_EMAIL) await sendMail(env, env.ADMIN_EMAIL, `Purchased: ${p.name}`, `Order ${o.id} for business ${o.org_id} is paid. Arrange the ${p.name} with the customer.`); }
  // 27 Dec 2026: the owner hears about every real sale (consultant services above already ask for arranging); Test Centre purchases are not sales
  if (env.ADMIN_EMAIL && p.kind !== 'service' && !o.test) { const g = await env.DB.prepare('SELECT name FROM orgs WHERE id=?').bind(o.org_id).first();
    await sendMail(env, env.ADMIN_EMAIL, `New sale: ${p.name || o.product}`, `${(g && g.name) || 'A customer'} has paid ${extra.amount != null ? money(extra.amount, extra.currency) : ''} for ${p.name || o.product} (order ${o.id}).${p.mode === 'subscription' ? ' The first monthly refresh is issued automatically.' : ' Their assessment can now be sent; the first report for a new customer is checked by you before release.'} Details: owner area, Payments.`); }
  await audit(env, null, 'order.paid', { org: o.org_id, case: extra.caseId || null, detail: `${o.product} (${o.id})` });
  await membersEmail(env, o.org_id, `Payment received: ${p.name}`, `Thank you. Your payment for ${p.name} has been received. Your receipt comes from our payment provider, Stripe, and is also under Billing in the portal.\n\n${p.kind === 'assessment' ? 'You can now upload your data and send the assessment.' : p.kind === 'addon' ? 'Your consultant will review your report and add commentary before it is released.' : p.kind === 'plan' ? monitorWelcome(o.product) : 'We will contact you to arrange it.'}`);
}

// SCIE Monitor wording, used in every message about it (owner decisions 20 Dec 2026)
const MONITOR_WHAT = 'one refreshed SCIE stock analysis per monthly entitlement period, from updated data you upload (stock only: manufacturing analysis is in the separate Manufacturing Diagnostic)';
const renewWord = p => p === 'monitor-annual' ? 'each year' : p === 'monitor-monthly' ? 'each month' : 'each quarter';
function monitorWelcome(plan) {
  return plan === 'monitor-annual'
    ? `Your SCIE Monitor subscription is active: ${MONITOR_WHAT}. Annual subscriptions provide 12 monthly refreshes over the subscription year. Each monthly refresh becomes available at the start of its monthly entitlement period, based on the subscription start date; they are not all available at once, and an unused refresh does not carry over. Your first refresh is available now: start a "SCIE Monitor refresh" from Your assessments. The subscription renews each year until you cancel; you can cancel or switch to monthly billing under Billing.`
    : `Your SCIE Monitor subscription is active: ${MONITOR_WHAT}. Your refresh for this month is available now: start a "SCIE Monitor refresh" from Your assessments. An unused refresh does not carry over to the next month. The subscription renews each month until you cancel; you can cancel or switch to annual billing under Billing.`;
}
const longDate = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }) : 'the end of the period';
// the Stripe pages where customers manage cards, invoices and cancelling: our own settings (cancelling at the END of the paid
// period; plan changes are made in our portal, so they always take effect at renewal). Created once, kept in settings.
export async function portalConfig(env) {
  const have = await env.DB.prepare("SELECT value FROM settings WHERE name='stripe_portal_config'").first(); if (have) return have.value;
  const c = await stripe(env, 'POST', '/v1/billing_portal/configurations', { business_profile: { headline: 'Chain Genius Consulting: cards, invoices and subscriptions' },
    features: { invoice_history: { enabled: 'true' }, payment_method_update: { enabled: 'true' }, subscription_cancel: { enabled: 'true', mode: 'at_period_end', proration_behavior: 'none' }, subscription_update: { enabled: 'false' } } }, 'portal-config-v1');
  await env.DB.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('stripe_portal_config',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(c.id, now()).run();
  forgetSettings(); return c.id;
}

export function billingRoutes(r) {
  r.on('GET', '/api/catalog', async ctx => { // with the owner's prices (admin › Prices); products the owner has stopped offering are left out
    const set = Object.fromEntries((await ctx.env.DB.prepare('SELECT product, amount_pence, available, note FROM prices').all()).results.map(x => [x.product, x]));
    // a signed-in SCIE Monitor subscriber also gets the Monitor refresh as something to start, and a short status for banners
    let monitor = null, showcase = false, products = catalogFor(ctx.env).filter(p => !set[p.key] || set[p.key].available);
    if (ctx.user && ctx.user.role === 'customer') { const orgs = await orgIdsOf(ctx.env, ctx.user), st = orgs[0] ? await monitorState(ctx.env, orgs[0]) : null;
      showcase = !!(orgs[0] && await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(orgs[0]).first());
      if (st && st.active) { monitor = { plan: st.plan, name: st.name, pastDue: st.pastDue, refresh: st.refresh, nextRefreshAt: st.nextRefreshAt, endsAt: st.endsAt };
        products = products.concat([{ key: 'monitor', name: CATALOG.monitor.name, offer: 'standard', kind: 'assessment', review: 'auto', what: CATALOG.monitor.what, free: false, subscription: true, quote: false, includes: null, buy: 'subscription' }]); } }
    const T = !!(ctx.testMode && ctx.user && await isTestOrg(ctx.env, (await orgIdsOf(ctx.env, ctx.user))[0]));
    if (T) return json({ payments: paymentsOn(ctx.env) ? 'online' : 'not open', showcase: false, testCentre: true, features: FEATURES, monitor, products: products
      .map(p => TEST_PACKAGES.includes(p.key) ? { ...p, price: p.free ? 0 : 1, priceNote: p.free ? '' : 'Test Centre: £1 test charge, refunded afterwards', buy: p.free ? p.buy : paymentsOn(ctx.env) ? 'online' : p.buy } : { ...p, price: null, buy: 'ask', priceNote: 'Not part of the Test Centre' }) });
    return json({ payments: paymentsOn(ctx.env) ? 'online' : 'not open', showcase, features: FEATURES, monitor, products: products
      .map(p => ({ ...p, price: p.free || p.key === 'monitor' ? (p.free ? 0 : null) : set[p.key] && set[p.key].amount_pence != null ? set[p.key].amount_pence / 100 : null, priceNote: (set[p.key] || {}).note || '' })) }); });
  r.on('GET', '/api/billing', async ctx => {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u); if (!orgs.length) return json({ orders: [], entitlements: [], subscriptions: [] });
    const q = sql => ctx.env.DB.prepare(sql.replace('?ORGS', orgs.map(() => '?').join(','))).bind(...orgs).all();
    const org = await ctx.env.DB.prepare('SELECT provider_customer FROM orgs WHERE id=?').bind(orgs[0]).first();
    const sc = await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(orgs[0]).first();
    const monitorEligible = !!(ctx.testMode && await isTestOrg(ctx.env, orgs[0])) || await hadDiagnostic(ctx.env, orgs[0]); // Monitor follows a Diagnostic (30 Dec 2026)
    return json({ payments: paymentsOn(ctx.env), showcase: !!sc, monitorEligible, manage: !!(org && org.provider_customer && paymentsOn(ctx.env) && !ctx.testMode),
      orders: (await q('SELECT id,product,mode,status,amount_pence,refunded_pence,currency,created_at,paid_at,invoice_url,receipt_url FROM orders WHERE org_id IN (?ORGS) ORDER BY created_at DESC LIMIT 100')).results.map(o => ({ ...o, name: (CATALOG[o.product] || {}).name || o.product })),
      entitlements: (await q("SELECT id,product,uses_total,uses_left,valid_from,valid_until,status,created_at FROM entitlements WHERE org_id IN (?ORGS) ORDER BY created_at DESC LIMIT 100")).results.map(e => ({ ...e, name: (CATALOG[e.product] || {}).name || e.product })),
      subscriptions: (await q('SELECT id,product,status,current_period_end,cancel_at_period_end FROM subscriptions WHERE org_id IN (?ORGS)')).results.map(s => ({ ...s, name: (CATALOG[s.product] || {}).name || s.product })),
      monitor: await monitorState(ctx.env, orgs[0]), monitorPlans: monitorReady(ctx.env) || (ctx.testMode && paymentsOn(ctx.env) && await isTestOrg(ctx.env, orgs[0])) ? MONITOR_PLANS : [], ...(ctx.testMode ? { testCentre: true } : {}) });
  });
  r.on('POST', '/api/billing/checkout', async ctx => {
    const u = requireCustomer(ctx), b = await readJson(ctx.req), key = oneOf(b.product, Object.keys(CATALOG), 'Product'), p = CATALOG[key];
    if (key === 'monitor') throw bad('A SCIE Monitor refresh comes with a SCIE Monitor subscription: choose monthly or annual billing under Billing.', 'subscription_only');
    if (!paymentsOn(ctx.env)) throw bad('Online payment is not open yet. The Free Health Check is available now.', 'payments_off');
    if (retired(ctx.env, key)) throw bad(`${p.name} has been replaced by SCIE Monitor: choose SCIE Monitor under Billing.`, 'replaced');
    // Product Test Centre (27 Dec 2026): the owner, inside the test business, pays £1 instead of the live price. Only then: a
    // customer's checkout is unchanged and can never reach the £1 price (ctx.testMode needs the owner's own two-step session).
    const T = !!(ctx.testMode && await isTestOrg(ctx.env, (await orgIdsOf(ctx.env, u))[0]));
    if (T && (p.free || p.quote || p.kind === 'addon' || !TEST_PACKAGES.includes(key))) throw bad(`${p.name} is not part of the Test Centre.`, 'not_online');
    if (!T && (!priceId(ctx.env, key) || p.free || p.quote)) throw bad(`${p.name} is arranged with us directly: send a message and we will reply.`, 'not_online');
    if (!u.email_verified_at || u.terms_version !== TERMS_VERSION) throw forbidden('Confirm your email address and accept the engagement terms before buying.');
    const orgs = await orgIdsOf(ctx.env, u), orgId = orgs[0]; if (!orgId) throw notFound('Business not found.');
    if (await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND showcase=1').bind(orgId).first()) throw bad('This is the showcase account: every service is already included, so nothing is bought or charged.', 'showcase');
    const pr = await ctx.env.DB.prepare('SELECT available FROM prices WHERE product=?').bind(key).first(); if (pr && !pr.available) throw bad(`${p.name} is not offered at the moment.`, 'unavailable');
    let caseId = null; if (b.caseId) { const c = await caseFor(ctx.env, u, String(b.caseId)); caseId = c.id; }
    if (p.kind === 'addon' && !caseId) throw bad('Choose the assessment this is for.');
    // Quarterly Reviews renew (owner brief 19 Dec 2026): optional, and only with the customer's explicit agreement to the renewal terms
    if (p.mode === 'subscription' && b.agreeRenewal !== true) throw bad(`${p.name} renews ${renewWord(key)} until you cancel. Please confirm you agree to the renewal before continuing.`, 'renewal_agreement_required');
    // one SCIE Monitor per business: a second one would charge twice for the same refreshes
    if (isMonitorPlan(key)) { const m = await monitorOf(ctx.env, orgId); if (m && ['active', 'past_due', 'trialing', 'incomplete'].includes(m.status))
      throw bad('Your business already has SCIE Monitor. To change between monthly and annual billing, use "Switch" under Billing: it takes effect at your next renewal.', 'already_subscribed'); }
    if (isMonitorPlan(key) && !T && !(await hadDiagnostic(ctx.env, orgId))) throw bad(DIAGNOSTIC_FIRST, 'diagnostic_first'); // Monitor after a Diagnostic (30 Dec 2026)
    // a second click, or a second tab, within 30 minutes returns the same payment page: never two payments for one purchase
    const open = await ctx.env.DB.prepare("SELECT id, checkout_url FROM orders WHERE org_id=? AND product=? AND status='pending' AND checkout_url IS NOT NULL AND created_at>? AND COALESCE(case_id,'')=? ORDER BY created_at DESC LIMIT 1")
      .bind(orgId, key, new Date(Date.now() - 30 * 60000).toISOString(), caseId || '').first();
    if (open) return json({ order: open.id, url: open.checkout_url, reused: true });
    // the Test Centre: one unfinished test per package (a paid test must be refunded before the next one)
    if (T && await ctx.env.DB.prepare("SELECT 1 FROM orders WHERE org_id=? AND product=? AND test=1 AND status='paid' AND COALESCE(refunded_pence,0)<COALESCE(amount_pence,1)").bind(orgId, key).first())
      throw bad('The last test of this package has not been refunded yet: refund it in the Test Centre first.', 'test_unfinished');
    if (caseId && p.kind === 'addon' && await ctx.env.DB.prepare("SELECT 1 FROM orders WHERE case_id=? AND product=? AND status='paid'").bind(caseId, key).first()) throw bad('This has already been bought for this assessment.');
    const org = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(orgId).first(), oid = id('ord_'), t = now(), url = appUrl(ctx);
    await ctx.env.DB.prepare("INSERT INTO orders (id,org_id,user_id,product,mode,status,provider,created_at,updated_at,case_id,test) VALUES (?,?,?,?,?,'pending','stripe',?,?,?,?)").bind(oid, orgId, u.id, key, p.mode, t, t, caseId, T ? 1 : 0).run();
    const meta = { order: oid, org: orgId, product: key, case: caseId || undefined, ...(T ? { test: '1' } : {}) };
    // the £1 test line: its own product name, so it can never be mistaken for a sale in Stripe either; never a linked price
    const line = T ? { price_data: { currency: 'gbp', unit_amount: 100, product_data: { name: 'Chain Genius internal test: ' + p.name }, ...(p.mode === 'subscription' ? { recurring: { interval: p.interval } } : {}) }, quantity: 1 }
      : { price: priceId(ctx.env, key), quantity: 1 };
    const s = await stripe(ctx.env, 'POST', '/v1/checkout/sessions', {
      mode: p.mode, client_reference_id: oid, line_items: { 0: line },
      success_url: `${url}/dashboard.html#/billing?paid=${oid}`, cancel_url: `${url}/dashboard.html#/billing?cancelled=${oid}`,
      customer: org.provider_customer || undefined, customer_email: org.provider_customer ? undefined : u.email, adaptive_pricing: { enabled: 'false' }, // prices are in pounds (terms): no conversion into the visitor's currency
      payment_method_types: { 0: 'card', 1: 'link' }, // owner's choice (20 Dec 2026): cards, Link, and Apple Pay / Google Pay (which Stripe shows with cards when enabled); nothing else,
      metadata: meta, ...(p.mode === 'subscription' ? { subscription_data: { metadata: meta } } : { payment_intent_data: { metadata: meta } }),
      ...(ctx.env.STRIPE_TAX === 'on' ? { automatic_tax: { enabled: 'true' } } : {}) }, oid);
    await ctx.env.DB.prepare('UPDATE orders SET provider_session=?, checkout_url=? WHERE id=?').bind(s.id, s.url, oid).run();
    await audit(ctx.env, ctx, T ? 'test.checkout_started' : 'order.started', { org: orgId, case: caseId, detail: T ? `${key} at £1 (Test Centre)` : key });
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
    return json({ invoice, receipt, note: invoice || receipt ? null : o.provider === 'manual' ? 'Recorded by Chain Genius Consulting: there is no card receipt for this.' : 'No receipt is available for this payment yet.' });
  });
  r.on('POST', '/api/billing/portal', async ctx => { // cards, invoices, receipts and cancellations, in Stripe's own pages
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u), org = orgs[0] && await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(orgs[0]).first();
    if (!paymentsOn(ctx.env) || !org || !org.provider_customer) throw bad('There is nothing to manage yet.');
    let cfg = null; try { cfg = await portalConfig(ctx.env); } catch (e) { cfg = null; } // our settings: cancelling at the end of the paid period
    const s = await stripe(ctx.env, 'POST', '/v1/billing_portal/sessions', { customer: org.provider_customer, return_url: appUrl(ctx) + '/dashboard.html#/billing', configuration: cfg || undefined });
    return json({ url: s.url });
  });
  // ---- SCIE Monitor: switching plan (at the next renewal), cancelling (at the end of the paid period), keeping it -----------
  // A switch is a Stripe subscription schedule: the current plan runs to the end of the paid period, the new plan starts at
  // that renewal, nothing is charged or refunded in between (no proration), and no refresh is added or removed: refreshes
  // follow paid periods only (lib/monitor.js). Cancelling a scheduled switch releases the schedule: nothing else changes.
  const amountOf = async (env, key) => { const r = await env.DB.prepare('SELECT amount_pence FROM prices WHERE product=?').bind(key).first(); return r && r.amount_pence != null ? money(r.amount_pence, 'gbp') : 'the price shown under Billing'; };
  const priceOf = x => typeof x === 'string' ? x : x && x.id;
  // After a switch has taken effect, Stripe keeps its schedule attached for the new plan's first period, and a subscription
  // under a schedule cannot be cancelled or re-scheduled directly. Stripe is asked, and any schedule still attached is released
  // first (a pending switch is released only where the customer's action replaces it: cancelling).
  async function releaseAttached(E, sub) { const cur = await stripe(E, 'GET', '/v1/subscriptions/' + encodeURIComponent(sub.id));
    if (cur.schedule) { await stripe(E, 'POST', `/v1/subscription_schedules/${encodeURIComponent(cur.schedule)}/release`, {}, `release-${cur.schedule}`).catch(() => null);
      await E.DB.prepare('UPDATE subscriptions SET pending_plan=NULL, pending_from=NULL, schedule_id=NULL WHERE id=?').bind(sub.id).run(); return true; } return false; }
  async function myMonitor(ctx) {
    const u = requireCustomer(ctx), orgs = await orgIdsOf(ctx.env, u), orgId = orgs[0];
    if (!paymentsOn(ctx.env)) throw bad('Online payments are not available.', 'payments_off');
    const sub = orgId && await monitorOf(ctx.env, orgId);
    if (!sub || !['active', 'past_due', 'trialing'].includes(sub.status)) throw notFound('Your business does not have an active SCIE Monitor subscription.');
    // a demonstration subscription (from a voucher, staging only) is never sent to Stripe: it runs one period and never renews or charges
    if (String(sub.id).startsWith('demo_')) throw bad(`This is a demonstration subscription from a voucher: it ends on ${longDate(sub.paid_until)} and never renews or charges. Plan changes are not part of the demonstration.`, 'demo_subscription');
    return { u, orgId, sub };
  }
  r.on('POST', '/api/billing/monitor/switch', async ctx => {
    const { orgId, sub } = await myMonitor(ctx);
    if (await isTestOrg(ctx.env, orgId)) throw bad('A Test Centre subscription is set not to renew and cannot be switched or kept: refund and end it in the Test Centre.', 'test_no_renewal');
    const b = await readJson(ctx.req), to = oneOf(b.to, MONITOR_PLANS, 'Plan'), E = ctx.env;
    if (sub.product === to) throw bad(`You are already on ${CATALOG[to].name}.`);
    if (sub.status !== 'active') throw bad('You can switch once your subscription payments are up to date.');
    if (sub.cancel_at_period_end) throw bad(`Your subscription is set to end on ${longDate(sub.paid_until)}. Choose "Keep my subscription" first, then switch.`);
    if (sub.pending_plan) throw bad(`A switch to ${(CATALOG[sub.pending_plan] || {}).name} is already scheduled for ${longDate(sub.pending_from)}.`);
    const np = priceId(E, to); if (!np) throw bad(`${CATALOG[to].name} cannot be chosen at the moment.`);
    await releaseAttached(E, sub); // a finished switch's schedule, still attached (no switch is pending: checked above)
    let sch = await stripe(E, 'POST', '/v1/subscription_schedules', { from_subscription: sub.id }, `schedule-${sub.id}-${to}-${crypto.randomUUID()}`); // a fresh key each time: a switch re-scheduled after a cancelled one must not get the released schedule back (Stripe refuses a second schedule on the same subscription, so a double tap cannot create two)
    const ph = (sch.phases || [])[0]; if (!ph || !ph.end_date) throw new HttpError(502, 'The payment provider did not return the current billing period. Nothing was changed.', 'payment_provider');
    sch = await stripe(E, 'POST', '/v1/subscription_schedules/' + encodeURIComponent(sch.id), { end_behavior: 'release', proration_behavior: 'none',
      phases: { 0: { items: { 0: { price: priceOf((ph.items || [])[0] && ph.items[0].price), quantity: 1 } }, start_date: ph.start_date, end_date: ph.end_date, proration_behavior: 'none' },
                1: { items: { 0: { price: np, quantity: 1 } }, iterations: 1, proration_behavior: 'none' } } });
    const from = iso(ph.end_date), t = now();
    await E.DB.prepare('UPDATE subscriptions SET pending_plan=?, pending_from=?, schedule_id=?, updated_at=? WHERE id=?').bind(to, from, sch.id, t, sub.id).run();
    await audit(E, ctx, 'subscription.switch_scheduled', { org: orgId, detail: `${sub.product} -> ${to} from ${from}` });
    await membersEmail(E, orgId, `Switch scheduled: ${CATALOG[to].name}`, `Your switch from ${CATALOG[sub.product].name} to ${CATALOG[to].name} is scheduled for ${longDate(from)}, your next renewal. Until then your current plan continues unchanged, and nothing is charged or refunded now.\n\nOn ${longDate(from)} you will be charged ${await amountOf(E, to)} for ${CATALOG[to].name}, which then renews ${renewWord(to)} until you cancel. ${to === 'monitor-annual' ? 'Annual subscriptions provide 12 monthly refreshes over the subscription year; each becomes available at the start of its monthly entitlement period.' : 'You then receive one refresh per monthly period.'}\n\nYou can cancel this switch under Billing at any time before ${longDate(from)}.`);
    return json({ ok: true, pending: { plan: to, name: CATALOG[to].name, from } });
  });
  r.on('POST', '/api/billing/monitor/switch/cancel', async ctx => {
    const { orgId, sub } = await myMonitor(ctx), E = ctx.env;
    if (!sub.pending_plan || !sub.schedule_id) throw bad('There is no scheduled switch to cancel.');
    await stripe(E, 'POST', `/v1/subscription_schedules/${encodeURIComponent(sub.schedule_id)}/release`, {}, `release-${sub.schedule_id}`);
    await E.DB.prepare('UPDATE subscriptions SET pending_plan=NULL, pending_from=NULL, schedule_id=NULL, updated_at=? WHERE id=?').bind(now(), sub.id).run();
    await audit(E, ctx, 'subscription.switch_cancelled', { org: orgId, detail: `${sub.product} (was switching to ${sub.pending_plan})` });
    await membersEmail(E, orgId, 'Switch cancelled: SCIE Monitor', `Your scheduled switch to ${(CATALOG[sub.pending_plan] || {}).name} has been cancelled. Your ${CATALOG[sub.product].name} subscription continues unchanged, and your refreshes are not affected.`);
    return json({ ok: true });
  });
  r.on('POST', '/api/billing/monitor/cancel', async ctx => {
    const { orgId, sub } = await myMonitor(ctx), E = ctx.env;
    if (sub.cancel_at_period_end) throw bad(`Your subscription already ends on ${longDate(sub.paid_until)}.`);
    await releaseAttached(E, sub); // a pending switch is cancelled with it (the customer is told below)
    await stripe(E, 'POST', '/v1/subscriptions/' + encodeURIComponent(sub.id), { cancel_at_period_end: 'true' });
    const ends = sub.paid_until || iso(null);
    await E.DB.prepare('UPDATE subscriptions SET cancel_at_period_end=1, updated_at=? WHERE id=?').bind(now(), sub.id).run();
    await audit(E, ctx, 'subscription.cancel_requested', { org: orgId, detail: `${sub.product}: ends ${ends}${sub.pending_plan ? '; scheduled switch cancelled' : ''}` });
    await membersEmail(E, orgId, 'Cancellation confirmed: SCIE Monitor', `Your SCIE Monitor subscription will end on ${longDate(ends)}, at the end of the period you have already paid for. Until then it continues as now${sub.product === 'monitor-annual' ? ', including the remaining monthly refreshes of your paid year as each period starts' : ''}. No further payments will be taken and no refreshes are issued after it ends. No refund is given for the unused part of a paid period, except where the law requires one.${sub.pending_plan ? '\n\nYour scheduled switch has also been cancelled.' : ''}\n\nChanged your mind? Choose "Keep my subscription" under Billing before ${longDate(ends)}.`);
    return json({ ok: true, endsAt: ends });
  });
  r.on('POST', '/api/billing/monitor/resume', async ctx => {
    const { orgId, sub } = await myMonitor(ctx);
    if (await isTestOrg(ctx.env, orgId)) throw bad('A Test Centre subscription is set not to renew and cannot be switched or kept: refund and end it in the Test Centre.', 'test_no_renewal');
    const E = ctx.env;
    if (!sub.cancel_at_period_end) throw bad('Your subscription is not set to end.');
    await releaseAttached(E, sub);
    await stripe(E, 'POST', '/v1/subscriptions/' + encodeURIComponent(sub.id), { cancel_at_period_end: 'false' });
    await E.DB.prepare('UPDATE subscriptions SET cancel_at_period_end=0, updated_at=? WHERE id=?').bind(now(), sub.id).run();
    await audit(E, ctx, 'subscription.cancel_withdrawn', { org: orgId, detail: sub.product });
    await membersEmail(E, orgId, 'Subscription continuing: SCIE Monitor', `Your SCIE Monitor subscription will continue: it renews ${renewWord(sub.product)} as before, on ${longDate(sub.paid_until)} next.`);
    return json({ ok: true });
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
      // newer Stripe API versions move an invoice's subscription and its metadata under parent.subscription_details: read both
      if (o && o.object === 'invoice' && !o.subscription && o.parent && o.parent.subscription_details) { o.subscription = o.parent.subscription_details.subscription; o.subscription_details = o.subscription_details || { metadata: o.parent.subscription_details.metadata || {} }; }
    if (ev.type === 'checkout.session.completed' || ev.type === 'checkout.session.async_payment_succeeded') {
      const ord = await D.prepare('SELECT * FROM orders WHERE id=? OR provider_session=?').bind(o.client_reference_id || '', o.id || '').first();
      if (ord && ['paid', 'no_payment_required'].includes(o.payment_status)) { await paidOrder(ctx.env, ord, { amount: o.amount_total, currency: o.currency, payment: o.payment_intent, customer: o.customer, subscription: o.subscription, invoice: o.invoice, caseId: meta.case }); handled = 'paid';
        // Test Centre: a £1 Monitor test subscription is set to end at its period end straight away, so it can never renew
        if (ord.test && o.subscription) { try { await stripe(ctx.env, 'POST', '/v1/subscriptions/' + encodeURIComponent(o.subscription), { cancel_at_period_end: 'true' }, 'test-norenew-' + o.subscription);
            await D.prepare('UPDATE subscriptions SET cancel_at_period_end=1, updated_at=? WHERE id=?').bind(now(), o.subscription).run();
            await audit(ctx.env, null, 'test.renewal_stopped', { org: ord.org_id, detail: `${ord.product} ${o.subscription}: ends at period end` }); }
          catch (e) { await audit(ctx.env, null, 'test.renewal_stop_failed', { org: ord.org_id, detail: `${o.subscription}: ${String(e.message).slice(0, 100)}` }); } } }
      else if (ord) handled = 'awaiting payment';
    } else if (ev.type === 'checkout.session.expired' || ev.type === 'checkout.session.async_payment_failed') {
      await D.prepare("UPDATE orders SET status=?, updated_at=? WHERE provider_session=? AND status='pending'").bind(ev.type.endsWith('expired') ? 'cancelled' : 'failed', now(), o.id).run(); handled = 'closed';
    } else if (ev.type === 'charge.succeeded' && o.payment_intent) { // the provider's receipt for a payment
      await D.prepare('UPDATE orders SET receipt_url=COALESCE(?,receipt_url), updated_at=? WHERE provider_payment=?').bind(o.receipt_url || null, now(), o.payment_intent).run(); handled = 'receipt recorded';
    } else if (ev.type === 'invoice.paid' && !o.subscription) { // the invoice for a one-off purchase
      await D.prepare('UPDATE orders SET invoice_url=COALESCE(?,invoice_url), updated_at=? WHERE provider_invoice=?').bind(o.hosted_invoice_url || null, now(), o.id).run(); handled = 'invoice recorded';
    } else if (ev.type === 'invoice.paid' && o.subscription) { // each paid period of a subscription adds one use, and is a payment record
      const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first(), sm = (o.subscription_details && o.subscription_details.metadata) || (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || {};
      const line = ((o.lines && o.lines.data) || [])[0] || {}, end = line.period && line.period.end, start = line.period && line.period.start;
      // SCIE Monitor: the plan is the one this invoice actually charged (after a switch, the subscription's own metadata still
      // names the plan it was bought as)
      const linePrice = (line.price && line.price.id) || (line.pricing && line.pricing.price_details && line.pricing.price_details.price) || null, byPrice = productForPrice(ctx.env, linePrice);
      const org = sm.org || (sub && sub.org_id), product = isMonitorPlan(byPrice) ? byPrice : sm.product || (sub && sub.product);
      if (org && product && isMonitorPlan(product)) {
        await D.prepare("INSERT INTO subscriptions (id,org_id,product,status,current_period_end,provider_customer,updated_at) VALUES (?,?,?,'active',?,?,?) ON CONFLICT(id) DO UPDATE SET status='active', product=excluded.product, current_period_end=excluded.current_period_end, updated_at=excluded.updated_at").bind(o.subscription, org, product, iso(end), o.customer || null, now()).run();
        await D.prepare("UPDATE subscriptions SET paid_from=?, paid_until=?, anchor=COALESCE(anchor,?), past_due_since=NULL, price_id=COALESCE(?,price_id), pending_plan=CASE WHEN pending_plan=? THEN NULL ELSE pending_plan END, pending_from=CASE WHEN pending_plan=? THEN NULL ELSE pending_from END, schedule_id=CASE WHEN pending_plan=? THEN NULL ELSE schedule_id END WHERE id=?")
          .bind(iso(start), iso(end), iso(start), linePrice, product, product, product, o.subscription).run();
        await D.prepare('UPDATE subscriptions SET cancel_at_period_end=1 WHERE id=? AND EXISTS (SELECT 1 FROM orders WHERE provider_subscription=? AND test=1)').bind(o.subscription, o.subscription).run(); // Test Centre, whichever event comes first
        await reconcile(ctx.env, await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first());
      } else if (org && product) { await grant(ctx.env, { org, product, uses: (CATALOG[product] || {}).uses || 1, until: iso(end) });
        await D.prepare("INSERT INTO subscriptions (id,org_id,product,status,current_period_end,provider_customer,updated_at) VALUES (?,?,?,'active',?,?,?) ON CONFLICT(id) DO UPDATE SET status='active', current_period_end=excluded.current_period_end, updated_at=excluded.updated_at").bind(o.subscription, org, product, iso(end), o.customer || null, now()).run(); }
      if (org && product) {
        await audit(ctx.env, null, 'subscription.period_paid', { org, detail: `${product} until ${iso(end)}` }); handled = 'period granted';
        // the payment record: the first period's order (from checkout) gets its invoice; each renewal is a new paid order
        const known = await D.prepare('SELECT id FROM orders WHERE provider_invoice=? OR (provider_subscription=? AND provider_invoice IS NULL) ORDER BY created_at LIMIT 1').bind(o.id, o.subscription).first();
        if (known && o.billing_reason !== 'subscription_cycle') await D.prepare('UPDATE orders SET provider_invoice=?, invoice_url=COALESCE(?,invoice_url), updated_at=? WHERE id=?').bind(o.id, o.hosted_invoice_url || null, now(), known.id).run();
        else if ((o.billing_reason === 'subscription_cycle' || !known) && !await D.prepare('SELECT 1 FROM orders WHERE provider_invoice=?').bind(o.id).first()) { const t = now(); // every paid subscription invoice has exactly one order (also one started outside SCIE's checkout)
          await D.prepare("INSERT INTO orders (id,org_id,product,mode,status,provider,amount_pence,currency,provider_customer,provider_subscription,provider_invoice,provider_payment,invoice_url,created_at,paid_at,updated_at,test) VALUES (?,?,?,'subscription','paid','stripe',?,?,?,?,?,?,?,?,?,?,COALESCE((SELECT test FROM orgs WHERE id=?2),0))")
            .bind(id('ord_'), org, product, o.amount_paid ?? null, o.currency || null, o.customer || null, o.subscription, o.id, o.payment_intent || null, o.hosted_invoice_url || null, t, t, t).run();
          await membersEmail(ctx.env, org, `Payment received: ${(CATALOG[product] || {}).name || product}`, isMonitorPlan(product)
            ? `Thank you. Your renewal payment of ${money(o.amount_paid, o.currency)} for ${(CATALOG[product] || {}).name} has been received. ${product === 'monitor-annual' ? `Your new subscription year runs to ${longDate(iso(end))}: 12 monthly refreshes, each available at the start of its monthly entitlement period. The first is available now.` : `Your refresh for this month is available now, until ${longDate(iso(end))}.`} Start a "SCIE Monitor refresh" from Your assessments when you have updated data. The invoice is under Billing in the portal.`
            : `Thank you. Your subscription payment of ${money(o.amount_paid, o.currency)} for ${(CATALOG[product] || {}).name || product} has been received, and your next review is available. Start it from Your assessments when you are ready. The invoice is under Billing in the portal.`); } }
    } else if (ev.type === 'invoice.payment_failed' && o.subscription) { // a Quarterly Review renewal that could not be charged (20 Dec 2026)
      const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first(), sm = (o.subscription_details && o.subscription_details.metadata) || (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || {};
      const org = sm.org || (sub && sub.org_id), product = sm.product || (sub && sub.product), name = (CATALOG[product] || {}).name || product;
      if (org && product) { const t = now(), had = await D.prepare('SELECT id, status FROM orders WHERE provider_invoice=?').bind(o.id).first();
        if (!had) await D.prepare("INSERT INTO orders (id,org_id,product,mode,status,provider,amount_pence,currency,provider_customer,provider_subscription,provider_invoice,invoice_url,created_at,updated_at,test) VALUES (?,?,?,'subscription','failed','stripe',?,?,?,?,?,?,?,?,COALESCE((SELECT test FROM orgs WHERE id=?2),0))")
          .bind(id('ord_'), org, product, o.amount_due ?? null, o.currency || null, o.customer || null, o.subscription, o.id, o.hosted_invoice_url || null, t, t).run();
        else if (had.status !== 'paid') await D.prepare("UPDATE orders SET status='failed', updated_at=? WHERE id=?").bind(t, had.id).run();
        await audit(ctx.env, null, 'subscription.payment_failed', { org, detail: `${product}: attempt ${o.attempt_count || 1}` });
        if (ctx.env.ADMIN_EMAIL && (o.attempt_count || 1) === 1) { const g = await D.prepare('SELECT name FROM orgs WHERE id=?').bind(org).first(); await sendMail(ctx.env, ctx.env.ADMIN_EMAIL, `Renewal payment failed: ${name}`, `${(g && g.name) || 'A customer'}: the renewal payment of ${money(o.amount_due, o.currency)} for ${name} was not taken. Stripe retries automatically and the customer has been emailed.${isMonitorPlan(product) ? ' SCIE Monitor: 14-day grace period; no new refresh until it is paid.' : ''} Details: owner area, Payments.`); } // 27 Dec 2026
        if (isMonitorPlan(product)) { // SCIE Monitor: the 14-day grace period starts at the first failure (lib/monitor.js)
          await D.prepare("UPDATE subscriptions SET status='past_due', past_due_since=COALESCE(past_due_since,?), updated_at=? WHERE id=?").bind(t, t, o.subscription).run();
          if ((o.attempt_count || 1) === 1) await membersEmail(ctx.env, org, `Payment not taken: ${name}`, `We could not take the payment of ${money(o.amount_due, o.currency)} for your ${name} renewal. Our payment provider will try again over the next ${GRACE_DAYS} days.\n\nDuring those ${GRACE_DAYS} days you can still use any SCIE Monitor refresh already issued, but no new refresh is issued until the payment succeeds. If the payment has not succeeded by ${longDate(new Date(Date.parse(t) + GRACE_DAYS * 864e5).toISOString())}, your subscription ends.\n\nTo update your card, open Billing in your account and choose "Manage subscription, cards and invoices". If you would rather stop, you can cancel there.`);
          handled = 'renewal payment failed (grace period)'; }
        else if ((o.attempt_count || 1) === 1) await membersEmail(ctx.env, org, `Payment not taken: ${name}`, `We could not take the payment of ${money(o.amount_due, o.currency)} for your ${name} renewal. Your payment provider will try again over the next few days. To avoid your next review being delayed, please check your payment details: open Billing in your account and choose "Manage subscription, cards and invoices".\n\nIf you would rather stop the renewal, you can cancel it there as well.`);
        handled = 'renewal payment failed'; }
    } else if (ev.type === 'invoice.upcoming' && o.subscription) { // a reminder before each renewal is charged: optional renewals, clearly agreed (20 Dec 2026)
      const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.subscription).first(), sm = (o.subscription_details && o.subscription_details.metadata) || (o.parent && o.parent.subscription_details && o.parent.subscription_details.metadata) || {};
      const org = sm.org || (sub && sub.org_id), product = sm.product || (sub && sub.product), name = (CATALOG[product] || {}).name || product, when = iso(o.next_payment_attempt || o.period_end);
      if (org && product && !(sub && sub.cancel_at_period_end) && isMonitorPlan(product)) { const nx = sub && sub.pending_plan ? (CATALOG[sub.pending_plan] || {}).name : null;
        await membersEmail(ctx.env, org, `Renewal reminder: ${nx || name}`, `Your SCIE Monitor subscription renews${when ? ' on ' + longDate(when) : ' soon'} for ${money(o.amount_due, o.currency)}${nx ? `, when your switch to ${nx} takes effect` : ''}. Nothing is needed if you want to continue.\n\nTo stop it, cancel under Billing in your account before that date: your subscription then ends at the end of the period you have already paid for, and refreshes already issued stay usable until their monthly period ends. No refund is given for the unused part of a paid period, except where the law requires one.`);
        await audit(ctx.env, null, 'subscription.renewal_reminder', { org, detail: `${product} ${when || ''}` }); handled = 'renewal reminder sent'; }
      else if (org && product && !(sub && sub.cancel_at_period_end)) { await membersEmail(ctx.env, org, `Renewal reminder: ${name}`, `Your ${name} renews${when ? ' on ' + when.slice(0, 10) : ' soon'} for ${money(o.amount_due, o.currency)}. Nothing is needed if you want to continue: your next review will be ready to start.\n\nTo stop the renewal, open Billing in your account and choose "Manage subscription, cards and invoices" before that date. The review you have already paid for stays available.`);
        await audit(ctx.env, null, 'subscription.renewal_reminder', { org, detail: `${product} ${when || ''}` }); handled = 'renewal reminder sent'; }
      else handled = 'no reminder (cancelling or unknown)';
    } else if (ev.type === 'customer.subscription.updated' || ev.type === 'customer.subscription.deleted') {
      if (ev.type.endsWith('deleted')) { const sub = await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(o.id).first();
        if (sub && sub.status !== 'cancelled' && isMonitorPlan(sub.product)) await membersEmail(ctx.env, sub.org_id, 'Subscription ended: SCIE Monitor', 'Your SCIE Monitor subscription has ended, and no further refreshes will be issued. Any refresh already issued stays usable until the end of its monthly period. Your reports stay in the portal for the period set out in the terms. You can subscribe again at any time under Billing.');
        else if (sub && sub.status !== 'cancelled') await membersEmail(ctx.env, sub.org_id, `Subscription ended: ${(CATALOG[sub.product] || {}).name || sub.product}`, `Your subscription to ${(CATALOG[sub.product] || {}).name || sub.product} has ended. Reviews you have already paid for stay available until they are used or expire, and your reports stay in the portal for the period set out in the terms. You can subscribe again at any time under Billing.`); }
      // Stripe's own period moves on even when a renewal fails; refreshes follow paid_from/paid_until instead (lib/monitor.js).
      // The plan changes when the first invoice on the new price is PAID, never here.
      const cpe = o.current_period_end || (o.items && o.items.data && o.items.data[0] && o.items.data[0].current_period_end), pi = o.items && o.items.data && o.items.data[0] && o.items.data[0].price && o.items.data[0].price.id;
      await D.prepare('UPDATE subscriptions SET status=?, current_period_end=COALESCE(?,current_period_end), cancel_at_period_end=?, schedule_id=CASE WHEN ? THEN schedule_id ELSE NULL END, updated_at=? WHERE id=?').bind(ev.type.endsWith('deleted') ? 'cancelled' : o.status, iso(cpe), o.cancel_at_period_end ? 1 : 0, o.schedule ? 1 : 0, now(), o.id).run();
      if (!o.schedule && ev.type.endsWith('updated')) await D.prepare('UPDATE subscriptions SET pending_plan=NULL, pending_from=NULL WHERE id=? AND pending_plan IS NOT NULL AND (pending_from IS NULL OR pending_from>?)').bind(o.id, now()).run(); // a switch released before it took effect
      // Test Centre: a test subscription set to renew again (for example from Stripe's own pages) is set back to end at once
      if (ev.type.endsWith('updated') && !o.cancel_at_period_end && ['active', 'trialing', 'past_due'].includes(o.status) && await D.prepare('SELECT 1 FROM orders WHERE provider_subscription=? AND test=1').bind(o.id).first()) {
        try { await stripe(ctx.env, 'POST', '/v1/subscriptions/' + encodeURIComponent(o.id), { cancel_at_period_end: 'true' }); await D.prepare('UPDATE subscriptions SET cancel_at_period_end=1 WHERE id=?').bind(o.id).run(); await audit(ctx.env, null, 'test.renewal_stopped', { detail: o.id + ': set to renew again; stopped' }); }
        catch (e) { await audit(ctx.env, null, 'test.renewal_stop_failed', { detail: `${o.id}: ${String(e.message).slice(0, 100)}` }); } }
      if (pi) await D.prepare('UPDATE subscriptions SET price_id=? WHERE id=?').bind(pi, o.id).run(); handled = 'subscription ' + (ev.type.endsWith('deleted') ? 'cancelled' : o.status);
    } else if (ev.type === 'charge.refunded' && o.payment_intent) { // in full: the order is refunded and unused uses end; in part: recorded
      const ord = await D.prepare('SELECT * FROM orders WHERE provider_payment=?').bind(o.payment_intent).first();
      if (ord) { const full = o.refunded === true || (o.amount_refunded || 0) >= (o.amount || Infinity), p = CATALOG[ord.product] || {};
        await D.prepare(`UPDATE orders SET ${full ? "status='refunded', " : ''}refunded_pence=?, updated_at=? WHERE id=?`).bind(o.amount_refunded || null, now(), ord.id).run();
        if (full && !isMonitorPlan(ord.product)) await D.prepare("UPDATE entitlements SET status='cancelled' WHERE order_id=? AND uses_left=uses_total").bind(ord.id).run(); // Monitor: issued refreshes are kept
        await audit(ctx.env, null, full ? 'order.refunded' : 'order.refunded_in_part', { org: ord.org_id, detail: `${ord.product} (${ord.id}): ${o.amount_refunded} ${o.currency || ''}` });
        // SCIE Monitor (owner policy 21 Dec 2026): issued refreshes are kept; the email says what happened to the subscription
        const msub = isMonitorPlan(ord.product) ? await D.prepare("SELECT status FROM subscriptions WHERE org_id=? AND product IN ('monitor-monthly','monitor-annual') ORDER BY updated_at DESC LIMIT 1").bind(ord.org_id).first() : null;
        const outcome = !isMonitorPlan(ord.product) ? (full ? ' Any part of this purchase you had not used has been cancelled.' : '')
          : msub && msub.status === 'cancelled' ? ' Your SCIE Monitor subscription has ended: no further payments will be taken and no further refreshes will be issued. Any refresh already issued stays usable until the end of its monthly period.'
          : ' Your SCIE Monitor subscription continues unchanged, including its refreshes and renewal.';
        await membersEmail(ctx.env, ord.org_id, `Refund issued: ${p.name || ord.product}`, `A ${full ? '' : 'partial '}refund of ${money(o.amount_refunded, o.currency)} for ${p.name || ord.product} has been issued to your original payment method. Banks usually take 5 to 10 working days to show it.${outcome}`);
        handled = full ? 'refunded' : 'refunded in part'; }
    }
    await D.prepare('UPDATE payment_events SET handled=? WHERE id=?').bind(handled, ev.id).run();
    return json({ received: true, handled });
  });
  r.on('POST', '/api/admin/orgs/:id/entitlements', async (ctx, p) => { // granted by the owner: free of charge (goodwill, a replacement) or a payment recorded by hand; Stripe only for customers (22 Dec 2026)
    requireAdmin(ctx); const b = await readJson(ctx.req), key = oneOf(b.product, Object.keys(CATALOG), 'Product'), uses = Math.max(1, Math.min(52, +b.uses || 1));
    if (!await ctx.env.DB.prepare('SELECT 1 FROM orgs WHERE id=?').bind(p.id).first()) throw notFound();
    const oid = id('ord_'), t = now(); await ctx.env.DB.prepare("INSERT INTO orders (id,org_id,product,mode,status,amount_pence,currency,provider,created_at,paid_at,updated_at) VALUES (?,?,?,'manual','paid',0,'gbp','manual',?,?,?)").bind(oid, p.id, key, t, t, t).run(); // £0: free of charge, never revenue or a paying customer
    const e = await grant(ctx.env, { org: p.id, order: oid, product: key, uses, until: b.until || null }); await audit(ctx.env, ctx, 'entitlement.granted', { org: p.id, detail: `${key} x${uses}` });
    return json({ order: oid, entitlement: e }, 201);
  });
}
