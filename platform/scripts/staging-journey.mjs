// END-TO-END journey on STAGING (20 Dec 2026, owner authorisation): fictional businesses and data only, both roles.
//   - the customer: registers (confirming fictional data), confirms the email from staging's own outbox, accepts the terms,
//     uploads the garden-centre example, matches, sends the Free Health Check, reads and downloads the report, upgrades
//     without re-uploading, adds an alternative-supplier column, sees the price, cannot send without agreeing, sends;
//   - the owner (a staging-only owner account; its password is derived from a CI secret, its two-step code from the STAGING
//     database): reviews and releases the first report, answers a message, sets the price, approves an alternative supplier
//     (and is refused for one that cannot be approved), rebuilds, approves and releases (Stripe only since 22 Dec 2026: the Diagnostic
//     is bought through a real Stripe TEST checkout session; the payment notification is delivered as Stripe delivers it, signed
//     with staging's own webhook secret, because Stripe's hosted card page cannot be scripted), checks revenue;
//   - checks: release only after approval AND payment, audit entries, emails (recipients, no owner-only text to customers),
//     another business cannot see this one's cases, reports or payments; phone and desktop screenshots.
// Never touches the live Worker or database: PORTAL_URL is the staging address and the database is chain-genius-staging.
// Prints PASS/FAIL lines, statuses and small screenshots only. No credentials are printed.
import fs from 'node:fs'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine', SEED = process.env.SEED;
if (!/chain-genius-staging\./.test(BASE || '')) { console.log('STOP: PORTAL_URL is not the staging address'); process.exit(1); }
let pass = 0, fail = 0; const log = (...a) => console.log(...a), ok = (c, m, d) => { c ? pass++ : fail++; log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 400))); }, step = (k, v) => log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-staging', '--remote', '--json', '--config', 'wrangler.staging.toml', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const esc = s => String(s).replace(/'/g, "''"), hmac = k => crypto.createHmac('sha256', SEED).update(k).digest('base64url'), sleep = ms => new Promise(r => setTimeout(r, ms));
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, raw = false) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json().catch(() => ({})) : Buffer.from(await r.arrayBuffer()), type: ct }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };

// ---- 0. the environment ---------------------------------------------------------------------------------------------------
const health = await (await fetch(BASE + '/api/health')).json(); ok(health.environment === 'staging', 'E0 the address is the STAGING environment (red banner, [TEST] emails)', health);

// ---- 1. the staging owner ---------------------------------------------------------------------------------------------------
const owner = new Client(), OE = 'owner@chain-genius-staging.internal', OP = 'Stg-' + hmac('cg-staging-owner-v1').slice(0, 24);
let r = await owner.post('/api/auth/login', { email: OE, password: OP });
if (r.status !== 200) { const s = await new Client().post('/api/setup', { token: hmac('cg-staging-setup-v1'), email: OE, password: OP, name: 'Staging Owner' }); step('owner set up', { status: s.status }); r = await owner.post('/api/auth/login', { email: OE, password: OP }); }
let me = (await owner.get('/api/auth/me')).data;
if (me && me.user && !me.user.totpEnabled && !(me.user.mfa)) { const sec = (await owner.post('/api/auth/mfa/setup')).data.secret; if (sec) await owner.post('/api/auth/mfa/enable', { code: totp(sec) }); }
if ((await owner.get('/api/admin/overview')).status !== 200) { const row = (d1(`SELECT totp_secret FROM users WHERE email='${esc(OE)}'`) || [])[0]; if (row && row.totp_secret) await owner.post('/api/auth/mfa', { code: totp(row.totp_secret) }); }
ok((await owner.get('/api/admin/overview')).status === 200, 'E1 the staging owner signs in with two-step verification');
// browser budget (1 Jan 2027): the journey builds three reports (Health Check, Diagnostic, Monitor refresh). It is the most important staging
// check, so it runs whole or not at all: when today's browser allowance cannot cover three builds it is deferred before anything is created
{ const bg = await owner.get('/api/admin/browser-budget'), b = bg.status === 200 ? bg.data : null;
  log(b ? `BUDGET: report builds today used ${Math.round(b.usedMs / 1000)} s of ${Math.round(b.limitMs / 1000)} s (${b.builds} builds, about ${Math.round(b.avgBuildMs / 1000)} s each)${b.exhausted ? `; builds are blocked (${b.limitMessage ? 'daily limit reached' : b.stalled + ' build(s) not finishing'}) until 00:00 UTC` : ''}` : 'BUDGET: not available (older portal)');
  if (b && (b.exhausted || b.remainingMs < 3 * b.avgBuildMs * 1.3)) { log(`DEFERRED: the staging journey needs three report builds (about ${Math.round(3 * b.avgBuildMs * 1.3 / 1000)} s of browser time) and today's allowance has ${Math.round(b.remainingMs / 1000)} s left; nothing was created. It runs when the allowance resets at 00:00 UTC.`);
    log(`staging-journey: ${pass} passed, ${fail} failed, deferred (browser allowance)`); process.stdout.write('', () => process.exit(fail ? 1 : 0)); await new Promise(() => {}); } }
await owner.put('/api/admin/prices/diagnostic-stock', { price: '39.99', available: true }); await owner.put('/api/admin/prices/diagnostic-manufacturing', { price: '59.99', available: true });

// ---- 2. a fictional customer ------------------------------------------------------------------------------------------------
const stamp = new Date().toISOString().slice(0, 16).replace(/\D/g, ''), CE = `garden-${stamp}@chain-genius-staging.internal`, CP = 'Cust-' + hmac('cg-staging-customer-' + stamp).slice(0, 20), BUSINESS = `Hilltop Garden Centre (fictional) ${stamp}`;
const cu = new Client(), anon = new Client();
r = await anon.post('/api/auth/register', { name: 'Hana Hilltop', business: BUSINESS, email: CE, password: CP }); const noFict = r.status;
r = await anon.post('/api/auth/register', { name: 'Hana Hilltop', business: BUSINESS, email: CE, password: CP, fictionalOnly: true });
ok(noFict === 400 && r.status < 300, 'J1 registration on staging requires confirming fictional data; the account is created', { noFict, status: r.status });
await cu.post('/api/auth/login', { email: CE, password: CP });
const vrow = (d1(`SELECT body FROM outbox WHERE to_email='${esc(CE)}' AND body LIKE '%verify.html#%' ORDER BY created_at DESC LIMIT 1`) || [])[0], tok = vrow && (vrow.body.match(/verify\.html#([\w-]+)/) || [])[1];
r = await cu.post('/api/auth/verify', { token: tok }); me = (await cu.get('/api/auth/me')).data; await cu.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); me = (await cu.get('/api/auth/me')).data;
ok(r.status === 200 && me.user.emailVerified && me.user.termsAccepted, 'J2 the confirmation email\'s link confirms the address; the terms are accepted');

// ---- 3. the Free Health Check ------------------------------------------------------------------------------------------------
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js'), files = GEN.toBuffers(X, GEN.build().find(b => b.id === 'garden-centre'));
const match = async (cid, pkg, fset) => { const { wb } = IN.combine(fset.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, pkg).plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const ol = L.oldOpenLines(wb, P, o); if (ol && ol.lines.length) o.oldLines = { decided: true, coming: ol.lines.map(x => x.key), notComing: [], unsure: [], total: ol.lines.length, at: new Date().toISOString().slice(0, 10) };
  const res = IN.check(wb, P, o); return cu.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); };
const hc = (await cu.post('/api/cases', { package: 'health-check', title: 'Free Health Check' })).data.id;
let up = 0; for (const f of files) up += (await cu.req('POST', `/api/cases/${hc}/files?name=${encodeURIComponent(f.name)}`, f.buf, true)).status === 201 ? 1 : 0;
r = await match(hc, 'health-check', files); const mres = r.data; r = await cu.post(`/api/cases/${hc}/submit`, { message: 'Staging test, fictional data.' });
ok(up === files.length && mres.status === 'complete' && r.status === 200 && r.data.status === 'analysing', 'J3 five files uploaded, matching complete, the Health Check sent and analysing', { up, m: mres.status, s: r.data.status });
// 1 Jan 2027: a build still open long after builds normally finish means today's browser allowance is blocked: the journey stops as
// DEFERRED (it runs whole another day) instead of waiting 18 minutes per report and then failing for a reason that is not the portal's
const blockedFor = async cid => { const bg = await owner.get('/api/admin/browser-budget'), b = bg.status === 200 ? bg.data : null, mine = b && (b.open || []).find(j => j.caseId === cid); return !!(b && (b.limitMessage || (mine && mine.ageS > b.stallAfterS))); };
const waitReport = async (cid, n = 1, ms = 18 * 60e3) => { const t = Date.now(); for (let k = 0; Date.now() - t < ms; k++) {
  if (k % 4 === 3 && await blockedFor(cid)) { log(`DEFERRED: a report build did not finish because today's browser allowance is blocked; the journey stops here and runs whole after 00:00 UTC (${pass} checks passed before this point).`); log(`staging-journey: ${pass} passed, ${fail} failed, deferred (browser allowance)`); process.stdout.write('', () => process.exit(fail ? 1 : 0)); await new Promise(() => {}); } const d = (await owner.get(`/api/admin/cases/${cid}`)).data; const rs = (d.files || []).filter(f => f.kind === 'report' && f.source === 'scie'); if (rs.length >= n) return d; await sleep(20e3); } return (await owner.get(`/api/admin/cases/${cid}`)).data; };
let ad = await waitReport(hc); let rep = (ad.files || []).filter(f => f.kind === 'report').at(-1);
ok(rep && ad.case.status !== 'report-ready', 'J4 SCIE builds the report; the first report of a customer is held for the owner (not released)', { status: ad.case && ad.case.status, rep: rep && rep.reportStatus });
if (rep) { r = await owner.post(`/api/admin/cases/${hc}/reports/${rep.id}/approve`, { confirm: true }); const r2 = await owner.post(`/api/admin/cases/${hc}/reports/${rep.id}/release`); ok(r.status === 200 && r2.status === 200, 'J5 the owner approves and releases the Health Check', [r.data, r2.data]); }
let cd = (await cu.get(`/api/cases/${hc}`)).data, crep = (cd.files || []).find(f => f.kind === 'report'), pdf = crep ? await cu.get(`/api/cases/${hc}/files/${crep.id}/download`) : null;
ok(cd.case.status === 'report-ready' && pdf && pdf.status === 200 && pdf.data.slice(0, 4).toString() === '%PDF', 'J6 the customer sees the released Health Check and downloads the PDF', { status: cd.case.status, pdf: pdf && pdf.status });

// ---- 4. messages ---------------------------------------------------------------------------------------------------------------
await cu.post('/api/requests', { caseId: hc, type: 'question', message: 'Staging test question: what does Days of cover mean?' });
const q = ((await owner.get('/api/admin/requests')).data.requests || []).find(x => /Staging test question/.test(x.message));
r = q ? await owner.post(`/api/admin/requests/${q.id}/answer`, { response: 'Staging test answer: how long your stock lasts at the current rate of sales.' }) : { status: 0 };
const cq = ((await cu.get('/api/requests')).data.requests || []).find(x => /Staging test question/.test(x.message));
ok(q && r.status === 200 && cq && /Staging test answer/.test(cq.response || ''), 'J7 a customer question reaches the owner, who answers; the customer sees the answer');

// ---- 5. upgrade, alternative suppliers, price agreement ------------------------------------------------------------------
cd = (await cu.get(`/api/cases/${hc}`)).data; r = await cu.post(`/api/cases/${hc}/upgrade`, { package: 'diagnostic-stock' }); const dg = (r.data && (r.data.id || r.data.caseId)) || ((await cu.get('/api/cases')).data.cases.find(c => c.upgradedFrom === hc) || {}).id;
let dd = (await cu.get(`/api/cases/${dg}`)).data; const cat0 = (await cu.get('/api/catalog')).data, pr0 = (cat0.products || []).find(p => p.key === 'diagnostic-stock'); ok(dg && (dd.files || []).filter(f => f.kind === 'data').length === files.length && pr0 && pr0.price === 39.99 && pr0.buy === 'online', 'J8 the upgrade copies the files and matching (nothing re-uploaded); the Diagnostic is offered online at £39.99', { dg, files: (dd.files || []).length, pay: dd.payment });
const ALT = { 'HG-0001': 'MPC', 'HG-0011': 'Oakfield Nurseries' }, af = files.map(f => { if (f.name !== 'Products.xlsx') return f; const wb = X.read(f.buf), n = wb.SheetNames[0];
  wb.Sheets[n] = X.utils.json_to_sheet(X.utils.sheet_to_json(wb.Sheets[n], { defval: null }).map(p => Object.assign(p, { 'Alternative supplier': ALT[p.SKU] || null }))); return { name: f.name, buf: Buffer.from(X.write(wb, { type: 'array', bookType: 'xlsx' })) }; });
const pf = dd.files.find(f => f.kind === 'data' && f.name === 'Products.xlsx'); await cu.req('POST', `/api/cases/${dg}/files?name=Products.xlsx&replaces=${encodeURIComponent(pf.id)}`, af.find(f => f.name === 'Products.xlsx').buf, true); await match(dg, 'diagnostic-stock', af);
r = await cu.post(`/api/cases/${dg}/submit`, { message: 'Staging: before paying', agreeInvoice: true });
const co = await cu.post('/api/billing/checkout', { product: 'diagnostic-stock', caseId: dg }), ord = co.data && co.data.order, sess = ord ? (d1(`SELECT provider_session s, amount_pence a FROM orders WHERE id='${esc(ord)}'`) || [])[0] : null;
ok(r.status === 402 && r.data.code === 'payment_required' && r.data.buy === 'diagnostic-stock' && co.status === 200 && /^https:\/\/checkout\.stripe\.com\//.test(co.data.url) && sess && /^cs_test_/.test(sess.s), 'J9 Stripe only: the Diagnostic cannot be sent before it is paid for (an invoice offer is refused); Buy opens a real Stripe TEST checkout', { send: r.data.code, checkout: co.status });
const WH = (d1("SELECT value FROM settings WHERE name='stripe_webhook_secret'") || [])[0], ov0 = (await owner.get('/api/admin/business')).data;
const ev = { id: 'evt_staging_' + Date.now(), type: 'checkout.session.completed', data: { object: { id: sess && sess.s, client_reference_id: ord, payment_status: 'paid', amount_total: 3999, currency: 'gbp', payment_intent: null, customer: null, metadata: { order: ord, product: 'diagnostic-stock', case: dg } } } }, body = JSON.stringify(ev), ts = Math.floor(Date.now() / 1000);
const wh = WH ? await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${ts},v1=${crypto.createHmac('sha256', WH.value).update(`${ts}.${body}`).digest('hex')}` }, body }) : { status: 0 };
const r2 = await cu.post(`/api/cases/${dg}/submit`, { message: 'Staging test, fictional data.' }), ov1 = (await owner.get('/api/admin/business')).data;
const rev = o => ((o && o.revenue) || []).reduce((s, x) => s + (x.pence || 0), 0);
ok(wh.status === 200 && r2.status === 200 && rev(ov1) - rev(ov0) === 3999, 'J9b the payment notification marks the order paid; the Diagnostic is then sent; revenue rises by exactly £39.99', { webhook: wh.status, send: r2.data.status || r2.data.error, rev: [rev(ov0), rev(ov1)] });
ad = await waitReport(dg); dd = (await cu.get(`/api/cases/${dg}`)).data;
ok((ad.files || []).some(f => f.kind === 'report') && !dd.payment, 'J10 the Diagnostic report is built, and no payment is outstanding', { status: dd.case.status, note: dd.case.statusNote });
const A = ad.alternatives || {}, cand = (A.candidates || []).find(p => p.sku === 'HG-0001'), bad1 = (A.candidates || []).find(p => p.sku === 'HG-0011');
const altOf = (p, s) => p && (p.alts || []).find(a => a.id === s || a.name === s);
ok(altOf(cand, 'MPC') && altOf(bad1, 'Oakfield Nurseries') && altOf(bad1, 'Oakfield Nurseries').status === 'not usable', 'J11 the case page lists the customer\'s alternatives: Meadow Plant Company for HG-0001; Oakfield Nurseries "not usable" (not in the supplier list)', { c: cand && cand.alts, b: bad1 && bad1.alts });
const ra = await owner.post(`/api/admin/cases/${dg}/alternatives`, { action: 'approve', sku: 'HG-0001', supplier: (altOf(cand, 'MPC') || {}).id || 'MPC', note: 'Staging test: confirmed they can supply' }),
  rb = await owner.post(`/api/admin/cases/${dg}/alternatives`, { action: 'approve', sku: 'HG-0011', supplier: 'Oakfield Nurseries', note: 'Staging test: should be refused' });
ok(ra.status === 200 && rb.status === 400, 'J12 the owner approves a usable alternative with a reason; one that is not usable is refused', [ra.data.note, rb.data.error]);
r = await owner.post(`/api/admin/cases/${dg}/reports/build`); ad = (await owner.get(`/api/admin/cases/${dg}`)).data; rep = (ad.files || []).filter(f => f.kind === 'report').sort((a, b) => (a.version || 0) - (b.version || 0)).at(-1);
const ap = rep ? await owner.post(`/api/admin/cases/${dg}/reports/${rep.id}/approve`, { confirm: true }) : { status: 0 }, rel = rep ? await owner.post(`/api/admin/cases/${dg}/reports/${rep.id}/release`) : { status: 0 };
dd = (await cu.get(`/api/cases/${dg}`)).data;
ok(r.status === 200 && ap.status === 200 && (rel.status === 200 || dd.case.releasedAt) && dd.case.releasedAt && (dd.files || []).some(f => f.kind === 'report'), 'J13 rebuilt with the approval, approved and released by the owner: paid before sending, so no payment step', { build: r.status, approve: ap.status, release: rel.status === 200 ? 'released' : rel.data.error });
ok((d1(`SELECT count(*) n FROM orders WHERE org_id='${esc(dd.case.orgId)}' AND provider='manual'`) || [{ n: -1 }])[0].n === 0, 'J14 no manual (invoice) payment record exists for the test business: the only payment came through Stripe', null);
const aud = ((await owner.get('/api/admin/audit?org=' + encodeURIComponent(dd.case.orgId))).data.audit || (await owner.get('/api/admin/audit')).data.entries || []).map(a => a.action);
ok(['order.started', 'order.paid', 'alt.approve', 'report.approved', 'report.released'].every(x => aud.includes(x)) && !aud.includes('payment.invoice_agreed'), 'J15 the audit trail records the checkout, the payment, the alternative approval, the approval and the release (no invoice agreement)', aud.slice(0, 40));
const bill = (await cu.get('/api/billing')).data; ok((bill.orders || []).some(o => o.status === 'paid' && o.amount_pence === 3999), 'J16 the customer\'s Billing shows the paid order', bill.orders);

// ---- 6. emails and separation --------------------------------------------------------------------------------------------------
const mails = d1(`SELECT to_email, subject, body FROM outbox WHERE created_at>'${new Date(Date.now() - 3 * 3600e3).toISOString()}' ORDER BY created_at`) || [];
const toC = mails.filter(m => m.to_email === CE), toO = mails.filter(m => m.to_email === OE);
ok(toC.length >= 4 && toC.every(m => /^\[TEST\]/.test(m.subject)) && !toC.some(m => /INVOICE TO SEND|record the payment|Record the payment/i.test(m.body)) && toO.some(m => /Data received/.test(m.subject)) && !mails.some(m => /INVOICE TO SEND|by invoice|send you an invoice/i.test(m.body)),
  'J17 the customer gets the confirmation, data-received, report-ready and answer emails, all marked [TEST], none with owner-only text; the owner is told data arrived; no email mentions an invoice (Stripe only)', { customer: toC.map(m => m.subject.slice(0, 50)), owner: toO.length });
const other = new Client(), OE2 = `other-${stamp}@chain-genius-staging.internal`; await anon.post('/api/auth/register', { name: 'Olly Other', business: 'Other Shop (fictional)', email: OE2, password: CP + 'x', fictionalOnly: true }); await other.post('/api/auth/login', { email: OE2, password: CP + 'x' });
const sep = [await other.get(`/api/cases/${dg}`), crep ? await other.get(`/api/cases/${hc}/files/${crep.id}/download`) : { status: 404 }, await other.get('/api/billing')];
ok(sep[0].status === 404 && sep[1].status === 404 && !(sep[2].data.orders || []).length, 'J18 another business cannot open this business\'s assessments, reports or payments', sep.map(x => x.status));

// ---- 6b. SCIE intelligence on staging (28 Dec 2026): deployed code, approved customer findings, owner-only checks, Monitor ------
const pdfTxt = buf => { const f = '/tmp/stg-' + Date.now() + '.pdf'; try { fs.writeFileSync(f, buf); return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }).replace(/\s+/g, ' '); } catch { return null; } };
{ const files = ['/scie/js/calculations.js', '/scie/js/import/customer-matching.js', '/scie/js/shadow/arrival-risk-shadow.js', '/scie/js/shadow/demand-trend-shadow.js', '/scie/js/shadow/supplier-behaviour-shadow.js', '/scie/js/shadow/insights-shadow.js', '/js/intake.js', '/js/admin.js'];
  files.push('/vendor/customer-matching.js'); const localOf = f => f === '/vendor/customer-matching.js' ? APP + '/js/import/customer-matching.js' : f.startsWith('/scie/') ? APP + f.slice(5) : new URL('../public' + f, import.meta.url).pathname;
  // /scie/ is the consultant's engine: only the owner (two-step sign-in) may read it, so it is fetched with the owner's session
  const diff = []; for (const f of files) { const r0 = await fetch(BASE + f, { headers: f.startsWith('/scie/') ? { Cookie: owner.cookie } : {}, redirect: 'manual' }), live = r0.status === 200 ? await r0.text() : null; const want0 = fs.readFileSync(localOf(f), 'utf8'), want = f.startsWith('/js/') ? want0.replace(/(^|[^\w-])index\.html/g, '$1signin.html').replace(/(^|[^\w-])terms\.html/g, '$1service-terms.html') : want0; // build.mjs rewrites portal script links the same way
    if (live !== want) diff.push(f + ' (' + r0.status + ')'); }
  const anonScie = await fetch(BASE + '/scie/js/calculations.js', { redirect: 'manual' }), custScie = await fetch(BASE + '/scie/js/calculations.js', { headers: { Cookie: cu.cookie }, redirect: 'manual' });
  ok(!diff.length && anonScie.status === 302 && custScie.status === 302, 'I1 staging serves exactly the tested code (engine with the stock-date refusal, matching that asks for the stock date, internal checks, portal and owner pages); the engine itself is closed to visitors and customers', { diff, anon: anonScie.status, customer: custScie.status }); }
{ const hcRep = ((await cu.get(`/api/cases/${hc}`)).data.files || []).find(f => f.kind === 'report'), hcT = hcRep ? pdfTxt((await cu.get(`/api/cases/${hc}/files/${hcRep.id}/download`)).data) : null;
  const da = (await owner.get(`/api/admin/cases/${dg}`)).data, drep = (da.files || []).filter(f => f.kind === 'report').at(-1), sum = (drep && drep.summary) || {}, shown = sum.deadBoughtShown || [];
  const dRep = ((await cu.get(`/api/cases/${dg}`)).data.files || []).find(f => f.kind === 'report'), dT = dRep ? pdfTxt((await cu.get(`/api/cases/${dg}/files/${dRep.id}/download`)).data) : null;
  ok(hcT && dT && !/Products still being bought/.test(hcT) && (shown.length ? /Products still being bought without recent sales/.test(dT) && /not money that can be recovered/.test(dT) && shown.every(id => dT.includes(id)) : !/Products still being bought/.test(dT)),
    `I2 dead stock: in the Diagnostic exactly when the build found qualifying products (${shown.length}: ${shown.join(', ') || 'none'}), never in the Health Check`, { shown, hc: !!hcT, dg: !!dT });
  const A = da.alternatives || {}, cuJ = JSON.stringify((await cu.get(`/api/cases/${dg}`)).data), rq = sum.reportQuality;
  ok(A.demand && A.demand.counts && A.arrival && Array.isArray(A.arrival.items) && A.behaviour && rq && typeof rq.score === 'number' && !/demandTrends|arrivalRisk|supplierBehaviour|reportQuality|materialArrival|shadowInsights/.test(cuJ) && dT && !/Investigate first|unlikely in time|Demand trends|Report quality|no trend claimed/i.test(dT),
    `I3 owner-only checks ran on the staging build (report quality ${rq && rq.score}/100; demand ${JSON.stringify(A.demand && A.demand.counts)}; arrival ${A.arrival && A.arrival.items.length} item(s)); none reach the customer's case data or PDF`); }
{ const oc = (await cu.get(`/api/cases/${dg}`)).data.case.orgId, g = await owner.post(`/api/admin/orgs/${oc}/entitlements`, { product: 'monitor', uses: 1, until: new Date(Date.now() + 30 * 864e5).toISOString() });
  const mc = (await cu.post('/api/cases', { package: 'monitor', title: 'Monitor refresh (staging)' })).data.id; let n = 0;
  for (const f of af) n += (await cu.req('POST', `/api/cases/${mc}/files?name=${encodeURIComponent(f.name)}`, f.buf, true)).status === 201 ? 1 : 0;
  const mm = await match(mc, 'monitor', af), sm = await cu.post(`/api/cases/${mc}/submit`, { message: 'Staging Monitor refresh, fictional data.' });
  const md = await waitReport(mc), mrep = (md.files || []).filter(f => f.kind === 'report').at(-1), mT = mrep ? pdfTxt((await owner.get(`/api/cases/${mc}/files/${mrep.id}/download`)).data) : null, MA = md.alternatives || {};
  const want = { since: /Since your last report/, position: /Your stock position/, excess: /Excess stock value/ }, missing = Object.keys(want).filter(k => !(mT && want[k].test(mT)));
  ok(g.status === 201 && n === af.length && mm.data.status === 'complete' && sm.status === 200 && mT && !missing.length,
    'I4 a Monitor refresh is built on staging and compares itself with the released Diagnostic, including the stock position', { g: g.status, n, m: mm.data.status, s: sm.status, built: !!mrep, pdf: !!mT, missing, sinceLast: mrep && mrep.summary && mrep.summary.sinceLast, metrics: mrep && mrep.summary && mrep.summary.metrics, at: mT ? mT.slice(Math.max(0, mT.indexOf('Since') - 50), mT.indexOf('Since') + 400) : null });
  ok(MA.demandChanges && MA.demandChanges.comparable === false && /same months/.test(MA.demandChanges.reason) && mT && !/Demand trends|no trend claimed/.test(mT), 'I5 Monitor demand trends are compared internally only, and with the same files claim no change ("same months")', MA.demandChanges);
  // I6 (1 Jan 2027): the investigation capabilities on staging, as the customer receives them: the Diagnostic carries the root-cause
  // investigation and the decision check, the Monitor refresh explains why figures changed, the Free Health Check carries none, and no
  // restricted calculation or the stored snapshot reaches any results page, history or PDF
  const RESTRICTED = /SCIE-calculated|ROP \((?:recommended|calculated)\)|SafetyRecalc|ROPRecalc|[Cc]alculated ROP is|"(?:ssR|ropR|ropGap|ssU|ropU)"|changeSnap/;
  const res1 = async (c) => { const f = ((await cu.get(`/api/cases/${c}`)).data.files || []).filter(x => x.kind === 'report').at(-1); if (!f) return {};
    const m = await cu.get(`/api/cases/${c}/files/${f.id}/results`), pdf = await cu.get(`/api/cases/${c}/files/${f.id}/download`); let areas = '';
    for (const a of ['stock', 'money', 'forecast', 'buy', 'suppliers', 'data', 'excel']) { const r0 = await cu.get(`/api/cases/${c}/files/${f.id}/results/${a}`); if (r0.status === 200) areas += JSON.stringify(r0.data); }
    return { j: m.data || {}, raw: JSON.stringify(m.data || {}) + areas, t: pdf.status === 200 ? pdfTxt(pdf.data) : null }; };
  const H = await res1(hc), D = await res1(dg), M = await res1(mc), hist = JSON.stringify((await cu.get('/api/history')).data || {});
  const ov = x => (x.j && x.j.overview) || {}, has = (x, k) => k === 'inv' ? !!(ov(x).investigation && (ov(x).investigation.problems || []).length) : k === 'sens' ? !!(ov(x).sensitivity && ov(x).sensitivity.checked) : !!(x.j && x.j.monitor && x.j.monitor.why);
  const pdfHas = (x, re) => !!(x.t && re.test(x.t)), INV = /Why these problems are happening/, SENS = /How sure are the ordering decisions/, WHY = /Why it changed/;
  // the investigation covers urgent stock and cash problems: it is required exactly when the Diagnostic's exposure summary holds one
  const urgentKeys = /^(stockout|critical|purchases|excess|orders-into-excess|overdue)$/, urgent = (ov(D).exposure || []).filter(e => urgentKeys.test(e.key) && /now|week/i.test(e.tier || '')).map(e => e.key + ':' + e.tier);
  const got = { hc: [has(H, 'inv'), has(H, 'sens'), pdfHas(H, INV), pdfHas(H, SENS)], dg: [has(D, 'inv') === pdfHas(D, INV) && (urgent.length ? has(D, 'inv') : true), has(D, 'sens'), pdfHas(D, SENS)], urgent, investigation: (ov(D).investigation || {}).problems ? ov(D).investigation.problems.map(p => p.title) : 'none', mon: [has(M, 'why'), pdfHas(M, WHY)],
    leak: [H, D, M].some(x => RESTRICTED.test(x.raw || '') || (x.t && /SCIE-calculated|ROP \((?:recommended|calculated)\)|[Cc]alculated ROP is/.test(x.t))) || RESTRICTED.test(hist) };
  ok(got.hc.every(v => !v) && got.dg.every(Boolean) && got.mon.every(Boolean) && !got.leak,
    'I6 investigations on staging: the Diagnostic shows how sure its ordering decisions are, and why its urgent problems happen whenever it has any (portal and PDF alike), the Monitor refresh explains why figures changed, the Free Health Check has none, and nothing restricted reaches results, history or PDFs', got); }

// ---- 6c. PDF fonts (1 Jan 2027): every report PDF built on staging embeds ordinary TrueType fonts, never Type 3 (the variable font was
// embedded as Type 3 glyphs, which some phone viewers drew badly, "Afected" for "Affected", and which doubled the file size)
{ const fontsOf = buf => { const f = '/tmp/stg-f-' + Date.now() + '.pdf'; try { fs.writeFileSync(f, buf); return execFileSync('pdffonts', [f], { encoding: 'utf8' }).split('\n').slice(2).filter(Boolean).map(l => l.trim().split(/\s+/).slice(1, 3).join(' ')); } catch { return null; } };
  const out = {}; for (const [k, c] of [['health-check', hc], ['diagnostic', dg]]) { const f = ((await cu.get(`/api/cases/${c}`)).data.files || []).filter(x => x.kind === 'report').at(-1);
    const b = f ? (await cu.get(`/api/cases/${c}/files/${f.id}/download`)).data : null; out[k] = b ? { kb: Math.round(b.length / 1024), fonts: [...new Set(fontsOf(b) || ['unreadable'])] } : null; }
  ok(Object.values(out).every(x => x && x.fonts.length && !x.fonts.some(t => /Type 3|unreadable/.test(t))), 'I7 the staging PDFs embed TrueType fonts only (no Type 3): "Affected" reads correctly on phone PDF viewers', out); }

// ---- 7. screens: phone and desktop ------------------------------------------------------------------------------------------
let br; try { const pptr = require('puppeteer-core'); br = await pptr.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const shot = async (who, name, path, w, h, web) => { const pg = await br.newPage(); if (web) await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]); await pg.setViewport({ width: w, height: h, isMobile: w < 500, hasTouch: w < 500 }); await pg.setCookie({ name: who.cookie.split('=')[0], value: who.cookie.slice(who.cookie.indexOf('=') + 1), url: BASE + '/', secure: true, path: '/' });
    const errs = []; pg.on('pageerror', e => errs.push(String(e.message).slice(0, 120))); await pg.goto(BASE + path, { waitUntil: 'networkidle0' }); await sleep(1500);
    if (web) { await pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } scrollTo(0, 0); }); await sleep(1500);
      for (const src of await pg.evaluate(() => [...document.images].filter(i => !i.closest('[hidden]') && !(i.complete && i.naturalWidth > 0)).map(i => i.getAttribute('src')))) errs.push('image not loaded: ' + src); }
    const hgt = await pg.evaluate(() => document.documentElement.scrollHeight), side = await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    const jpg = await pg.screenshot({ type: 'jpeg', quality: 35, clip: { x: 0, y: 0, width: w, height: Math.min(hgt, web ? (w < 500 ? 5200 : 3600) : (w < 500 ? 4200 : 2600)), scale: web ? (w < 500 ? 0.5 : 0.4) : (w < 500 ? 0.7 : 0.5) } });
    log(`IMG ${name} ${Buffer.from(jpg).toString('base64')}`); await pg.close(); return { side, errs }; };
  const res = {};
  for (const [nm, p] of [['dashboard', '/dashboard.html'], ['hc', '/dashboard.html#/case/' + hc], ['dg', '/dashboard.html#/case/' + dg], ['billing', '/dashboard.html#/billing']]) { res['phone-' + nm] = await shot(cu, 'phone-' + nm, p, 390, 844); res['desk-' + nm] = await shot(cu, 'desk-' + nm, p, 1280, 900); }
  // 29 Dec 2026: how the website's videos are served (Safari needs byte-range answers): logged, not a check
  for (const v of ['chain-genius-introduction', 'free-health-check-journey', 'stock-diagnostic', 'manufacturing-diagnostic', 'scie-monitor', 'consultancy']) { try { const rr = await fetch(BASE + `/resources/video/${v}.mp4`, { headers: { Range: 'bytes=0-1023' } }), bb = await rr.arrayBuffer(); step('video range ' + v, { status: rr.status, range: rr.headers.get('content-range'), bytes: bb.byteLength, type: rr.headers.get('content-type') }); } catch (e) { step('video range ' + v, String(e.message)); } }
  // the public website (29 Dec 2026 redesign), as visitors see it on staging
  for (const [nm, p] of [['web-home', '/'], ['web-scie', '/scie.html'], ['web-pricing', '/packages.html'], ['web-stock', '/stock-diagnostic.html'], ['web-mfg', '/manufacturing-diagnostic.html']]) { res['phone-' + nm] = await shot(cu, 'phone-' + nm, p, 390, 844, true); res['desk-' + nm] = await shot(cu, 'desk-' + nm, p, 1440, 900, true); }
  res['owner-case'] = await shot(owner, 'owner-case', '/admin.html#/case/' + dg, 1280, 900); res['owner-payments'] = await shot(owner, 'owner-payments', '/admin.html#/payments', 1280, 900);
  ok(Object.values(res).every(x => x.side <= 0 && !x.errs.length), 'J19 every customer page fits a phone screen and a desktop with no script errors; the owner pages open', Object.fromEntries(Object.entries(res).filter(([, x]) => x.side > 0 || x.errs.length)));
} catch (e) { ok(false, 'J19 screenshots', String(e.message).slice(0, 200)); } finally { if (br) await br.close().catch(() => null); }

log(`staging-journey: ${pass} passed, ${fail} failed`); process.stdout.write('', () => process.exit(fail ? 1 : 0));
