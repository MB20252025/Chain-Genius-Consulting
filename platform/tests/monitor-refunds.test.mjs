// portal-vars: STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:8698 STRIPE_PRICE_MONITOR_MONTHLY=price_mm STRIPE_PRICE_MONITOR_ANNUAL=price_ma STRIPE_PRICE_DIAGNOSTIC_STOCK=price_ds STRIPE_PRICE_QUARTERLY_STOCK=price_qs STRIPE_PRICE_QUARTERLY_MANUFACTURING=price_qm APP_URL=https://chain.example.test
// SCIE Monitor REFUNDS (owner policy 21 Dec 2026), end to end on the real Workers runtime against a local stand-in for
// api.stripe.com (signed webhooks exactly as Stripe sends them; test mode only, no real account). PROPOSED extension suite:
// separate from the approved platform baseline until the owner approves it.
//   - monthly entitlement periods from the subscription start (31st, 29 February), exactly 12 per paid annual year;
//   - the first refresh at the first payment, the rest as each period starts; nothing before a renewal is paid; no duplicates
//     whichever process issues them; catch-up after a missed daily job; no carry-over;
//   - switching monthly <-> annual at the next renewal (no extra refresh, none removed), cancelling a scheduled switch;
//   - cancelling at the end of the paid period, keeping the subscription; the 14-day grace period after a failed renewal,
//     a successful retry, the end of the grace period; customer emails; the owner's view; Stripe price linking for both plans.
import crypto from 'node:crypto'; import http from 'node:http';
import { periods } from '../src/lib/periods.js';
const BASE = process.env.PORTAL_URL, WHSEC = 'whsec_test_local', DAY = 864e5;
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 600))); };

// ---- the Stripe stand-in: records every request ----------------------------------------------------------------------------
const S = { calls: [], schedules: {}, subs: {} }; let n = 0;
const PRICES = { price_good_month: { type: 'recurring', unit_amount: 2999, recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' }, product: 'prod_monitor' },
  price_good_year: { type: 'recurring', unit_amount: 29999, recurring: { interval: 'year', interval_count: 1, usage_type: 'licensed' }, product: 'prod_monitor' },
  price_other_year: { type: 'recurring', unit_amount: 29999, recurring: { interval: 'year', interval_count: 1, usage_type: 'licensed' }, product: 'prod_other' } };
const srv = http.createServer((req, res) => { let body = ''; req.on('data', d => body += d); req.on('end', () => {
  const f = Object.fromEntries(new URLSearchParams(body)), u = new URL(req.url, 'http://x'), send = (j, st = 200) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(j)); };
  S.calls.push({ method: req.method, path: u.pathname, f });
  let m;
  if ((m = u.pathname.match(/^\/v1\/prices\/(price_\w+)$/))) { const p = PRICES[m[1]]; return p ? send({ id: m[1], active: true, livemode: false, currency: 'gbp', ...p, product: { id: p.product, name: 'SCIE Monitor', active: true } }) : send({ error: { message: 'No such price' } }, 404); }
  if (u.pathname === '/v1/checkout/sessions') return send({ id: 'cs_' + (++n), url: 'https://checkout.stripe.test/' + n });
  if (u.pathname === '/v1/subscription_schedules' && req.method === 'POST') { const sub = S.subs[f.from_subscription] || {}; const id = 'sub_sched_' + (++n);
    S.schedules[id] = { id, subscription: f.from_subscription, phases: [{ start_date: sub.start, end_date: sub.end, items: [{ price: sub.price }] }] }; return send(S.schedules[id]); }
  if ((m = u.pathname.match(/^\/v1\/subscription_schedules\/(\w+)\/release$/))) { S.schedules[m[1]].released = true; return send({ id: m[1], status: 'released' }); }
  if ((m = u.pathname.match(/^\/v1\/subscription_schedules\/(\w+)$/))) { if (req.method === 'POST') S.schedules[m[1]].update = f; return send(S.schedules[m[1]]); }
  if ((m = u.pathname.match(/^\/v1\/subscriptions\/(\w+)$/)) && req.method === 'GET') { const x = S.subs[m[1]] || {}; return send({ id: m[1], status: 'active', latest_invoice: { id: x.inv, status: 'paid', payment_intent: x.pi, amount_paid: x.amount, charge: { amount_refunded: x.refunded || 0 } } }); }
  if (u.pathname === '/v1/refunds') { S.refunds = (S.refunds || []).concat([f]); return send({ id: 're_' + (++n), status: 'succeeded', amount: +f.amount }); }
  if ((m = u.pathname.match(/^\/v1\/subscriptions\/(\w+)$/))) { const att = Object.values(S.schedules).find(x => x.subscription === m[1] && !x.released); return send({ id: m[1], status: req.method === 'DELETE' ? 'canceled' : 'active', cancel_at_period_end: f.cancel_at_period_end === 'true', schedule: att ? att.id : null }); } // like Stripe: a schedule stays attached until released
  if (u.pathname === '/v1/billing_portal/configurations') return send({ id: 'bpc_' + (++n) });
  if (u.pathname === '/v1/billing_portal/sessions') return send({ id: 'bps_' + (++n), url: 'https://billing.stripe.test/' + n });
  send({ error: { message: 'not in the stand-in' } }, 404); }); });
await new Promise(r => srv.listen(8698, '127.0.0.1', r));

class C { constructor() { this.cookie = ''; }
  async req(mt, p, b, raw) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (b !== undefined && !raw) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + p, { method: mt, headers: h, body: b === undefined ? undefined : raw ? b : JSON.stringify(b) }); const sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    return { status: r.status, data: await r.json().catch(() => ({})) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), mm = Buffer.alloc(8); mm.writeUInt32BE(Math.floor(st / 2 ** 32), 0); mm.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(mm).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
const sign = (b, t = Math.floor(Date.now() / 1000)) => `t=${t},v1=${crypto.createHmac('sha256', WHSEC).update(`${t}.${b}`).digest('hex')}`;
const hook = async ev => { const b = JSON.stringify(ev); const r = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sign(b) }, body: b }); return { status: r.status, data: await r.json().catch(() => ({})) }; };
const sec = ms => Math.floor(ms / 1000), iso = ms => new Date(sec(ms) * 1000).toISOString();
const addM = (ms, k) => { const d = new Date(ms); const m = d.getUTCMonth() + k, y = d.getUTCFullYear() + Math.floor(m / 12), mo = ((m % 12) + 12) % 12, last = new Date(Date.UTC(y, mo + 1, 0)).getUTCDate();
  return Date.UTC(y, mo, Math.min(d.getUTCDate(), last), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()); };
let ev = 0;
const invoicePaid = (sub, org, plan, price, start, end, reason = 'subscription_cycle', inv = 'in_' + (++ev)) => hook({ id: 'evt_' + (++ev), type: 'invoice.paid', data: { object: { id: inv, subscription: sub, customer: 'cus_' + org.slice(-6), billing_reason: reason, amount_paid: plan === 'monitor-annual' ? 29999 : 2999, currency: 'gbp',
  subscription_details: { metadata: { org, product: plan } }, lines: { data: [{ price: { id: price }, period: { start: sec(start), end: sec(end) } }] } } } });
const invoiceFailed = (sub, org, plan, attempt = 1) => hook({ id: 'evt_' + (++ev), type: 'invoice.payment_failed', data: { object: { id: 'in_f' + (++ev), subscription: sub, customer: 'cus_x', amount_due: plan === 'monitor-annual' ? 29999 : 2999, currency: 'gbp', attempt_count: attempt, subscription_details: { metadata: { org, product: plan } } } } });

// ---- people -------------------------------------------------------------------------------------------------------------
const owner = new C(), anon = new C();
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'owner@chain.test', password: 'river lantern orchard 2026', name: 'Owner' });
await owner.post('/api/auth/login', { email: 'owner@chain.test', password: 'river lantern orchard 2026' }); const os = (await owner.post('/api/auth/mfa/setup')).data.secret; await owner.post('/api/auth/mfa/enable', { code: totp(os) });
async function customer(name) { const c = new C(), email = name.toLowerCase().replace(/\W+/g, '') + '@fictional.test';
  await anon.post('/api/auth/register', { name, business: name + ' Ltd (fictional)', email, password: 'customer long passphrase 1' });
  const u = (await owner.get('/api/admin/customers')).data.customers.find(x => x.email === email); await owner.post(`/api/admin/users/${u.id}/verify`);
  await c.post('/api/auth/login', { email, password: 'customer long passphrase 1' }); const me = (await c.get('/api/auth/me')).data; await c.post('/api/auth/terms', { accept: true, version: me.user.termsVersion });
  c.org = (await c.get('/api/auth/me')).data.orgs[0].id; c.email = email; return c; }
for (const [k, v] of [['monitor-monthly', '29.99'], ['monitor-annual', '299.99'], ['diagnostic-stock', '39.99']]) await owner.put('/api/admin/prices/' + k, { price: v, available: true });
const A = await customer('Ash Monthly'), B = await customer('Beech Annual'), Cc = await customer('Cherry Partial');
const mon = c => c.get('/api/billing').then(r => ({ m: r.data.monitor, ents: (r.data.entitlements || []).filter(e => e.product === 'monitor') }));
const mail = async (to, re) => ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => m.to_email === to && re.test(m.subject + ' ' + m.body));
const newCase = c => c.post('/api/cases', { package: 'monitor' }).then(r => r.data.id);
const sendCase = async (c, cid) => { await c.req('POST', `/api/cases/${cid}/files?name=stock.csv`, Buffer.from('SKU,On hand\nHG-1,4\n'), true); return c.post(`/api/cases/${cid}/submit`, {}); };


const now = Date.now();
const paidInvoice = async (c, sub, plan, price, start, end, pi, amount) => { S.subs[sub] = { inv: 'in_' + sub, pi, amount }; return hook({ id: 'evt_' + (++ev), type: 'invoice.paid', data: { object: { id: 'in_' + sub, subscription: sub, payment_intent: pi, customer: 'cus_' + sub, billing_reason: 'subscription_create', amount_paid: amount, currency: 'gbp',
  subscription_details: { metadata: { org: c.org, product: plan } }, lines: { data: [{ price: { id: price }, period: { start: sec(start), end: sec(end) } }] } } } }); };
const refunded = (pi, amount, full) => hook({ id: 'evt_' + (++ev), type: 'charge.refunded', data: { object: { id: 'ch_' + pi, payment_intent: pi, amount: full ? amount : amount * 10, amount_refunded: amount, refunded: !!full, currency: 'gbp' } } });
const auditOf = async org => ((await owner.get('/api/admin/audit?org=' + encodeURIComponent(org))).data.audit || []).map(a => a.action);

// ---- 1. monthly: refund in full and end ------------------------------------------------------------------------------------
const aS = now - 5 * DAY, aE = addM(aS, 1); await paidInvoice(A, 'sub_RA', 'monitor-monthly', 'price_mm', aS, aE, 'pi_RA', 2999);
let st = await mon(A); const issuedA = st.ents.length;
let r = await owner.post('/api/admin/subscriptions/sub_RA/refund', { mode: 'end', confirm: 'yes' });
ok(r.status === 400 && /refund and end/.test(r.data.error) && !(S.refunds || []).length, 'F1 a full refund-and-end needs the owner to type "refund and end"; nothing happens otherwise', r.data);
r = await owner.post('/api/admin/subscriptions/sub_RA/refund', { mode: 'end', confirm: 'refund and end' }); st = await mon(A); const rf = (S.refunds || []).at(-1);
ok(r.status === 200 && r.data.ended && rf.payment_intent === 'pi_RA' && rf.amount === '2999' && S.calls.some(c => c.method === 'DELETE' && c.path === '/v1/subscriptions/sub_RA') && st.m.status === 'cancelled' && !st.m.renews,
  'F2 monthly: the full £29.99 is refunded in Stripe and the subscription is ended there and in SCIE at once (no renewal)', { r: r.data, status: st.m.status });
ok(st.ents.length === issuedA && st.ents[0].status === 'active' && st.ents[0].valid_until === iso(aE), 'F3 the refresh already issued is kept, usable until the end of its monthly period', st.ents);
const cA = await newCase(A), sA = await sendCase(A, cA); ok(cA && sA.status === 200, 'F4 the customer can still start and send a refresh with it after the subscription ended', sA.data);
await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(aE + 3600e3))); st = await mon(A);
ok(st.ents.length === issuedA, 'F5 no further refresh is issued after the end (the next monthly period passes with none)', st.ents.length);
await refunded('pi_RA', 2999, true); const ma = await mail(A.email, /Refund issued.*£29\.99.*subscription has ended.*no further payments.*no further refreshes/s), oa = ((await A.get('/api/billing')).data.orders || []).filter(o => o.status === 'refunded');
ok(ma.length === 1 && (await mail(A.email, /Subscription ended: SCIE Monitor/)).length === 0, 'F6 when Stripe confirms, the customer gets one email: the refund and that the subscription has ended (no duplicate "ended" email)', ma.length);
const au = await auditOf(A.org); ok(au.includes('subscription.refund_and_end') && au.includes('order.refunded'), 'F7 the audit trail has the owner\'s refund-and-end and Stripe\'s confirmation', au);

// ---- 2. annual: refund in full and end, months later --------------------------------------------------------------------------
const bS = addM(now, -3) - DAY, bE = addM(bS, 12); await paidInvoice(B, 'sub_RB', 'monitor-annual', 'price_ma', bS, bE, 'pi_RB', 29999); st = await mon(B); const issuedB = st.ents.length;
r = await owner.post('/api/admin/subscriptions/sub_RB/refund', { mode: 'end', confirm: 'refund and end' }); await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(addM(bS, 5) + DAY))); st = await mon(B);
ok(r.status === 200 && (S.refunds || []).at(-1).amount === '29999' && issuedB === 4 && st.ents.length === 4 && st.m.status === 'cancelled', 'F8 annual: the full £299.99 is refunded and it ends; the 4 refreshes already issued are kept and no more of the 12 are issued', { issuedB, now: st.ents.length });

// ---- 3. partial goodwill refund ----------------------------------------------------------------------------------------------
const cS = now - 2 * DAY, cE = addM(cS, 1); await paidInvoice(Cc, 'sub_RC', 'monitor-monthly', 'price_mm', cS, cE, 'pi_RC', 2999);
const too = await owner.post('/api/admin/subscriptions/sub_RC/refund', { mode: 'partial', amount: '29.99', confirm: 'refund' });
r = await owner.post('/api/admin/subscriptions/sub_RC/refund', { mode: 'partial', amount: '10.00', confirm: 'refund' }); st = await mon(Cc);
ok(too.status === 400 && r.status === 200 && !r.data.ended && (S.refunds || []).at(-1).amount === '1000' && st.m.status === 'active' && st.m.renews && !S.calls.some(c => c.method === 'DELETE' && c.path === '/v1/subscriptions/sub_RC'),
  'F9 a partial goodwill refund (£10) leaves the subscription active and renewing; a "partial" refund of the whole amount is refused', [too.data.error, r.data]);
await refunded('pi_RC', 1000, false); const mc = await mail(Cc.email, /partial refund of £10\.00.*continues unchanged/s), au2 = await auditOf(Cc.org), stc = await mon(Cc);
ok(mc.length === 1 && au2.includes('subscription.partial_refund') && au2.includes('order.refunded_in_part') && stc.ents.length === 1 && stc.ents[0].status === 'active', 'F10 the customer is told the subscription continues unchanged; audit has the partial refund; the refresh is untouched', { mails: mc.length, au2 });
srv.close(); console.log(`monitor-refunds: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
