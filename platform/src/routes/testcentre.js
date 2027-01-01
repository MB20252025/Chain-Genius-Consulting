// Product Test Centre (owner approval 27 Dec 2026): a permanent, owner-only way to test each package end to end with a £1 live
// Stripe charge and a refund, through the real customer journey.
//   - One permanent TEST BUSINESS (orgs.test=1). Its customer can only be opened from the owner's own signed-in, two-step session
//     (lib/auth.js loadTestSession): it has no usable password, cannot sign in or reset a password, and works on customer pages
//     only. Every customer check applies to it unchanged.
//   - Checkout from the test business charges £1 (Monitor: £1 a month or a year) under a product named "Chain Genius internal
//     test: ..." instead of the linked live price (routes/billing.js); it does not need that price linked, so every package can be
//     tested before customers can buy it. Order, signed webhook, entitlement, report and refund then run on the normal code. A Monitor test subscription
//     is set to end at its period end as soon as it starts, so it can never renew.
//   - Test orders (orders.test=1) are kept in the financial and audit records, and left out of revenue and customer statistics.
//   - The status below is read only from records the normal code wrote: a step is "done" only when its record exists.
import { json } from '../lib/http.js';
import { requireAdmin, createTestSession, endTestSession } from '../lib/auth.js';
import { hashPassword } from '../lib/crypto.js';
import { randomToken, id, now, bad, notFound } from '../lib/util.js';
import { CATALOG, priceId, paymentsOn } from '../lib/catalog.js';
import { audit } from '../lib/audit.js';
import { TERMS_VERSION } from './auth.js';

export const TEST_BUSINESS = 'Chain Genius Test Centre (owner tests, not a customer)';
export const TEST_PACKAGES = ['health-check', 'diagnostic-stock', 'diagnostic-manufacturing', 'monitor-monthly', 'monitor-annual'];
const alias = email => { const [l, d] = String(email).split('@'); return `${l.split('+')[0]}+cgtest@${d}`; };

async function testBusiness(env) {
  // the Test Centre's own business only (1 Jan 2027): other businesses marked test by the owner (earlier verification accounts)
  // stay test records, visible in the owner area, and never become the business the Test Centre opens or charges £1 to
  const org = await env.DB.prepare('SELECT * FROM orgs WHERE test=1 AND name=? ORDER BY created_at LIMIT 1').bind(TEST_BUSINESS).first(); if (!org) return null;
  const user = await env.DB.prepare("SELECT u.* FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id=? AND u.role='customer' ORDER BY u.created_at LIMIT 1").bind(org.id).first();
  return user ? { org, user } : null;
}
export const isTestOrg = async (env, orgId) => !!(orgId && await env.DB.prepare('SELECT 1 FROM orgs WHERE id=? AND test=1').bind(orgId).first());

// what each package's latest test shows, from the records alone
async function status(env, orgId, key) {
  const D = env.DB, p = CATALOG[key] || {}, free = !!p.free, monitor = p.grants === 'monitor';
  const steps = [], add = (name, done, detail, attention = false) => steps.push({ name, done: !!done, detail: detail || '', attention: !!attention });
  if (!free) add('Live price linked', priceId(env, key), priceId(env, key) ? 'The real price is linked: customers can buy it.' : 'Not linked yet: customers cannot buy it. The £1 test does not need it.');
  const ord = free ? null : await D.prepare('SELECT * FROM orders WHERE org_id=? AND product=? AND test=1 ORDER BY created_at DESC LIMIT 1').bind(orgId, key).first();
  if (!free) {
    add('£1 test checkout started', ord, ord ? `Order ${ord.id}, ${ord.created_at.slice(0, 16).replace('T', ' ')}` : 'Not started.');
    const paid = ord && ord.paid_at && ['paid', 'refunded'].includes(ord.status);
    add('Payment confirmed by Stripe (signed webhook)', paid, paid ? `£${((ord.amount_pence || 0) / 100).toFixed(2)} ${String(ord.currency || '').toUpperCase()} paid ${ord.paid_at.slice(0, 16).replace('T', ' ')}` : ord && ['failed', 'cancelled'].includes(ord.status) ? `Order ${ord.status}.` : '', ord && ['failed', 'cancelled'].includes(ord.status));
  }
  const since = ord && ord.paid_at || '0';
  if (monitor) {
    const sub = ord && ord.provider_subscription ? await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(ord.provider_subscription).first() : null;
    const ent = ord && ord.paid_at ? await D.prepare("SELECT * FROM entitlements WHERE org_id=? AND product='monitor' AND created_at>=? ORDER BY created_at LIMIT 1").bind(orgId, since.slice(0, 16)).first() : null;
    add('Subscription created, set not to renew', sub && sub.cancel_at_period_end, sub ? `${sub.status}${sub.cancel_at_period_end ? ', ends at period end (no renewal)' : ', WILL RENEW: cancel it under Payments'}` : '', sub && !sub.cancel_at_period_end && sub.status === 'active');
    add('Monthly refresh granted', ent, ent ? `${ent.uses_left} of ${ent.uses_total} left, until ${(ent.valid_until || '').slice(0, 10)}` : '');
  } else if (!free) {
    const ent = ord ? await D.prepare('SELECT * FROM entitlements WHERE order_id=? ORDER BY created_at LIMIT 1').bind(ord.id).first() : null;
    add('Entitlement granted', ent, ent ? `${ent.status === 'used' ? 'used by an assessment' : ent.uses_left + ' assessment left'}` : '');
  }
  const pkg = monitor ? 'monitor' : key;
  const c = await D.prepare('SELECT id, status, submitted_at, released_at FROM cases WHERE org_id=? AND package=? AND submitted_at IS NOT NULL AND submitted_at>=? ORDER BY submitted_at DESC LIMIT 1').bind(orgId, pkg, free ? ((await D.prepare("SELECT value FROM settings WHERE name='test_free_reset'").first() || {}).value || '0') : since.slice(0, 16)).first();
  add(monitor ? 'Refresh used: assessment sent' : 'Assessment sent', c, c ? `${c.id}, ${c.status}` : '');
  add('Report released', c && c.released_at, c && c.released_at ? `released ${c.released_at.slice(0, 16).replace('T', ' ')}` : c ? 'waiting for the report and its release (Work)' : '');
  if (!free) {
    const refunded = ord && ((ord.refunded_pence || 0) >= (ord.amount_pence || 1) || ord.status === 'refunded');
    add('Refund confirmed by Stripe', refunded, refunded ? `£${((ord.refunded_pence || ord.amount_pence || 0) / 100).toFixed(2)} refunded` : ord && ord.paid_at ? 'Use the refund button below.' : '');
    if (monitor) { const sub = ord && ord.provider_subscription ? await D.prepare('SELECT status FROM subscriptions WHERE id=?').bind(ord.provider_subscription).first() : null;
      add('Subscription ended', sub && ['canceled', 'cancelled', 'ended'].includes(sub.status), sub ? sub.status : ''); }
  }
  const counted = steps.filter(s => s.name !== 'Live price linked'), done = counted.every(s => s.done), attention = counted.some(s => s.attention);
  return { key, name: p.name || key, free, price: free ? 0 : 1, order: ord ? { id: ord.id, status: ord.status, subscription: ord.provider_subscription || null, refundable: !!(ord.paid_at && ord.status === 'paid' && !((ord.refunded_pence || 0) >= (ord.amount_pence || 1))) } : null,
    result: done ? 'passed' : attention ? 'needs attention' : ord || counted.some(s => s.done) ? 'in progress' : 'not started', steps };
}

export function testCentreRoutes(r) {
  r.on('GET', '/api/admin/test-centre', async ctx => {
    requireAdmin(ctx); const tb = await testBusiness(ctx.env);
    return json({ business: tb ? { id: tb.org.id, name: tb.org.name, email: tb.user.email } : null, payments: paymentsOn(ctx.env) ? 'online' : 'not open',
      packages: tb ? await Promise.all(TEST_PACKAGES.map(k => status(ctx.env, tb.org.id, k))) : [] });
  });
  r.on('POST', '/api/admin/test-centre/setup', async ctx => { // once; repeating it changes nothing
    const u = requireAdmin(ctx), D = ctx.env.DB; let tb = await testBusiness(ctx.env); if (tb) return json({ ok: true, existing: true, id: tb.org.id });
    const oid = id('org_'), uid = id('usr_'), t = now(), email = alias(u.email);
    if (await D.prepare('SELECT 1 FROM users WHERE email=?').bind(email).first()) throw bad(`${email} is already an account: the test business needs its own address.`);
    const pw = await hashPassword(randomToken(48)); // never shown or stored: the test customer has no usable password
    await D.batch([
      D.prepare("INSERT INTO orgs (id,name,status,created_at,test) VALUES (?,?,'active',?,1)").bind(oid, TEST_BUSINESS, t),
      D.prepare("INSERT INTO users (id,email,name,role,pw_hash,pw_salt,pw_iter,pw_v,email_verified_at,created_at,terms_version,terms_accepted_at) VALUES (?,?,?,'customer',?,?,?,?,?,?,?,?)")
        .bind(uid, email, 'Owner (Test Centre)', pw.hash, pw.salt, pw.iter, pw.v, t, t, TERMS_VERSION, t),
      D.prepare("INSERT INTO memberships (user_id,org_id,role,created_at) VALUES (?,?,'owner',?)").bind(uid, oid, t)]);
    await audit(ctx.env, ctx, 'test.business_created', { org: oid, detail: email }); return json({ ok: true, id: oid, email });
  });
  r.on('POST', '/api/admin/test-centre/open', async ctx => { // the owner opens the customer journey as the test business
    requireAdmin(ctx); const tb = await testBusiness(ctx.env); if (!tb) throw notFound('Set up the test business first.');
    if (tb.user.terms_version !== TERMS_VERSION) await ctx.env.DB.prepare('UPDATE users SET terms_version=?, terms_accepted_at=? WHERE id=?').bind(TERMS_VERSION, now(), tb.user.id).run();
    const cookie = await createTestSession(ctx, tb.user);
    await audit(ctx.env, ctx, 'test.journey_opened', { org: tb.org.id }); return json({ ok: true, url: '/dashboard.html' }, 200, { 'Set-Cookie': cookie });
  });
  r.on('POST', '/api/admin/test-centre/reset-free', async ctx => { // the Free Health Check is one per business: this starts it again for the test business only
    requireAdmin(ctx); const tb = await testBusiness(ctx.env); if (!tb) throw notFound('Set up the test business first.'); const t = now();
    await ctx.env.DB.prepare("INSERT INTO settings (name,value,updated_at) VALUES ('test_free_reset',?,?) ON CONFLICT(name) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at").bind(t, t).run();
    await audit(ctx.env, ctx, 'test.free_check_reset', { org: tb.org.id }); return json({ ok: true });
  });
  r.on('POST', '/api/test-centre/return', async ctx => { // from the customer pages: back to the owner area (the owner's session is kept)
    const was = !!ctx.testMode; if (was) await audit(ctx.env, ctx, 'test.journey_closed', {});
    return json({ ok: true, url: '/admin.html#/test-centre', wasTest: was }, 200, { 'Set-Cookie': await endTestSession(ctx) });
  });
}
