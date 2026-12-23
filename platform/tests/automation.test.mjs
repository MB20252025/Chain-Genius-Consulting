// portal-vars: AUTO_RELEASE=green REVIEW_FIRST_REPORTS=off STRIPE_SECRET_KEY=sk_test_local STRIPE_WEBHOOK_SECRET=whsec_test_local STRIPE_API_BASE=http://127.0.0.1:8699 STRIPE_PRICE_DIAGNOSTIC_STOCK=price_stock STRIPE_PRICE_QUARTERLY_STOCK=price_quarterly STRIPE_PRICE_CONSULTANT_REVIEW=price_review STRIPE_PRICE_FINDINGS_REVIEW=price_findings QC_TODAY=2026-12-13
// Self-service and automation (owner brief 13 Dec 2026, sections 2, 3, 6 and 7), end to end on the real Workers runtime:
// the Green/Amber/Red release rules, payments through a local stand-in for Stripe (signed webhooks exactly as Stripe sends
// them), package entitlements, automatic release of a GREEN report with no consultant, an AMBER report held with its reasons,
// a RED report the customer can fix, consultant review bought as an add-on, subscriptions, refunds and business reporting.
// Fictional example data only. No real payment provider is contacted.
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import http from 'node:http'; import { createRequire } from 'node:module';
import { assess, autoRelease, RULES } from '../src/lib/qc.js'; import { verifyWebhook } from '../src/lib/stripe.js';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine', WHSEC = 'whsec_test_local';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false, headers = {} } = {}) { const h = { 'X-CG-Request': '1', ...headers }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(s) { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const sign = (body, t = Math.floor(Date.now() / 1000), secret = WHSEC) => `t=${t},v1=${crypto.createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
const hook = async (ev, sig) => { const body = JSON.stringify(ev); const r = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': sig || sign(body) }, body }); return { status: r.status, data: await r.json() }; };

// ---- 1. the release rules on their own ------------------------------------------------------------------------------------
const good = { mapping: { status: 'complete' }, readiness: { overall: 'ready' }, months: 24, items: 25, productOnly: true, findings: [{ tier: 'Act now', confidence: 'High' }], dqHigh: [{ sheet: 'BOM', msg: 'Sheet is empty' }, { sheet: 'BOM', msg: 'Products with no BOM (material need cannot be estimated)' }] };
ok(assess(good, { review: 'auto' }).level === 'green', 'Q1 complete matching, ready data, supported findings: GREEN (bills of materials not applying to a shop are not data problems)');
ok(assess({ ...good, findings: [{ tier: 'Act now', confidence: 'Low' }] }).rules.some(r => r.id === 'A-LOW-URGENT') && assess({ ...good, findings: [{ tier: 'Monitor', status: 'Verify first' }] }).level === 'amber', 'Q2 an urgent finding on low-confidence data, or records that disagree: AMBER');
ok(assess({ ...good, buildErrors: ['TypeError'] }).level === 'red' && !assess({ ...good, buildErrors: ['x'] }).customerCanFix, 'Q3 a report that did not build cleanly: RED, for the consultant');
ok(assess({ ...good, months: 4 }).level === 'red' && assess({ ...good, months: 4 }).customerCanFix && assess({ ...good, readiness: { overall: 'more-info' } }).customerCanFix, 'Q4 too little sales history, or data that cannot support the main analyses: RED, and the customer can fix it');
ok(assess(good, { review: 'consultant' }).rules.some(r => r.id === 'P-CONSULTANT') && assess(good, { review: 'auto', reviewFirstReports: true, firstReport: true }).level === 'amber', 'Q5 consultant review bought, or first reports set to be reviewed: held for the consultant');
ok(!autoRelease({}, assess(good)) && !autoRelease({ AUTO_RELEASE: 'off' }, assess(good)) && autoRelease({ AUTO_RELEASE: 'green' }, assess(good)) && !autoRelease({ AUTO_RELEASE: 'green' }, assess({ ...good, months: 2 })), 'Q6 nothing is released automatically unless AUTO_RELEASE = "green", and then only GREEN');
{ const q = assess(good, { review: 'auto', firstReport: true, reviewFirstReports: true }), q2 = assess(good, { review: 'auto', firstReport: false, reviewFirstReports: true });
  const live = fs.readFileSync(new URL('../wrangler.toml', import.meta.url), 'utf8');
  ok(q.level === 'amber' && q.rules.some(r => r.id === 'P-FIRST') && !autoRelease({ AUTO_RELEASE: 'green' }, q) && q2.level === 'green' && /^REVIEW_FIRST_REPORTS = "on"/m.test(live),
    'Q6b owner decision 16 Dec 2026: with REVIEW_FIRST_REPORTS = "on" (set for the live site) a customer\'s FIRST report is held for the owner even when every other rule passes; later GREEN reports still release automatically (this file tests automatic release with it off)', { q: q.level, q2: q2.level }); }
ok(Object.values(RULES).every(r => r.text && ['red', 'amber'].includes(r.level)), 'Q7 every rule says in plain words why a report was held');
{ const env = { STRIPE_WEBHOOK_SECRET: WHSEC }, body = '{"id":"evt_1"}', t = Math.floor(Date.now() / 1000);
  ok(await verifyWebhook(env, body, sign(body, t)) && !await verifyWebhook(env, body + ' ', sign(body, t)) && !await verifyWebhook(env, body, sign(body, t - 600)) && !await verifyWebhook(env, body, sign(body, t, 'whsec_other')), 'Q8 payment webhooks: a correct signature is accepted; a changed body, an old timestamp or another secret is refused'); }

// ---- 2. a stand-in for Stripe's API on 127.0.0.1:8699 (sessions recorded, never charged) ----------------------------------
const calls = []; let n = 0;
const mock = http.createServer((q, s) => { let b = ''; q.on('data', d => b += d); q.on('end', () => { const p = Object.fromEntries(new URLSearchParams(b)); calls.push({ path: q.url, p, auth: q.headers.authorization });
  s.setHeader('Content-Type', 'application/json'); n++;
  if (q.url === '/v1/checkout/sessions') return s.end(JSON.stringify({ id: 'cs_test_' + n, url: 'https://checkout.stripe.test/c/' + n }));
  if (q.url === '/v1/billing_portal/sessions') return s.end(JSON.stringify({ id: 'bps_' + n, url: 'https://billing.stripe.test/p/' + n }));
  s.statusCode = 404; s.end('{"error":{"message":"unknown"}}'); }); });
await new Promise(r => mock.listen(8699, '127.0.0.1', r));
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js');
const anon = new Client(), admin = new Client(), cust = new Client(), PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', email: 'c@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await admin.post('/api/auth/login', { email: 'c@chain.test', password: 'river lantern orchard 2026' }); await admin.post('/api/auth/mfa/enable', { code: totp((await admin.post('/api/auth/mfa/setup')).data.secret) });
await anon.post('/api/auth/register', { name: 'Pat', business: 'Paws (fictional)', email: 'pat@paws.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => /verify\.html#/.test(m.body)); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] }); }
await cust.post('/api/auth/login', { email: 'pat@paws.test', password: PW }); await cust.post('/api/auth/terms', { accept: true, version: (await cust.get('/api/auth/me')).data.user.termsVersion });
const waitReport = async (id, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { await admin.post('/api/test/queue'); const d = (await admin.get(`/api/admin/cases/${id}`)).data; const f = d.files.find(x => x.kind === 'report'); if (f && (d.case.status !== 'submitted')) return d; await new Promise(r => setTimeout(r, 1500)); } return (await admin.get(`/api/admin/cases/${id}`)).data; };
async function send(pkg, files, matching, title) { // upload, match as the portal does (the customer accepts SCIE's proposals), send
  const cid = (await cust.post('/api/cases', { package: pkg, title })).data.id; for (const f of files) await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true });
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) }))), P = IN.plan(wb, null, null, pkg).plan;
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const res = IN.check(wb, P, Object.assign({ gbp: true, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, matching));
  await cust.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); return { cid, res, submit: () => cust.post(`/api/cases/${cid}/submit`, {}) };
}
const shop = GEN.build().find(b => b.id === 'pet-shop'), shopFiles = GEN.toBuffers(X, shop);
// a clean copy: the stock count no longer shows rabbit nuggets on order without a purchase order (the planted disagreement)
const clean = shopFiles.map(f => /Stock count/.test(f.name) ? { ...f, buf: Buffer.from(f.buf.toString('utf8').replace(/^PS-1014,(\d+),20,/m, 'PS-1014,$1,0,')) } : f);
// a short history: only the last 4 months of sales
const short = shopFiles.map(f => { if (!/Monthly sales/.test(f.name)) return f; const w = X.read(f.buf, { cellDates: true }), rows = X.utils.sheet_to_json(w.Sheets['Sales by month'], { header: 1 });
  const keep = [rows[0], ...rows.slice(1).filter(r => r[0] instanceof Date && r[0] >= new Date(2026, 7, 1))], nw = X.utils.book_new(); X.utils.book_append_sheet(nw, X.utils.aoa_to_sheet(keep, { cellDates: true }), 'Sales by month');
  return { ...f, buf: Buffer.from(X.write(nw, { type: 'buffer', bookType: 'xlsx' })) }; });

// ---- 3. catalogue and payment ---------------------------------------------------------------------------------------------
let r = await anon.get('/api/catalog'); const cat = r.data.products, P_ = k => cat.find(p => p.key === k);
ok(r.data.payments === 'online' && P_('diagnostic-stock').buy === 'online' && P_('health-check').buy === 'free' && P_('bespoke-analysis').buy === 'ask' && P_('diagnostic-manufacturing').buy === 'ask' && P_('quarterly-stock').subscription && cat.every(p => p.free ? p.price === 0 : p.price === null), 'B1 the catalogue: standard and premium products; online only where a price is set up with the provider; a price shown only where the owner has set one (admin › Prices; none here)');
ok(P_('diagnostic-stock').offer === 'standard' && P_('diagnostic-stock').review === 'auto' && P_('consultant-review').offer === 'premium' && P_('consultant-review').review === 'consultant', 'B2 the standard service is automated; premium services use the consultant');
const g = await send('diagnostic-stock', clean, shop.matching, 'Stock Diagnostic');
r = await g.submit(); ok(r.status === 402 && r.data.code === 'payment_required' && r.data.buy === 'diagnostic-stock', 'B3 a paid package cannot be sent before it is bought, and the customer is told what to buy', r.data);
r = await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' }); const order = r.data.order, sess = calls.find(c => c.path === '/v1/checkout/sessions');
ok(r.status === 200 && /^https:\/\/checkout\.stripe\.test\//.test(r.data.url) && sess.p['line_items[0][price]'] === 'price_stock' && sess.p.mode === 'payment' && sess.p.client_reference_id === order && sess.auth === 'Bearer sk_test_local' && !Object.keys(sess.p).some(k => k.startsWith('invoice_creation')), 'B4 checkout: the provider\'s hosted page with the configured price and the order reference, and no post-payment invoice (Stripe\'s receipt only: no Invoicing fee, 22 Dec 2026; card details never reach the portal)', sess && sess.p);
r = await cust.post('/api/billing/checkout', { product: 'bespoke-analysis' }); ok(r.status === 400 && r.data.code === 'not_online', 'B5 quoted services are not bought online: the customer is asked to message us');
const ev = { id: 'evt_paid_1', type: 'checkout.session.completed', data: { object: { id: 'cs_test_1', client_reference_id: order, payment_status: 'paid', amount_total: 145000, currency: 'gbp', payment_intent: 'pi_1', customer: 'cus_1', invoice: 'in_1', metadata: { order, product: 'diagnostic-stock' } } } };
r = await hook(ev, sign(JSON.stringify(ev), Math.floor(Date.now() / 1000), 'whsec_forged')); ok(r.status === 400, 'B6 a forged payment notification is refused');
r = await hook(ev); ok(r.status === 200 && r.data.handled === 'paid', 'B7 the signed notification marks the order paid', r.data);
r = await hook(ev); ok(r.data.duplicate === true, 'B8 the same notification twice is handled once');
r = await cust.get('/api/billing'); ok(r.data.orders[0].status === 'paid' && r.data.orders[0].amount_pence === 145000 && r.data.entitlements[0].uses_left === 1 && r.data.manage, 'B9 the customer sees the paid order (amount as charged by the provider) and one Stock Diagnostic to use', r.data);
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'pat@paws.test' && /Payment received/.test(m.subject)), 'B10 a payment confirmation email is sent automatically');

// ---- 4. GREEN: released automatically, nobody involved -----------------------------------------------------------------
r = await g.submit(); ok(r.status === 200 && r.data.status === 'analysing', 'G1 bought, so the assessment is sent and analysed at once', r.data);
r = await cust.get('/api/billing'); ok(r.data.entitlements[0].uses_left === 0 && r.data.entitlements[0].status === 'used', 'G2 sending used the purchase (one use)');
let d = await waitReport(g.cid), rep = d.files.find(f => f.kind === 'report');
ok(rep && rep.summary.qc.level === 'green' && rep.reportStatus === 'released' && d.case.status === 'report-ready', 'G3 every quality rule passed: the report was approved and released automatically', rep && { qc: rep.summary.qc, st: rep.reportStatus, case: d.case.status });
const c1 = await cust.get(`/api/cases/${g.cid}`); const shown = c1.data.files.find(f => f.kind === 'report');
ok(shown && (await cust.get(`/api/cases/${g.cid}/files/${shown.id}/download`)).data.slice(0, 4).toString() === '%PDF', 'G4 the customer downloads the finished PDF');
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'pat@paws.test' && /Your report is ready/.test(m.subject)) && d.timeline.some(e => e.action === 'report.released_automatically'), 'G5 the customer is emailed; the audit records an automatic release');
ok(!(await admin.get('/api/admin/overview')).data.queue.some(q => q.caseId === g.cid), 'G6 nothing about it reaches the consultant\'s queue');

// ---- 5. AMBER: held, with reasons -------------------------------------------------------------------------------------
await admin.post('/api/admin/orgs/' + d.case.orgId + '/entitlements', { product: 'diagnostic-stock', uses: 3 });
const a = await send('diagnostic-stock', shopFiles, shop.matching, 'Amber'); r = await a.submit(); d = await waitReport(a.cid); rep = d.files.find(f => f.kind === 'report');
ok(rep && rep.summary.qc.level === 'amber' && rep.summary.qc.rules.some(x => x.id === 'A-VERIFY') && rep.reportStatus === 'draft', 'A1 the original pet shop (stock list and purchase orders disagree): AMBER, held as a draft', rep && rep.summary.qc.rules);
ok(d.case.status === 'analysing' && /being checked/.test((await cust.get(`/api/cases/${a.cid}`)).data.case.statusNote) && !(await cust.get(`/api/cases/${a.cid}`)).data.files.some(f => f.kind === 'report'), 'A2 the customer is told the report is being checked, and sees nothing yet');
ok((await admin.get('/api/admin/overview')).data.queue.some(q => q.caseId === a.cid && q.kind === 'review') && (await admin.get('/api/admin/outbox')).data.outbox.some(m => /Report held for review \(AMBER\)/.test(m.subject) && /A-VERIFY/.test(m.body)), 'A3 the consultant gets it in the queue and by email, with the rule that held it');
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'pat@paws.test' && /^Your report is being checked/.test(m.subject) && /You do not need to do anything/.test(m.body)), 'A2b the customer is emailed that the report is prepared and being checked (processing update)');

// ---- 6. RED: the customer can fix it ---------------------------------------------------------------------------------
const s4 = await send('diagnostic-stock', short, shop.matching, 'Short'); r = await s4.submit(); const sc = (await cust.get(`/api/cases/${s4.cid}`)).data.case;
ok(r.data.status === 'more-data' && sc.status === 'more-data' && /needs more information/.test(sc.statusNote || '') && /sales/i.test(sc.statusNote || ''), 'R1 four months of sales: SCIE says the main analyses need more, so the customer is asked for more sales history at once (no report, no consultant)', { st: sc.status, note: sc.statusNote });
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'pat@paws.test' && /More information needed/.test(m.subject) && /same purchase/.test(m.body)) && !(await admin.get('/api/admin/overview')).data.queue.some(q => q.caseId === s4.cid), 'R2 the customer is emailed what to add (sending again uses the same purchase); nothing reaches the consultant');
// ---- 7. premium: consultant review bought for an assessment ------------------------------------------------------------
const p = await send('diagnostic-stock', clean, shop.matching, 'Premium');
r = await cust.post('/api/billing/checkout', { product: 'consultant-review', caseId: p.cid }); const ord2 = r.data.order;
r = await hook({ id: 'evt_paid_2', type: 'checkout.session.completed', data: { object: { id: 'cs_x', client_reference_id: ord2, payment_status: 'paid', amount_total: 29500, currency: 'gbp', metadata: { order: ord2, product: 'consultant-review', case: p.cid } } } });
r = await p.submit(); d = await waitReport(p.cid); rep = d.files.find(f => f.kind === 'report');
ok(rep && rep.summary.qc.rules.some(x => x.id === 'P-CONSULTANT') && rep.reportStatus === 'draft' && /reviewing your report/.test((await cust.get(`/api/cases/${p.cid}`)).data.case.statusNote || ''), 'P1 clean data, but consultant review was bought: held for the consultant\'s commentary, not released automatically', rep && rep.summary.qc);

// ---- 8. subscriptions, refunds, free health check, billing portal, business reporting ----------------------------------
const orgId = d.case.orgId, end = Math.floor(Date.now() / 1000) + 90 * 864e2;
r = await hook({ id: 'evt_inv_1', type: 'invoice.paid', data: { object: { id: 'in_9', subscription: 'sub_1', customer: 'cus_1', subscription_details: { metadata: { org: orgId, product: 'quarterly-stock' } }, lines: { data: [{ period: { end } }] } } } });
r = await cust.get('/api/billing'); ok(r.data.subscriptions.some(s => s.id === 'sub_1' && s.status === 'active') && r.data.entitlements.some(e => e.product === 'quarterly-stock' && e.uses_left === 1 && e.valid_until), 'S1 each paid quarter adds one Quarterly Stock Review, valid to the end of the period');
await hook({ id: 'evt_sub_del', type: 'customer.subscription.deleted', data: { object: { id: 'sub_1', status: 'canceled', cancel_at_period_end: false } } });
ok((await cust.get('/api/billing')).data.subscriptions.find(s => s.id === 'sub_1').status === 'cancelled', 'S2 a cancelled subscription is recorded');
r = await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' }); const ord3 = r.data.order;
await hook({ id: 'evt_paid_3', type: 'checkout.session.completed', data: { object: { client_reference_id: ord3, payment_status: 'paid', amount_total: 145000, currency: 'gbp', payment_intent: 'pi_3', metadata: { order: ord3 } } } });
await hook({ id: 'evt_ref_3', type: 'charge.refunded', data: { object: { id: 'ch_3', payment_intent: 'pi_3', amount: 145000, amount_refunded: 145000, refunded: true, currency: 'gbp' } } }); // Stripe's charge.refunded carries these (13 Dec 2026: refunds in part are now told apart)
r = await cust.get('/api/billing'); ok(r.data.orders.find(o => o.id === ord3).status === 'refunded' && r.data.entitlements.filter(e => e.status === 'cancelled').length === 1, 'S3 a refund cancels the unused purchase');
const h1 = await send('health-check', clean, shop.matching, 'Health 1'); const h2 = await send('health-check', clean, shop.matching, 'Health 2');
ok((await h1.submit()).status === 200 && (await h2.submit()).status === 402, 'S4 the Free Health Check needs no payment, and is one per business');
r = await cust.post('/api/billing/portal'); ok(r.status === 200 && /billing\.stripe\.test/.test(r.data.url), 'S5 cards, invoices, receipts and cancellations are managed in the provider\'s own pages');
r = await admin.get('/api/admin/business'); const B = r.data;
ok(B.customers >= 1 && B.releases30.some(x => x.release_mode === 'automatic') && B.quality30.some(x => x.qc_level === 'amber') && B.revenue.some(m => m.currency === 'gbp' && m.pence >= 145000) && B.autoRelease === 'green' && B.payments, 'S6 business reporting: customers, automatic releases, quality outcomes and revenue', B);
ok((await cust.get('/api/admin/business')).status === 403, 'S7 business reporting is for the consultant only');
// ---- 9. next stage (13 Dec 2026): examples for all three outcomes, duplicates, notifications, reports, team, operations ----
async function example(id) { const b = GEN.build().find(x => x.id === id), cid = (await cust.post('/api/cases', { package: b.package, example: id })).data.id, files = GEN.toBuffers(X, b);
  for (const f of files) await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true });
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) }))), P = IN.plan(wb, null, null, b.package).plan;
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const res = IN.check(wb, P, Object.assign({ gbp: true, dates: '', productOnly: false, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] }, b.matching));
  await cust.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); const r1 = await cust.post(`/api/cases/${cid}/submit`, {});
  let c; for (let i = 0; i < 80; i++) { c = (await cust.get(`/api/cases/${cid}`)).data; if (c.case.status !== 'analysing') break; await admin.post('/api/test/queue'); await new Promise(x => setTimeout(x, 1500)); }
  return { cid, first: r1.data, c, rep: c.files.find(f => f.kind === 'report') }; }
const ex1 = await example('garden-centre');
if (!(ex1.rep && ex1.c.case.status === 'report-ready')) console.log('E1 detail: ' + JSON.stringify({ case: ex1.c.case && { status: ex1.c.case.status, note: ex1.c.case.statusNote }, first: ex1.first, jobs: (await admin.get('/api/admin/system')).data.jobs, errors: (await admin.get('/api/admin/system')).data.errors.slice(0, 3) }).slice(0, 1500));
ok(ex1.rep && ex1.rep.quality && ex1.rep.quality.level === 'green' && ex1.c.case.status === 'report-ready', 'E1 the GREEN example (Hilltop Garden Centre, clean data): SCIE builds the report and every quality rule passes; the customer sees the report and "Quality check: GREEN"', ex1.rep && ex1.rep.quality);
const ex2 = await example('garden-centre');
ok(ex2.first.status === 'report-ready' && ex2.rep && ex2.rep.quality.level === 'green', 'E2 the same example for the next customer reuses the built report at once (examples cost no browser time after the first)', ex2.first);
const ex3 = await example('new-gift-shop');
ok(!ex3.rep && ex3.c.case.status === 'more-data' && /Quality check: RED/.test(ex3.c.case.statusNote) && /sales/i.test(ex3.c.case.statusNote), 'E3 the RED example (Little Lane Gifts, 3 months of sales): no report; the customer is told what a real business would need to add', ex3.c.case.statusNote);
ok(!(await admin.get('/api/admin/overview')).data.queue.some(q => [ex1.cid, ex2.cid, ex3.cid].includes(q.caseId)), 'E4 examples never reach the consultant');
r = await fetch(BASE + '/scie/', { headers: { Cookie: cust.cookie }, redirect: 'manual' }); ok(r.status === 302, 'E5 SCIE itself is not open to customers (consultant only)');
const k1 = await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' }), k2 = await cust.post('/api/billing/checkout', { product: 'diagnostic-stock' });
ok(k1.data.order === k2.data.order && k2.data.reused && k1.data.url === k2.data.url, 'D1 a second click on Buy within 30 minutes returns the same payment page: one purchase, never two', [k1.data, k2.data]);
r = await cust.post('/api/billing/checkout', { product: 'consultant-review', caseId: p.cid }); ok(r.status === 400 && /already been bought/.test(r.data.error), 'D2 consultant review cannot be bought twice for one assessment');
ok((await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'pat@paws.test' && /Data received/.test(m.subject) && /quality rules/.test(m.body)), 'N1 the customer is emailed when their data is received, with what happens next');
r = await cust.get('/api/reports'); ok(r.data.reports.some(x => x.caseId === g.cid && !x.example) && r.data.reports.some(x => x.example), 'N2 every report the customer has received is listed together (own and example reports)', r.data.reports.map(x => x.title));
const other = new Client(); await anon.post('/api/auth/register', { name: 'Olly', business: 'Other Ltd', email: 'olly@other.test', password: PW });
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'olly@other.test' && /verify\.html#/.test(m.body)); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] }); }
await other.post('/api/auth/login', { email: 'olly@other.test', password: PW });
ok((await other.get('/api/reports')).data.reports.length === 0 && (await other.get(`/api/cases/${g.cid}/files/${shown.id}/download`)).status === 404 && (await other.get('/api/billing')).data.orders.length === 0, 'N3 another business sees none of these reports, files or orders');
r = await cust.post('/api/team/invite', { email: 'sam@paws.test' }); ok(r.status === 200 && (await admin.get('/api/admin/outbox')).data.outbox.some(m => m.to_email === 'sam@paws.test' && /invite\.html#/.test(m.body)), 'T1 a customer invites a colleague to their business');
{ const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === 'sam@paws.test'); await anon.post('/api/auth/invite/accept', { token: o.body.match(/invite\.html#([\w-]+)/)[1], name: 'Sam', password: 'another long passphrase here' }); }
const sam = new Client(); await sam.post('/api/auth/login', { email: 'sam@paws.test', password: 'another long passphrase here' });
ok((await sam.get('/api/reports')).data.reports.length === (await cust.get('/api/reports')).data.reports.length, 'T2 the colleague sees the business\'s reports');
const samId = (await cust.get('/api/team')).data.members.find(m => m.email === 'sam@paws.test').id; await cust.post('/api/team/remove', { userId: samId });
ok((await sam.get('/api/reports')).status === 401, 'T3 removed from the team: signed out and no longer able to see anything');
ok((await other.post('/api/team/remove', { userId: samId })).status === 404 && (await cust.post('/api/team/remove', { userId: (await cust.get('/api/team')).data.members.find(m => m.you).id })).status === 400, 'T4 nobody can remove someone from another business, or remove themselves');
await fetch(BASE + '/api/test/error', { method: 'POST', headers: { 'X-CG-Request': '1' } });
r = await admin.get('/api/admin/system'); ok(r.data.errors.some(e => /test failure/.test(e.message) && /POST \/api\/test\/error/.test(e.route)) && Array.isArray(r.data.jobs), 'O1 unexpected server errors are recorded (route and message only) and shown to the consultant', r.data.errors.slice(0, 2));
ok((await admin.post('/api/admin/jobs/nope/retry')).status === 404 && (await cust.get('/api/admin/system')).status === 403, 'O2 only a failed build can be retried, and only by the consultant');
{ const held = (await admin.get(`/api/admin/cases/${a.cid}`)).data.files.find(f => f.kind === 'report'); await admin.post(`/api/admin/cases/${a.cid}/reports/${held.id}/approve`, { confirm: true });
  const v = (await admin.get('/api/admin/business')).data.validation; ok(v.some(x => x.qc_level === 'amber' && x.decision === 'approved' && x.n >= 1), 'V1 the consultant\'s decisions on graded reports are recorded, to validate the rules before automatic release is switched on', v); }
mock.close(); console.log(`\nautomation: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
