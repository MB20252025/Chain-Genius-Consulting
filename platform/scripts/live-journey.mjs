// LIVE customer journey with a fictional test business (20 Dec 2026, owner instruction). Run by the one-off workflow; every run
// continues from where the test account has got to, so it can be run again after each owner step.
//   - The account: "Chain Genius Live Test (fictional)", email = the owner's own Gmail address with "+cglivetest" (so every customer
//     email reaches an inbox the owner controls). The password is derived from a CI secret, never stored or printed.
//   - Fictional data only: the built-in garden centre example's files.
//   - It never signs in as the owner: the consultant steps (approve and release the first report, record the invoice payment) are
//     done by the owner in the portal, and this script reports when one is due.
//   - It prints only statuses, counts, the start of email subjects and small phone screenshots of the test account's own pages.
// Usage (CI): PORTAL_URL=... OWNER_EMAIL=... SEED=... node scripts/live-journey.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
const log = (...a) => console.log(...a), step = (k, v) => log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
// the inbox: LIVE_TEST_EMAIL (a GitHub secret the owner sets to an address they control) for the delivery checks; without it, an
// ".internal" address, which the portal never sends to (no mailbox), so the journey runs with no email leaving the platform
const EMAIL = String(process.env.LIVE_TEST_EMAIL || '').trim().toLowerCase() || 'cg-live-test@chain-genius.internal', PW = 'Cg-' + crypto.createHmac('sha256', process.env.SEED).update('cg-live-test-customer-v1').digest('base64url').slice(0, 22) + '-9a';
const BUSINESS = 'Chain Genius Live Test (fictional)'; step('inbox', /\.internal$/.test(EMAIL) ? 'none: .internal address (emails are recorded in the outbox, never sent)' : 'the owner-controlled address from LIVE_TEST_EMAIL');
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const esc = s => String(s).replace(/'/g, "''");
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, raw = false) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const mail = () => (d1(`SELECT substr(created_at,1,16) at, substr(subject,1,40) subject, (sent_at IS NOT NULL) sent, provider, attempts, substr(COALESCE(error,''),1,30) err FROM outbox WHERE to_email='${esc(EMAIL)}' ORDER BY created_at`) || []);
const ownerMail = () => (d1(`SELECT substr(created_at,1,16) at, substr(subject,1,40) subject, (sent_at IS NOT NULL) sent, provider FROM outbox WHERE to_email<>'${esc(EMAIL)}' AND to_email NOT LIKE '%.internal' AND created_at>'2026-12-20T11:30' ORDER BY created_at`) || []);

// --- the account
const cu = new Client(); let r = await cu.post('/api/auth/login', { email: EMAIL, password: PW });
if (r.status !== 200) { r = await cu.post('/api/auth/register', { name: 'Live Test', business: BUSINESS, email: EMAIL, password: PW }); step('register', { status: r.status, ok: r.status < 300 });
  r = await cu.post('/api/auth/login', { email: EMAIL, password: PW }); }
step('sign in', { status: r.status });
let me = (await cu.get('/api/auth/me')).data; if (!me || !me.user) { step('stop', 'could not sign in'); process.exit(1); }
if (!me.user.emailVerified) { // the confirmation link from the email this account was sent (read from the live outbox; the token is never printed)
  const row = (d1(`SELECT body FROM outbox WHERE to_email='${esc(EMAIL)}' AND body LIKE '%verify.html#%' ORDER BY created_at DESC LIMIT 1`) || [])[0];
  const tok = row && (row.body.match(/verify\.html#([\w-]+)/) || [])[1]; r = tok ? await cu.post('/api/auth/verify', { token: tok }) : { status: 'no token' }; step('email confirmed by its link', { status: r.status });
  me = (await cu.get('/api/auth/me')).data; }
if (me.user.termsVersion && !me.user.termsAccepted) { r = await cu.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); step('terms accepted', { status: r.status }); me = (await cu.get('/api/auth/me')).data; }
step('account', { verified: !!me.user.emailVerified, terms: !!me.user.termsAccepted || !me.user.termsVersion });

// --- the Free Health Check
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js'), gc = GEN.build().find(b => b.id === 'garden-centre'), files = GEN.toBuffers(X, gc);
const sendData = async (cid, pkg, extra = {}, fset = files, submit = true) => { const { wb } = IN.combine(fset.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, pkg).plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const ol = L.oldOpenLines(wb, P, o); if (ol && ol.lines.length) o.oldLines = { decided: true, coming: ol.lines.map(x => x.key), notComing: [], unsure: [], total: ol.lines.length, at: new Date().toISOString().slice(0, 10) };
  const res = IN.check(wb, P, o); r = await cu.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); step('matching saved', { status: r.status, matching: r.data.status, toConfirm: res.toConfirm });
  if (!submit) return; r = await cu.post(`/api/cases/${cid}/submit`, { message: 'Live test with fictional data: please treat as a test.', ...extra }); step('sent', { status: r.status, caseStatus: r.data.status, error: r.data.error ? String(r.data.error).slice(0, 160) : undefined }); };
let cases = (await cu.get('/api/cases')).data.cases.filter(c => !c.example), hc = cases.find(c => c.package === 'health-check');
if (!hc) { r = await cu.post('/api/cases', { package: 'health-check', title: 'Free Health Check' }); step('Health Check started', { status: r.status }); cases = (await cu.get('/api/cases')).data.cases.filter(c => !c.example); hc = cases.find(c => c.package === 'health-check'); }
let d = (await cu.get(`/api/cases/${hc.id}`)).data;
if (hc.status === 'draft' && !d.files.some(f => f.kind === 'data')) { for (const f of files) { r = await cu.req('POST', `/api/cases/${hc.id}/files?name=${encodeURIComponent(f.name)}`, f.buf, true); } step('files uploaded', { count: files.length, last: r.status }); }
if (hc.status === 'draft') await sendData(hc.id, 'health-check');
d = (await cu.get(`/api/cases/${hc.id}`)).data; hc = d.case;
const rep = d.files.filter(f => f.kind === 'report');
step('Health Check', { status: hc.status, note: hc.statusNote ? String(hc.statusNote).slice(0, 120) : null, reports: rep.length, upgrade: d.upgrade && d.upgrade.state });
if (hc.status !== 'report-ready') step('OWNER ACTION', 'when the Health Check report shows on the case page in the admin area: check it, approve it and release it (the first report of a customer is always checked by you)');

// --- the upgrade and the paid Diagnostic (invoice route)
let dg = cases.find(c => c.upgradedFrom === hc.id);
if (!dg && d.upgrade && d.upgrade.state === 'available') { const pr = (await cu.get('/api/prices')).data.prices.find(p => p.key === 'diagnostic-stock'); step('Diagnostic price the customer sees', pr && pr.price != null ? '£' + pr.price : 'Price on request (no price set by the owner)');
  r = await cu.post(`/api/cases/${hc.id}/upgrade`, { package: 'diagnostic-stock' }); step('upgraded', { status: r.status, filesCopied: r.data.files, matching: r.data.matching }); cases = (await cu.get('/api/cases')).data.cases.filter(c => !c.example); dg = cases.find(c => c.upgradedFrom === hc.id); }
// the Diagnostic: the customer adds its own alternative-supplier column to the (fictional) product list before sending, so the
// consultant's alternative-supplier review can be checked live: HG-0001 names Meadow Plant Company (in the supplier list, no history
// for that product: "listed, not verified"), HG-0017 names Pennine Pots and Stone, HG-0011 names "Oakfield Nurseries" (not in the
// supplier list: "not usable")
const ALT = { 'HG-0001': 'MPC', 'HG-0017': 'PPS', 'HG-0011': 'Oakfield Nurseries' };
const altFiles = () => files.map(f => { if (f.name !== 'Products.xlsx') return f; const wb = X.read(f.buf), n = wb.SheetNames[0];
  wb.Sheets[n] = X.utils.json_to_sheet(X.utils.sheet_to_json(wb.Sheets[n], { defval: null }).map(p => Object.assign(p, { 'Alternative supplier': ALT[p.SKU] || null })));
  return { name: f.name, buf: Buffer.from(X.write(wb, { type: 'array', bookType: 'xlsx' })) }; });
if (dg) { let dd = (await cu.get(`/api/cases/${dg.id}`)).data;
  if (dd.case.status === 'draft') { const pf = dd.files.find(f => f.kind === 'data' && f.name === 'Products.xlsx' && !f.deletedAt), af = altFiles();
    if (pf && !dd.files.some(f => f.replaces)) { r = await cu.req('POST', `/api/cases/${dg.id}/files?name=Products.xlsx&replaces=${encodeURIComponent(pf.id)}`, af.find(f => f.name === 'Products.xlsx').buf, true); step('product list replaced (with alternative suppliers)', { status: r.status }); }
    await sendData(dg.id, 'diagnostic-stock', {}, af, false); dd = (await cu.get(`/api/cases/${dg.id}`)).data; step('payment shown before sending', dd.payment ? { price: dd.payment.price, invoice: dd.payment.invoice } : 'none');
    r = await cu.post(`/api/cases/${dg.id}/submit`, { message: 'Live test: should be refused without the invoice agreement' }); step('send WITHOUT agreeing to the invoice', { status: r.status, refused: r.status === 402, code: r.data.code });
    r = await cu.post(`/api/cases/${dg.id}/submit`, { message: 'Live test with fictional data: please treat as a test.', agreeInvoice: true }); step('send agreeing to the invoice', { status: r.status, caseStatus: r.data.status }); dd = (await cu.get(`/api/cases/${dg.id}`)).data; }
  const dr = dd.files.filter(f => f.kind === 'report'); step('Diagnostic', { status: dd.case.status, note: dd.case.statusNote ? String(dd.case.statusNote).slice(0, 140) : null, released: !!dd.case.releasedAt, reportsVisible: dr.length, paymentStillDue: !!dd.payment });
  if (dd.payment && dd.case.status !== 'draft') step('OWNER ACTION', 'open the Diagnostic case in the admin area and check the Payment card; to complete the test, click "Record invoice as paid" (it records a manual payment for the fictional test business and releases the report if approved). Approve the report first if it was held for review.');
}

// --- a customer message, once
const reqs = (await cu.get('/api/requests')).data.requests || [];
if (!reqs.some(q => /Live test message/.test(q.message))) { r = await cu.post('/api/requests', { caseId: hc.id, type: 'question', message: 'Live test message (fictional business): please reply "received" so the reply path is checked too.' }); step('customer message sent', { status: r.status }); }
step('customer messages', (await cu.get('/api/requests')).data.requests.map(q => ({ type: q.type, status: q.status, replied: !!q.response })));
step('account and billing', { account: (await cu.get('/api/auth/me')).status, billing: (await cu.get('/api/billing')).status, orders: ((await cu.get('/api/billing')).data.orders || []).map(o => ({ status: o.status, mode: o.mode, amount: o.amount_pence })) });

// --- emails: to the test inbox (owner-controlled) and the owner's notifications since this test began
step('emails to the test inbox', mail()); step('owner notifications since 11:30', ownerMail());

// --- what the test customer sees, on a phone (small screenshots in the log)
let br; try { const pptr = require('puppeteer-core'); br = await pptr.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox'] });
  const pg = await br.newPage(); await pg.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await pg.setCookie({ name: cu.cookie.split('=')[0], value: cu.cookie.slice(cu.cookie.indexOf('=') + 1), url: BASE + '/', secure: true, path: '/' }); // __Host- cookies take a url, never a domain
  const shot = async (name, hash) => { await pg.goto(`${BASE}/dashboard.html${hash}`, { waitUntil: 'networkidle0' }); await new Promise(s => setTimeout(s, 1200));
    const hgt = await pg.evaluate(() => document.documentElement.scrollHeight), jpg = await pg.screenshot({ type: 'jpeg', quality: 40, clip: { x: 0, y: 0, width: 390, height: Math.min(hgt, 5000), scale: 0.8 } });
    log(`IMG ${name} ${Buffer.from(jpg).toString('base64')}`); log(`SIDEWAYS ${name} ${await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth)}`); };
  await shot('live-dashboard', ''); await shot('live-hc', '#/case/' + encodeURIComponent(hc.id)); if (dg) await shot('live-dg', '#/case/' + encodeURIComponent(dg.id)); await shot('live-billing', '#/billing');
  } catch (e) { step('screenshots', 'failed: ' + String(e.message).slice(0, 120)); } finally { if (br) await br.close().catch(() => null); }

// --- the records behind the owner's screens (read-only): the test business's orders, cases, audit trail, and this month's revenue
const org = (d1(`SELECT o.id, o.showcase FROM orgs o WHERE o.name='${esc(BUSINESS)}'`) || [])[0];
if (org) { const oid = esc(org.id);
  step('records: test business', { showcase: org.showcase });
  step('records: orders', d1(`SELECT product, status, mode, amount_pence, substr(COALESCE(paid_at,''),1,16) paid FROM orders WHERE org_id='${oid}' ORDER BY created_at`));
  step('records: cases', d1(`SELECT package, status, (released_at IS NOT NULL) released, (entitlement_id IS NOT NULL) paidFor, review_mode FROM cases WHERE org_id='${oid}' AND example IS NULL ORDER BY created_at`));
  step('records: report files', d1(`SELECT c.package, f.version, f.report_status, f.qc_level, f.release_mode, (f.released_at IS NOT NULL) released, c.hold_rules FROM files f JOIN cases c ON c.id=f.case_id WHERE c.org_id='${oid}' AND f.kind='report' AND f.deleted_at IS NULL ORDER BY f.uploaded_at`));
  step('records: audit trail', d1(`SELECT substr(at,1,16) at, action, CASE WHEN action IN ('report.built','report.held') THEN substr(detail, instr(detail,'quality'), 160) END why FROM audit WHERE org_id='${oid}' AND (action LIKE 'payment.%' OR action LIKE 'report.%' OR action LIKE 'alt.%') ORDER BY id`));
  step('records: alternative candidates in the latest Diagnostic report', (d1(`SELECT f.summary_json s FROM files f JOIN cases c ON c.id=f.case_id WHERE c.org_id='${oid}' AND f.kind='report' AND f.summary_json IS NOT NULL AND c.package<>'health-check' ORDER BY f.built_at DESC LIMIT 1`) || []).map(x => { let a = []; try { a = JSON.parse(x.s).alternatives || []; } catch {} const by = {}; a.forEach(c => { by[c.status] = (by[c.status] || 0) + 1; }); return { candidates: a.length, byStatus: by }; }));
  step('records: alternative approvals (audit)', (d1(`SELECT action, detail, (user_id IS NOT NULL) byUser FROM audit WHERE org_id='${oid}' AND action LIKE 'alt.%' ORDER BY id`) || []).map(a => { let x = {}; try { x = JSON.parse(a.detail); } catch {} return { action: a.action, byUser: !!a.byUser, hasItem: !!(x.sku && x.supplier), reasonGiven: !!x.note, lateOverride: !!x.lateOverride }; }));
  step('records: revenue this month (as the owner overview counts it)', d1(`SELECT o.currency, sum(o.amount_pence) pence, count(*) n FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.status='paid' AND substr(o.paid_at,1,7)=substr(datetime('now'),1,7) AND g.showcase=0 GROUP BY o.currency`));
  step('records: of which the test business', d1(`SELECT sum(amount_pence) pence, count(*) n FROM orders WHERE org_id='${oid}' AND status='paid'`)); }
step('done', 'run again after each owner action'); process.stdout.write('', () => process.exit(0)); // exit only once the log is written
