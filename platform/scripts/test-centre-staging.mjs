// Product Test Centre on STAGING with Stripe TEST MODE (owner approval 27 Dec 2026): the owner opens the test business and buys
// each paid package at £1 on Stripe's real Checkout page (test card), Stripe's real signed webhooks reach staging, then the owner
// refunds each from the Test Centre. Monitor test subscriptions are checked in Stripe to be set to end at the period end. Staging
// only: PORTAL_URL must be the staging address and the key sk_test_. Prints PASS/FAIL, Stripe object ids and statuses only.
import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, SK = process.env.SK || '', SEED = process.env.SEED;
if (!/chain-genius-staging\./.test(BASE || '') || !SK.startsWith('sk_test_')) { console.log('STOP: staging address and a sk_test_ key are required'); process.exit(1); }
let pass = 0, fail = 0; const log = (...a) => console.log(...a), ok = (c, m, d) => { c ? pass++ : fail++; log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), hmac = k => crypto.createHmac('sha256', SEED).update(k).digest('base64url'), esc = s => String(s).replace(/'/g, "''");
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-staging', '--remote', '--json', '--config', 'wrangler.staging.toml', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch { return null; } };
const form = (o, p = '') => Object.entries(o).flatMap(([k, v]) => v == null ? [] : typeof v === 'object' ? form(v, p ? `${p}[${k}]` : k).split('&').filter(Boolean) : [`${encodeURIComponent(p ? `${p}[${k}]` : k)}=${encodeURIComponent(v)}`]).join('&');
const stripe = async (m, path, body) => { const r = await fetch('https://api.stripe.com' + path, { method: m, headers: { Authorization: 'Bearer ' + SK, 'Content-Type': 'application/x-www-form-urlencoded', 'Stripe-Version': '2024-06-20' }, body: body ? form(body) : undefined }); const j = await r.json(); if (j.error) throw new Error(j.error.message); return j; };
class Client { constructor() { this.jar = {}; } // keeps every cookie: the owner's session and the Test Centre cookie are separate
  get cookie() { return Object.entries(this.jar).map(([k, v]) => k + '=' + v).join('; '); }
  async req(method, path, body) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    for (const sc of r.headers.getSetCookie()) { const [kv] = sc.split(';'), i = kv.indexOf('='), k = kv.slice(0, i), v = kv.slice(i + 1); if (!v || /Max-Age=0/i.test(sc)) delete this.jar[k]; else this.jar[k] = v; }
    return { status: r.status, data: await r.json().catch(() => ({})) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
const until = async (fn, ms = 120e3, every = 5e3) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await sleep(every); } return v; };

const owner = new Client(), OE = 'owner@chain-genius-staging.internal', OP = 'Stg-' + hmac('cg-staging-owner-v1').slice(0, 24);
await owner.post('/api/auth/login', { email: OE, password: OP });
if ((await owner.get('/api/admin/overview')).status !== 200) { const row = (d1(`SELECT totp_secret FROM users WHERE email='${esc(OE)}'`) || [])[0]; if (row) await owner.post('/api/auth/mfa', { code: totp(row.totp_secret) }); }
ok((await owner.get('/api/admin/overview')).status === 200, 'C0 the staging owner is signed in with two-step sign-in');
const con = await owner.post('/api/admin/payments/connect'); ok(con.status === 200, 'C1 payment notifications connected on staging (Stripe test mode)', con.data);
const pptr = require('puppeteer-core'), br = await pptr.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
async function pay(url, card = '4242424242424242') { // Stripe's Checkout page; the card fields may sit inside Stripe's own frames (Dec 2026 layout)
  const pg = await br.newPage(); try { await pg.setViewport({ width: 1100, height: 1400 }); await pg.goto(url, { waitUntil: 'networkidle2', timeout: 60e3 });
    const find = async sels => { for (const f of pg.frames()) for (const sel of sels.flatMap(x => [x, 'pierce/' + x])) { const e = await f.$(sel).catch(() => null); if (e && await e.evaluate(x => { const b = x.getBoundingClientRect(); return !x.disabled && !x.readOnly && b.width > 0 && b.height > 0; }).catch(() => false)) return e; } return null; };
    const fill = async (sels, v) => { const e = await find(sels); if (e) { await e.click({ clickCount: 3 }); await e.type(v, { delay: 20 }); } return !!e; };
    const CARD = ['#cardNumber', 'input[name="number"]', 'input[autocomplete="cc-number"]', 'input[name="cardnumber"]', 'input[placeholder="Card number"]', 'input[aria-label*="Card number"]'];
    let num = null; for (let k = 0; k < 45 && !num; k++) { num = await find(CARD); if (!num && k === 5) await pg.click('input[type=radio][value=card]').catch(() => null); if (!num) await sleep(1000); }
    if (!num) { const seen = []; for (const f of pg.frames()) seen.push(...await f.$$eval('pierce/input', els => els.map(e => [e.id, e.name, e.autocomplete, e.placeholder, e.disabled ? 'disabled' : '', e.readOnly ? 'readonly' : '', Math.round(e.getBoundingClientRect().width)].filter(Boolean).join('/'))).catch(() => []));
      log('STEP inputs seen: ' + seen.slice(0, 25).join(' | ')); throw new Error('card number field not found'); }
    const save = await find(['#enableStripePass', 'input[name="enableStripePass"]']); if (save && await save.evaluate(x => x.checked)) await save.click().catch(() => null); // no Link account, no phone number
    await num.click({ clickCount: 3 }); await num.type(card, { delay: 20 });
    await fill(['#cardExpiry', 'input[name="expiry"]', 'input[autocomplete="cc-exp"]'], '12 / 34');
    await fill(['#cardCvc', 'input[name="cvc"]', 'input[autocomplete="cc-csc"]'], '123');
    await fill(['#billingName', 'input[name="name"]', 'input[autocomplete="cc-name"]'], 'Test Buyer');
    for (const f of pg.frames()) { const c = await f.$('#billingCountry, select[name="country"]').catch(() => null) || await f.$('pierce/#billingCountry').catch(() => null) || await f.$('pierce/select[name="country"]').catch(() => null); if (c) { await c.select('GB').catch(() => null); break; } } await sleep(800);
    await fill(['#billingPostalCode', 'input[name="postalCode"]', 'input[autocomplete="postal-code"]'], 'SW1A 1AA');
    await sleep(1000); let clicked = false; // the Pay button (not "Apple Pay"), in whichever frame it is
    for (let k = 0; k < 20 && !clicked; k++) { for (const f of pg.frames()) { for (const el of await f.$$('pierce/button').catch(() => [])) { const yes = await el.evaluate(b => { const t = (b.innerText || '').trim(), r = b.getBoundingClientRect(); return r.width > 0 && (b.getAttribute('data-testid') === 'hosted-payment-submit-button' || /^(Pay|Subscribe)$/.test(t.split('\n')[0].trim())); }).catch(() => false);
          if (yes) { await el.click(); clicked = true; break; } } if (clicked) break; } if (!clicked) await sleep(1000); }
    if (!clicked) throw new Error('Pay button not found'); await pg.waitForFunction(b => location.href.startsWith(b), { timeout: 90e3 }, BASE); return true;
  } catch (e) { log('STEP checkout page: ' + String(e.message).slice(0, 160)); const jpg = await pg.screenshot({ type: 'jpeg', quality: 30 }).catch(() => null); if (jpg) log('IMG checkout-error ' + Buffer.from(jpg).toString('base64')); return false; } finally { await pg.close(); } }

const status = async key => (await owner.get('/api/admin/test-centre')).data.packages.find(k => k.key === key);
const step = (st, nm) => (st && st.steps.find(s => s.name === nm)) || {};
try {
  await owner.post('/api/admin/test-centre/setup'); const tc = (await owner.get('/api/admin/test-centre')).data;
  ok(tc.business && tc.packages.length === 5 && tc.payments === 'online', 'C2 the permanent test business exists; five packages; payments online', tc.business && { email: tc.business.email.replace(/^[^@+]+/, '***'), payments: tc.payments });
  // a customer's view never changes: real prices, no test line
  const anonCat = (await new Client().get('/api/catalog')).data, ds = anonCat.products.find(p => p.key === 'diagnostic-stock');
  ok(ds && ds.price === 39.99 && !anonCat.testCentre, 'C3 visitors and customers still see the real prices (Stock £39.99)', ds && ds.price);
  // tidy: refund and end any test left unfinished by an earlier run (records are kept)
  for (const k of tc.packages) { if (k.order && k.order.refundable && !k.key.startsWith('monitor')) await owner.post(`/api/admin/payments/${k.order.id}/refund`, { confirm: 'refund' });
    if (k.order && k.order.subscription && !step(k, 'Subscription ended').done) await owner.post(`/api/admin/subscriptions/${k.order.subscription}/refund`, { mode: 'end', confirm: 'refund and end' }).catch(() => null); }
  await sleep(8000);
  const op = await owner.post('/api/admin/test-centre/open'), me = (await owner.get('/api/auth/me')).data;
  ok(op.status === 200 && me.testCentre && me.user && /\+cgtest@/.test(me.user.email), 'C4 the owner opened the customer journey as the test business, without signing in again');
  const cat = (await owner.get('/api/catalog')).data; ok(['diagnostic-stock', 'diagnostic-manufacturing', 'monitor-monthly', 'monitor-annual'].every(k => { const p = cat.products.find(x => x.key === k); return p && p.price === 1 && p.buy === 'online'; }), 'C5 inside the test business each paid package is £1 and can be bought', cat.products.map(p => p.key + ':' + p.price));
  for (const key of ['diagnostic-stock', 'diagnostic-manufacturing', 'monitor-monthly', 'monitor-annual']) {
    const monitor = key.startsWith('monitor');
    const r = await owner.post('/api/billing/checkout', monitor ? { product: key, agreeRenewal: true } : { product: key });
    const csId = r.data.url ? new URL(r.data.url).pathname.split('/').pop() : null, cs = csId ? await stripe('GET', `/v1/checkout/sessions/${csId}?expand[]=line_items.data.price.product`).catch(e => ({ e: e.message })) : null;
    const li = cs && cs.line_items && cs.line_items.data[0];
    ok(cs && cs.amount_total === 100 && cs.currency === 'gbp' && li && li.price.product.name === 'Chain Genius internal test: ' + (cat.products.find(p => p.key === key) || {}).name && (cs.metadata || {}).test === '1'
      && (!monitor || li.price.recurring.interval === (key === 'monitor-annual' ? 'year' : 'month')), `C6 ${key}: Stripe's checkout is £1.00 GBP under the internal test product${monitor ? ', recurring ' + (key === 'monitor-annual' ? 'yearly' : 'monthly') : ''}`, cs && (cs.e || { total: cs.amount_total, cur: cs.currency, product: li && li.price.product.name, recurring: li && li.price.recurring }));
    const paidOk = r.data.url && await pay(r.data.url); ok(paidOk, `C7 ${key}: paid on Stripe's real Checkout page with the test card`); if (!paidOk) continue;
    let st = await until(async () => { const s = await status(key); return step(s, 'Payment confirmed by Stripe (signed webhook)').done && (monitor ? step(s, 'Monthly refresh granted').done && step(s, 'Subscription created, set not to renew').done : step(s, 'Entitlement granted').done) ? s : null; }, 150e3);
    ok(!!st, `C8 ${key}: Stripe's signed webhook confirmed the £1 payment and the ${monitor ? 'first refresh was granted and the subscription marked not to renew' : 'entitlement was granted'}`, st ? undefined : (await status(key)).steps);
    if (monitor && st && st.order && st.order.subscription) { const sub = await stripe('GET', '/v1/subscriptions/' + st.order.subscription); ok(sub.cancel_at_period_end === true && sub.status === 'active', `C9 ${key}: in Stripe the subscription is set to end at the period end (it cannot renew)`, { status: sub.status, cancel_at_period_end: sub.cancel_at_period_end }); }
    const again = await owner.post('/api/billing/checkout', monitor ? { product: key, agreeRenewal: true } : { product: key }); ok(again.status === 400, `C10 ${key}: a second test waits until this one is refunded`, again.data.code);
    st = await status(key);
    const rf = monitor ? await owner.post(`/api/admin/subscriptions/${st.order.subscription}/refund`, { mode: 'end', confirm: 'refund and end' }) : await owner.post(`/api/admin/payments/${st.order.id}/refund`, { confirm: 'refund' });
    const done = await until(async () => { const s = await status(key); return step(s, 'Refund confirmed by Stripe').done && (!monitor || step(s, 'Subscription ended').done) ? s : null; }, 150e3);
    ok(rf.status === 200 && !!done, `C11 ${key}: refunded from the Test Centre; Stripe's refund event confirmed it${monitor ? ', and the subscription ended' : ''}`, done ? undefined : [rf.data, (await status(key)).steps]);
    if (monitor && st && st.order && st.order.subscription) { const sub = await stripe('GET', '/v1/subscriptions/' + st.order.subscription); ok(sub.status === 'canceled', `C12 ${key}: in Stripe the subscription is cancelled (no further payment can be taken)`, sub.status); }
  }
  // the Free Health Check through the same customer journey (no payment)
  await owner.post('/api/test-centre/return'); await owner.post('/api/admin/test-centre/reset-free'); await owner.post('/api/admin/test-centre/open');
  const cid = (await owner.post('/api/cases', { package: 'health-check' })).data.id; await fetch(BASE + `/api/cases/${cid}/files?name=stock.csv`, { method: 'POST', headers: { 'X-CG-Request': '1', Cookie: owner.cookie }, body: 'SKU,Description,On hand,Unit cost\nHG-1,Hose 10m (fictional),4,3.50\nHG-2,Trowel (fictional),12,2.10\n' });
  const sub = await owner.post(`/api/cases/${cid}/submit`, {}); const fh = await status('health-check');
  ok(sub.status === 200 && step(fh, 'Assessment sent').done, 'C13 the Free Health Check was sent from the test business through the normal journey', [sub.status, sub.data.error, fh && fh.steps]);
  await owner.post('/api/test-centre/return');
  const pay2 = (await owner.get('/api/admin/payments')).data, biz = (await owner.get('/api/admin/business')).data, tOrg = tc.business.id;
  const tp = pay2.payments.filter(p => p.org_id === tOrg);
  ok(tp.length >= 4 && tp.every(p => p.test), 'C14 test payments are kept and marked Test under Payments', tp.slice(0, 6).map(p => [p.product, p.status, p.amount_pence, p.refunded_pence]));
  const tcAmt = d1(`SELECT sum(amount_pence) s FROM orders WHERE test=1 AND org_id='${esc(tOrg)}'`), allAmt = d1("SELECT sum(o.amount_pence) s FROM orders o JOIN orgs g ON g.id=o.org_id WHERE g.showcase=0 AND g.test=0 AND o.test=0");
  const tot = (pay2.totals || []).reduce((a, t) => a + (t.pence || 0), 0);
  ok(tcAmt && tcAmt[0].s > 0 && tot === ((allAmt && allAmt[0].s) || 0), 'C15 the test payments are left out of the payment totals and revenue', { testPence: tcAmt && tcAmt[0].s, totals: tot, nonTest: allAmt && allAmt[0].s });
  const aud = d1("SELECT action, count(*) n FROM audit WHERE action LIKE 'test.%' GROUP BY action") || []; log('STEP audit: ' + aud.map(a => a.action + ' x' + a.n).join(', '));
  ok(['test.journey_opened', 'test.checkout_started', 'test.renewal_stopped'].every(a => aud.some(x => x.action === a)), 'C16 every Test Centre action is in the audit trail (test.*)');
  const fin = (await owner.get('/api/admin/test-centre')).data.packages.map(k => k.key + ': ' + k.result); log('STEP Test Centre now shows: ' + fin.join('; '));
} catch (e) { ok(false, 'unexpected stop: ' + String(e.message).slice(0, 200)); }
await br.close(); log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
