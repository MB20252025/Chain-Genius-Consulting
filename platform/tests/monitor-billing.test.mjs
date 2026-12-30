// portal-vars: STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:8697 STRIPE_PRICE_MONITOR_MONTHLY=price_mm STRIPE_PRICE_MONITOR_ANNUAL=price_ma STRIPE_PRICE_DIAGNOSTIC_STOCK=price_ds STRIPE_PRICE_QUARTERLY_STOCK=price_qs STRIPE_PRICE_QUARTERLY_MANUFACTURING=price_qm APP_URL=https://chain.example.test
// SCIE Monitor billing (owner decisions 20 Dec 2026), end to end on the real Workers runtime against a local stand-in for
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
  if ((m = u.pathname.match(/^\/v1\/subscriptions\/(\w+)$/))) { const att = Object.values(S.schedules).find(x => x.subscription === m[1] && !x.released); return send({ id: m[1], status: req.method === 'DELETE' ? 'canceled' : 'active', cancel_at_period_end: f.cancel_at_period_end === 'true', schedule: att ? att.id : null }); } // like Stripe: a schedule stays attached until released
  if (u.pathname === '/v1/billing_portal/configurations') return send({ id: 'bpc_' + (++n) });
  if (u.pathname === '/v1/billing_portal/sessions') return send({ id: 'bps_' + (++n), url: 'https://billing.stripe.test/' + n });
  send({ error: { message: 'not in the stand-in' } }, 404); }); });
await new Promise(r => srv.listen(8697, '127.0.0.1', r));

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

// ---- 1. the monthly entitlement periods on their own --------------------------------------------------------------------
{ const p = periods('monitor-annual', '2027-01-31T10:00:00.000Z', '2028-01-31T10:00:00.000Z', '2027-01-31T10:00:00.000Z');
  ok(p.length === 12 && p.map(x => x.from.slice(0, 10)).join(',') === '2027-01-31,2027-02-28,2027-03-31,2027-04-30,2027-05-31,2027-06-30,2027-07-31,2027-08-31,2027-09-30,2027-10-31,2027-11-30,2027-12-31'
    && p.every((x, i) => i === 11 ? x.until === '2028-01-31T10:00:00.000Z' : x.until === p[i + 1].from), 'M1 an annual year from 31 January: exactly 12 contiguous monthly periods (28 Feb, 30 Apr ... back to the 31st), the 12th ending when the paid year ends', p.map(x => x.from)); }
{ const a = periods('monitor-annual', '2028-02-29T09:00:00.000Z', '2029-02-28T09:00:00.000Z', '2028-02-29T09:00:00.000Z'), b = periods('monitor-annual', '2027-01-30T00:00:00.000Z', '2028-01-30T00:00:00.000Z', '2027-01-30T00:00:00.000Z');
  ok(a.length === 12 && a[1].from.slice(0, 10) === '2028-03-29' && a[11].until === '2029-02-28T09:00:00.000Z' && b.length === 12 && b[1].from.slice(0, 10) === '2027-02-28' && b[2].from.slice(0, 10) === '2027-03-30',
    'M2 a start on 29 February (leap year) or the 30th: short months use their last day, then periods return to the start day; still exactly 12', [a.map(x => x.from), b.map(x => x.from)]); }
{ const m = periods('monitor-monthly', '2027-01-31T10:00:00.000Z', '2027-02-28T10:00:00.000Z', '2027-01-31T10:00:00.000Z');
  ok(m.length === 1 && m[0].from === '2027-01-31T10:00:00.000Z' && m[0].until === '2027-02-28T10:00:00.000Z', 'M3 a monthly plan: one period, exactly the paid month', m); }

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
const A = await customer('Alder Garden'), B = await customer('Birch Tools'), Cc = await customer('Cedar Pots'), D = await customer('Damson Feeds'), E = await customer('Elm Seeds');
const mon = c => c.get('/api/billing').then(r => ({ m: r.data.monitor, ents: (r.data.entitlements || []).filter(e => e.product === 'monitor') }));
const mail = async (to, re) => ((await owner.get('/api/admin/outbox')).data.outbox || []).filter(m => m.to_email === to && re.test(m.subject + ' ' + m.body));
const newCase = c => c.post('/api/cases', { package: 'monitor' }).then(r => r.data.id);
const sendCase = async (c, cid) => { await c.req('POST', `/api/cases/${cid}/files?name=stock.csv`, Buffer.from('SKU,On hand\nHG-1,4\n'), true); return c.post(`/api/cases/${cid}/submit`, {}); };

// ---- 2. buying ---------------------------------------------------------------------------------------------------------
let r = await A.get('/api/catalog'); const P = k => r.data.products.find(p => p.key === k);
ok(P('monitor-monthly') && P('monitor-monthly').buy === 'online' && P('monitor-monthly').price === 29.99 && P('monitor-annual').price === 299.99 && !P('monitor') && P('quarterly-stock') && P('quarterly-manufacturing') && P('diagnostic-stock').buy === 'online',
  'M4 with both Monitor prices linked: monthly £29.99 and annual £299.99 can be bought, the Monitor refresh is not sold on its own, both Quarterly Reviews stay offered (full offering kept, owner decision 23 Dec 2026), the Diagnostic is bought on its own', r.data.products.map(p => p.key));
// SCIE Monitor follows a SCIE Diagnostic (30 Dec 2026, owner decision): refused before one, allowed once the business has one
{ const r0 = await A.post('/api/billing/checkout', { product: 'monitor-monthly', agreeRenewal: true }), b0 = (await A.get('/api/billing')).data;
  await owner.post(`/api/admin/orgs/${A.org}/entitlements`, { product: 'diagnostic-stock', uses: 1 }); const b1 = (await A.get('/api/billing')).data;
  ok(r0.status === 400 && r0.data.code === 'diagnostic_first' && b0.monitorEligible === false && b1.monitorEligible === true && !S.calls.some(c => c.path === '/v1/checkout/sessions'),
    'M4b SCIE Monitor cannot be bought before a SCIE Diagnostic (no payment page is opened); once the business has a Diagnostic it can', [r0.data, b0.monitorEligible, b1.monitorEligible]); }
r = await A.post('/api/billing/checkout', { product: 'monitor-monthly' }); const r2 = await A.post('/api/billing/checkout', { product: 'monitor-monthly', agreeRenewal: true }), cs = S.calls.filter(c => c.path === '/v1/checkout/sessions').at(-1);
ok(r.status === 400 && /renews each month/.test(r.data.error) && r2.status === 200 && cs.f.mode === 'subscription' && cs.f['line_items[0][price]'] === 'price_mm' && !Object.keys(cs.f).some(k => /trial/.test(k)),
  'M5 Monitor needs the customer\'s agreement to the monthly renewal; checkout is a subscription on the monthly price, with no trial', [r.data, cs && cs.f]);
const r3 = await A.post('/api/billing/checkout', { product: 'monitor' }), r4 = await A.post('/api/billing/checkout', { product: 'quarterly-stock', agreeRenewal: true }), r5 = await A.post('/api/cases', { package: 'monitor' });
ok(r3.data.code === 'subscription_only' && r4.status === 200 && /^https:\/\/checkout\.stripe\.test\//.test(r4.data.url) && r5.status === 402, 'M6 a Monitor refresh cannot be bought alone, the Quarterly Review can still be bought (its checkout opens: full offering kept), and no refresh can be started without a subscription', [r3.data, r4.data, r5.data]);

// ---- 3. Alder Garden: monthly, from now-10 days to now+20 days -------------------------------------------------------------
const now = Date.now(), aS = now - 10 * DAY, aE = addM(aS, 1); S.subs.sub_A = { start: sec(aS), end: sec(aE), price: 'price_mm' };
await hook({ id: 'evt_' + (++ev), type: 'checkout.session.completed', data: { object: { id: 'cs_A', client_reference_id: (await A.get('/api/billing')).data.orders.find(o => o.product === 'monitor-monthly').id, mode: 'subscription', payment_status: 'paid', amount_total: 2999, currency: 'gbp', customer: 'cus_A', subscription: 'sub_A', metadata: { org: A.org, product: 'monitor-monthly' } } } });
r = await invoicePaid('sub_A', A.org, 'monitor-monthly', 'price_mm', aS, aE, 'subscription_create', 'in_A1'); let st = await mon(A);
ok(r.status === 200 && st.ents.length === 1 && st.ents[0].valid_from === iso(aS) && st.ents[0].valid_until === iso(aE) && st.m.active && st.m.refresh.available && st.m.plan === 'monitor-monthly',
  'M7 the first payment issues exactly one refresh, for the paid month', st);
ok((await mail(A.email, /one refreshed SCIE stock analysis per monthly entitlement period/)).length === 1, 'M8 the welcome email says what Monitor includes (stock only, one refresh per monthly period)');
await invoicePaid('sub_A', A.org, 'monitor-monthly', 'price_mm', aS, aE, 'subscription_create', 'in_A1'); await Promise.all([A.get('/api/cases'), A.get('/api/billing'), A.get('/api/catalog'), A.get('/api/cases'), owner.post('/api/test/monitor-daily')]);
ok((await mon(A)).ents.length === 1, 'M9 the same payment notified twice, and five processes reconciling at once: still exactly one refresh');
r = await A.post('/api/billing/checkout', { product: 'monitor-annual', agreeRenewal: true }); ok(r.data.code === 'already_subscribed', 'M10 a second Monitor subscription cannot be bought (switching is offered instead)', r.data);
const c1 = await newCase(A), s1 = await sendCase(A, c1), c2 = await newCase(A), s2 = await sendCase(A, c2);
ok(s1.status === 200 && s2.status === 402 && /no SCIE Monitor refresh available/.test(s2.data.error) && (await mon(A)).ents[0].status === 'used', 'M11 a Monitor refresh is sent using this month\'s refresh; a second one in the same month is refused', [s1.data, s2.data]);

// ---- 4. switching at the next renewal ---------------------------------------------------------------------------------
r = await A.post('/api/billing/monitor/switch', { to: 'monitor-annual' }); let sch = Object.values(S.schedules).at(-1);
ok(r.status === 200 && r.data.pending.from === iso(aE) && sch && sch.update['phases[1][items][0][price]'] === 'price_ma' && sch.update['phases[0][end_date]'] === String(sec(aE)) && sch.update['proration_behavior'] === 'none' && sch.update['end_behavior'] === 'release',
  'M12 a switch to annual is scheduled for the next renewal: the current plan runs to the end of the paid month, then the annual price; no proration', [r.data, sch && sch.update]);
st = await mon(A); ok(st.m.pending && st.m.pending.plan === 'monitor-annual' && st.ents.length === 1 && st.ents[0].status === 'used' && (await mail(A.email, /Switch scheduled.*scheduled for/s)).length === 1, 'M13 the customer sees and is emailed the scheduled switch and its date; refreshes are unchanged', st);
r = await A.post('/api/billing/monitor/switch/cancel'); st = await mon(A);
ok(r.status === 200 && sch.released && !st.m.pending && st.m.plan === 'monitor-monthly' && st.ents.length === 1 && (await mail(A.email, /Switch cancelled/)).length === 1, 'M14 cancelling the scheduled switch releases it in Stripe; the plan and refreshes are unchanged; the customer is told', st);
await A.post('/api/billing/monitor/switch', { to: 'monitor-annual' });
r = await invoicePaid('sub_A', A.org, 'monitor-annual', 'price_ma', aE, addM(aE, 12), 'subscription_cycle'); st = await mon(A);
ok(st.m.plan === 'monitor-annual' && !st.m.pending && st.ents.length === 1 && st.m.paidFrom === iso(aE) && st.m.periodsThisYear === 12, 'M15 at the renewal the annual plan starts: no extra refresh appears (its first period starts at the boundary), the used one is kept', st);
const fut = await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(aE + 3600e3))); st = await mon(A);
ok(st.ents.length === 2 && st.ents.some(e => e.valid_from === iso(aE) && e.valid_until === iso(addM(aE, 1))), 'M16 when the annual year begins, its first monthly refresh is issued, one period long', st.ents);

// ---- 5. Cedar Pots: annual, started 40 days ago: only the periods that have started -------------------------------------
const cS = now - 40 * DAY, cE = addM(cS, 12); S.subs.sub_C = { start: sec(cS), end: sec(cE), price: 'price_ma' };
await invoicePaid('sub_C', Cc.org, 'monitor-annual', 'price_ma', cS, cE, 'subscription_create'); st = await mon(Cc);
ok(st.ents.length === 2 && st.m.issuedThisPaidPeriod === 2 && st.m.refresh.available && st.m.nextRefreshAt === iso(addM(cS, 2)), 'M17 an annual subscriber gets the refreshes of periods that have started (2 of 12 after 40 days), not all 12 at once; the next date is shown', st);
const p3 = addM(cS, 2); await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(p3 + 60e3))); await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(p3 + 120e3))); st = await mon(Cc);
ok(st.ents.length === 3 && st.ents.filter(e => e.valid_from === iso(p3)).length === 1, 'M18 the daily job issues the next refresh when its period starts; running again does not duplicate it', st.ents.map(e => e.valid_from));
r = await Cc.post('/api/billing/monitor/cancel'); st = await mon(Cc); const cancelCall = S.calls.filter(c => c.path === '/v1/subscriptions/sub_C').at(-1);
ok(r.status === 200 && cancelCall.f.cancel_at_period_end === 'true' && st.m.endsAt === iso(cE) && !st.m.renews && (await mail(Cc.email, /will end on/)).length === 1, 'M19 cancelling sets the subscription to end at the end of the paid year (not now); the customer is told the date', [r.data, st.m]);
await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(addM(cS, 3) + 60e3))); st = await mon(Cc);
ok(st.ents.length === 4, 'M20 a cancelled annual subscription keeps its monthly refreshes until the paid year ends', st.ents.length);
r = await Cc.post('/api/billing/monitor/resume'); st = await mon(Cc); ok(r.status === 200 && st.m.renews && S.calls.filter(c => c.path === '/v1/subscriptions/sub_C').at(-1).f.cancel_at_period_end === 'false', 'M21 "Keep my subscription" withdraws the cancellation', st.m);

// ---- 6. Birch Tools: a whole annual year in the past, a failed renewal, then a paid one: exactly 12 + 12 ---------------
const b1 = addM(now, -24) + 5 * DAY, b2 = addM(b1, 12), b3 = addM(b1, 24); S.subs.sub_B = { start: sec(b2), end: sec(b3), price: 'price_ma' };
await invoicePaid('sub_B', B.org, 'monitor-annual', 'price_ma', b1, b2, 'subscription_create'); st = await mon(B);
const y1 = st.ents.filter(e => e.valid_from >= iso(b1) && e.valid_from < iso(b2)).sort((a, b) => a.valid_from < b.valid_from ? -1 : 1);
ok(y1.length === 12 && y1.every((e, i) => i === 11 ? e.valid_until === iso(b2) : e.valid_until === y1[i + 1].valid_from), 'M22 a missed daily job loses nothing: a paid year notified late still has exactly 12 contiguous refreshes on record', y1.map(e => e.valid_from));
r = await invoiceFailed('sub_B', B.org, 'monitor-annual'); await owner.post('/api/test/monitor-daily'); st = await mon(B);
ok(st.ents.length === 12 && st.m.pastDue && st.m.pastDue.inGrace && st.m.refresh && st.m.refresh.until === st.m.pastDue.graceEnds, 'M23 a failed annual renewal issues nothing for the new year (it starts only when paid); the last paid month\'s unused refresh stays usable until the grace period ends', st.m);
await invoicePaid('sub_B', B.org, 'monitor-annual', 'price_ma', b2, b3, 'subscription_cycle'); st = await mon(B);
const y2 = st.ents.filter(e => e.valid_from >= iso(b2));
ok(st.ents.length === 24 && y2.length === 12 && y2.some(e => e.valid_from === iso(b2)) && !st.m.pastDue && st.m.refresh && st.m.refresh.available, 'M24 the renewal paid on retry: the new year starts exactly where the last ended, 12 more refreshes, grace cleared', { n: st.ents.length, y2: y2.length });

// ---- 7. Damson Feeds: the 14-day grace period ---------------------------------------------------------------------------
const dS = now - 35 * DAY, dE = addM(dS, 1); S.subs.sub_D = { start: sec(dS), end: sec(dE), price: 'price_mm' };
await invoicePaid('sub_D', D.org, 'monitor-monthly', 'price_mm', dS, dE, 'subscription_create'); r = await invoiceFailed('sub_D', D.org, 'monitor-monthly'); st = await mon(D);
const cat = (await D.get('/api/catalog')).data;
ok(st.ents.length === 1 && st.m.pastDue.inGrace && cat.monitor.pastDue && (await mail(D.email, /try again over the next 14 days.*still use any SCIE Monitor refresh already issued/s)).length === 1, 'M25 a failed renewal starts the 14-day grace period: the customer is emailed and the portal shows it; nothing new is issued', st.m.pastDue);
const dc = await newCase(D), ds = await sendCase(D, dc);
ok(ds.status === 200, 'M26 during the grace period, the unused refresh already issued can still be used', ds.data);
const de = await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(now + 15 * DAY))); st = await mon(D); const nc = await D.post('/api/cases', { package: 'monitor' });
ok(de.data.ended >= 1 && S.calls.some(c => c.method === 'DELETE' && c.path === '/v1/subscriptions/sub_D') && !st.m.active && nc.status === 402 && (await mail(D.email, /not received within 14 days/)).length === 1, 'M27 after 14 days unpaid the subscription ends (Stripe is told to cancel it), no refresh can be started, and the customer is told', [de.data, st.m]);

// ---- 8. Elm Seeds: a renewal paid on retry within the grace period -----------------------------------------------------
const eS = now - 35 * DAY, eE = addM(eS, 1); await invoicePaid('sub_E', E.org, 'monitor-monthly', 'price_mm', eS, eE, 'subscription_create'); await invoiceFailed('sub_E', E.org, 'monitor-monthly');
await invoicePaid('sub_E', E.org, 'monitor-monthly', 'price_mm', eE, addM(eE, 1), 'subscription_cycle'); st = await mon(E);
ok(!st.m.pastDue && st.m.status === 'active' && st.ents.length === 2 && st.m.refresh.available && st.m.refresh.until === iso(addM(eE, 1)), 'M28 a successful retry ends the grace period and issues the new month\'s refresh', st);
r = await hook({ id: 'evt_' + (++ev), type: 'invoice.upcoming', data: { object: { subscription: 'sub_E', amount_due: 2999, currency: 'gbp', next_payment_attempt: sec(addM(eE, 1)), subscription_details: { metadata: { org: E.org, product: 'monitor-monthly' } } } } });
ok(r.data.handled === 'renewal reminder sent' && (await mail(E.email, /Renewal reminder.*renews on.*ends at the end of the period you have already paid for/s)).length === 1, 'M29 the renewal reminder gives the date, the amount and how to cancel', r.data);
await hook({ id: 'evt_' + (++ev), type: 'customer.subscription.deleted', data: { object: { id: 'sub_E', status: 'canceled', cancel_at_period_end: false } } });
await owner.post('/api/test/monitor-daily?at=' + encodeURIComponent(iso(addM(eE, 1) + DAY))); st = await mon(E);
ok(!st.m.active && st.ents.length === 2 && (await mail(E.email, /Subscription ended: SCIE Monitor/)).length === 1, 'M30 once the subscription has ended, no further refresh is issued, and the customer is told', st);

// ---- 9. the owner, other customers, and linking the Monitor prices -----------------------------------------------------
r = await owner.get('/api/admin/subscriptions'); const sb = id => r.data.subscriptions.find(x => x.id === id);
ok(sb('sub_B').refreshesIssued === 12 && sb('sub_D').status === 'cancelled' && sb('sub_A').product === 'monitor-annual' && sb('sub_C').refreshesIssued === 4, 'M31 the owner sees each subscription: plan, status, and refreshes issued in the paid period', r.data.subscriptions.map(x => [x.id, x.product, x.status, x.refreshesIssued]));
const other = await B.get('/api/billing'), sw = await B.post('/api/billing/monitor/switch/cancel');
ok(other.data.monitor.id === 'sub_B' && sw.status === 400 && (await B.post('/api/cases/' + c1 + '/submit', {})).status === 404, 'M32 each business sees only its own subscription and cannot act on another\'s assessments', [other.data.monitor && other.data.monitor.id, sw.data]);
const l1 = await owner.post('/api/admin/prices/monitor-annual/stripe', { priceId: 'price_good_month' }), l2 = await owner.post('/api/admin/prices/monitor-annual/stripe', { priceId: 'price_good_year' }),
  l3 = await owner.post('/api/admin/prices/monitor-monthly/stripe', { priceId: 'price_good_month' }), l4 = await owner.post('/api/admin/prices/monitor-annual/stripe', { priceId: 'price_other_year' });
const lp = Object.fromEntries((await owner.get('/api/admin/prices')).data.products.map(x => [x.key, x]));
ok(l1.status === 400 && /renew every year/.test(l1.data.error) && l2.data.linked && l2.data.interval === 'year' && l3.data.linked && l4.data.linked && l4.data.interval === 'year'
    && lp['monitor-annual'].stripePrice === 'price_other_year' && lp['monitor-annual'].stripeProduct === 'prod_other' && lp['monitor-monthly'].stripeProduct === 'prod_monitor',
  'M33 linking checks the billing interval of each Monitor price; the monthly and annual plans may be prices of separate Stripe products (owner 24 Dec 2026)', [l1.data, l2.data, l3.data, l4.data]);
srv.close(); console.log(`monitor-billing: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
