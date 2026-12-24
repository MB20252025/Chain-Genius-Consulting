// The owner's control centre (owner brief 13 Dec 2026, "final build", priority 3): the showcase customer account, every
// payment with refunds through Stripe, prices and availability shown on the website, customer list with activity.
// Every route requires the owner (admin role with two-step sign-in). Customer registration can never reach the admin role.
import { now, id, str, isEmail, bad, notFound, oneOf, HttpError, randomBytes } from '../lib/util.js';
import { json, readJson } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { newPasswordHash, passwordProblem } from '../lib/crypto.js';
import { CATALOG, paymentsOn, FEATURES, INCLUDES, retired, monitorReady } from '../lib/catalog.js';
import { portalConfig } from './billing.js';
import { stripe } from '../lib/stripe.js';
import { siteUrl } from '../lib/site.js';
import { forgetSettings } from '../lib/settings.js';

// A password for the owner to type once (then the account must choose its own): 4 groups of 5 from an alphabet without
// look-alike characters (no 0/O, 1/l/I), about 116 bits.
const ALPHA = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function initialPassword() {
  const out = []; let b = randomBytes(40), i = 0;
  while (out.length < 20) { if (i >= b.length) { b = randomBytes(40); i = 0; } const v = b[i++]; if (v < 220) out.push(ALPHA[v % 55]); } // 220 = 4 × 55: no bias
  return out.join('').replace(/(.{5})(?=.)/g, '$1-');
}
const SHOWCASE_NAME = 'Showcase business (demonstration account)';

export function ownerRoutes(r) {
  // ---- showcase customer account ---------------------------------------------------------------------------------------
  r.on('GET', '/api/admin/showcase', async ctx => {
    requireAdmin(ctx); const D = ctx.env.DB;
    const org = await D.prepare('SELECT * FROM orgs WHERE showcase=1 ORDER BY created_at LIMIT 1').first(); if (!org) return json({ showcase: null });
    const u = await D.prepare('SELECT u.id, u.email, u.name, u.must_change_pw, u.disabled_at, u.created_at FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? ORDER BY u.created_at LIMIT 1').bind(org.id).first();
    const cases = (await D.prepare('SELECT count(*) n FROM cases WHERE org_id=?').bind(org.id).first()).n;
    return json({ showcase: { org: org.id, name: org.name, user: u, cases } });
  });
  r.on('POST', '/api/admin/showcase', async ctx => { // created once; the initial password is shown to the owner once, never stored
    const a = requireAdmin(ctx), b = await readJson(ctx.req), D = ctx.env.DB;
    if (await D.prepare('SELECT 1 FROM orgs WHERE showcase=1').first()) throw bad('The showcase account already exists. Use "New initial password" if you need to sign in again.');
    const email = str(b.email, 'Email', { max: 254 }).toLowerCase(); if (!isEmail(email)) throw bad('Enter a valid email address.');
    if (await D.prepare('SELECT 1 FROM users WHERE email=?').bind(email).first()) throw bad('That email address already has an account. Use a different one (for example a +showcase address).');
    const pw = initialPassword(), p = await newPasswordHash(ctx.env, pw), t = now(), oid = id('o_'), uid = id('u_');
    await D.batch([
      D.prepare("INSERT INTO orgs (id,name,status,created_at,showcase) VALUES (?,?,'active',?,1)").bind(oid, SHOWCASE_NAME, t),
      D.prepare("INSERT INTO users (id,email,name,role,pw_hash,pw_salt,pw_iter,pw_v,email_verified_at,created_at,must_change_pw) VALUES (?,?,?,'customer',?,?,?,?,?,?,1)")
        .bind(uid, email, str(b.name || 'Showcase', 'Name', { max: 100 }), p.hash, p.salt, p.iter, p.v, t, t),
      D.prepare("INSERT INTO memberships (user_id,org_id,role,created_at) VALUES (?,?,'owner',?)").bind(uid, oid, t)]);
    await audit(ctx.env, ctx, 'showcase.created', { org: oid, detail: email });
    return json({ ok: true, email, password: pw, note: 'Shown once. The account must choose its own password at first sign-in.' });
  });
  r.on('POST', '/api/admin/showcase/password', async ctx => { // a new initial password (shown once); signs the account out everywhere
    requireAdmin(ctx); const D = ctx.env.DB;
    const u = await D.prepare('SELECT u.* FROM users u JOIN memberships m ON m.user_id=u.id JOIN orgs o ON o.id=m.org_id WHERE o.showcase=1 ORDER BY u.created_at LIMIT 1').first();
    if (!u) throw notFound('There is no showcase account yet.');
    const pw = initialPassword(), p = await newPasswordHash(ctx.env, pw);
    await D.batch([D.prepare('UPDATE users SET pw_hash=?, pw_salt=?, pw_iter=?, pw_v=?, must_change_pw=1, failed_logins=0, locked_until=NULL, disabled_at=NULL WHERE id=?').bind(p.hash, p.salt, p.iter, p.v, u.id),
      D.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id)]);
    await audit(ctx.env, ctx, 'showcase.password_reset', { detail: u.email }); return json({ ok: true, email: u.email, password: pw });
  });

  // ---- payments ------------------------------------------------------------------------------------------------------
  r.on('GET', '/api/admin/payments', async ctx => {
    requireAdmin(ctx); const st = new URL(ctx.req.url).searchParams.get('status');
    const where = st && ['pending', 'paid', 'failed', 'refunded', 'cancelled'].includes(st) ? 'WHERE o.status=?' : '';
    const q = ctx.env.DB.prepare(`SELECT o.id, o.product, o.mode, o.status, o.amount_pence, o.refunded_pence, o.currency, o.created_at, o.paid_at, o.receipt_url, o.invoice_url, o.provider_payment, o.case_id, g.name org_name, g.id org_id, g.showcase, u.email FROM orders o JOIN orgs g ON g.id=o.org_id LEFT JOIN users u ON u.id=o.user_id ${where} ORDER BY o.created_at DESC LIMIT 500`);
    const rows = (await (where ? q.bind(st) : q).all()).results;
    const totals = (await ctx.env.DB.prepare("SELECT o.status, o.currency, count(*) n, sum(o.amount_pence) pence, sum(COALESCE(o.refunded_pence,0)) refunded FROM orders o JOIN orgs g ON g.id=o.org_id WHERE g.showcase=0 GROUP BY o.status, o.currency").all()).results;
    return json({ payments: rows.map(o => ({ ...o, name: (CATALOG[o.product] || {}).name || o.product, refundable: o.status === 'paid' && !!o.provider_payment && (o.refunded_pence || 0) < (o.amount_pence || 0) })), totals, live: paymentsOn(ctx.env) && /^sk_live_/.test(ctx.env.STRIPE_SECRET_KEY || ''), online: paymentsOn(ctx.env), keySet: !!ctx.env.STRIPE_SECRET_KEY });
  });
  // subscriptions at a glance (20 Dec 2026): plan, paid period, renewal or end, a scheduled switch, a failed payment and its
  // grace period, and how many SCIE Monitor refreshes have been issued and used in the current paid period
  r.on('GET', '/api/admin/subscriptions', async ctx => {
    requireAdmin(ctx);
    const rows = (await ctx.env.DB.prepare(`SELECT s.*, g.name org_name, g.showcase,
      (SELECT count(*) FROM entitlements e WHERE e.org_id=s.org_id AND e.product='monitor' AND s.paid_from IS NOT NULL AND e.valid_from>=s.paid_from AND e.valid_from<s.paid_until) issued,
      (SELECT count(*) FROM entitlements e WHERE e.org_id=s.org_id AND e.product='monitor' AND e.status='used' AND s.paid_from IS NOT NULL AND e.valid_from>=s.paid_from AND e.valid_from<s.paid_until) used
      FROM subscriptions s JOIN orgs g ON g.id=s.org_id ORDER BY (s.status IN ('active','past_due','trialing')) DESC, s.updated_at DESC LIMIT 200`).all()).results;
    return json({ subscriptions: rows.map(x => ({ id: x.id, orgId: x.org_id, orgName: x.org_name, showcase: !!x.showcase, product: x.product, name: (CATALOG[x.product] || {}).name || x.product, status: x.status,
      paidFrom: x.paid_from, paidUntil: x.paid_until || x.current_period_end, cancelAtPeriodEnd: !!x.cancel_at_period_end, pending: x.pending_plan ? { plan: x.pending_plan, name: (CATALOG[x.pending_plan] || {}).name, from: x.pending_from } : null,
      pastDueSince: x.past_due_since, graceEnds: x.past_due_since ? new Date(Date.parse(x.past_due_since) + 14 * 864e5).toISOString() : null, refreshesIssued: x.issued, refreshesUsed: x.used })) });
  });
  r.on('POST', '/api/admin/payments/:id/refund', async (ctx, p) => { // asks Stripe to refund; the order changes when Stripe confirms (webhook)
    const a = requireAdmin(ctx), b = await readJson(ctx.req);
    if (!paymentsOn(ctx.env)) throw bad('Online payments are not connected.');
    if (!await hit(ctx.env, 'refund:' + a.id, 20, 3600)) throw new HttpError(429, 'Too many refunds in an hour.', 'rate');
    const o = await ctx.env.DB.prepare("SELECT * FROM orders WHERE id=? AND status='paid'").bind(p.id).first(); if (!o) throw notFound('No paid order with that reference.');
    if (!o.provider_payment) throw bad('This payment has no card payment to refund (for example a subscription invoice): refund it in Stripe.');
    const left = (o.amount_pence || 0) - (o.refunded_pence || 0), amount = b.amount == null ? left : Math.round(Number(b.amount) * 100);
    if (!(amount > 0) || amount > left) throw bad(`Enter an amount up to ${(left / 100).toFixed(2)}.`);
    if (b.confirm !== 'refund') throw bad('Type "refund" to confirm.');
    const rf = await stripe(ctx.env, 'POST', '/v1/refunds', { payment_intent: o.provider_payment, amount, metadata: { order: o.id } }, `refund-${o.id}-${amount}-${o.refunded_pence || 0}`);
    await audit(ctx.env, ctx, 'order.refund_requested', { org: o.org_id, detail: `${o.id}: ${amount} ${o.currency || ''} (${rf.status})` });
    return json({ ok: true, status: rf.status, note: 'Stripe has the refund. The order shows "refunded" when Stripe confirms it (usually within a minute).' });
  });

  // SCIE Monitor refunds (owner policy 21 Dec 2026). The current subscription payment (Stripe's latest paid invoice):
  //   "end":     a FULL refund, and the subscription ends at once: no further refreshes, no further renewal payments; refreshes
  //              already issued stay usable. The owner types "refund and end" to confirm.
  //   "partial": a goodwill refund of part of it; the subscription, its refreshes and renewal are unchanged. Typed "refund".
  // Stripe is the record of money: SCIE's order changes when Stripe confirms the refund (webhook), and the customer's email
  // then states the subscription outcome. The subscription is marked ended BEFORE the refund is asked for, so that email is
  // right whichever arrives first; if Stripe refuses the refund, nothing is changed.
  r.on('POST', '/api/admin/subscriptions/:id/refund', async (ctx, p) => {
    const a = requireAdmin(ctx), b = await readJson(ctx.req), E = ctx.env;
    if (!paymentsOn(E)) throw bad('Online payments are not connected.');
    if (!await hit(E, 'refund:' + a.id, 20, 3600)) throw new HttpError(429, 'Too many refunds in an hour.', 'rate');
    const sub = await E.DB.prepare("SELECT * FROM subscriptions WHERE id=? AND product IN ('monitor-monthly','monitor-annual')").bind(p.id).first();
    if (!sub) throw notFound('No SCIE Monitor subscription with that reference.');
    const mode = oneOf(b.mode, ['end', 'partial'], 'Refund type');
    if (mode === 'end' && b.confirm !== 'refund and end') throw bad('Type "refund and end" to confirm: the full payment is refunded and the subscription ends now.');
    if (mode === 'partial' && b.confirm !== 'refund') throw bad('Type "refund" to confirm the partial refund.');
    if (mode === 'end' && !['active', 'past_due', 'trialing'].includes(sub.status)) throw bad('This subscription has already ended.');
    const st = await stripe(E, 'GET', '/v1/subscriptions/' + encodeURIComponent(sub.id) + '?expand[]=latest_invoice.charge'), inv = st.latest_invoice;
    if (!inv || inv.status !== 'paid' || !inv.payment_intent) throw bad('There is no paid subscription payment to refund (the latest invoice is not paid by card).');
    const pi = typeof inv.payment_intent === 'string' ? inv.payment_intent : inv.payment_intent.id, already = (inv.charge && inv.charge.amount_refunded) || 0, left = inv.amount_paid - already;
    if (!(left > 0)) throw bad('This payment has already been refunded in full.');
    const amount = mode === 'end' ? left : Math.round(Number(b.amount) * 100);
    if (mode === 'partial' && !(amount > 0 && amount < left)) throw bad(`A partial refund must be more than £0 and less than £${(left / 100).toFixed(2)}. To refund it all, use "Refund in full and end".`);
    // the order for this payment carries the payment reference, so Stripe's confirmation updates it
    await E.DB.prepare('UPDATE orders SET provider_payment=COALESCE(provider_payment,?) WHERE provider_invoice=?').bind(pi, inv.id).run();
    const before = sub.status;
    if (mode === 'end') await E.DB.prepare("UPDATE subscriptions SET status='cancelled', cancel_at_period_end=0, pending_plan=NULL, pending_from=NULL, updated_at=? WHERE id=?").bind(now(), sub.id).run();
    let rf; try { rf = await stripe(E, 'POST', '/v1/refunds', { payment_intent: pi, amount, metadata: { subscription: sub.id, policy: mode === 'end' ? 'refund_and_end' : 'partial_goodwill' } }, `subrefund-${sub.id}-${inv.id}-${mode}-${amount}`); }
    catch (e) { if (mode === 'end') await E.DB.prepare('UPDATE subscriptions SET status=? WHERE id=?').bind(before, sub.id).run(); throw e; }
    if (mode === 'end') { try { await stripe(E, 'DELETE', '/v1/subscriptions/' + encodeURIComponent(sub.id), { invoice_now: 'false', prorate: 'false' }); }
      catch (e) { await audit(E, ctx, 'subscription.refund_and_end', { org: sub.org_id, detail: `${sub.product} ${sub.id}: refunded ${amount}; ENDING IN STRIPE FAILED: ${String(e.message).slice(0, 80)}` });
        throw new HttpError(502, 'The refund was made, but Stripe did not confirm the subscription has ended. Press the button again: the refund is not repeated.', 'payment_provider'); } }
    await audit(E, ctx, mode === 'end' ? 'subscription.refund_and_end' : 'subscription.partial_refund', { org: sub.org_id, detail: `${sub.product} ${sub.id}: ${amount} of ${inv.amount_paid} (invoice ${inv.id}, refund ${rf.status})${mode === 'end' ? '; subscription ended, issued refreshes kept' : '; subscription unchanged'}` });
    return json({ ok: true, refunded: amount, ended: mode === 'end', note: mode === 'end' ? 'Refunded in full and ended. The customer is emailed when Stripe confirms the refund.' : 'Partial refund made; the subscription is unchanged.' });
  });

  r.on('POST', '/api/admin/payments/connect', async ctx => { // creates Stripe's payment-notification endpoint for this site
    requireAdmin(ctx); if (!ctx.env.STRIPE_SECRET_KEY) throw bad('Add your Stripe secret key first (GitHub secret STRIPE_SECRET_KEY, then deploy again).');
    const site = await siteUrl(ctx.env); if (!/^https:\/\//.test(site)) throw bad('Open the admin area from the live https address first.');
    // the customers' Stripe pages: cancelling takes effect at the END of the paid period; plan changes only through our portal.
    // Applied on every press (once stored, it is reused); if Stripe refuses, the first customer visit to those pages retries.
    let portal = 'applied'; try { await portalConfig(ctx.env); } catch (e) { portal = 'not applied yet: ' + String(e.message || e).slice(0, 120); }
    // 20 Dec 2026: the endpoint is registered in the SAME Stripe API version the platform reads (lib/stripe.js). Without it,
    // Stripe sends events in the account's default version, whose newer invoice layout the platform did not recognise (found
    // in Stripe test mode on staging). An existing endpoint in another version is replaced; its old secret goes with it.
    const VERSION = '2024-06-20', url = site + '/api/payments/webhook', E = ctx.env, setting = n => E.DB.prepare('SELECT value FROM settings WHERE name=?').bind(n).first();
    if (E.STRIPE_WEBHOOK_SECRET) return json({ ok: true, already: true, portal });
    if (await setting('stripe_webhook_secret')) {
      let cur = null; const sid = await setting('stripe_webhook_id');
      try { cur = sid ? await stripe(E, 'GET', '/v1/webhook_endpoints/' + encodeURIComponent(sid.value)) : ((await stripe(E, 'GET', '/v1/webhook_endpoints?limit=100')).data || []).find(w => w.url === url); } catch (e) { cur = null; }
      if (!cur || cur.api_version === VERSION) return json({ ok: true, already: true, portal, webhookVersion: cur ? cur.api_version : 'unknown' });
      try { await stripe(E, 'DELETE', '/v1/webhook_endpoints/' + encodeURIComponent(cur.id)); } catch (e) { /* replaced below either way */ }
    }
    const events = ['checkout.session.completed', 'checkout.session.expired', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'charge.succeeded', 'charge.refunded', 'invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.payment_failed', 'invoice.upcoming'];
    const we = await stripe(E, 'POST', '/v1/webhook_endpoints', { url, api_version: VERSION, enabled_events: Object.fromEntries(events.map((e, i) => [i, e])), description: 'Chain Genius platform' }, 'webhook-' + site + '-' + VERSION + '-' + Math.floor(Date.now() / 60000));
    await E.DB.batch([E.DB.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('stripe_webhook_secret',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(we.secret, now()),
      E.DB.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('stripe_webhook_id',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(we.id, now())]);
    forgetSettings(); await audit(ctx.env, ctx, 'payments.connected', { detail: we.id + (/^sk_live_/.test(ctx.env.STRIPE_SECRET_KEY) ? ' LIVE' : ' test mode') });
    return json({ ok: true, mode: /^sk_live_/.test(ctx.env.STRIPE_SECRET_KEY) ? 'live' : 'test', portal });
  });

  // ---- prices and availability (what the website and portal show) ---------------------------------------------------
  r.on('GET', '/api/admin/prices', async ctx => {
    requireAdmin(ctx); const set = Object.fromEntries((await ctx.env.DB.prepare('SELECT * FROM prices').all()).results.map(x => [x.product, x]));
    return json({ features: FEATURES, products: Object.entries(CATALOG).map(([key, c]) => { const s = set[key] || {}; return { key, name: c.name, offer: c.offer, free: !!c.free, quote: !!c.quote, subscription: c.mode === 'subscription', includes: INCLUDES[key] || null,
      pence: s.amount_pence ?? null, available: s.available == null ? 1 : s.available, note: s.note || '', updatedAt: s.updated_at || null, checkout: !!ctx.env['STRIPE_PRICE_' + key.toUpperCase().replace(/-/g, '_')],
      stripePrice: s.stripe_price || null, stripeProduct: s.stripe_product || null, linkable: !c.free && !c.quote && key !== 'monitor', interval: c.interval || (c.mode === 'subscription' ? 'quarter' : null),
      replacedBy: c.replacedBy || null, retired: retired(ctx.env, key) }; }).filter(p => p.key !== 'monitor'), stripeKey: ctx.env.STRIPE_SECRET_KEY ? (/^(sk|rk)_live_/.test(ctx.env.STRIPE_SECRET_KEY) ? 'live' : 'test') : null });
  });
  r.on('PUT', '/api/admin/prices/:key', async (ctx, p) => {
    requireAdmin(ctx); const key = oneOf(p.key, Object.keys(CATALOG), 'Product'), b = await readJson(ctx.req);
    const pence = b.price === '' || b.price == null ? null : Math.round(Number(b.price) * 100);
    if (pence != null && !(pence >= 0 && pence <= 10000000)) throw bad('Enter a price in pounds, for example 495 or 495.00, or leave it empty for "price on request".');
    if (CATALOG[key].free && pence) throw bad('The Free Health Check is free.');
    const note = b.note ? str(b.note, 'Note', { max: 200 }) : null, avail = b.available === false || b.available === 0 ? 0 : 1;
    await ctx.env.DB.prepare('INSERT INTO prices (product,amount_pence,currency,available,note,updated_at,updated_by) VALUES (?,?,?,?,?,?,?) ON CONFLICT(product) DO UPDATE SET amount_pence=excluded.amount_pence, available=excluded.available, note=excluded.note, updated_at=excluded.updated_at, updated_by=excluded.updated_by')
      .bind(key, CATALOG[key].free ? 0 : pence, 'gbp', avail, note, now(), ctx.user.id).run();
    // Stripe products and prices are NOT created here (owner decision 20 Dec 2026: no duplicates). The owner creates them in
    // Stripe and links each price below (POST .../stripe), where it is checked. A changed amount unlinks a price that no longer
    // matches, so checkout can never charge a different amount from the one shown.
    let checkout = null; const row = await ctx.env.DB.prepare('SELECT stripe_price, stripe_amount FROM prices WHERE product=?').bind(key).first();
    if (row && row.stripe_price) { if (row.stripe_amount === pence) checkout = 'linked'; else { await ctx.env.DB.prepare('UPDATE prices SET stripe_price=NULL, stripe_amount=NULL WHERE product=?').bind(key).run(); checkout = 'unlinked'; } forgetSettings(); }
    else checkout = 'not linked';
    await audit(ctx.env, ctx, 'price.set', { detail: `${key}: ${pence == null ? 'on request' : pence} ${avail ? 'available' : 'not offered'}${checkout ? '; Stripe price ' + checkout : ''}` });
    return json({ ok: true, checkout, note: checkout === 'unlinked' ? 'The linked Stripe price no longer matches this amount, so it was unlinked: create the new price in Stripe and link it here. Online checkout is off for this product until then.' : null });
  });
  // Link an existing Stripe price to a SCIE product (20 Dec 2026). Accepted only when it matches exactly: active; test mode
  // (or live mode only with a live key); pounds; the amount set above; one-off for a Diagnostic or add-on, monthly for SCIE
  // Monitor (monthly), yearly for SCIE Monitor (annual), every 3 months for a Quarterly Stock Review; no free trial; an active
  // product that no other SCIE service uses (the two SCIE Monitor plans share one product: both of its prices).
  r.on('POST', '/api/admin/prices/:key/stripe', async (ctx, p) => {
    requireAdmin(ctx); const key = oneOf(p.key, Object.keys(CATALOG), 'Product'), c = CATALOG[key], b = await readJson(ctx.req), E = ctx.env;
    if (b.priceId === null || b.unlink === true) { await E.DB.prepare('UPDATE prices SET stripe_price=NULL, stripe_amount=NULL, stripe_product=NULL WHERE product=?').bind(key).run(); forgetSettings();
      await audit(E, ctx, 'price.unlinked', { detail: key }); return json({ ok: true, linked: false }); }
    if (!E.STRIPE_SECRET_KEY) throw bad('Add the Stripe secret key first: linking checks the price with Stripe.');
    if (c.free || c.quote || key === 'monitor') throw bad(`${c.name} is not bought online, so it has no Stripe price.`);
    const pid = String(b.priceId || '').trim(); if (!/^price_[A-Za-z0-9_]{6,80}$/.test(pid)) throw bad('Paste the Stripe price ID: it starts with "price_" (Stripe › Product catalogue › the product › the price).');
    const row = await E.DB.prepare('SELECT * FROM prices WHERE product=?').bind(key).first();
    if (!row || row.amount_pence == null) throw bad(`Set the price of ${c.name} above first, then link the Stripe price that charges exactly that amount.`);
    let pr; try { pr = await stripe(E, 'GET', '/v1/prices/' + encodeURIComponent(pid) + '?expand[]=product'); } catch (e) { throw bad(`Stripe could not find that price with the key in use (${/_live_/.test(E.STRIPE_SECRET_KEY) ? 'live' : 'test'} mode). Check the ID and that it was created in the same mode.`); }
    const liveKey = /^(sk|rk)_live_/.test(E.STRIPE_SECRET_KEY), prod = pr.product && typeof pr.product === 'object' ? pr.product : { id: pr.product, active: true }, money = x => '£' + (x / 100).toFixed(2), problems = [];
    if (!pr.active) problems.push('the price is archived (not active)');
    if (!!pr.livemode !== liveKey) problems.push(pr.livemode ? 'it is a LIVE price, but this platform uses a test key' : 'it is a test-mode price, but this platform uses a live key');
    if (String(pr.currency).toLowerCase() !== 'gbp') problems.push(`its currency is ${String(pr.currency).toUpperCase()}, not GBP`);
    if (pr.unit_amount !== row.amount_pence) problems.push(`it charges ${pr.unit_amount == null ? 'a variable amount' : money(pr.unit_amount)}, but the price set here is ${money(row.amount_pence)}`);
    const rec = pr.recurring || null, want = c.mode === 'subscription' ? (c.interval === 'year' ? ['year', 1] : c.interval === 'month' ? ['month', 1] : ['month', 3]) : null;
    if (!want && (pr.type !== 'one_time' || rec)) problems.push('it is a recurring price, but this is a one-off purchase');
    if (want && (!rec || rec.interval !== want[0] || (rec.interval_count || 1) !== want[1])) problems.push(`it ${rec ? `renews every ${rec.interval_count > 1 ? rec.interval_count + ' ' : ''}${rec.interval}${rec.interval_count > 1 ? 's' : ''}` : 'is one-off'}, but this must renew ${want[1] === 3 ? 'every 3 months' : 'every ' + want[0]}`);
    if (rec && rec.usage_type && rec.usage_type !== 'licensed') problems.push('it is a usage-based (metered) price');
    if (rec && rec.trial_period_days) problems.push('it includes a free trial, which SCIE does not offer');
    if (prod.active === false) problems.push('its Stripe product is archived');
    const others = (await E.DB.prepare('SELECT product, stripe_product FROM prices WHERE stripe_product=? AND product<>?').bind(prod.id, key).all()).results;
    const family = k => (CATALOG[k] || {}).grants || k, clash = others.find(o => family(o.product) !== family(key));
    if (clash) problems.push(`its Stripe product is already linked to ${(CATALOG[clash.product] || {}).name || clash.product}`);
    if (c.grants === 'monitor') { const sib = (await E.DB.prepare("SELECT stripe_product FROM prices WHERE product IN ('monitor-monthly','monitor-annual') AND product<>? AND stripe_product IS NOT NULL").bind(key).first());
      if (sib && sib.stripe_product !== prod.id) problems.push('the monthly and annual SCIE Monitor prices must belong to the same Stripe product'); }
    if (problems.length) throw bad(`Not linked: ${problems.join('; ')}.`, 'price_mismatch');
    await E.DB.prepare('UPDATE prices SET stripe_price=?, stripe_product=?, stripe_amount=? WHERE product=?').bind(pr.id, prod.id, pr.unit_amount, key).run(); forgetSettings();
    await audit(E, ctx, 'price.linked', { detail: `${key}: ${pr.id} (${money(pr.unit_amount)}${rec ? ' per ' + rec.interval : ''}; ${pr.livemode ? 'live' : 'test'} mode; product ${prod.name || prod.id})` });
    return json({ ok: true, linked: true, price: pr.id, product: prod.name || prod.id, amount: pr.unit_amount, interval: rec ? rec.interval : null, mode: pr.livemode ? 'live' : 'test' });
  });

  // ---- customers: activity at a glance --------------------------------------------------------------------------------
  r.on('GET', '/api/admin/customers', async ctx => {
    requireAdmin(ctx);
    const rows = (await ctx.env.DB.prepare(`SELECT u.id, u.email, u.name, u.created_at, u.email_verified_at, u.disabled_at, u.totp_enabled, o.id org_id, o.name org_name, o.showcase,
      (SELECT max(at) FROM audit a WHERE a.user_id=u.id) last_active, (SELECT count(*) FROM cases c WHERE c.org_id=o.id AND c.example IS NULL) cases,
      (SELECT count(*) FROM orders x WHERE x.org_id=o.id AND x.status='paid' AND NOT (x.provider='manual' AND COALESCE(x.amount_pence,0)=0)) paid_orders
      FROM users u LEFT JOIN memberships m ON m.user_id=u.id LEFT JOIN orgs o ON o.id=m.org_id WHERE u.role='customer' ORDER BY u.created_at DESC LIMIT 1000`).all()).results;
    return json({ customers: rows, paying: new Set(rows.filter(x => !x.showcase && x.paid_orders > 0).map(x => x.org_id)).size });
  });
}

// What the public website and the portal show (no sign-in): prices the owner set, and whether each product is offered.
export function publicPriceRoutes(r) {
  r.on('GET', '/api/prices', async ctx => {
    const set = Object.fromEntries((await ctx.env.DB.prepare('SELECT product, amount_pence, available, note FROM prices').all()).results.map(x => [x.product, x]));
    // SCIE Monitor is shown once its prices are set (owner, 24 Dec 2026: customers see the agreed prices while online payment is
    // closed; "online" says whether it can be bought online yet); a retired service is not offered to new customers
    return json({ prices: Object.entries(CATALOG).filter(([key]) => key !== 'monitor').map(([key, c]) => { const s = set[key] || {}; return { key, name: c.name, offer: c.offer, what: c.what, free: !!c.free, subscription: c.mode === 'subscription', interval: c.interval || (c.mode === 'subscription' ? 'quarter' : null),
      available: (s.available == null ? true : !!s.available) && !retired(ctx.env, key) && !(c.kind === 'plan' && s.amount_pence == null), online: c.kind === 'plan' ? monitorReady(ctx.env) : paymentsOn(ctx.env), price: c.free ? 0 : s.amount_pence == null ? null : s.amount_pence / 100, note: s.note || '', currency: 'GBP' }; }) },
      200, { 'Cache-Control': 'public, max-age=60' });
  });
}
