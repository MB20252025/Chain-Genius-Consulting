// The owner's control centre (owner brief 13 Dec 2026, "final build", priority 3): the showcase customer account, every
// payment with refunds through Stripe, prices and availability shown on the website, customer list with activity.
// Every route requires the owner (admin role with two-step sign-in). Customer registration can never reach the admin role.
import { now, id, str, isEmail, bad, notFound, oneOf, HttpError, randomBytes } from '../lib/util.js';
import { json, readJson } from '../lib/http.js';
import { requireAdmin } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { newPasswordHash, passwordProblem } from '../lib/crypto.js';
import { CATALOG, paymentsOn, FEATURES, INCLUDES } from '../lib/catalog.js';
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

  r.on('POST', '/api/admin/payments/connect', async ctx => { // creates Stripe's payment-notification endpoint for this site
    requireAdmin(ctx); if (!ctx.env.STRIPE_SECRET_KEY) throw bad('Add your Stripe secret key first (GitHub secret STRIPE_SECRET_KEY, then deploy again).');
    const site = await siteUrl(ctx.env); if (!/^https:\/\//.test(site)) throw bad('Open the admin area from the live https address first.');
    if (await ctx.env.DB.prepare("SELECT 1 FROM settings WHERE name='stripe_webhook_secret'").first() || ctx.env.STRIPE_WEBHOOK_SECRET) return json({ ok: true, already: true });
    const events = ['checkout.session.completed', 'checkout.session.expired', 'checkout.session.async_payment_succeeded', 'checkout.session.async_payment_failed', 'charge.succeeded', 'charge.refunded', 'invoice.paid', 'customer.subscription.updated', 'customer.subscription.deleted', 'invoice.payment_failed', 'invoice.upcoming'];
    const we = await stripe(ctx.env, 'POST', '/v1/webhook_endpoints', { url: site + '/api/payments/webhook', enabled_events: Object.fromEntries(events.map((e, i) => [i, e])), description: 'Chain Genius platform' }, 'webhook-' + site);
    await ctx.env.DB.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('stripe_webhook_secret',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(we.secret, now()).run();
    forgetSettings(); await audit(ctx.env, ctx, 'payments.connected', { detail: we.id + (/^sk_live_/.test(ctx.env.STRIPE_SECRET_KEY) ? ' LIVE' : ' test mode') });
    return json({ ok: true, mode: /^sk_live_/.test(ctx.env.STRIPE_SECRET_KEY) ? 'live' : 'test' });
  });

  // ---- prices and availability (what the website and portal show) ---------------------------------------------------
  r.on('GET', '/api/admin/prices', async ctx => {
    requireAdmin(ctx); const set = Object.fromEntries((await ctx.env.DB.prepare('SELECT * FROM prices').all()).results.map(x => [x.product, x]));
    return json({ features: FEATURES, products: Object.entries(CATALOG).map(([key, c]) => { const s = set[key] || {}; return { key, name: c.name, offer: c.offer, free: !!c.free, quote: !!c.quote, subscription: c.mode === 'subscription', includes: INCLUDES[key] || null,
      pence: s.amount_pence ?? null, available: s.available == null ? 1 : s.available, note: s.note || '', updatedAt: s.updated_at || null, checkout: !!ctx.env['STRIPE_PRICE_' + key.toUpperCase().replace(/-/g, '_')] }; }) });
  });
  r.on('PUT', '/api/admin/prices/:key', async (ctx, p) => {
    requireAdmin(ctx); const key = oneOf(p.key, Object.keys(CATALOG), 'Product'), b = await readJson(ctx.req);
    const pence = b.price === '' || b.price == null ? null : Math.round(Number(b.price) * 100);
    if (pence != null && !(pence >= 0 && pence <= 10000000)) throw bad('Enter a price in pounds, for example 495 or 495.00, or leave it empty for "price on request".');
    if (CATALOG[key].free && pence) throw bad('The Free Health Check is free.');
    const note = b.note ? str(b.note, 'Note', { max: 200 }) : null, avail = b.available === false || b.available === 0 ? 0 : 1;
    await ctx.env.DB.prepare('INSERT INTO prices (product,amount_pence,currency,available,note,updated_at,updated_by) VALUES (?,?,?,?,?,?,?) ON CONFLICT(product) DO UPDATE SET amount_pence=excluded.amount_pence, available=excluded.available, note=excluded.note, updated_at=excluded.updated_at, updated_by=excluded.updated_by')
      .bind(key, CATALOG[key].free ? 0 : pence, 'gbp', avail, note, now(), ctx.user.id).run();
    // with Stripe connected, the matching Stripe product and price are created here (never changed: a new price is a new one)
    let checkout = null; const c = CATALOG[key];
    if (ctx.env.STRIPE_SECRET_KEY && pence > 0 && !c.free && !c.quote) {
      const row = await ctx.env.DB.prepare('SELECT * FROM prices WHERE product=?').bind(key).first();
      if (row.stripe_price && row.stripe_amount === pence) checkout = 'unchanged';
      else { let prod = row.stripe_product;
        if (!prod) prod = (await stripe(ctx.env, 'POST', '/v1/products', { name: c.name, description: c.what, metadata: { product: key } }, `product-${key}`)).id;
        const pr = await stripe(ctx.env, 'POST', '/v1/prices', { product: prod, currency: 'gbp', unit_amount: pence, ...(c.mode === 'subscription' ? { recurring: { interval: 'month', interval_count: 3 } } : {}), metadata: { product: key } }, `price-${key}-${pence}-${c.mode || 'payment'}`);
        await ctx.env.DB.prepare('UPDATE prices SET stripe_product=?, stripe_price=?, stripe_amount=? WHERE product=?').bind(prod, pr.id, pence, key).run(); checkout = 'created'; }
      forgetSettings();
    }
    await audit(ctx.env, ctx, 'price.set', { detail: `${key}: ${pence == null ? 'on request' : pence} ${avail ? 'available' : 'not offered'}${checkout ? '; Stripe price ' + checkout : ''}` });
    return json({ ok: true, checkout });
  });

  // ---- customers: activity at a glance --------------------------------------------------------------------------------
  r.on('GET', '/api/admin/customers', async ctx => {
    requireAdmin(ctx);
    const rows = (await ctx.env.DB.prepare(`SELECT u.id, u.email, u.name, u.created_at, u.email_verified_at, u.disabled_at, u.totp_enabled, o.id org_id, o.name org_name, o.showcase,
      (SELECT max(at) FROM audit a WHERE a.user_id=u.id) last_active, (SELECT count(*) FROM cases c WHERE c.org_id=o.id AND c.example IS NULL) cases,
      (SELECT count(*) FROM orders x WHERE x.org_id=o.id AND x.status='paid') paid_orders
      FROM users u LEFT JOIN memberships m ON m.user_id=u.id LEFT JOIN orgs o ON o.id=m.org_id WHERE u.role='customer' ORDER BY u.created_at DESC LIMIT 1000`).all()).results;
    return json({ customers: rows, paying: new Set(rows.filter(x => !x.showcase && x.paid_orders > 0).map(x => x.org_id)).size });
  });
}

// What the public website and the portal show (no sign-in): prices the owner set, and whether each product is offered.
export function publicPriceRoutes(r) {
  r.on('GET', '/api/prices', async ctx => {
    const set = Object.fromEntries((await ctx.env.DB.prepare('SELECT product, amount_pence, available, note FROM prices').all()).results.map(x => [x.product, x]));
    return json({ prices: Object.entries(CATALOG).map(([key, c]) => { const s = set[key] || {}; return { key, name: c.name, offer: c.offer, what: c.what, free: !!c.free, subscription: c.mode === 'subscription',
      available: s.available == null ? true : !!s.available, price: c.free ? 0 : s.amount_pence == null ? null : s.amount_pence / 100, note: s.note || '', currency: 'GBP' }; }) },
      200, { 'Cache-Control': 'public, max-age=60' });
  });
}
