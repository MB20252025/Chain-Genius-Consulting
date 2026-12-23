// portal-vars: QC_TODAY=2026-12-13
// Consultant review of alternative suppliers (20 Dec 2026, owner's decision), end to end: the customer's own alternative-supplier
// column through the normal matching, the report build, the case page's list, approvals with reasons and their limits, the effect
// after a rebuild, withdrawal, the audit trail, and what the customer sees. Fictional data (the representative wholesaler).
import crypto from 'node:crypto'; import vm from 'node:vm'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
class Client {
  constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false } = {}) {
    const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()), headers: r.headers };
  }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, offset = 0) { let bits = 0, val = 0; const out = []; for (const c of secret) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(Date.now() / 30000) + offset, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const waitReport = async (id, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { const d = (await admin.get(`/api/admin/cases/${id}`)).data; if (d.files && d.files.some(f => f.kind === 'report' && f.source === 'scie')) return true; await new Promise(r => setTimeout(r, 1500)); } return false; };
const pdfText = buf => { const f = join(tmpdir(), 'cg-report-' + process.pid + '.pdf'); fs.writeFileSync(f, buf); try { return execFileSync('pdftotext', ['-layout', f, '-'], { encoding: 'utf8' }); } finally { fs.rmSync(f, { force: true }); } };

const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js');
// the representative wholesaler (fictional), with the customer's own alternative-supplier column and an approval column:
// G03 is bought only from SUP-B, which is often late; the product list names SUP-C as its alternative (approval not recorded),
// and G01's alternative "Larch Ltd" is not in the supplier list at all
const { build: buildRep } = await import('./fixtures/representative-wholesaler.mjs'); const rep = buildRep(X).wb, J = n => X.utils.sheet_to_json(rep.Sheets[n], { defval: null });
rep.Sheets.Products = X.utils.json_to_sheet(J('Products').map(p => Object.assign(p, { 'Alternative supplier': { G03: 'SUP-C', G01: 'Larch Ltd' }[p.SKU] || null })));
const files = [{ name: 'northfield.xlsx', buf: Buffer.from(X.write(rep, { type: 'array', bookType: 'xlsx' })) }];

const anon = new Client(), admin = new Client(), cust = new Client(), other = new Client();
const ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' }, PW = 'correct horse battery staple';
await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN });
await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); const secret = (await admin.post('/api/auth/mfa/setup')).data.secret; await admin.post('/api/auth/mfa/enable', { code: totp(secret) });
const verify = async (who, email) => { const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === email && m.body.includes('/verify.html#')); await anon.post('/api/auth/verify', { token: o.body.match(/verify\.html#([\w-]+)/)[1] });
  await who.post('/api/auth/login', { email, password: PW }); const me = (await who.get('/api/auth/me')).data; await who.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); };
await anon.post('/api/auth/register', { name: 'Nora', business: 'Northfield Trade Supplies (fictional)', email: 'nora@northfield.test', password: PW }); await verify(cust, 'nora@northfield.test');
await anon.post('/api/auth/register', { name: 'Olly', business: 'Other Ltd', email: 'olly@other.test', password: PW }); await verify(other, 'olly@other.test');

// --- the customer sends a Stock Diagnostic; the matching picks up the alternative-supplier column without any question
let r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: 'Stock Diagnostic' }); const cid = r.data.id;
for (const f of files) { r = await cust.req('POST', `/api/cases/${cid}/files?name=${encodeURIComponent(f.name)}`, f.buf, { raw: true }); if (r.status !== 201) ok(false, 'upload ' + f.name, r.data); }
const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
const P = IN.plan(wb, null, null, 'diagnostic-stock').plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
const old = L.oldOpenLines(wb, P, o); if (old && old.lines.length) o.oldLines = { decided: true, coming: old.lines.map(x => x.key), notComing: [], unsure: [], total: old.lines.length, at: '2026-12-13' }; // the customer answers: still coming
const res = IN.check(wb, P, o);
ok(res.toConfirm === 0, 'AR0 the matching is complete (the alternative-supplier column needed no question)', res.waiting);
r = await cust.put(`/api/cases/${cid}/mapping`, { plan: IN.forSave ? IN.forSave(P) : P, result: res, signatures: IN.signatures(wb, P) });
{ const oc = (await cust.get(`/api/cases/${cid}`)).data.case.orgId; await admin.post(`/api/admin/orgs/${oc}/entitlements`, { product: 'diagnostic-stock', uses: 1 }); } // Stripe only (22 Dec 2026): the purchase in place, granted by the owner here (online purchase: automation.test.mjs)
r = await cust.post(`/api/cases/${cid}/submit`, { message: 'Our data.' }); await admin.post('/api/test/queue');
ok(await waitReport(cid), 'AR1 the report is built from the customer\'s files');
let d = (await admin.get(`/api/admin/cases/${cid}`)).data, A = d.alternatives;
const cand = (sku, sup) => ((A.candidates || []).find(p => p.sku === sku) || { alts: [] }).alts.find(a => a.id === sup || a.name === sup);
ok(A && cand('G03', 'SUP-C') && cand('G03', 'SUP-C').status === 'listed' && cand('G01', 'Larch Ltd') && cand('G01', 'Larch Ltd').status === 'not usable',
  'AR2 the case page lists what the analysis saw: G03\'s SUP-C "listed, not verified"; G01\'s Larch Ltd "not usable" (not in the supplier list)', A && A.candidates);
// --- the consultant's controls
r = await admin.post(`/api/admin/cases/${cid}/alternatives`, { action: 'approve', sku: 'G01', supplier: 'Larch Ltd', note: 'Phoned them, they can supply' });
ok(r.status === 400 && /cannot be approved/.test(r.data.error), 'AR3 an alternative the customer\'s data cannot support is refused, with the reason', r.data);
r = await admin.post(`/api/admin/cases/${cid}/alternatives`, { action: 'approve', sku: 'G03', supplier: 'SUP-C', note: '' });
ok(r.status === 400 && /reason/.test(r.data.error), 'AR4 an approval needs a reason', r.data);
r = await admin.post(`/api/admin/cases/${cid}/alternatives`, { action: 'approve', sku: 'G99', supplier: 'SUP-C', note: 'No such product' });
ok(r.status === 400 && /not an alternative/.test(r.data.error), 'AR5 only alternatives the latest analysis saw can be approved', r.data);
r = await cust.post(`/api/admin/cases/${cid}/alternatives`, { action: 'approve', sku: 'G03', supplier: 'SUP-C', note: 'self-approval' });
ok(r.status === 403 || r.status === 401, 'AR6 a customer cannot approve alternatives', r.status);
r = await admin.post(`/api/admin/cases/${cid}/alternatives`, { action: 'approve', sku: 'G03', supplier: 'SUP-C', note: 'Confirmed by the buyer: SUP-C stocks G03, 10-day lead time' });
ok(r.status === 200 && r.data.approved.G03 && r.data.approved.G03['SUP-C'] && /next built/.test(r.data.note), 'AR7 the consultant approves SUP-C for G03 with a reason; it takes effect when the report is next built', r.data);
// --- the effect on the findings, after a rebuild
r = await admin.post(`/api/admin/cases/${cid}/reports/build`); await admin.post('/api/test/queue');
const waitBuilt = async (n, ms = 120000) => { const t = Date.now(); while (Date.now() - t < ms) { const x = (await admin.get(`/api/admin/cases/${cid}`)).data; if ((x.files || []).filter(f => f.kind === 'report' && f.builtAt).length && x.alternatives && JSON.stringify(x.alternatives.candidates).includes(n)) return x; await new Promise(s => setTimeout(s, 1500)); } return null; };
d = await waitBuilt('"status":"approved"'); A = d && d.alternatives;
ok(A && cand('G03', 'SUP-C').status === 'approved' && /Confirmed by the buyer/.test(cand('G03', 'SUP-C').reason), 'AR8 after the rebuild, SUP-C shows as approved by Chain Genius, with the reason', A && cand('G03', 'SUP-C'));
// --- withdrawal, the audit trail, and what the customer sees
r = await admin.post(`/api/admin/cases/${cid}/alternatives`, { action: 'revoke', sku: 'G03', supplier: 'SUP-C', note: 'Supplier stopped stocking it' });
ok(r.status === 200 && !(r.data.approved.G03 && r.data.approved.G03['SUP-C']), 'AR9 the approval can be withdrawn');
{ const page = (await admin.get(`/api/admin/cases/${cid}`)).data.alternatives; ok(!(page.approved.G03 || {})['SUP-C'] && cand('G03', 'SUP-C').status === 'approved', 'AR9b until the next build, the report still reflects the approval; the case page shows the withdrawal as waiting for a rebuild (decision in force: withdrawn)'); }
d = (await admin.get(`/api/admin/cases/${cid}`)).data;
ok(d.alternatives.history.length === 2 && d.alternatives.history[0].action === 'alt.revoke' && d.alternatives.history[1].action === 'alt.approve' && d.alternatives.history.every(e => e.by === 'Benn' && e.note) && d.timeline.some(e => e.action === 'alt.approve'),
  'AR10 every change is in the audit trail with who, when and why (newest first), and in the case\'s audit list', d.alternatives.history);
const own = (await cust.get(`/api/cases/${cid}`)).data;
ok(!JSON.stringify(own).includes('alt.approve') && !('alternatives' in own), 'AR11 the customer\'s view of the case shows none of the consultant\'s review entries');
r = await cust.post('/api/cases', { package: 'diagnostic-stock', title: 'Quarterly' }); const later = await admin.get(`/api/admin/cases/${r.data.id}`);
ok(later.status === 200 && later.data.alternatives.history.length === 2, 'AR12 approvals belong to the customer: a later assessment for the same customer sees the same record');
// what the consultant sees (screenshots to SHOTS when set): the case page's section, desktop and phone, using this session
if (process.env.SHOTS) { const pptr = require('puppeteer-core'), chrome = ['/usr/bin/google-chrome', '/opt/pw-browsers/chromium-1243/chrome-linux/chrome'].find(fs.existsSync);
  const br = await pptr.launch({ executablePath: chrome, headless: true, args: ['--no-sandbox'] }), [name, value] = admin.cookie.split('='), u = new URL(BASE);
  await admin.post(`/api/admin/cases/${cid}/alternatives`, { action: 'approve', sku: 'G03', supplier: 'SUP-C', note: 'Confirmed by the buyer: SUP-C stocks G03' });
  for (const [w, tag] of [[1280, 'desktop'], [390, 'phone']]) { const pg = await br.newPage(); await pg.setViewport({ width: w, height: 900, isMobile: tag === 'phone' });
    await pg.setCookie({ name, value, domain: u.hostname, path: '/' }); await pg.goto(`${BASE}/admin.html#/case/${cid}`, { waitUntil: 'networkidle0' }); await pg.waitForSelector('#alts', { timeout: 15000 });
    const el = await pg.$('#alts'); await el.screenshot({ path: `${process.env.SHOTS}/alternatives-${tag}.png` });
    ok(await pg.evaluate(() => document.documentElement.scrollWidth - innerWidth <= 2), `AR13 the section fits the ${tag} screen`); await pg.close(); }
  await br.close(); }
console.log(`alternatives-review: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
