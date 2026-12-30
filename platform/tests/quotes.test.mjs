// portal-vars: AUTO_RELEASE=green REVIEW_FIRST_REPORTS=off STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:8698 STRIPE_PRICE_DIAGNOSTIC_STOCK=price_stock STRIPE_PRICE_QUARTERLY_STOCK=price_quarterly STRIPE_PRICE_CONSULTANT_REVIEW=price_review STRIPE_PRICE_FINDINGS_REVIEW=price_findings QC_TODAY=2026-12-13
// Quoted work paid through Stripe (owner decision 23 Dec 2026: keep the enquiry route; the customer agrees the price, then pays
// through Stripe; no invoices, bank transfer or manual payment). On the real Workers runtime with a local stand-in for Stripe
// (signed webhooks exactly as Stripe sends them). Fictional data only. No real payment provider is contacted.
import crypto from 'node:crypto'; import http from 'node:http';
const BASE = process.env.PORTAL_URL, WHSEC = 'whsec_test_local';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    return { status: r.status, data: await r.json().catch(() => ({})) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(s) { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const sign = (body, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac('sha256', WHSEC).update(`${t}.${body}`).digest('hex')}`;
const hook = async ev => { const body = JSON.stringify(ev); const r = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sign(body) }, body }); return { status: r.status, data: await r.json() }; };
const calls = []; let n = 0;
const mock = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { calls.push({ path: q.url, p: Object.fromEntries(new URLSearchParams(b)) }); s.setHeader('Content-Type', 'application/json'); n++;
  if (q.url === '/v1/checkout/sessions') return s.end(JSON.stringify({ id: 'cs_test_q' + n, url: 'https://checkout.stripe.test/q/' + n })); s.statusCode = 404; s.end('{"error":{"message":"unknown"}}'); }); });
await new Promise(r => mock.listen(8698, '127.0.0.1', r));
const anon = new Client(), admin = new Client(), cust = new Client(), other = new Client(), PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await admin.post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' }); await admin.post('/api/auth/mfa/enable', { code: totp((await admin.post('/api/auth/mfa/setup')).data.secret) });
for (const [nm, biz, em] of [['Pat', 'Paws (fictional)', 'pat@paws.test'], ['Olly', 'Other (fictional)', 'olly@other.test']]) { await anon.post('/api/auth/register', { name: nm, business: biz, email: em, password: PW });
  const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === em && /verify\.html#/.test(m.body)); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] }); }
await cust.post('/api/auth/login', { email: 'pat@paws.test', password: PW }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });
await other.post('/api/auth/login', { email: 'olly@other.test', password: PW }); await other.post('/api/auth/terms', { accept: true, version: (await other.get('/api/auth/me')).data.user.termsVersion });
const org = (await admin.get('/api/admin/customers')).data.customers.find(c => c.email === 'pat@paws.test').org_id;

// the enquiry route stays: a quoted service is not bought directly
let r = await cust.post('/api/billing/checkout', { product: 'bespoke-analysis' }); ok(r.status === 400 && r.data.code === 'not_online', 'QT1 a quoted service is not bought directly: the customer is asked to message us (enquiry route kept)', r.data);
r = await cust.get('/api/catalog'); ok(['problem-investigation', 'bespoke-analysis', 'improvement-support', 'custom', 'quarterly-stock', 'quarterly-manufacturing'].every(k => r.data.products.some(p => p.key === k)), 'QT2 the full offering stays listed, including the quoted services and both Quarterly Stock Reviews', r.data.products.map(p => p.key));
// the owner's quote
r = await admin.post(`/api/admin/orgs/${org}/quotes`, { product: 'bespoke-analysis', title: 'Supplier lead-time review (fictional)', description: 'Two days of analysis.', amount: '1250.50', validDays: 14 });
const qid = r.data.quote && r.data.quote.id; ok(r.status === 201 && r.data.quote.price === '£1,250.50' && r.data.quote.status === 'offered', 'QT3 the owner sends a quote: service, price and valid-until date', r.data);
ok((await admin.post(`/api/admin/orgs/${org}/quotes`, { product: 'diagnostic-stock', title: 'x', amount: 10 })).status === 400 && (await admin.post(`/api/admin/orgs/${org}/quotes`, { product: 'bespoke-analysis', title: 'x', amount: 0.5 })).status === 400, 'QT4 only quoted services, and only a sensible price, can be quoted');
ok((await cust.post(`/api/admin/orgs/${org}/quotes`, { product: 'bespoke-analysis', title: 'x', amount: 10 })).status === 403, 'QT5 a customer cannot write a quote');
{ const em = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'pat@paws.test' && /^Your quote/.test(m.subject));
  ok(em && /£1,250\.50/.test(em.body) && /pay online through our payment provider, Stripe/.test(em.body) && !/invoice|bank transfer/i.test(em.body), 'QT6 the customer is emailed the quote, to pay online through Stripe; no invoice or bank transfer', em && em.body); }
// the customer agrees and pays through Stripe
r = await cust.get('/api/quotes'); ok(r.data.quotes.length === 1 && r.data.quotes[0].id === qid && r.data.quotes[0].status === 'offered', 'QT7 the customer sees the open quote under Billing');
ok((await other.get('/api/quotes')).data.quotes.length === 0 && (await other.post(`/api/quotes/${qid}/checkout`, { agree: true })).status === 404, 'QT8 another business cannot see or pay it');
r = await cust.post(`/api/quotes/${qid}/checkout`, {}); ok(r.status === 400 && r.data.code === 'quote_agreement_required', 'QT9 paying needs the customer\'s agreement to the quote', r.data);
r = await cust.post(`/api/quotes/${qid}/checkout`, { agree: true }); const cs = calls.filter(c => c.path === '/v1/checkout/sessions').at(-1), ord = r.data.order;
ok(r.status === 200 && /^https:\/\/checkout\.stripe\.test\//.test(r.data.url) && cs.p.mode === 'payment' && cs.p['line_items[0][price_data][unit_amount]'] === '125050' && cs.p['line_items[0][price_data][currency]'] === 'gbp' && cs.p['metadata[quote]'] === qid && !Object.keys(cs.p).some(k => k.startsWith('invoice_creation')),
  'QT10 checkout on Stripe for exactly the quoted £1,250.50, in pounds, linked to the quote, with no post-payment invoice', cs && cs.p);
ok((await cust.post(`/api/quotes/${qid}/checkout`, { agree: true })).data.reused === true, 'QT11 a second click returns the same payment page (never two payments)');
r = await admin.post(`/api/admin/quotes/${qid}/withdraw`); const wd = r.status;
// (withdrawn before payment: re-offer and pay)
r = await admin.post(`/api/admin/orgs/${org}/quotes`, { product: 'bespoke-analysis', title: 'Supplier lead-time review (fictional)', amount: 1250.5 }); const q2 = r.data.quote.id;
ok(wd === 200 && (await cust.post(`/api/quotes/${qid}/checkout`, { agree: true })).status === 400, 'QT12 the owner can withdraw an open quote; a withdrawn quote cannot be paid');
r = await cust.post(`/api/quotes/${q2}/checkout`, { agree: true }); const ord2 = r.data.order, sid = calls.filter(c => c.path === '/v1/checkout/sessions').at(-1);
r = await hook({ id: 'evt_q1', type: 'checkout.session.completed', data: { object: { id: 'cs_test_paid', client_reference_id: ord2, payment_status: 'paid', amount_total: 125050, currency: 'gbp', payment_intent: 'pi_q1', customer: 'cus_q1', metadata: { order: ord2, product: 'bespoke-analysis', quote: q2 } } } });
const qq = (await cust.get('/api/quotes')).data.quotes.find(x => x.id === q2), bill = (await cust.get('/api/billing')).data;
ok(r.status === 200 && qq.status === 'paid' && bill.orders.some(o => o.id === ord2 && o.status === 'paid' && o.amount_pence === 125050), 'QT13 the Stripe payment marks the quote paid and the order paid for exactly £1,250.50', { q: qq, o: bill.orders.find(o => o.id === ord2) });
{ const ob = (await admin.get('/api/admin/outbox')).data.outbox; const rq = (await cust.get('/api/requests')).data.requests || [];
  ok(ob.some(m => /^Purchased: Bespoke Analysis/.test(m.subject)) && ob.some(m => m.to_email === 'pat@paws.test' && /^Payment received: Bespoke Analysis/.test(m.subject)) && rq.some(q => /Purchased: Bespoke Analysis/.test(q.message)), 'QT14 the owner is told to arrange the work; the customer gets the payment confirmation; a follow-up request is opened'); }
ok((await cust.post(`/api/quotes/${q2}/checkout`, { agree: true })).status === 400 && (await admin.post(`/api/admin/quotes/${q2}/withdraw`)).status === 400, 'QT15 a paid quote cannot be paid again or withdrawn (refunds go through Payments)');
r = await admin.get('/api/admin/business'); ok(r.data.payingCustomers === 1, 'QT16 the business becomes a paying customer', r.data.payingCustomers);
const au = ((await admin.get('/api/admin/audit')).data.entries || (await admin.get('/api/admin/audit')).data.audit || []).map(a => a.action);
ok(['quote.offered', 'quote.agreed', 'quote.withdrawn', 'order.paid'].every(a => au.includes(a)), 'QT17 the audit trail records the quote, the agreement, the withdrawal and the payment', au.slice(0, 30));
// the Quarterly Stock Review by written quotation (30 Dec 2026, owner approval): quoted, agreed and paid through Stripe; the payment gives one review
{ const r1 = await admin.post(`/api/admin/orgs/${org}/quotes`, { product: 'quarterly-stock', title: 'Quarterly Stock Review, Q1 2027 (fictional)', amount: 450 }), qq3 = r1.data.quote && r1.data.quote.id;
  const r2 = await cust.post(`/api/quotes/${qq3}/checkout`, { agree: true }), cs3 = calls.filter(c => c.path === '/v1/checkout/sessions').at(-1), o3 = r2.data.order;
  const r3 = await hook({ id: 'evt_q3', type: 'checkout.session.completed', data: { object: { id: 'cs_test_q3', client_reference_id: o3, payment_status: 'paid', amount_total: 45000, currency: 'gbp', payment_intent: 'pi_q3', customer: 'cus_q1', metadata: { order: o3, product: 'quarterly-stock', quote: qq3 } } } });
  const ents = (await cust.get('/api/billing')).data.entitlements.filter(e => e.product === 'quarterly-stock');
  ok(!!qq3 && r2.status === 200 && cs3.p.mode === 'payment' && cs3.p['line_items[0][price_data][unit_amount]'] === '45000' && r3.status === 200 && ents.length === 1 && ents[0].uses_left === 1 && ents[0].status === 'active',
    'QT18 a Quarterly Stock Review is quoted, agreed and paid once through Stripe for the quoted amount, and the payment gives exactly one review to send', { r2: r2.data, ents }); }
mock.close(); console.log(`quotes: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
