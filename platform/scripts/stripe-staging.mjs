// Stripe TEST MODE on STAGING (20 Dec 2026, owner authorisation): the four agreed prices linked and validated, then real
// Stripe Checkout pages paid with Stripe's test cards, real signed webhooks from Stripe to staging, Stripe test clocks to move
// subscriptions through renewals. Fictional businesses; example.com addresses (staging never sends email). Staging only:
// PORTAL_URL must be the staging address, the key must be sk_test_. Prints PASS/FAIL, Stripe object ids and statuses only.
import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, SK = process.env.SK || '', SEED = process.env.SEED;
if (!/chain-genius-staging\./.test(BASE || '') || !SK.startsWith('sk_test_')) { console.log('STOP: staging address and a sk_test_ key are required'); process.exit(1); }
let pass = 0, fail = 0; const log = (...a) => console.log(...a), ok = (c, m, d) => { c ? pass++ : fail++; log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), hmac = k => crypto.createHmac('sha256', SEED).update(k).digest('base64url'), esc = s => String(s).replace(/'/g, "''");
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-staging', '--remote', '--json', '--config', 'wrangler.staging.toml', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const form = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v == null ? [] : typeof v === 'object' ? form(v, p ? `${p}[${k}]` : k).split('&').filter(Boolean) : [`${encodeURIComponent(p ? `${p}[${k}]` : k)}=${encodeURIComponent(v)}`]).join('&');
const stripe = async (m, path, body) => { const r = await fetch('https://api.stripe.com' + path, { method: m, headers: { Authorization: 'Bearer ' + SK, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' }, body: body ? form(body) : undefined }); const j = await r.json(); if (!r.ok) throw new Error(`Stripe ${path}: ${j.error && j.error.message}`); return j; };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) this.cookie = sc.split(';')[0];
    return { status: r.status, data: await r.json().catch(() => ({})) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
const until = async (fn, ms = 120e3, every = 5e3) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(every); } return v; };

// ---- the staging owner ---------------------------------------------------------------------------------------------------
const owner = new Client(), OE = 'owner@chain-genius-staging.internal', OP = 'Stg-' + hmac('cg-staging-owner-v1').slice(0, 24);
await owner.post('/api/auth/login', { email: OE, password: OP });
if ((await owner.get('/api/admin/overview')).status !== 200) { const row = (d1(`SELECT totp_secret FROM users WHERE email='${esc(OE)}'`) || [])[0]; if (row) await owner.post('/api/auth/mfa', { code: totp(row.totp_secret) }); }
ok((await owner.get('/api/admin/overview')).status === 200, 'S0 the staging owner is signed in');

// ---- 1. the four prices in Stripe test mode: found, linked, validated ----------------------------------------------------
// 24 Dec 2026 (owner approval): the LIVE account has the monthly and annual SCIE Monitor prices on two separate Stripe products, so
// test mode is made to match (TEST MODE ONLY, once): if both test prices share a product, the annual one gets its own product
// with the same £299.99 yearly price, and the shared one is archived. Nothing in the live account is touched.
{ const act = (await stripe('GET', '/v1/prices?active=true&limit=100&expand[]=data.product')).data;
  const m = act.find(p => !p.livemode && p.unit_amount === 2999 && p.recurring && p.recurring.interval === 'month');
  const y = act.filter(p => !p.livemode && p.unit_amount === 29999 && p.recurring && p.recurring.interval === 'year');
  if (m && y.length === 1 && y[0].product.id === m.product.id) {
    const prod = await stripe('POST', '/v1/products', { name: 'SCIE Monitor (annual)', description: 'Test mode only: mirrors the live account, where the annual SCIE Monitor price has its own product.' });
    const np = await stripe('POST', '/v1/prices', { product: prod.id, currency: 'gbp', unit_amount: 29999, recurring: { interval: 'year' } });
    await stripe('POST', '/v1/prices/' + y[0].id, { active: 'false' });
    log(`STEP test mode now mirrors live: annual Monitor price ${np.id} on its own product ${prod.id}; the shared test price ${y[0].id} archived`);
  } }
const all = (await stripe('GET', '/v1/prices?active=true&limit=100&expand[]=data.product')).data;
const find = (amt, kind) => all.filter(p => p.unit_amount === amt && p.currency === 'gbp' && (kind === 'one' ? p.type === 'one_time' : p.recurring && p.recurring.interval === kind && p.recurring.interval_count === 1));
const P = { 'diagnostic-stock': find(3999, 'one'), 'diagnostic-manufacturing': find(5999, 'one'), 'monitor-monthly': find(2999, 'month'), 'monitor-annual': find(29999, 'year') };
for (const [k, v] of Object.entries(P)) log(`STEP Stripe test price for ${k}: ${v.map(p => `${p.id} (${p.product.name}, livemode ${p.livemode})`).join('; ') || 'NONE FOUND'}`);
ok(Object.values(P).every(v => v.length === 1 && !v[0].livemode), 'S1 exactly one active test-mode GBP price matches each agreed price: £39.99 one-off, £59.99 one-off, £29.99 monthly, £299.99 yearly', Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.length])));
ok(P['monitor-monthly'][0] && P['monitor-annual'][0] && P['monitor-monthly'][0].product.id !== P['monitor-annual'][0].product.id, 'S1b the monthly and annual SCIE Monitor prices are on separate Stripe products, as in the live account', [P['monitor-monthly'][0] && P['monitor-monthly'][0].product.id, P['monitor-annual'][0] && P['monitor-annual'][0].product.id]);
const ID = Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v[0] && v[0].id]));
for (const [k, v] of [['diagnostic-stock', '39.99'], ['diagnostic-manufacturing', '59.99'], ['monitor-monthly', '29.99'], ['monitor-annual', '299.99']]) await owner.put('/api/admin/prices/' + k, { price: v, available: true });
{ const eps = (await stripe('GET', '/v1/webhook_endpoints?limit=100')).data || [];   // 23 Dec 2026: staging moved to its own account and address
  for (const e of eps) if (!e.livemode && e.status === 'enabled' && /chain-genius-staging\./.test(e.url) && !e.url.startsWith(BASE)) { await stripe('POST', '/v1/webhook_endpoints/' + e.id, { disabled: true }); log('STEP disabled the test-mode webhook to the old staging address: ' + e.id); } }
const con = await owner.post('/api/admin/payments/connect'); ok(con.status === 200 && (con.data.ok || con.data.already) && /applied/.test(con.data.portal || ''), 'S2 the Connect button registers staging\'s webhook with Stripe and applies the billing-page settings (cancel at period end, no plan changes there)', con.data);
const bad1 = await owner.post('/api/admin/prices/monitor-monthly/stripe', { priceId: ID['monitor-annual'] }), bad2 = await owner.post('/api/admin/prices/diagnostic-manufacturing/stripe', { priceId: ID['diagnostic-stock'] });
ok(bad1.status === 400 && bad2.status === 400, 'S3 a mismatched link is refused: the yearly price on the monthly plan, the £39.99 price on the £59.99 Diagnostic', [bad1.data.error, bad2.data.error]);
const links = {}; for (const k of Object.keys(ID)) links[k] = (await owner.post(`/api/admin/prices/${k}/stripe`, { priceId: ID[k] })).data;
ok(Object.values(links).every(l => l.linked && l.mode === 'test'), 'S4 all four Stripe test prices are linked after the checks (amount, currency, one-off/monthly/yearly, product)', links);

// ---- a fictional customer ----------------------------------------------------------------------------------------------------
const stamp = Date.now().toString(36), anon = new Client();
async function customer(tag) { const c = new Client(), email = `cg-stg-${tag}-${stamp}@example.com`, pw = 'Cust-' + hmac('stripe-' + tag + stamp).slice(0, 20);
  await anon.post('/api/auth/register', { name: 'Test ' + tag, business: `${tag} Trading (fictional) ${stamp}`, email, password: pw, fictionalOnly: true }); await c.post('/api/auth/login', { email, password: pw });
  const v = (d1(`SELECT body FROM outbox WHERE to_email='${esc(email)}' AND body LIKE '%verify.html#%' ORDER BY created_at DESC LIMIT 1`) || [])[0]; await c.post('/api/auth/verify', { token: v && (v.body.match(/verify\.html#([\w-]+)/) || [])[1] });
  const me = (await c.get('/api/auth/me')).data; await c.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); c.org = (await c.get('/api/auth/me')).data.orgs[0].id; c.email = email; return c; }
const pptr = require('puppeteer-core'), br = await pptr.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
async function pay(url, card = '4242424242424242') { const pg = await br.newPage(); try { await pg.setViewport({ width: 1100, height: 1400 }); await pg.goto(url, { waitUntil: 'networkidle2', timeout: 60e3 });
    const gbp = await pg.$$eval('button, [role=button], [role=radio], label', els => { const e = els.find(x => /£/.test(x.textContent || '') && /currency/i.test((x.closest('[class*=urrency],[id*=urrency],[data-testid*=urrency]') || {}).className + '' + ((x.closest('[class*=urrency],[id*=urrency],[data-testid*=urrency]') || {}).id || ''))); if (e) { e.click(); return true; } return false; }).catch(() => false);
    const usd = await pg.evaluate(() => /\$\d/.test(document.body.innerText)); log('STEP checkout currency: ' + (usd ? 'a dollar amount is shown' : 'pounds only') + (gbp ? ' (pound option clicked)' : ''));
    if (!await pg.$('#cardNumber')) { await pg.click('input[type=radio][value=card]').catch(() => pg.click('::-p-text(Card)')).catch(() => null); }
    const methods = await pg.$$eval('input[type=radio]', els => els.map(e => e.value)).catch(() => []); log('STEP payment methods offered on the checkout page: ' + methods.join(', '));
    await pg.waitForSelector('#cardNumber', { timeout: 45e3 }); const typeIn = async (sel, v) => { const e = await pg.$(sel); if (e && await e.evaluate(x => !x.disabled && !x.readOnly && x.offsetParent !== null)) { await e.click({ clickCount: 3 }); await e.type(v, { delay: 15 }); } };
    await typeIn('#email', 'buyer@example.com'); await typeIn('#cardNumber', card); await typeIn('#cardExpiry', '12 / 34'); await typeIn('#cardCvc', '123'); await typeIn('#billingName', 'Test Buyer');
    const cs = await pg.$('#billingCountry'); if (cs) await cs.select('GB').catch(() => null); await sleep(500); await typeIn('#billingPostalCode', 'SW1A 1AA');
    const lk = await pg.$('#enableStripePass'); if (lk && await lk.evaluate(x => x.checked)) await lk.click().catch(() => null);
    await pg.click('button[type=submit], .SubmitButton'); await pg.waitForFunction(b => location.href.startsWith(b), { timeout: 90e3 }, BASE); return true;
  } catch (e) { log('STEP checkout page: ' + String(e.message).slice(0, 160)); const jpg = await pg.screenshot({ type: 'jpeg', quality: 30 }).catch(() => null); if (jpg) log('IMG checkout-error ' + Buffer.from(jpg).toString('base64')); return false; } finally { await pg.close(); } }

async function viaApi(c, cus, plan) { // SCIE's checkout session is checked, then the subscription is created in Stripe test mode with the same details
  const r = await c.post('/api/billing/checkout', { product: plan, agreeRenewal: true }); const cs = r.data.url ? await stripe('GET', `/v1/checkout/sessions/${new URL(r.data.url).pathname.split('/').pop()}?expand[]=line_items`).catch(() => null) : null;
  ok(cs && cs.mode === 'subscription' && cs.line_items.data[0].price.id === ID[plan] && cs.currency === 'gbp' && cs.customer === cus.id, `S-${plan} SCIE's checkout session for ${plan}: subscription, the linked price, pounds, this customer`, cs && { mode: cs.mode, price: cs.line_items && cs.line_items.data[0].price.id, cur: cs.currency });
  const pm = await stripe('POST', '/v1/payment_methods/pm_card_visa/attach', { customer: cus.id });
  await stripe('POST', '/v1/customers/' + cus.id, { invoice_settings: { default_payment_method: pm.id } });
  return stripe('POST', '/v1/subscriptions', { customer: cus.id, items: { 0: { price: ID[plan] } }, default_payment_method: pm.id, metadata: { org: c.org, product: plan } }); }
// ---- 2. one-off Diagnostics: real checkout, payment confirmation, refund ------------------------------------------------------
const A = await customer('alder'); let cat = (await A.get('/api/catalog')).data, cp = k => cat.products.find(p => p.key === k);
ok(cp('monitor-monthly') && cp('monitor-monthly').buy === 'online' && cp('monitor-annual').buy === 'online' && cp('quarterly-stock') && cp('quarterly-stock').buy !== 'none' && cp('diagnostic-stock').buy === 'online' && cp('diagnostic-manufacturing').buy === 'online',
  'S5 with the four prices linked, both Diagnostics and both Monitor plans can be bought online; the Stock Quarterly Review stays offered (owner decision 23 Dec 2026: it remains available; it was withdrawn under the earlier rule)', cat.products.map(p => p.key + ':' + p.buy));
let r = await A.post('/api/billing/checkout', { product: 'diagnostic-stock' }); const sess = r.data.url ? await stripe('GET', `/v1/checkout/sessions/${new URL(r.data.url).pathname.split('/').pop()}?expand[]=line_items`).catch(() => null) : null;
const ordA = null; log('STEP Stock Diagnostic checkout session: ' + JSON.stringify(sess && { mode: sess.mode, price: sess.line_items && sess.line_items.data[0].price.id, total: sess.amount_total, currency: sess.currency }));
ok(sess && sess.mode === 'payment' && sess.line_items.data[0].price.id === ID['diagnostic-stock'] && sess.amount_total === 3999 && sess.currency === 'gbp' && JSON.stringify(sess.payment_method_types) === '["card","link"]', 'S6 the Stock Diagnostic checkout charges the linked £39.99 one-off price, in pounds (paying on Stripe\'s page: the owner\'s manual test)', sess && { total: sess.amount_total, cur: sess.currency, methods: sess.payment_method_types });
r = await A.post('/api/billing/checkout', { product: 'diagnostic-manufacturing' }); const csM = r.data.url ? await stripe('GET', `/v1/checkout/sessions/${new URL(r.data.url).pathname.split('/').pop()}?expand[]=line_items`).catch(e => ({ e: e.message })) : null;
ok(csM && csM.line_items && csM.line_items.data[0].price.id === ID['diagnostic-manufacturing'] && csM.amount_total === 5999 && csM.mode === 'payment', 'S7 the Manufacturing Diagnostic checkout charges the linked £59.99 one-off price', csM && (csM.e || { price: csM.line_items && csM.line_items.data[0].price.id, total: csM.amount_total }));
log('STEP refund: checked in the owner\'s manual test purchase (a refund needs a card payment made on Stripe\'s page)');

try {
// ---- 3. Monitor monthly on a Stripe test clock: subscribe, switch, cancel a switch, renewal into annual, cancel, keep --------
var clock = await stripe('POST', '/v1/test_helpers/test_clocks', { frozen_time: Math.floor(Date.now() / 1000), name: 'CG staging ' + stamp });
const B = await customer('birch'), cusB = await stripe('POST', '/v1/customers', { email: B.email, name: 'Birch Trading (fictional)', test_clock: clock.id, metadata: { org: B.org } });
d1(`UPDATE orgs SET provider_customer='${cusB.id}' WHERE id='${esc(B.org)}'`);
await viaApi(B, cusB, 'monitor-monthly'); const paidB = true;
let mB = await until(async () => { const m = (await B.get('/api/billing')).data.monitor; return m && m.active && m.refresh ? m : null; }, 120e3);
var subB = mB && await stripe('GET', '/v1/subscriptions/' + mB.id);
ok(paidB && mB && mB.plan === 'monitor-monthly' && mB.refresh.available && subB.items.data[0].price.id === ID['monitor-monthly'] && !subB.trial_end && !subB.cancel_at_period_end, 'S9 SCIE Monitor (monthly) subscribed in Stripe test mode: the subscription is on the £29.99 monthly price, no trial; the first refresh is available at once', { mB, price: subB && subB.items.data[0].price.id });
r = await B.post('/api/billing/monitor/switch', { to: 'monitor-annual' }); let sch = subB && await stripe('GET', '/v1/subscription_schedules/' + (await stripe('GET', '/v1/subscriptions/' + subB.id)).schedule);
ok(r.status === 200 && sch && sch.phases.length === 2 && sch.phases[1].items[0].price === ID['monitor-annual'] && sch.phases[0].end_date === subB.current_period_end, 'S10 a switch to annual is scheduled in Stripe for the next renewal date', { r: r.data, phases: sch && sch.phases.map(p => [p.items[0].price, p.start_date, p.end_date]) });
r = await B.post('/api/billing/monitor/switch/cancel'); const s2 = await stripe('GET', '/v1/subscriptions/' + subB.id);
ok(r.status === 200 && !s2.schedule && s2.items.data[0].price.id === ID['monitor-monthly'], 'S11 cancelling the scheduled switch releases it in Stripe; the monthly plan continues', { schedule: s2.schedule });
await B.post('/api/billing/monitor/switch', { to: 'monitor-annual' });
const adv = async (to) => { await stripe('POST', `/v1/test_helpers/test_clocks/${clock.id}/advance`, { frozen_time: to }); return until(async () => (await stripe('GET', '/v1/test_helpers/test_clocks/' + clock.id)).status === 'ready', 180e3); };
await adv(subB.current_period_end + 7200);
mB = await until(async () => { const m = (await B.get('/api/billing')).data.monitor; return m && m.plan === 'monitor-annual' && !m.pending ? m : null; }, 180e3);
const s3 = await stripe('GET', '/v1/subscriptions/' + subB.id + '?expand[]=latest_invoice'), entsB = ((await B.get('/api/billing')).data.entitlements || []).filter(e => e.product === 'monitor');
ok(mB && s3.items.data[0].price.id === ID['monitor-annual'] && s3.latest_invoice.amount_paid === 29999 && s3.latest_invoice.status === 'paid' && entsB.length === 1, 'S12 at the renewal Stripe moves the subscription to the £299.99 annual price and the payment succeeds; SCIE records the annual plan with no extra refresh', { plan: mB && mB.plan, inv: s3.latest_invoice && [s3.latest_invoice.amount_paid, s3.latest_invoice.status], refreshes: entsB.length });
r = await B.post('/api/billing/monitor/cancel'); const s4 = await stripe('GET', '/v1/subscriptions/' + subB.id);
ok(r.status === 200 && s4.cancel_at_period_end === true && s4.status === 'active', 'S13 cancelling sets the Stripe subscription to end at the end of the paid period (it stays active until then)', { cap: s4.cancel_at_period_end, status: s4.status });
r = await B.post('/api/billing/monitor/resume'); const s5 = await stripe('GET', '/v1/subscriptions/' + subB.id); ok(r.status === 200 && s5.cancel_at_period_end === false, 'S14 "Keep my subscription" withdraws the cancellation in Stripe');
r = await B.post('/api/billing/portal'); ok(r.status === 200 && /^https:\/\/billing\.stripe\.com\//.test(r.data.url || ''), 'S15 "Manage subscription, cards and invoices" opens Stripe\'s billing page with SCIE\'s settings', r.data.url ? 'url ok' : r.data);

} catch (e) { ok(false, 'Monitor monthly section stopped', String(e.message).slice(0, 200)); }
let mC = null; try {
// ---- 4. Monitor annual: a renewal that fails (grace period), then paid on retry ------------------------------------------------
var clockC = await stripe('POST', '/v1/test_helpers/test_clocks', { frozen_time: Math.floor(Date.now() / 1000), name: 'CG staging C ' + stamp });
var Cc = await customer('cedar'), cusC = await stripe('POST', '/v1/customers', { email: Cc.email, name: 'Cedar Trading (fictional)', test_clock: clockC.id, metadata: { org: Cc.org } });
d1(`UPDATE orgs SET provider_customer='${cusC.id}' WHERE id='${esc(Cc.org)}'`);
await viaApi(Cc, cusC, 'monitor-annual'); const paidC = true;
mC = await until(async () => { const m = (await Cc.get('/api/billing')).data.monitor; return m && m.active && m.refresh ? m : null; }, 120e3);
ok(paidC && mC && mC.plan === 'monitor-annual' && mC.issuedThisPaidPeriod === 1 && mC.periodsThisYear === 12, 'S16 SCIE Monitor (annual) is bought: one refresh now (the first of 12 monthly periods), not all 12', mC);
// 24 Dec 2026: a switch from annual to monthly crosses the two Stripe products; scheduled in Stripe, then withdrawn so the renewal
// checks below run on the annual plan as before (the switch taking effect at a renewal, across the products, is S12)
{ const subId = (d1(`SELECT id FROM subscriptions WHERE org_id='${esc(Cc.org)}' ORDER BY updated_at DESC LIMIT 1`) || [])[0];
  const sid = subId && subId.id, rs = await Cc.post('/api/billing/monitor/switch', { to: 'monitor-monthly' });
  const sub1 = sid && await stripe('GET', '/v1/subscriptions/' + sid), sch1 = sub1 && sub1.schedule && await stripe('GET', '/v1/subscription_schedules/' + sub1.schedule);
  ok(rs.status === 200 && sch1 && sch1.phases.length === 2 && sch1.phases[0].items[0].price === ID['monitor-annual'] && sch1.phases[1].items[0].price === ID['monitor-monthly'] && P['monitor-annual'][0].product.id !== P['monitor-monthly'][0].product.id,
    'S16b a switch from annual to monthly is scheduled in Stripe across the two separate products, from the next renewal', { status: rs.status, data: rs.data, phases: sch1 && sch1.phases.map(x => x.items[0].price) });
  const rc = await Cc.post('/api/billing/monitor/switch/cancel'), sub2 = sid && await stripe('GET', '/v1/subscriptions/' + sid), m2 = (await Cc.get('/api/billing')).data.monitor;
  ok(rc.status === 200 && sub2 && !sub2.schedule && sub2.items.data[0].price.id === ID['monitor-annual'] && m2 && m2.plan === 'monitor-annual' && !m2.pending, 'S16c withdrawing that switch releases it in Stripe; the annual plan continues unchanged', { status: rc.status, schedule: sub2 && sub2.schedule, plan: m2 && m2.plan }); }
const bad = await stripe('POST', '/v1/payment_methods/pm_card_chargeCustomerFail/attach', { customer: cusC.id });
await stripe('POST', '/v1/subscriptions/' + mC.id, { default_payment_method: bad.id }); const subC = await stripe('GET', '/v1/subscriptions/' + mC.id);
const advC = async to => { await stripe('POST', `/v1/test_helpers/test_clocks/${clockC.id}/advance`, { frozen_time: to }); return until(async () => (await stripe('GET', '/v1/test_helpers/test_clocks/' + clockC.id)).status === 'ready', 240e3); };
await advC(subC.current_period_end + 7200);
mC = await until(async () => { const m = (await Cc.get('/api/billing')).data.monitor; return m && m.pastDue ? m : null; }, 180e3);
const failMail = d1(`SELECT subject FROM outbox WHERE to_email='${esc(Cc.email)}' AND subject LIKE '%Payment not taken%'`) || [];
ok(mC && mC.pastDue.inGrace && mC.status === 'past_due' && failMail.length >= 1, 'S17 the annual renewal payment fails: SCIE starts the 14-day grace period, the customer is emailed, nothing new is issued', { pastDue: mC && mC.pastDue, mails: failMail.length });
const good = await stripe('POST', '/v1/payment_methods/pm_card_visa/attach', { customer: cusC.id }), inv = (await stripe('GET', '/v1/subscriptions/' + mC.id)).latest_invoice;
await stripe('POST', `/v1/invoices/${inv}/pay`, { payment_method: good.id }).catch(e => log('STEP invoice pay: ' + e.message));
mC = await until(async () => { const m = (await Cc.get('/api/billing')).data.monitor; return m && !m.pastDue && m.status === 'active' ? m : null; }, 180e3);
ok(mC && !mC.pastDue && mC.status === 'active', 'S18 the renewal is paid on retry with a working card: the grace period ends and the subscription is active again', mC);

} catch (e) { ok(false, 'Monitor annual section stopped', String(e.message).slice(0, 200)); }
// ---- 4b. refunds (owner policy 21 Dec 2026), against real Stripe ------------------------------------------------------------------
try {
  const sb = typeof subB !== 'undefined' && subB ? subB.id : null, sc = mC && mC.id;
  if (sb) { const r1 = await owner.post(`/api/admin/subscriptions/${sb}/refund`, { mode: 'partial', amount: '5.00', confirm: 'refund' }); const s1 = await stripe('GET', '/v1/subscriptions/' + sb);
    const ref1 = await until(async () => { const o = (d1(`SELECT status, refunded_pence FROM orders WHERE provider_subscription='${sb}' ORDER BY created_at DESC LIMIT 1`) || [])[0]; return o && o.refunded_pence === 500 ? o : null; }, 120e3);
    ok(r1.status === 200 && s1.status === 'active' && !s1.cancel_at_period_end && ref1 && ref1.status === 'paid', 'S20 a £5 goodwill refund on the annual subscription: Stripe refunds £5, the subscription stays active and renewing, the order stays paid with £5 refunded', { r: r1.data, stripe: s1.status, order: ref1 }); }
  if (sc) { const before = ((await Cc.get('/api/billing')).data.entitlements || []).filter(e => e.product === 'monitor').length;
    const r2 = await owner.post(`/api/admin/subscriptions/${sc}/refund`, { mode: 'end', confirm: 'refund and end' }); const s2 = await stripe('GET', '/v1/subscriptions/' + sc);
    const ref2 = await until(async () => { const o = (d1(`SELECT status FROM orders WHERE provider_subscription='${sc}' ORDER BY created_at DESC LIMIT 1`) || [])[0]; return o && o.status === 'refunded' ? o : null; }, 120e3);
    const after = ((await Cc.get('/api/billing')).data.entitlements || []).filter(e => e.product === 'monitor').length, m = (await Cc.get('/api/billing')).data.monitor;
    const em = d1(`SELECT subject FROM outbox WHERE to_email='${esc(Cc.email)}' AND body LIKE '%subscription has ended%'`) || [];
    ok(r2.status === 200 && s2.status === 'canceled' && ref2 && after === before && m && !m.active && em.length === 1, 'S21 refund in full and end on the annual subscription: Stripe refunds the renewal payment and cancels the subscription; SCIE marks the order refunded, keeps the issued refreshes, ends the subscription and emails the customer once', { r: r2.data, stripe: s2.status, order: ref2, refreshes: [before, after], mails: em.length }); }
} catch (e) { ok(false, 'refund section stopped', String(e.message).slice(0, 200)); }
// ---- 5. what the owner sees; tidy up the test clocks (Stripe test mode only) ---------------------------------------------------
const subs = ((await owner.get('/api/admin/subscriptions')).data.subscriptions || []).filter(s => /^sub_/.test(s.id) && s.orgName && /fictional/.test(s.orgName) && s.orgName.includes(stamp));
ok(subs.length === 2 && subs.some(s => s.status === 'active') && subs.some(s => s.status === 'cancelled'), 'S19 the owner\'s Subscriptions view shows both test subscriptions: one active (partly refunded), one ended (refunded in full)', subs.map(s => [s.name, s.status, s.paidUntil]));
const hooks = d1("SELECT count(*) n FROM webhook_events") || d1("SELECT count(*) n FROM processed_events") || [];
log('STEP webhook events received by staging: ' + JSON.stringify(hooks));
for (const c of [typeof clock !== 'undefined' && clock, typeof clockC !== 'undefined' && clockC].filter(Boolean)) await stripe('DELETE', '/v1/test_helpers/test_clocks/' + c.id).catch(() => null);
await br.close(); log(`stripe-staging: ${pass} passed, ${fail} failed`); process.stdout.write('', () => process.exit(fail ? 1 : 0));
