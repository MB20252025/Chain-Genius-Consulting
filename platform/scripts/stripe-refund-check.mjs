// STAGING + Stripe TEST MODE: verifies the owner's manual £39.99 Stock Diagnostic purchase (made by the fictional account
// "FICTIONAL TEST Garden Supplies ..."), then refunds it through the owner's normal refund route and checks every record.
// Also lists which payment methods the test-mode checkout offers (read-only). Never touches live; prints ids and statuses only.
import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const BASE = process.env.PORTAL_URL, SK = process.env.SK || '', SEED = process.env.SEED;
if (!/chain-genius-staging\./.test(BASE || '') || !SK.startsWith('sk_test_')) { console.log('STOP: staging and a sk_test_ key only'); process.exit(1); }
let pass = 0, fail = 0; const log = (...a) => console.log(...a), ok = (c, m, d) => { c ? pass++ : fail++; log((c ? 'PASS: ' : 'FAIL: ') + m + (d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const sleep = ms => new Promise(r => setTimeout(r, ms)), esc = s => String(s).replace(/'/g, "''"), hmac = k => crypto.createHmac('sha256', SEED).update(k).digest('base64url');
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-staging', '--remote', '--json', '--config', 'wrangler.staging.toml', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const stripe = async (path) => { const r = await fetch('https://api.stripe.com' + path, { headers: { Authorization: 'Bearer ' + SK, 'Stripe-Version': '2024-06-20' } }); return r.json(); };
let cookie = ''; const req = async (m, p, b) => { const h = { 'X-CG-Request': '1', 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; const r = await fetch(BASE + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return { status: r.status, data: await r.json().catch(() => ({})) }; };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
const OE = 'owner@chain-genius-staging.internal'; await req('POST', '/api/auth/login', { email: OE, password: 'Stg-' + hmac('cg-staging-owner-v1').slice(0, 24) });
if ((await req('GET', '/api/admin/overview')).status !== 200) { const row = (d1(`SELECT totp_secret FROM users WHERE email='${OE}'`) || [])[0]; if (row) await req('POST', '/api/auth/mfa', { code: totp(row.totp_secret) }); }

// ---- the purchase -------------------------------------------------------------------------------------------------------
const org = (d1("SELECT id, name, showcase FROM orgs WHERE name LIKE 'FICTIONAL TEST Garden Supplies (staging only)%' ORDER BY created_at DESC LIMIT 1") || [])[0];
const ord = org && (d1(`SELECT * FROM orders WHERE org_id='${esc(org.id)}' AND product='diagnostic-stock' ORDER BY created_at DESC LIMIT 1`) || [])[0];
const user = org && (d1(`SELECT u.email FROM users u JOIN memberships m ON m.user_id=u.id WHERE m.org_id='${esc(org.id)}'`) || [])[0];
log('STEP order: ' + JSON.stringify(ord && { id: ord.id, status: ord.status, amount: ord.amount_pence, currency: ord.currency, paid_at: ord.paid_at, refunded: ord.refunded_pence }));
const pi = ord && ord.provider_payment ? await stripe('/v1/payment_intents/' + ord.provider_payment + '?expand[]=latest_charge') : null;
ok(pi && pi.status === 'succeeded' && pi.amount === 3999 && pi.currency === 'gbp' && !pi.livemode, 'R1 the Stripe test payment exists: £39.99, GBP, succeeded, test mode', pi && { status: pi.status, amount: pi.amount, currency: pi.currency });
const sess = ord && ord.provider_payment ? ((await stripe('/v1/checkout/sessions?payment_intent=' + ord.provider_payment)).data || [])[0] : null;
ok(org && !org.showcase && user && /^fictional-test-.*@example\.com$/.test(user.email) && sess && sess.client_reference_id === ord.id && (sess.metadata || {}).org === org.id, 'R2 the order belongs to the fictional test business and its account; Stripe\'s checkout session names this order and business', { business: org && org.name, account: user && user.email });
const ent = ord && (d1(`SELECT status, uses_total, uses_left FROM entitlements WHERE order_id='${esc(ord.id)}'`) || []);
ok(ord && ['paid', 'refunded'].includes(ord.status) && ord.amount_pence === 3999 && ent && ent.length === 1 && ent[0].uses_total === 1, 'R3 SCIE recorded the order (£39.99, paid) and exactly one Stock Diagnostic entitlement', { order: ord && ord.status, ent });
const evs = sess ? ((await stripe('/v1/events?type=checkout.session.completed&limit=100')).data || []).filter(e => e.data.object.id === sess.id) : [];
const seen = evs.length ? (d1(`SELECT id, handled FROM payment_events WHERE id IN (${evs.map(e => `'${e.id}'`).join(',')})`) || []) : [];
ok(evs.length === 1 && seen.length === 1 && /paid|order/i.test(seen[0].handled || '') && evs[0].pending_webhooks === 0, 'R4 Stripe sent one "checkout completed" event; staging recorded and handled it exactly once (nothing left undelivered)', { stripeEvents: evs.length, recorded: seen, pending: evs[0] && evs[0].pending_webhooks });
const pays = (await req('GET', '/api/admin/payments')).data, po = (pays.payments || pays.orders || []).find(x => ord && x.id === ord.id);
ok(po && po.amount_pence === 3999 && /FICTIONAL TEST/.test(po.org_name || '') && !po.showcase, 'R5 the owner\'s Payments page lists it against the fictional business at £39.99', po && { status: po.status, amount: po.amount_pence });
const rc = ord && ord.receipt_url, rr = rc ? await fetch(rc) : null, iv = ord && ord.invoice_url, ir = iv ? await fetch(iv) : null;
ok(rr && rr.status === 200 && (!iv || (ir && ir.status === 200)), 'R6 the receipt link SCIE shows under Billing opens (200)' + (iv ? ', and the invoice link' : '; a one-off card payment has no separate invoice (receipt only)'), { receipt: !!rc, status: rr && rr.status, invoice: !!iv, invStatus: ir && ir.status });

// ---- the refund, through the owner's normal route --------------------------------------------------------------------------
if (ord && ord.status === 'paid') { const r = await req('POST', `/api/admin/payments/${ord.id}/refund`, { confirm: 'refund' }); log('STEP refund requested: ' + JSON.stringify(r.data)); }
let after; for (let i = 0; i < 24; i++) { after = (d1(`SELECT status, refunded_pence FROM orders WHERE id='${esc(ord.id)}'`) || [])[0]; if (after && after.status === 'refunded') break; await sleep(5000); }
const refunds = pi ? (await stripe('/v1/refunds?payment_intent=' + pi.id)).data || [] : [];
ok(refunds.length === 1 && refunds[0].status === 'succeeded' && refunds[0].amount === 3999, 'R7 Stripe confirms one full refund of £39.99', refunds.map(x => [x.status, x.amount]));
ok(after && after.status === 'refunded' && after.refunded_pence === 3999, 'R8 SCIE records the order as refunded (£39.99)', after);
const ent2 = d1(`SELECT status, uses_left FROM entitlements WHERE order_id='${esc(ord.id)}'`) || [];
ok(ent2.length === 1 && ent2[0].status === 'cancelled', 'R9 the unused Stock Diagnostic entitlement is cancelled by the full refund (the rule in the code: unused uses end, a used one stays used)', ent2);
const rfEv = d1(`SELECT count(*) n FROM payment_events WHERE type='charge.refunded' AND received_at>'${new Date(Date.now() - 3600e3).toISOString()}'`) || [{}];
const mails = user ? d1(`SELECT subject FROM outbox WHERE to_email='${esc(user.email)}' AND subject LIKE '%Refund issued%'`) || [] : [];
ok(mails.length === 1, 'R10 the customer is notified of the refund once (recorded in staging\'s outbox)', { mails: mails.length, refundEvents: rfEv[0].n });
const aud = d1(`SELECT action FROM audit WHERE org_id='${esc(org.id)}' AND action LIKE 'order.refund%'`) || [];
ok(aud.some(a => a.action === 'order.refund_requested') && aud.some(a => a.action === 'order.refunded'), 'R11 the audit trail has the owner\'s request and Stripe\'s confirmation', aud.map(a => a.action));
const ov = (await req('GET', '/api/admin/business')).data; log('STEP owner revenue rows (this month): ' + JSON.stringify((ov.revenue || []).slice(0, 3)));

// ---- payment methods offered in TEST mode (read-only) -------------------------------------------------------------------------
const pmc = (await stripe('/v1/payment_method_configurations?limit=20')).data || [];
for (const c of pmc) { const on = Object.entries(c).filter(([k, v]) => v && typeof v === 'object' && v.display_preference && v.available).map(([k]) => k); log(`STEP test-mode payment methods (${c.name}${c.is_default ? ', default' : ''}, livemode ${c.livemode}): ${on.join(', ')}`); }
log(`stripe-refund-check: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
