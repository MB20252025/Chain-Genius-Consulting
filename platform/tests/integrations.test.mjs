// portal-vars: APP_URL= RESEND_API_KEY=re_test_local MAIL_FROM=reports@chain.test MAIL_REPLY_TO=help@chain.test RESEND_API_BASE=http://127.0.0.1:8697 STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:8696 STRIPE_PRICE_DIAGNOSTIC_STOCK=price_ds STRIPE_PRICE_QUARTERLY_STOCK=price_qs STRIPE_PRICE_FINDINGS_REVIEW=price_usd
// Integrations ready for live accounts (owner brief 13 Dec 2026, "first live customers"), on the real Workers runtime with
// local stand-ins for Resend (email) and Stripe (payments): no real provider is contacted and nothing is charged.
// The portal records its own address when APP_URL is not set; emails carry an idempotency key and are retried after a
// failure; customers' messages are acknowledged; "Check connections" verifies email and every price and never reports a
// problem as connected; payments keep their invoice and receipt; refunds in part and in full; each subscription renewal is
// a payment record; cancellations are told to the customer.
import crypto from 'node:crypto'; import http from 'node:http';
const BASE = process.env.PORTAL_URL, WHSEC = 'whsec_test_local';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 600))); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    return { status: r.status, data: await r.json().catch(() => ({})) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(s) { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const sign = body => { const t = Math.floor(Date.now() / 1000); return `t=${t},v1=${crypto.createHmac('sha256', WHSEC).update(`${t}.${body}`).digest('hex')}`; };
let evn = 0; const hook = async (type, object, id) => { const body = JSON.stringify({ id: id || 'evt_i' + (++evn), type, data: { object } });
  const r = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sign(body) }, body }); return { status: r.status, data: await r.json().catch(() => ({})) }; };

// ---- stand-ins: Resend on 8697 (its reply can be switched to fail), Stripe on 8696 ----------------------------------------
const mails = []; let mailMode = 'ok';
const resend = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { const j = JSON.parse(b || '{}'); mails.push({ key: q.headers['idempotency-key'], auth: q.headers.authorization, ...j });
  s.setHeader('Content-Type', 'application/json'); if (mailMode === 'down') { s.statusCode = 503; return s.end('{"message":"temporarily unavailable"}'); }
  if (mailMode === 'invalid') { s.statusCode = 422; return s.end('{"message":"invalid to address"}'); } s.end(JSON.stringify({ id: 'em_' + mails.length })); }); });
const scalls = []; let sn = 0;
const PRICES = { price_ds: { active: true, currency: 'gbp', unit_amount: 12345, recurring: null }, price_qs: { active: true, currency: 'gbp', unit_amount: 11111, recurring: { interval: 'month', interval_count: 3 } }, price_usd: { active: true, currency: 'usd', unit_amount: 999, recurring: null } };
const stripe = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { scalls.push(q.method + ' ' + q.url); s.setHeader('Content-Type', 'application/json'); sn++; let m;
  if (q.url === '/v1/checkout/sessions') return s.end(JSON.stringify({ id: 'cs_i' + sn, url: 'https://checkout.stripe.test/' + sn }));
  if ((m = q.url.match(/^\/v1\/prices\/(\w+)$/)) && PRICES[m[1]]) return s.end(JSON.stringify({ id: m[1], ...PRICES[m[1]] }));
  if ((m = q.url.match(/^\/v1\/invoices\/(\w+)$/))) return s.end(JSON.stringify({ id: m[1], hosted_invoice_url: 'https://invoice.stripe.test/' + m[1] }));
  if ((m = q.url.match(/^\/v1\/payment_intents\/(\w+)\?expand\[\]=latest_charge$/))) return s.end(JSON.stringify({ id: m[1], latest_charge: { receipt_url: 'https://receipt.stripe.test/' + m[1] } }));
  s.statusCode = 404; s.end('{"error":{"message":"No such object"}}'); }); });
await new Promise(r => resend.listen(8697, '127.0.0.1', r)); await new Promise(r => stripe.listen(8696, '127.0.0.1', r));

const anon = new Client(), admin = new Client(), cust = new Client(), PW = 'correct horse battery staple', outbox = async () => (await admin.get('/api/admin/outbox')).data.outbox;
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await admin.post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' }); await admin.post('/api/auth/mfa/enable', { code: totp((await admin.post('/api/auth/mfa/setup')).data.secret) });

// ---- 1. the portal's own address ------------------------------------------------------------------------------------------
let sys = (await admin.get('/api/admin/system')).data;
ok(sys.integrations && sys.integrations.site === BASE && sys.integrations.fixedAddress === false, 'I1 with no APP_URL set, the portal records its own address from the first visit (used by scheduled builds and emails)', sys.integrations);

// ---- 2. email through the provider --------------------------------------------------------------------------------------
await anon.post('/api/auth/register', { name: 'Pat', business: 'Paws (fictional)', email: 'pat@paws.test', password: PW });
let ob = await outbox(), ver = ob.find(m => m.to_email === 'pat@paws.test' && /verify\.html#/.test(m.body)), sent = mails.find(m => m.key === (ver && ver.id));
ok(ver && ver.sent_at && sent && sent.from === 'reports@chain.test' && sent.reply_to === 'help@chain.test' && sent.to[0] === 'pat@paws.test' && sent.auth === 'Bearer re_test_local', 'M1 account verification email sent through the provider: sender, reply-to address, and the outbox id as its idempotency key', { ver, sent });
ok(sent && sent.text.includes(BASE + '/verify.html#'), 'M2 the link in the email uses the recorded portal address');
await anon.post('/api/auth/verify', { token: ver.body.match(/verify\.html#([\w-]+)/)[1] });
await cust.post('/api/auth/login', { email: 'pat@paws.test', password: PW }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });
const org = (await cust.get('/api/auth/me')).data.orgs[0].id;

mailMode = 'down'; const r1 = await cust.post('/api/requests', { type: 'question', message: 'Can you include our second warehouse?' });
ob = await outbox(); const ack = ob.find(m => m.to_email === 'pat@paws.test' && m.subject.includes(r1.data.id));
ok(r1.status === 201 && ack && /reference r_/.test(ack.body) && ack.body.includes('second warehouse') && /under Messages/.test(ack.body), 'M3 a customer message is acknowledged by email with its reference and their words', ack);
ok(ack && !ack.sent_at && /HTTP 503/.test(ack.error) && ob.some(m => m.to_email === 'consultant@example.test' && /New question request/.test(m.subject)), 'M4 the provider being down is recorded on the email (not lost), and the consultant is still told', ack);
let rr = (await admin.post('/api/test/mail-retry', { at: new Date().toISOString() })).data;
ok(rr.retried === 0, 'M5 a failed email is not retried straight away (it waits 5 minutes first)', rr);
mailMode = 'ok'; const keysBefore = mails.filter(m => m.key === ack.id).length;
rr = (await admin.post('/api/test/mail-retry', { at: new Date(Date.now() + 6 * 60000).toISOString() })).data;
ob = await outbox(); const ack2 = ob.find(m => m.id === ack.id);
ok(rr.sent >= 2 && ack2.sent_at && !ack2.error && mails.filter(m => m.key === ack.id).length === keysBefore + 1, 'M6 after 5 minutes the scheduled task retries it with the same idempotency key, and it is delivered', { rr, ack2 });
mailMode = 'invalid'; await cust.post('/api/requests', { type: 'support', message: 'Second message' }); mailMode = 'ok';
rr = (await admin.post('/api/test/mail-retry', { at: new Date(Date.now() + 3600000).toISOString() })).data;
ob = await outbox(); const bad = ob.find(m => m.to_email === 'pat@paws.test' && /HTTP 422/.test(m.error || ''));
ok(bad && !bad.sent_at && rr.retried === 0, 'M7 an address the provider says is invalid is not retried (shown as not delivered)', { bad, rr });
sys = (await admin.get('/api/admin/system')).data;
ok(sys.integrations.email.configured && sys.integrations.email.unsent >= 1 && sys.integrations.email.gaveUp >= 1, 'M8 the System page counts emails not delivered', sys.integrations.email);

// ---- 3. "Check connections": verified, or not, never assumed ----------------------------------------------------------------
ok(!sys.integrations.email.lastCheck && !sys.integrations.payments.lastCheck && sys.integrations.payments.mode === 'test' && sys.integrations.payments.pricesSet === 3, 'C1 before any check: keys set (test mode, 3 of the products priced) but nothing verified', sys.integrations.payments);
let ck = (await admin.post('/api/admin/integrations/check')).data;
ok(ck.email && ck.email.ok && mails.some(m => m.subject === 'Chain Genius: email check' && m.to[0] === 'consultant@example.test'), 'C2 the email check sends a real test email to the consultant and reports it verified', ck.email);
ok(ck.payments && ck.payments.ok === false && /Findings Review: price in USD, not GBP/.test(ck.payments.detail) && /SCIE Diagnostic: Stock £123\.45/.test(ck.payments.detail) && /every 3 months/.test(ck.payments.detail) && /Test keys/.test(ck.payments.detail), 'C3 the payment check verifies each price and refuses one in dollars: payments are NOT shown as verified', ck.payments);
PRICES.price_usd.currency = 'gbp'; ck = (await admin.post('/api/admin/integrations/check')).data;
ok(ck.payments.ok && /No payment notification received yet/.test(ck.payments.detail), 'C4 with every price correct the check passes, and says a test purchase is still needed to prove the webhook', ck.payments);
sys = (await admin.get('/api/admin/system')).data;
ok(/^OK: /.test(sys.integrations.payments.lastCheck.detail) && /^OK: /.test(sys.integrations.email.lastCheck.detail), 'C5 the last check and its time are kept for the System page');

// ---- 4. payments: invoice and receipt, refunds, renewals, cancellation -----------------------------------------------------
let co = (await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' })).data, oid = co.order, sess = 'cs_i' + co.url.split('/').pop();
let h = await hook('checkout.session.completed', { id: sess, client_reference_id: oid, payment_status: 'paid', amount_total: 12345, currency: 'gbp', payment_intent: 'pi_one', customer: 'cus_1', invoice: 'in_one', metadata: { order: oid, org, product: 'diagnostic-stock' } });
let bill = (await cust.get('/api/billing')).data, ord = bill.orders.find(o => o.id === oid);
ok(h.data.handled && ord.status === 'paid' && ord.amount_pence === 12345 && !ord.invoice_url, 'P1 paid: the provider\'s invoice reference is kept as a reference, not shown as a link', ord);
ob = await outbox(); ok(ob.some(m => m.to_email === 'pat@paws.test' && m.subject === 'Payment received: SCIE Diagnostic: Stock'), 'P2 payment confirmation emailed');
const callsBefore = scalls.length; let docs = (await cust.get(`/api/billing/orders/${oid}/documents`)).data;
ok(docs.invoice === 'https://invoice.stripe.test/in_one' && docs.receipt === 'https://receipt.stripe.test/pi_one' && scalls.length === callsBefore + 2, 'P3 receipt and invoice fetched from the provider when the customer asks for them', docs);
docs = (await cust.get(`/api/billing/orders/${oid}/documents`)).data;
ok(docs.invoice && scalls.length === callsBefore + 2, 'P4 then kept: asking again does not call the provider');
{ const other = new Client(); await anon.post('/api/auth/register', { name: 'Sam', business: 'Other (fictional)', email: 'sam@other.test', password: PW });
  await other.post('/api/auth/login', { email: 'sam@other.test', password: PW }); const x = await other.get(`/api/billing/orders/${oid}/documents`);
  ok(x.status === 404, 'P5 another business cannot see this payment\'s receipt'); }
h = await hook('charge.refunded', { payment_intent: 'pi_one', amount: 12345, amount_refunded: 2000, refunded: false, currency: 'gbp' });
bill = (await cust.get('/api/billing')).data; ord = bill.orders.find(o => o.id === oid);
ok(h.data.handled === 'refunded in part' && ord.status === 'paid' && ord.refunded_pence === 2000 && bill.entitlements.some(e => e.product === 'diagnostic-stock' && e.status === 'active'), 'P6 a refund in part: still paid, £20.00 back recorded, the purchase still usable', { h: h.data, ord });
ob = await outbox(); ok(ob.some(m => m.to_email === 'pat@paws.test' && /partial refund of £20\.00/.test(m.body)), 'P7 the customer is told about the partial refund');
{ const bz = (await admin.get('/api/admin/business')).data; ok(bz.payIssues.some(o => o.id === oid && o.refunded_pence === 2000), 'P7b the owner sees the refund under payment problems', bz.payIssues); }
h = await hook('charge.refunded', { payment_intent: 'pi_one', amount: 12345, amount_refunded: 12345, refunded: true, currency: 'gbp' });
bill = (await cust.get('/api/billing')).data; ord = bill.orders.find(o => o.id === oid);
ok(h.data.handled === 'refunded' && ord.status === 'refunded' && !bill.entitlements.some(e => e.product === 'diagnostic-stock' && e.status === 'active'), 'P8 refunded in full: the order is refunded and the unused purchase cancelled', { h: h.data, ord });

{ const no = await cust.post('/api/billing/checkout', { product: 'quarterly-stock' }); ok(no.status === 400 && no.data.code === 'renewal_agreement_required', 'the Quarterly Review is never bought without agreeing to the renewal', no.data); }
co = (await cust.post('/api/billing/checkout', { product: 'quarterly-stock', agreeRenewal: true })).data; const qid = co.order, meta = { org, product: 'quarterly-stock', order: qid };
await hook('checkout.session.completed', { id: 'cs_i' + co.url.split('/').pop(), client_reference_id: qid, payment_status: 'paid', amount_total: 11111, currency: 'gbp', customer: 'cus_1', subscription: 'sub_1', invoice: 'in_s1', metadata: meta });
await hook('invoice.paid', { id: 'in_s1', subscription: 'sub_1', billing_reason: 'subscription_create', amount_paid: 11111, currency: 'gbp', customer: 'cus_1', hosted_invoice_url: 'https://invoice.stripe.test/in_s1', subscription_details: { metadata: meta }, lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 90 * 86400 } }] } });
bill = (await cust.get('/api/billing')).data;
ok(bill.orders.filter(o => o.product === 'quarterly-stock').length === 1 && bill.orders.find(o => o.id === qid).invoice_url === 'https://invoice.stripe.test/in_s1' && bill.subscriptions.some(s => s.status === 'active'), 'P9 subscription started: one payment record (with its invoice), the subscription active', bill.orders);
const renew = { id: 'in_s2', subscription: 'sub_1', billing_reason: 'subscription_cycle', amount_paid: 11111, currency: 'gbp', customer: 'cus_1', payment_intent: 'pi_s2', hosted_invoice_url: 'https://invoice.stripe.test/in_s2', subscription_details: { metadata: meta }, lines: { data: [{ period: { end: Math.floor(Date.now() / 1000) + 180 * 86400 } }] } };
await hook('invoice.paid', renew, 'evt_renew'); await hook('invoice.paid', renew, 'evt_renew'); await hook('invoice.paid', renew, 'evt_renew_resent');
bill = (await cust.get('/api/billing')).data; const qs = bill.orders.filter(o => o.product === 'quarterly-stock');
ok(qs.length === 2 && qs.some(o => o.invoice_url === 'https://invoice.stripe.test/in_s2' && o.status === 'paid' && o.amount_pence === 11111), 'P10 each renewal is its own payment record with its invoice, even when the provider sends the notice more than once', qs);
ob = await outbox(); ok(ob.filter(m => m.to_email === 'pat@paws.test' && /subscription payment of £111\.11/.test(m.body)).length === 1, 'P11 the renewal is confirmed to the customer once');
await hook('charge.succeeded', { payment_intent: 'pi_s2', receipt_url: 'https://receipt.stripe.test/pi_s2' });
bill = (await cust.get('/api/billing')).data; ok(bill.orders.find(o => o.invoice_url === 'https://invoice.stripe.test/in_s2').receipt_url === 'https://receipt.stripe.test/pi_s2', 'P12 the provider\'s receipt is recorded when it arrives');
await hook('customer.subscription.deleted', { id: 'sub_1', status: 'canceled' });
bill = (await cust.get('/api/billing')).data; ob = await outbox();
ok(bill.subscriptions.find(s => s.id === 'sub_1').status === 'cancelled' && ob.some(m => m.to_email === 'pat@paws.test' && /^Subscription ended/.test(m.subject)), 'P13 a cancelled subscription is recorded and the customer told');
sys = (await admin.get('/api/admin/system')).data; ok(sys.integrations.payments.lastWebhook, 'P14 the System page shows when the last payment notification arrived');

resend.close(); stripe.close();
// Quarterly renewal (20 Dec 2026): a reminder before it is charged, and a failed renewal payment visible to customer and owner
{ const subId = (await admin.get('/api/admin/payments')).data.subscriptions?.[0]?.id || 'sub_test_renewal';
  const meta = { subscription_details: { metadata: { org: (await cust.get('/api/auth/me')).data.orgs[0].id, product: 'quarterly-stock' } } };
  let h = await hook('invoice.upcoming', Object.assign({ id: 'in_upcoming_1', subscription: subId, amount_due: 39900, currency: 'gbp', next_payment_attempt: 1798761600 }, meta));
  let ob2 = await outbox(); ok(h.data.handled === 'renewal reminder sent' && ob2.some(m => m.to_email === 'pat@paws.test' && /Renewal reminder/.test(m.subject) && /renews on 2027-01-01 for £399\.00/.test(m.body) && /before that date/.test(m.body)), 'P20 a reminder is emailed before a renewal is charged, with the date, the amount and how to stop it', h.data);
  h = await hook('invoice.payment_failed', Object.assign({ id: 'in_failed_1', subscription: subId, amount_due: 39900, currency: 'gbp', attempt_count: 1 }, meta));
  ob2 = await outbox(); const bz2 = (await admin.get('/api/admin/business')).data;
  ok(h.data.handled === 'renewal payment failed' && ob2.some(m => m.to_email === 'pat@paws.test' && /Payment not taken/.test(m.subject) && /Manage subscription, cards and invoices/.test(m.body)) && bz2.payIssues.some(o => o.status === 'failed' && o.product === 'quarterly-stock'), 'P21 a failed renewal payment is told to the customer (how to fix or cancel) and listed for the owner under payment problems', [h.data, bz2.payIssues.map(o => o.status + ' ' + o.product)]);
  h = await hook('invoice.payment_failed', Object.assign({ id: 'in_failed_1', subscription: subId, amount_due: 39900, currency: 'gbp', attempt_count: 2 }, meta), 'evt_retry_2');
  ok((await outbox()).filter(m => /Payment not taken/.test(m.subject)).length === 1 && (await admin.get('/api/admin/business')).data.payIssues.filter(o => o.status === 'failed' && o.product === 'quarterly-stock').length === 1, 'P22 a retry that fails again adds no second email and no second record'); }
console.log(`integrations: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
