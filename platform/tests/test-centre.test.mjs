// portal-vars: STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:8692 STRIPE_PRICE_DIAGNOSTIC_STOCK=price_ds APP_URL=https://chain.example.test ADMIN_EMAIL=owner@chain.test
// Product Test Centre (owner approval 27 Dec 2026), end to end on the real Workers runtime against a local stand-in for
// api.stripe.com (signed webhooks as Stripe sends them; no real account, no money). PROPOSED extension suite: separate from the
// approved platform baseline until the owner approves it.
//   - owner-only: customers and signed-out visitors get nothing; the test cookie does nothing without the owner's own session;
//   - the test business has no usable password, cannot sign in or reset one; the owner opens it, and returns without signing in;
//   - in the test business every package costs £1 (Monitor £1 a month / a year) under a "Chain Genius internal test" product,
//     never a linked price; customers keep the real prices and linked-price checkout, and can never reach the £1 price;
//   - order, signed webhook, entitlement and refund on the normal code; a Monitor test subscription is set not to renew at once;
//   - one unfinished test per package; test payments marked, kept, and left out of revenue and customer statistics; audit test.*;
//   - the Free Health Check allowance can be started again for the test business only.
import crypto from 'node:crypto'; import http from 'node:http';
const BASE = process.env.PORTAL_URL, WHSEC = 'whsec_test_local';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 600))); };

// ---- the Stripe stand-in: records every request ----------------------------------------------------------------------------
const S = { calls: [], subs: {} }; let n = 0;
const srv = http.createServer((req, res) => { let body = ''; req.on('data', d => body += d); req.on('end', () => {
  const f = Object.fromEntries(new URLSearchParams(body)), u = new URL(req.url, 'http://x'), send = (j, st = 200) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  S.calls.push({ method: req.method, path: u.pathname, f, idem: req.headers['idempotency-key'] || null }); let m;
  if (u.pathname === '/v1/checkout/sessions') return send({ id: 'cs_' + (++n), url: 'https://checkout.stripe.test/' + n });
  if ((m = u.pathname.match(/^\/v1\/subscriptions\/(\w+)$/)) && req.method === 'GET') { const x = S.subs[m[1]] || {}; return send({ id: m[1], status: 'active', latest_invoice: { id: x.inv, status: 'paid', payment_intent: x.pi, amount_paid: x.amount, charge: { amount_refunded: x.refunded || 0 } } }); }
  if ((m = u.pathname.match(/^\/v1\/subscriptions\/(\w+)$/))) return send({ id: m[1], status: req.method === 'DELETE' ? 'canceled' : 'active', cancel_at_period_end: f.cancel_at_period_end === 'true' });
  if (u.pathname === '/v1/refunds') return send({ id: 're_' + (++n), status: 'succeeded', amount: +f.amount });
  send({ error: { message: 'not in the stand-in' } }, 404); }); });
await new Promise(r => srv.listen(8692, '127.0.0.1', r));

// a browser: keeps every cookie it is given (the owner's session and the Test Centre cookie are separate cookies)
class C { constructor() { this.jar = {}; }
  get cookie() { return Object.entries(this.jar).map(([k, v]) => k + '=' + v).join('; '); }
  async req(mt, p, b, raw) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (b !== undefined && !raw) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + p, { method: mt, headers: h, body: b === undefined ? undefined : raw ? b : JSON.stringify(b) });
    for (const sc of r.headers.getSetCookie ? r.headers.getSetCookie() : [r.headers.get('set-cookie')].filter(Boolean)) { const [kv] = sc.split(';'), i = kv.indexOf('='), k = kv.slice(0, i), v = kv.slice(i + 1);
      if (!v || /Max-Age=0/i.test(sc)) delete this.jar[k]; else this.jar[k] = v; }
    return { status: r.status, data: await r.json().catch(() => ({})) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), mm = Buffer.alloc(8); mm.writeUInt32BE(Math.floor(st / 2 ** 32), 0); mm.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(mm).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
const sign = (b, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac('sha256', WHSEC).update(`${t}.${b}`).digest('hex')}`;
const hook = async ev => { const b = JSON.stringify(ev); const r = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sign(b) }, body: b }); return { status: r.status, data: await r.json().catch(() => ({})) }; };
let ev = 0; const sec = ms => Math.floor(ms / 1000);
const paid = (order, extra = {}) => hook({ id: 'evt_' + (++ev), type: 'checkout.session.completed', data: { object: { id: 'cs_x' + ev, client_reference_id: order, payment_status: 'paid', amount_total: 100, currency: 'gbp', metadata: { order }, ...extra } } });
const invoicePaid = (sub, org, plan, start, end) => hook({ id: 'evt_' + (++ev), type: 'invoice.paid', data: { object: { id: 'in_' + sub, subscription: sub, customer: 'cus_t', billing_reason: 'subscription_create', amount_paid: 100, currency: 'gbp', payment_intent: 'pi_' + sub,
  subscription_details: { metadata: { org, product: plan, test: '1' } }, lines: { data: [{ price: { id: 'price_inline_' + sub }, period: { start: sec(start), end: sec(end) } }] } } } });
const refunded = pi => hook({ id: 'evt_' + (++ev), type: 'charge.refunded', data: { object: { id: 'ch_' + pi, payment_intent: pi, amount: 100, amount_refunded: 100, refunded: true, currency: 'gbp' } } });
const lastCheckout = () => S.calls.filter(c => c.path === '/v1/checkout/sessions').slice(-1)[0];

// ---- people -------------------------------------------------------------------------------------------------------------
const owner = new C(), anon = new C();
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'owner@chain.test', password: 'river lantern orchard 2026', name: 'Owner' });
await owner.post('/api/auth/login', { email: 'owner@chain.test', password: 'river lantern orchard 2026' }); const os = (await owner.post('/api/auth/mfa/setup')).data.secret; await owner.post('/api/auth/mfa/enable', { code: totp(os) });
for (const [k, v] of [['diagnostic-stock', '39.99'], ['diagnostic-manufacturing', '59.99'], ['monitor-monthly', '29.99'], ['monitor-annual', '299.99']]) await owner.put('/api/admin/prices/' + k, { price: v, available: true });
const cust = new C(), cemail = 'alder@fictional.test';
await anon.post('/api/auth/register', { name: 'Alder', business: 'Alder Garden Ltd (fictional)', email: cemail, password: 'customer long passphrase 1' });
{ const u = (await owner.get('/api/admin/customers')).data.customers.find(x => x.email === cemail); await owner.post(`/api/admin/users/${u.id}/verify`);
  await cust.post('/api/auth/login', { email: cemail, password: 'customer long passphrase 1' }); const me = (await cust.get('/api/auth/me')).data; await cust.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); }

// ---- 1. owner-only -------------------------------------------------------------------------------------------------------
let r = await cust.get('/api/admin/test-centre'); const r2 = await anon.get('/api/admin/test-centre'), r3 = await cust.post('/api/admin/test-centre/open'), r4 = await anon.post('/api/admin/test-centre/setup');
ok(r.status === 403 && r2.status === 401 && r3.status === 403 && [401, 403].includes(r4.status), 'T1 a customer or a signed-out visitor cannot see, set up or open the Test Centre', [r.status, r2.status, r3.status, r4.status]);
{ const half = new C(); await half.post('/api/auth/login', { email: 'owner@chain.test', password: 'river lantern orchard 2026' }); r = await half.get('/api/admin/test-centre');
  ok(r.status === 401 || r.status === 403, 'T2 the owner signed in with a password but without the two-step code cannot reach it', r.status); }
r = await owner.get('/api/admin/test-centre'); ok(r.status === 200 && r.data.business === null && r.data.packages.length === 0, 'T3 before set-up: no test business', r.data);
r = await owner.post('/api/admin/test-centre/setup'); const r5 = await owner.post('/api/admin/test-centre/setup');
const tc = (await owner.get('/api/admin/test-centre')).data;
ok(r.status === 200 && r.data.email === 'owner+cgtest@chain.test' && r5.data.existing === true && r5.data.id === r.data.id && tc.business && tc.packages.length === 5,
  'T4 set-up creates one permanent test business (emails to the owner\'s +cgtest address); repeating it changes nothing; five packages listed', [r.data, r5.data]);
const tOrg = r.data.id;

// ---- 2. the test business cannot be signed in to on its own ----------------------------------------------------------------
r = await anon.post('/api/auth/login', { email: 'owner+cgtest@chain.test', password: 'anything at all 12345' });
const outBefore = ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => m.to_email === 'owner+cgtest@chain.test').length;
await anon.post('/api/auth/forgot', { email: 'owner+cgtest@chain.test' });
const outAfter = ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => m.to_email === 'owner+cgtest@chain.test').length;
ok(r.status === 403 || r.status === 401, 'T5 the test business cannot sign in with a password', r.status);
ok(outAfter === outBefore, 'T6 a password-reset request for it sends nothing (it never gets a password of its own)', [outBefore, outAfter]);

// ---- 3. customers keep real prices; the £1 price is unreachable for them -------------------------------------------------
r = await cust.get('/api/catalog'); const P = k => r.data.products.find(p => p.key === k);
ok(P('diagnostic-stock').price === 39.99 && P('diagnostic-manufacturing').price === 59.99 && !r.data.testCentre && P('diagnostic-stock').buy === 'online',
  'T7 a customer sees the real prices (Stock £39.99, Manufacturing £59.99), no test prices', r.data.products.map(p => [p.key, p.price, p.buy]));
r = await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' }); let ck = lastCheckout();
ok(r.status === 200 && ck.f['line_items[0][price]'] === 'price_ds' && !('line_items[0][price_data][unit_amount]' in ck.f) && !ck.f['metadata[test]'],
  'T8 a customer\'s checkout uses the linked live price, never the £1 test line', ck && ck.f);
{ const cOrd = r.data.order; await paid(cOrd, { payment_intent: 'pi_cust', amount_total: 3999 });
  const sale = ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => m.to_email === 'owner@chain.test' && /^New sale: SCIE Diagnostic: Stock/.test(m.subject));
  ok(sale.length === 1 && /Alder Garden Ltd \(fictional\)/.test(sale[0].body) && /£39\.99/.test(sale[0].body), 'T8b a real customer payment emails the owner "New sale" with the business and amount', sale.map(m => m.subject)); }
r = await cust.post('/api/billing/checkout', { product: 'diagnostic-manufacturing' }); ok(r.status === 400 && r.data.code === 'not_online', 'T9 a package without a linked price still cannot be bought by a customer', r.data);
{ const thief = new C(); thief.jar = { ...cust.jar }; // a customer who somehow has a Test Centre cookie: it does nothing without the owner's session
  const o2 = new C(); o2.jar = { ...owner.jar }; await o2.post('/api/admin/test-centre/open'); const tcName = Object.keys(o2.jar).find(k => /cg_t$/.test(k));
  thief.jar[tcName] = o2.jar[tcName]; const me = (await thief.get('/api/auth/me')).data; const anonT = new C(); anonT.jar = { [tcName]: o2.jar[tcName] }; const me2 = (await anonT.get('/api/auth/me')).data;
  ok(tcName && me.user && me.user.email === cemail && !me.testCentre && me2.user === null, 'T10 the Test Centre cookie alone, or beside a customer\'s session, opens nothing', [tcName, me.user && me.user.email, me2]);
  await o2.post('/api/test-centre/return'); }

// ---- 4. the owner opens the customer journey -----------------------------------------------------------------------------
r = await owner.post('/api/admin/test-centre/open'); let me = (await owner.get('/api/auth/me')).data; const meOwner = (await owner.get('/api/auth/me?area=owner')).data, adm = await owner.get('/api/admin/test-centre');
ok(r.status === 200 && me.user.email === 'owner+cgtest@chain.test' && me.testCentre === true && me.orgs[0].id === tOrg && meOwner.user.email === 'owner@chain.test' && adm.status === 200,
  'T11 opened: customer pages act as the test business (marked Test Centre); the owner pages still act as the owner, with no second sign-in', [me, meOwner.user]);
r = await owner.post('/api/auth/password', { current: 'x', password: 'another long passphrase 9' }); ok(r.status === 400, 'T12 no password can be set for the test business from inside it', r.data);
r = await owner.get('/api/catalog'); const Q = k => r.data.products.find(p => p.key === k);
ok(r.data.testCentre && Q('diagnostic-stock').price === 1 && Q('diagnostic-manufacturing').price === 1 && Q('diagnostic-manufacturing').buy === 'online' && Q('health-check').price === 0,
  'T13 inside the test business: each paid package shows £1 and can be bought, even without a linked live price', r.data.products.map(p => [p.key, p.price, p.buy]));

// ---- 5. Diagnostic: £1 checkout, webhook, entitlement, refund ---------------------------------------------------------------
r = await owner.post('/api/billing/checkout', { product: 'diagnostic-manufacturing' }); ck = lastCheckout(); const dOrd = r.data.order;
ok(r.status === 200 && ck.f['line_items[0][price_data][unit_amount]'] === '100' && ck.f['line_items[0][price_data][currency]'] === 'gbp' && ck.f['line_items[0][price_data][product_data][name]'] === 'Chain Genius internal test: SCIE Diagnostic: Manufacturing'
  && !('line_items[0][price]' in ck.f) && ck.f['metadata[test]'] === '1' && ck.f.mode === 'payment' && ck.f.customer_email === 'owner+cgtest@chain.test',
  'T14 the test checkout charges £1.00 GBP under "Chain Genius internal test: ..." (no linked price), marked test, receipts to the +cgtest address', ck.f);
r = await owner.post('/api/billing/checkout', { product: 'diagnostic-manufacturing' }); ok(r.data.order === dOrd && r.data.reused, 'T15 a second click returns the same payment page (never two charges)', r.data);
r = await paid(dOrd, { payment_intent: 'pi_dm' }); let st = (await owner.get('/api/admin/test-centre')).data.packages.find(k => k.key === 'diagnostic-manufacturing'); const sd = nm => st.steps.find(s => s.name === nm) || {};
ok(r.status === 200 && sd('Payment confirmed by Stripe (signed webhook)').done && /£1\.00 GBP/.test(sd('Payment confirmed by Stripe (signed webhook)').detail) && sd('Entitlement granted').done && st.result === 'in progress' && !sd('Live price linked').done,
  'T16 after Stripe\'s signed webhook: payment and entitlement shown from the records; still in progress (no report, no refund yet)', st);
r = await owner.post('/api/billing/checkout', { product: 'diagnostic-manufacturing' }); ok(r.status === 400 && r.data.code === 'test_unfinished', 'T17 one unfinished test per package: a new one waits for the refund', r.data);
r = await owner.post(`/api/admin/payments/${dOrd}/refund`, { confirm: 'refund' }); const rf = S.calls.filter(c => c.path === '/v1/refunds').slice(-1)[0];
ok(r.status === 200 && rf.f.payment_intent === 'pi_dm' && rf.f.amount === '100', 'T18 the refund button uses the existing owner refund: £1.00 back on the same payment', [r.data, rf && rf.f]);
await refunded('pi_dm'); st = (await owner.get('/api/admin/test-centre')).data.packages.find(k => k.key === 'diagnostic-manufacturing');
ok(sd('Refund confirmed by Stripe').done, 'T19 the refund shows as confirmed only after Stripe\'s refund event', st.steps);

// ---- 6. Monitor monthly and annual: £1 recurring, set not to renew at once ----------------------------------------------------
for (const [plan, interval, sub] of [['monitor-monthly', 'month', 'sub_tm'], ['monitor-annual', 'year', 'sub_ta']]) {
  r = await owner.post('/api/billing/checkout', { product: plan }); const noAgree = r; r = await owner.post('/api/billing/checkout', { product: plan, agreeRenewal: true }); ck = lastCheckout(); const ord = r.data.order;
  ok(noAgree.status === 400 && r.status === 200 && ck.f.mode === 'subscription' && ck.f['line_items[0][price_data][unit_amount]'] === '100' && ck.f['line_items[0][price_data][recurring][interval]'] === interval
    && ck.f['subscription_data[metadata][test]'] === '1' && ck.f['subscription_data[metadata][product]'] === plan, `T20 ${plan}: the renewal agreement is still required; then £1 a ${interval} under the internal test product`, ck.f);
  S.subs[sub] = { inv: 'in_' + sub, pi: 'pi_' + sub, amount: 100 };
  const before = S.calls.length; await paid(ord, { subscription: sub, customer: 'cus_t', amount_total: 100 });
  const stop = S.calls.slice(before).find(c => c.path === '/v1/subscriptions/' + sub && c.method === 'POST');
  const t0 = Date.now(); await invoicePaid(sub, tOrg, plan, t0, t0 + (interval === 'year' ? 365 : 30) * 864e5);
  st = (await owner.get('/api/admin/test-centre')).data.packages.find(k => k.key === plan);
  ok(stop && stop.f.cancel_at_period_end === 'true' && sd('Subscription created, set not to renew').done && sd('Monthly refresh granted').done,
    `T21 ${plan}: straight after payment Stripe is told to end it at the period end (no renewal); the first refresh is granted`, [stop && stop.f, st.steps]);
  { const k = await owner.post('/api/billing/monitor/resume'), w = await owner.post('/api/billing/monitor/switch', { to: plan === 'monitor-monthly' ? 'monitor-annual' : 'monitor-monthly' });
    ok(k.status === 400 && k.data.code === 'test_no_renewal' && w.status === 400 && w.data.code === 'test_no_renewal', `T22b ${plan}: a Test Centre subscription cannot be set to renew again or switched`, [k.data, w.data]); }
  const bill = (await owner.get('/api/billing')).data; ok(bill.subscriptions.some(s => s.id === sub && s.cancel_at_period_end), `T22 ${plan}: the subscription record says it ends at the period end`, bill.subscriptions);
  { const n0 = S.calls.length; await hook({ id: 'evt_' + (++ev), type: 'customer.subscription.updated', data: { object: { id: sub, status: 'active', cancel_at_period_end: false, items: { data: [] } } } });
    const again = S.calls.slice(n0).find(c => c.path === '/v1/subscriptions/' + sub && c.method === 'POST' && c.f.cancel_at_period_end === 'true'), b2 = (await owner.get('/api/billing')).data;
    ok(again && b2.subscriptions.some(s => s.id === sub && s.cancel_at_period_end) && !b2.manage, `T22c ${plan}: if Stripe reports it set to renew again, it is set back to end; Stripe's manage pages are not offered`, [!!again, b2.manage]); }
  r = await owner.post(`/api/admin/subscriptions/${sub}/refund`, { mode: 'end', confirm: 'refund and end' });
  const del = S.calls.find(c => c.path === '/v1/subscriptions/' + sub && c.method === 'DELETE'), rr = S.calls.filter(c => c.path === '/v1/refunds').slice(-1)[0];
  await refunded('pi_' + sub); st = (await owner.get('/api/admin/test-centre')).data.packages.find(k => k.key === plan);
  ok(r.status === 200 && rr.f.amount === '100' && del && sd('Subscription ended').done && sd('Refund confirmed by Stripe').done, `T23 ${plan}: "refund in full and end" refunds £1.00 and ends it in Stripe`, [r.data, st.steps]);
}

{ const sales = ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => /^New sale/.test(m.subject));
  ok(sales.length === 1, 'T23b Test Centre purchases never email the owner as sales (only the one real customer sale)', sales.map(m => m.subject));
  await hook({ id: 'evt_' + (++ev), type: 'invoice.payment_failed', data: { object: { id: 'in_fail1', subscription: 'sub_real1', customer: 'cus_r', amount_due: 2999, currency: 'gbp', attempt_count: 1, subscription_details: { metadata: { org: tOrg, product: 'monitor-monthly' } }, lines: { data: [] } } } });
  const fails = ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => m.to_email === 'owner@chain.test' && /^Renewal payment failed/.test(m.subject));
  ok(fails.length === 1 && /£29\.99/.test(fails[0].body), 'T23c a failed renewal payment emails the owner once (first attempt)', fails.map(m => m.subject)); }
// ---- 7. records and statistics ---------------------------------------------------------------------------------------------
const pay = (await owner.get('/api/admin/payments')).data, biz = (await owner.get('/api/admin/business')).data, cs = (await owner.get('/api/admin/customers')).data;
const tests = pay.payments.filter(p => p.org_id === tOrg);
ok(tests.length >= 3 && tests.every(p => p.test === 1 || p.test === true), 'T24 test payments are kept in the payment records and marked Test', tests.map(p => [p.product, p.status, p.test]));
ok((pay.totals || []).reduce((x, t) => x + (t.pence || 0), 0) === 3999 && biz.payingCustomers === 1 && cs.paying === 1 && biz.customers === 1,
  'T25 only the real customer\'s £39.99 counts in totals, revenue and paying customers; test payments and renewal records of the test business do not, and it is not a customer', [pay.totals, biz.payingCustomers, biz.customers, cs.paying]);
const aud = ((await owner.get('/api/admin/audit')).data.audit || (await owner.get('/api/admin/audit')).data.entries || []).map(a => a.action);
ok(['test.business_created', 'test.journey_opened', 'test.checkout_started', 'test.renewal_stopped'].every(a => aud.includes(a)), 'T26 the audit records each Test Centre action (test.*)', aud.filter(a => /^test\./.test(a)));

// ---- 8. Free Health Check, return and sign-out ------------------------------------------------------------------------------
const sendHC = async () => { const c = (await owner.post('/api/cases', { package: 'health-check' })).data.id; await owner.req('POST', `/api/cases/${c}/files?name=stock.csv`, Buffer.from('SKU,On hand\nHG-1,4\n'), true); return owner.post(`/api/cases/${c}/submit`, {}); };
const h1 = await sendHC(), h2 = await sendHC(); await owner.post('/api/admin/test-centre/reset-free'); const h3 = await sendHC();
ok(h1.status === 200 && h2.status !== 200 && h3.status === 200, 'T27 the Free Health Check is one per business, and the owner can start it again for the test business', [h1.status, h2.status, h2.data.error, h3.status]);
{ const c = (await cust.post('/api/cases', { package: 'health-check' })).data.id; await cust.req('POST', `/api/cases/${c}/files?name=s.csv`, Buffer.from('SKU,On hand\nA,1\n'), true); const a = await cust.post(`/api/cases/${c}/submit`, {});
  const c2 = (await cust.post('/api/cases', { package: 'health-check' })).data.id; await cust.req('POST', `/api/cases/${c2}/files?name=s.csv`, Buffer.from('SKU,On hand\nA,1\n'), true); const b = await cust.post(`/api/cases/${c2}/submit`, {});
  ok(a.status === 200 && b.status !== 200, 'T28 the reset does not touch customers: a customer still has one Free Health Check', [a.status, b.status]); }
{ const bz = (await owner.get('/api/admin/business?area=owner')).data, F = k => (bz.commercial.funnel.find(f => f.step.startsWith(k)) || {});
  ok(F('Website visitors').value === null && F('Health Checks started').value === 1 && F('Health Checks sent').value === 1 && F('Bought a Diagnostic').value === 1 && F('SCIE Monitor').value === 0
    && bz.subscriptionsActive === 0 && !bz.payIssues.some(p => p.org_id === tOrg) && bz.commercial.sales.length === 1 && bz.commercial.sales[0].pence === 3999,
    'T28b the owner\'s funnel and sales count only the real customer: visitors "not measured", Test Centre subscriptions, refunds and failed payments never counted', { funnel: bz.commercial.funnel, subs: bz.subscriptionsActive, issues: bz.payIssues.map(p => p.org_id === tOrg), sales: bz.commercial.sales }); }
{ const notMon = await anon.post('/api/test/owner-summary?at=2026-12-29T03:17:00Z'), mon = await anon.post('/api/test/owner-summary?at=' + encodeURIComponent(new Date(Date.UTC(2026, 11, 28, 3, 17)).toISOString())), again = await anon.post('/api/test/owner-summary?at=2026-12-28T05:00:00Z');
  const sm = ((await owner.get('/api/admin/outbox?area=owner')).data.outbox || []).filter(m => m.to_email === 'owner@chain.test' && /^Chain Genius weekly summary/.test(m.subject));
  ok(notMon.data.sent === false && mon.data.sent === true && again.data.sent === false && sm.length === 1 && /Not counted|not counted/.test(sm[0].body) && /Payments taken: 1 \(£39\.99\) \(week before: 0\)/.test(sm[0].body) && /Active SCIE Monitor subscriptions: 0 \(0 started, 0 ended this week\)/.test(sm[0].body) && /Free Health Checks sent: 1/.test(sm[0].body),
    'T28c the weekly owner summary goes once each Monday, with real-customer figures only (the £39.99 sale, not the £1 tests)', [notMon.data, mon.data, again.data, sm[0] && sm[0].body.slice(0, 700)]); }
r = await owner.post('/api/auth/logout'); me = (await owner.get('/api/auth/me')).data; const back = (await owner.get('/api/admin/test-centre')).status;
ok(r.data.testCentre === true && me.user && me.user.email === 'owner@chain.test' && !me.testCentre && back === 200, 'T29 signing out inside the test business returns to the owner, still signed in', [r.data, me.user]);
await owner.post('/api/admin/test-centre/open'); r = await owner.post('/api/test-centre/return'); me = (await owner.get('/api/auth/me')).data;
ok(r.data.url === '/admin.html#/test-centre' && me.user.email === 'owner@chain.test', 'T30 "Return to owner area" ends the test business session only', r.data);

{ await owner.post('/api/admin/test-centre/open'); const keep = { ...owner.jar }; await owner.post('/api/auth/logout?area=owner');
  const again = new C(); await again.post('/api/auth/login', { email: 'owner@chain.test', password: 'river lantern orchard 2026' }); await again.post('/api/auth/mfa', { code: totp(os) });
  const tcName = Object.keys(keep).find(k => /cg_t$/.test(k)); again.jar[tcName] = keep[tcName]; const m2 = (await again.get('/api/auth/me')).data;
  ok(m2.user && m2.user.email === 'owner@chain.test' && !m2.testCentre, 'T31 signing out of the owner area ends any open test session: signing in again does not reopen it', m2.user); }
srv.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
