// Integration tests against the real Workers runtime (wrangler dev, local D1 and R2). Start the server as tests/run.mjs does.
import crypto from 'node:crypto';
const BASE = process.env.PORTAL_URL || 'http://127.0.0.1:8790';
let pass = 0, fail = 0; const failures = [];
const ok = (c, m) => { if (c) pass++; else { fail++; failures.push(m); } console.log((c ? 'PASS: ' : 'FAIL: ') + m); };

class Client {
  constructor() { this.cookie = ''; }
  async req(method, path, body, { raw = false, headers = {}, csrf = true } = {}) {
    const h = { ...headers }; if (csrf) h['X-CG-Request'] = '1'; if (this.cookie) h.Cookie = this.cookie;
    let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' });
    const sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; this.lastSetCookie = sc; }
    const ct = r.headers.get('content-type') || ''; const data = ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
    return { status: r.status, data, headers: r.headers };
  }
  get(p, o) { return this.req('GET', p, undefined, o); } post(p, b, o) { return this.req('POST', p, b ?? {}, o); }
  put(p, b) { return this.req('PUT', p, b); } del(p) { return this.req('DELETE', p); }
  upload(caseId, name, buf) { return this.req('POST', `/api/cases/${caseId}/files?name=${encodeURIComponent(name)}`, buf, { raw: true }); }
}
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, offset = 0) {
  let bits = 0, val = 0; const out = []; for (const c of secret) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const step = Math.floor(Date.now() / 30000) + offset, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0');
}
// Minimal valid files: an xlsx made by SheetJS in Node, a CSV, a fake "protected" CFB, and a PDF.
const XLSX = (await import(new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine/assets/xlsx.mini.min.js').catch(() => null))?.default || null;
function xlsx() {
  const X = globalThis.XLSX; const wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Item code', 'Description', 'On hand', 'Unit cost'], ['A1', 'Widget', 10, 2.5], ['A2', 'Bolt', 5, 0.2]]), 'Stock');
  return Buffer.from(X.write(wb, { type: 'buffer', bookType: 'xlsx' }));
}
function cfb(word) { const b = Buffer.alloc(4096); Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]).copy(b); Buffer.from(word, 'utf16le').copy(b, 1024); return b; }
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF');
const outboxToken = async (admin, to, path) => { const o = (await admin.get('/api/admin/outbox')).data.outbox.find(m => m.to_email === to && m.body.includes(path + '#'));
  return o ? o.body.match(new RegExp(path.replace('.', '\\.') + '#([\\w-]+)'))[1] : null; };

{ // load SheetJS into globalThis
  const vm = await import('node:vm'), fs = await import('node:fs');
  vm.runInThisContext(fs.readFileSync(new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine/assets/xlsx.mini.min.js', 'utf8'));
}

const anon = new Client(), admin = new Client(), A = new Client(), Bc = new Client(), A2 = new Client();
const PW = 'correct horse battery staple', ADMIN = { email: 'consultant@chain.test', password: 'river lantern orchard 2026', name: 'Benn' };

// --- headers, request protection
let r = await anon.get('/api/health'); ok(r.status === 200 && r.headers.get('content-security-policy')?.includes("frame-ancestors 'none'") && r.headers.get('x-content-type-options') === 'nosniff', 'H1 API responses carry security headers');
r = await anon.post('/api/auth/login', { email: 'x@y.z', password: 'x' }, { csrf: false }); ok(r.status === 403 && r.data.code === 'csrf', 'H2 a state-changing call without the request header is refused');
r = await anon.req('POST', '/api/auth/login', { email: 'x@y.z', password: 'x' }, { headers: { Origin: 'https://evil.example' } }); ok(r.status === 403 && r.data.code === 'csrf', 'H3 a call from another origin is refused');

// --- first admin
r = await anon.post('/api/setup', { token: 'wrong', ...ADMIN }); ok(r.status === 403, 'S1 setup refused with the wrong token');
r = await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN }); ok(r.status === 200, 'S2 first admin created with the setup token');
r = await anon.post('/api/setup', { token: 'test-setup-token-123456', ...ADMIN, email: 'second@chain.test' }); ok(r.status === 403, 'S3 setup cannot run twice');

// --- admin sign-in and two-step
r = await admin.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password }); ok(r.status === 200 && r.data.mfaSetupRequired, 'M1 admin signs in; two-step set-up required');
ok(/HttpOnly/.test(admin.lastSetCookie) && /SameSite=Strict/.test(admin.lastSetCookie), 'M2 session cookie is HttpOnly and SameSite=Strict');
r = await admin.get('/api/admin/overview'); ok(r.status === 403 && r.data.code === 'mfa_setup_required', 'M3 admin area refused until two-step is on');
r = await admin.post('/api/auth/mfa/setup'); const secret = r.data.secret; ok(/^[A-Z2-7]{32}$/.test(secret), 'M4 authenticator key issued');
r = await admin.post('/api/auth/mfa/enable', { code: '000000' }); ok(r.status === 400, 'M5 wrong code refused');
r = await admin.post('/api/auth/mfa/enable', { code: totp(secret) }); ok(r.status === 200, 'M6 two-step turned on');
r = await admin.get('/api/admin/overview'); ok(r.status === 200, 'M7 admin area available after two-step');
const admin2 = new Client(); await admin2.post('/api/auth/login', { email: ADMIN.email, password: ADMIN.password });
r = await admin2.get('/api/admin/overview'); ok(r.status === 401 && r.data.code === 'mfa_required', 'M8 a new admin session needs the code');
r = await admin2.post('/api/auth/mfa', { code: totp(secret) }); ok(r.status === 400, 'M9 a code already used cannot be used again');
r = await admin2.post('/api/auth/mfa', { code: totp(secret, 1) }); ok(r.status === 200 && (await admin2.get('/api/admin/overview')).status === 200, 'M10 the next code is accepted');
r = await admin.post('/api/auth/mfa/disable', { password: ADMIN.password }); ok(r.status === 403, 'M11 two-step cannot be turned off for the consultant');

// --- registration and sign-in
r = await anon.post('/api/auth/register', { name: 'Alice', business: 'Alpha Ltd', email: 'alice@alpha.test', password: 'short' }); ok(r.status === 400, 'R1 weak password refused');
r = await anon.post('/api/auth/register', { name: 'Alice', business: 'Alpha Ltd', email: 'alice@alpha.test', password: PW }); const generic = r.data.message; ok(r.status === 200, 'R2 customer A registers');
r = await anon.post('/api/auth/register', { name: 'Bob', business: 'Beta Ltd', email: 'bob@beta.test', password: PW }); ok(r.status === 200, 'R3 customer B registers');
r = await anon.post('/api/auth/register', { name: 'Eve', business: 'Evil', email: 'alice@alpha.test', password: PW + 'x' }); ok(r.status === 200 && r.data.message === generic, 'R4 registering an existing email gives the same answer (no account discovery)');
r = await A.post('/api/auth/login', { email: 'alice@alpha.test', password: PW }); ok(r.status === 200, 'R5 A signs in');
r = await Bc.post('/api/auth/login', { email: 'bob@beta.test', password: PW }); ok(r.status === 200, 'R6 B signs in');
r = await anon.post('/api/auth/login', { email: 'alice@alpha.test', password: PW + 'wrong' }); ok(r.status === 401, 'R7 wrong password refused');
r = await A.get('/api/admin/overview'); ok(r.status === 403, 'R8 a customer cannot use the admin area');
r = await anon.get('/scie/'); ok(r.status === 302, 'R9 SCIE is not open to anyone who is not signed in');
r = await admin.get('/scie/'); ok(r.status === 200 && /style-src 'self' 'unsafe-inline'/.test(r.headers.get('content-security-policy')), 'R10 the consultant can open SCIE');
const lock = new Client(); await anon.post('/api/auth/register', { name: 'Lock', business: 'Lock Ltd', email: 'lock@lock.test', password: PW });
for (let i = 0; i < 5; i++) await lock.post('/api/auth/login', { email: 'lock@lock.test', password: 'nope nope nope' });
r = await lock.post('/api/auth/login', { email: 'lock@lock.test', password: PW }); ok(r.status === 429 && r.data.code === 'locked', 'R11 account locked after 5 failed attempts');

// --- case, files, gating
r = await A.post('/api/cases', { package: 'diagnostic-stock', title: 'Stock review' }); const caseA = r.data.id; ok(r.status === 201 && /^CG-\d{8}-[A-Z2-9]{4}$/.test(caseA), 'C1 A starts an assessment (CG case number)');
r = await A.upload(caseA, 'stock.xlsx', xlsx()); ok(r.status === 403, 'C2 upload refused before email is confirmed');
const vtok = await outboxToken(admin, 'alice@alpha.test', '/verify.html'); r = await anon.post('/api/auth/verify', { token: vtok }); ok(r.status === 200, 'C3 email confirmed with the emailed link');
r = await anon.post('/api/auth/verify', { token: vtok }); ok(r.status === 400, 'C4 the link works only once');
r = await A.upload(caseA, 'stock.xlsx', xlsx()); ok(r.status === 403 && /terms/.test(r.data.error), 'C5 upload refused until the terms are accepted');
const me = (await A.get('/api/auth/me')).data; r = await A.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); ok(r.status === 200, 'C6 terms accepted (version recorded)');
r = await A.upload(caseA, 'stock.xlsx', xlsx()); const fileA = r.data.id; ok(r.status === 201 && r.data.type === 'xlsx', 'C7 Excel file uploaded');
r = await A.upload(caseA, 'sales.csv', Buffer.from('Item code,Month,Qty\nA1,2026-01,4\nA2,2026-01,9\n')); ok(r.status === 201 && r.data.type === 'csv', 'C8 CSV file uploaded (several files per assessment)');
r = await A.upload(caseA, 'again.xlsx', xlsx()); ok(r.status === 201, 'C9 a second Excel file is accepted');
r = await A.upload(caseA, 'locked.xlsx', cfb('EncryptedPackage')); ok(r.status === 400 && r.data.code === 'protected' && /Save a Copy/.test(r.data.error), 'C10 password-protected Excel refused with instructions');
r = await A.upload(caseA, 'virus.xlsx', Buffer.from('MZ\x90\x00 not a spreadsheet')); ok(r.status === 400 && r.data.code === 'type', 'C11 a non-spreadsheet renamed .xlsx is refused');
r = await A.upload(caseA, 'tool.exe', Buffer.from('a,b\n1,2')); ok(r.status === 400, 'C12 other file types refused');
r = await A.upload(caseA, 'empty.csv', Buffer.alloc(0)); ok(r.status === 400, 'C13 empty file refused');
r = await A.upload(caseA, 'huge.csv', Buffer.alloc(51 * 1048576, 65)); ok(r.status === 413, 'C14 file over 50 MB refused');
r = await A.upload(caseA, '../../etc/x.csv', Buffer.from('a,b\n1,2')); ok(r.status === 201 && !r.data.name.includes('/'), 'C15 path characters removed from file names');
r = await A.post(`/api/cases/${caseA}/files/${fileA}/profile`, { profile: { type: 'excel', sheets: [{ name: 'Stock', rows: 2, columns: 4, cols: [] }] } }); ok(r.status === 200, 'C16 file profile saved');
r = await A.get(`/api/cases/${caseA}/files/${fileA}/download`); ok(r.status === 200 && Buffer.isBuffer(r.data) && r.data.length > 100 && /attachment/.test(r.headers.get('content-disposition')), 'C17 A downloads own file (as attachment)');

// --- links
r = await A.post(`/api/cases/${caseA}/links`, { url: 'https://evil.example/file.xlsx' }); ok(r.status === 400, 'L1 links outside Google Drive, OneDrive and SharePoint refused');
r = await A.post(`/api/cases/${caseA}/links`, { url: 'http://drive.google.com/file/d/abcdefghijklmnop/view' }); ok(r.status === 400, 'L2 non-https link refused');
r = await A.post(`/api/cases/${caseA}/links`, { url: 'https://drive.google.com/file/d/abcdefghijklmnop/view?usp=sharing' }); ok(r.status === 201 && r.data.fetched === false && r.data.status, 'L3 a link that cannot be collected is kept for the consultant, with a reason');

// --- separation between customers
r = await Bc.get(`/api/cases/${caseA}`); ok(r.status === 404, 'X1 B cannot see A\'s assessment');
r = await Bc.get(`/api/cases/${caseA}/files/${fileA}/download`); ok(r.status === 404, 'X2 B cannot download A\'s file');
r = await Bc.upload(caseA, 'x.csv', Buffer.from('a,b\n1,2')); ok(r.status === 403 || r.status === 404, 'X3 B cannot upload to A\'s assessment');
r = await Bc.post('/api/requests', { caseId: caseA, type: 'question', message: 'hi' }); ok(r.status === 404, 'X4 B cannot message about A\'s assessment');
r = await Bc.put(`/api/cases/${caseA}/mapping`, { plan: [] }); ok(r.status === 404, 'X5 B cannot change A\'s matching');
r = await Bc.del(`/api/cases/${caseA}/files/${fileA}`); ok(r.status === 404, 'X6 B cannot delete A\'s file');
r = await Bc.get('/api/cases'); ok(r.status === 200 && r.data.cases.length === 0, 'X7 B\'s list shows none of A\'s assessments');
r = await Bc.post('/api/cases', { package: 'health-check', orgId: me.orgs[0].id }); ok(r.status === 404, 'X8 B cannot start an assessment for A\'s business');
r = await anon.get(`/api/cases/${caseA}`); ok(r.status === 401, 'X9 signed-out request refused');

// --- mapping system: replace, file status, remembered matching
r = await A.upload(caseA, 'stock-v2.xlsx', xlsx()); const v2 = r.data.id;
r = await A.req('POST', `/api/cases/${caseA}/files?name=stock-v3.xlsx&replaces=${v2}`, xlsx(), { raw: true }); const v3 = r.data.id;
ok(r.status === 201 && r.data.replaced === 'stock-v2.xlsx', 'F1 a file can be replaced; the answer names the file replaced');
r = await A.get(`/api/cases/${caseA}`); const fv2 = r.data.files.find(f => f.id === v2), fv3 = r.data.files.find(f => f.id === v3);
ok(fv2.deletedAt && /Replaced by stock-v3\.xlsx/.test(fv2.deletedReason) && fv3.replaces === v2, 'F2 the replaced file is deleted and the new one records what it replaced');
r = await A.get(`/api/cases/${caseA}/files/${v2}/download`); ok(r.status === 404, 'F3 the replaced file is gone from storage');
ok(r && (await A.get(`/api/cases/${caseA}`)).data.timeline.some(e => e.action === 'file.replaced'), 'F4 the replacement is in the customer\'s history');
r = await Bc.req('POST', `/api/cases/${caseA}/files?name=x.xlsx&replaces=${v3}`, xlsx(), { raw: true }); ok(r.status === 403 || r.status === 404, 'F5 B cannot replace A\'s file');
r = await A.req('POST', `/api/cases/${caseA}/files?name=x.xlsx&replaces=f_doesnotexist`, xlsx(), { raw: true }); ok(r.status === 404, 'F6 replacing an unknown file is refused');
r = await A.post(`/api/cases/${caseA}/files/${v3}/profile`, { profile: { error: 'This file could not be read.', sheets: [] }, status: 'unreadable', note: 'This file could not be read.' });
r = await A.get(`/api/cases/${caseA}`); ok(r.data.files.find(f => f.id === v3).checkStatus === 'unreadable', 'F7 a file that could not be read is recorded with its status and instructions');
const goodPlan = [{ sheet: 'Inventory', src: 'Stock', cols: [{ name: 'Item_ID', src: 'Item code', accepted: true }] }];
r = await A.put(`/api/cases/${caseA}/mapping`, { plan: goodPlan, result: { ok: true, toConfirm: 2, errors: [], warnings: [] }, signatures: { Stock: { sheet: 'Stock', headers: ['Item code'], key: 'stock|itemcode' } } });
ok(r.data.status === 'needs-confirmation', 'F8 a matching with unconfirmed matches is saved as waiting for confirmation');
r = await A.post('/api/cases', { package: 'quarterly-stock', title: 'Next quarter' }); const caseA2 = r.data.id;
r = await A.get(`/api/cases/${caseA2}/remembered`); ok(r.status === 200 && r.data.remembered === null, 'F9 nothing is remembered from an unconfirmed matching');
r = await A.put(`/api/cases/${caseA}/mapping`, { plan: goodPlan, result: { ok: true, toConfirm: 0, errors: [], warnings: [], opts: { productOnly: true } }, signatures: { Stock: { sheet: 'Stock', headers: ['Item code'], key: 'stock|itemcode' } } });
ok(r.data.status === 'complete', 'F10 a confirmed matching that passes the checks is complete');
r = await A.get(`/api/cases/${caseA2}/remembered`); ok(r.data.remembered && r.data.remembered.caseId === caseA && r.data.remembered.opts.productOnly === true, 'F11 the next assessment is offered the remembered matching');
r = await Bc.get(`/api/cases/${caseA2}/remembered`); ok(r.status === 404, 'F12 B cannot read A\'s remembered matching');
r = await A.get(`/api/cases/${caseA}/remembered`); ok(r.data.remembered === null, 'F13 an assessment is not offered its own matching as a "remembered" one');

r = await A.post('/api/cases', { package: 'diagnostic-stock', example: 'pet-shop' }); const exA = r.data.id;
ok(r.status === 201 && (await A.get(`/api/cases/${exA}`)).data.case.example === 'pet-shop' && /^Example: /.test((await A.get(`/api/cases/${exA}`)).data.case.title), 'E1 a customer can start an example business, labelled as an example');
r = await A.get(`/api/cases/${exA}/remembered`); ok(r.data.remembered === null, 'E2 an example is never offered the customer\'s own remembered matching');
await A.put(`/api/cases/${exA}/mapping`, { plan: goodPlan, result: { ok: true, toConfirm: 0, errors: [], warnings: [] }, signatures: { X: { sheet: 'X', headers: [], key: 'x|' } } });
r = await A.get(`/api/cases/${caseA2}/remembered`); ok(r.data.remembered && r.data.remembered.caseId === caseA, 'E3 an example\'s matching is never remembered for the customer\'s real assessments');
await A.upload(exA, 'x.csv', Buffer.from('a,b\n1,2')); r = await A.post(`/api/cases/${exA}/submit`, {});
{ const ob = await admin.get('/api/admin/outbox'); const c = await A.get(`/api/cases/${exA}`);
  ok(r.status !== 402 && !ob.data.outbox.some(m => m.to_email === 'consultant@example.test' && m.subject.includes(exA)) && c.data.case.status !== 'checking',
    'E4 an example is never sent to the consultant (13 Dec 2026: examples are prepared by the automated pipeline instead of being refused)'); }
r = await A.post('/api/cases', { package: 'diagnostic-stock', example: 'not-an-example' }); ok(r.status === 400, 'E5 only the known examples can be started');

// --- matching and submit
r = await A.put(`/api/cases/${caseA}/mapping`, { plan: [{ sheet: 'Inventory', src: 'Stock', cols: [] }], result: { ok: false, errors: ['x'], warnings: [] } }); ok(r.status === 200, 'P1 matching saved');
r = await A.post(`/api/cases/${caseA}/submit`, { message: 'Thanks', agreeInvoice: true }); ok(r.status === 402 && r.data.code === 'payment_required' && /paid for online before it is sent/.test(r.data.error), 'P2a Stripe only (22 Dec 2026): a paid Diagnostic with no purchase is refused, even when the customer offers to pay by invoice', r.data);
{ const ca = await A.get(`/api/cases/${caseA}`); await admin.post(`/api/admin/orgs/${ca.data.case.orgId}/entitlements`, { product: 'diagnostic-stock', uses: 2 }); } // the owner grants uses free of charge (online purchase: automation.test.mjs)
r = await A.post(`/api/cases/${caseA}/submit`, { message: 'Thanks' }); ok(r.status === 200, 'P2 assessment sent (with a purchase in place)');
r = await A.get(`/api/cases/${caseA}`); ok(r.data.case.status === 'checking' && r.data.mapping && r.data.timeline.some(e => e.action === 'case.submitted'), 'P3 status, matching and history visible to A (an incomplete matching waits for the consultant: "checking"; automation 13 Dec 2026, see report.test.mjs)');
ok(!r.data.timeline.some(e => e.action === 'file.download'), 'P4 internal events are not shown to the customer');
r = await A.del(`/api/cases/${caseA}/files/${fileA}`); ok(r.status === 400, 'P5 files cannot be removed after sending');
r = await admin.get('/api/admin/outbox'); ok(r.data.outbox.some(m => m.to_email === 'consultant@example.test' && m.subject.includes(caseA)), 'P6 consultant notified');

// --- admin work
r = await admin.get(`/api/admin/cases/${caseA}`); ok(r.status === 200 && r.data.files.length >= 4 && r.data.org.name === 'Alpha Ltd', 'W1 consultant sees the case, files and customer');
r = await admin.req('PUT', `/api/admin/cases/${caseA}/mapping`, { plan: goodPlan, result: { ok: true, toConfirm: 0, errors: [], warnings: [] } }); ok(r.status === 200 && r.data.status === 'complete', 'W1b consultant can confirm and save the matching');
r = await A.req('PUT', `/api/admin/cases/${caseA}/mapping`, { plan: goodPlan }); ok(r.status === 403, 'W1c a customer cannot use the consultant\'s matching route');
r = await admin.get(`/api/cases/${caseA}/files/${fileA}/download`); ok(r.status === 200, 'W2 consultant downloads a file (recorded)');
r = await admin.post(`/api/admin/cases/${caseA}/status`, { status: 'more-data', note: 'Please add supplier lead times.' }); ok(r.status === 200, 'W3 consultant asks for more data');
r = await A.get(`/api/cases/${caseA}`); ok(r.data.case.status === 'more-data' && r.data.case.statusNote.includes('lead times'), 'W4 A sees the request for more data');
r = await A.upload(caseA, 'suppliers.csv', Buffer.from('Supplier,Lead time\nS1,14\n')); ok(r.status === 201, 'W5 A adds a file');
await A.post(`/api/cases/${caseA}/submit`, {});
await admin.post(`/api/admin/cases/${caseA}/notes`, { text: 'Internal: check MOQ' });
r = await A.get(`/api/cases/${caseA}`); ok(!JSON.stringify(r.data).includes('Internal: check MOQ'), 'W6 consultant notes never reach the customer');
r = await admin.req('POST', `/api/admin/cases/${caseA}/reports?name=report.pdf`, pdf, { raw: true }); const rep = r.data.id; ok(r.status === 201, 'W7 report uploaded');
r = await admin.req('POST', `/api/admin/cases/${caseA}/reports?name=x.pdf`, Buffer.from('not a pdf'), { raw: true }); ok(r.status === 400, 'W8 report must be PDF, Excel or a record file');
r = await A.get(`/api/cases/${caseA}`); ok(!r.data.files.some(f => f.kind === 'report'), 'W9 an unreleased report is hidden from the customer');
r = await A.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 404, 'W10 and cannot be downloaded');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/release`); ok(r.status === 400 && /Approve/.test(r.data.error), 'W10b a draft cannot be released');
r = await admin.post(`/api/admin/cases/${caseA}/payment-received`, {}); ok(r.status === 400, 'W10b2 a purchased assessment has no payment to record (Stripe only: no invoice step)');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/commentary`, { commentary: 'Start with the three products at risk; costs for ten items are missing.' }); ok(r.status === 200, 'W10c consultant adds commentary to the draft');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/approve`, {}); ok(r.status === 400, 'W10d approval needs the consultant to confirm the review');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/approve`, { confirm: true }); ok(r.status === 200, 'W10e report approved');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/commentary`, { commentary: 'changed' }); ok(r.status === 400 && /frozen/.test(r.data.error), 'W10f an approved version is frozen (commentary cannot change)');
r = await A.post(`/api/admin/cases/${caseA}/reports/${rep}/approve`, { confirm: true }); ok(r.status === 403, 'W10g a customer cannot approve');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/release`); ok(r.status === 200, 'W11 report released');
r = await A.get(`/api/cases/${caseA}`); const dd = r.data.case.deleteDataBy;
ok(r.data.case.status === 'report-ready' && r.data.files.some(f => f.kind === 'report'), 'W12 A sees the report');
ok(dd && Math.abs(Date.parse(dd) - Date.now() - 30 * 864e5) < 3600e3, 'W13 data deletion set for 30 days after release');
r = await A.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 200 && r.data.slice(0, 4).toString() === '%PDF', 'W14 A downloads the report');
r = await Bc.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 404, 'W15 B cannot download A\'s report');
r = await admin.req('POST', `/api/admin/cases/${caseA}/reports?name=report-v2.pdf`, pdf, { raw: true }); const rep2 = r.data.id; ok(r.data.version === 2, 'W16 a corrected report is uploaded as version 2');
await admin.post(`/api/admin/cases/${caseA}/reports/${rep2}/commentary`, { commentary: 'Corrected costs.' }); await admin.post(`/api/admin/cases/${caseA}/reports/${rep2}/approve`, { confirm: true });
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep2}/release`); ok(r.status === 200, 'W17 version 2 released');
r = await A.get(`/api/cases/${caseA}`); { const rs = r.data.files.filter(f => f.kind === 'report'); ok(rs.length === 2 && rs.find(f => f.version === 1).reportStatus === 'superseded' && rs.find(f => f.version === 2).reportStatus === 'released' && rs.find(f => f.version === 2).commentary === 'Corrected costs.', 'W18 the customer sees version 2 with its commentary; version 1 is kept as superseded'); }
r = await admin.req('POST', `/api/admin/cases/${caseA}/reports?name=report-v3.pdf`, pdf, { raw: true }); const rep3 = r.data.id;
r = await A.get(`/api/cases/${caseA}`); ok(!r.data.files.some(f => f.id === rep3), 'W19 a new draft is invisible to the customer');
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep3}/withdraw`); ok(r.status === 200 && (await admin.get(`/api/admin/cases/${caseA}`)).data.files.find(f => f.id === rep3).reportStatus === 'withdrawn', 'W20 a draft that will not be released can be withdrawn');
r = await admin.get('/api/admin/audit'); ok(['report.uploaded', 'report.commentary', 'report.approved', 'report.released', 'report.withdrawn'].every(a => r.data.audit.some(x => x.action === a)), 'W21 every report step is in the audit log');

// --- requests
r = await A.post('/api/requests', { caseId: caseA, type: 'follow-up', message: 'Can we book a Findings Review?' }); const rq = r.data.id; ok(r.status === 201, 'Q1 A asks for follow-up work');
r = await admin.post(`/api/admin/requests/${rq}/answer`, { response: 'Yes: Thursday works.', close: false }); ok(r.status === 200, 'Q2 consultant replies');
r = await A.get('/api/requests'); ok(r.data.requests.some(q => q.response === 'Yes: Thursday works.'), 'Q3 A sees the reply');
r = await Bc.get('/api/requests'); ok(!r.data.requests.length, 'Q4 B sees none of A\'s messages');

// --- retention
r = await anon.post('/api/test/sweep?at=' + new Date(Date.now() + 29 * 864e5).toISOString()); ok(r.status === 200 && r.data.deleted === 0, 'T1 nothing deleted before 30 days');
await admin.post(`/api/admin/cases/${caseA}/hold`, { reason: 'Customer asked to keep for next review' });
r = await anon.post('/api/test/sweep?at=' + new Date(Date.now() + 31 * 864e5).toISOString()); ok(!(await A.get(`/api/cases/${caseA}`)).data.case.dataDeletedAt && (await A.get(`/api/cases/${exA}`)).data.case.dataDeletedAt, 'T2 a hold with a reason stops automatic deletion (the example started the same day is deleted on time)');
await admin.post(`/api/admin/cases/${caseA}/hold`, { reason: null });
r = await anon.post('/api/test/sweep?at=' + new Date(Date.now() + 31 * 864e5).toISOString()); ok(r.data.deleted === 1, 'T3 data files deleted after 30 days');
r = await A.get(`/api/cases/${caseA}/files/${fileA}/download`); ok(r.status === 404, 'T4 a deleted file cannot be downloaded');
r = await admin.get(`/api/admin/cases/${caseA}`); const del = r.data.deletions[0];
ok(del && del.objects.objects.length >= 5 && del.objects.downloads.length >= 1 && /7 days/.test(del.remaining) && /90 days/.test(del.remaining) && /contents/.test(del.remaining), 'T5 deletion record lists objects removed, downloaded copies and what may remain');
ok(r.data.files.filter(f => f.kind !== 'report').every(f => f.deletedAt) && !r.data.mapping, 'T6 every data file marked deleted and the matching removed');
r = await A.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 200, 'T7 the report stays available after data deletion');
r = await A.get(`/api/cases/${caseA}`); ok(r.data.case.dataDeletedAt && r.data.timeline.some(e => e.action === 'case.files.deleted'), 'T8 A can see that the data was deleted');

// --- account recovery and sessions
r = await anon.post('/api/auth/forgot', { email: 'nobody@x.test' }); const gen = r.data.message; r = await anon.post('/api/auth/forgot', { email: 'bob@beta.test' }); ok(r.data.message === gen, 'A1 reset request gives the same answer either way');
const rt = await outboxToken(admin, 'bob@beta.test', '/reset.html'); r = await anon.post('/api/auth/reset', { token: rt, password: 'a brand new passphrase' }); ok(r.status === 200, 'A2 password reset with the emailed link');
r = await Bc.get('/api/cases'); ok(r.status === 401, 'A3 existing sessions end after a reset');
r = await Bc.post('/api/auth/login', { email: 'bob@beta.test', password: 'a brand new passphrase' }); ok(r.status === 200, 'A4 sign in with the new password');
await A.post('/api/auth/logout'); r = await A.get('/api/cases'); ok(r.status === 401, 'A5 sign-out ends the session');

// --- invitations and deleting a customer's records
r = await admin.post('/api/admin/orgs', { name: 'Gamma Ltd', email: 'gina@gamma.test' }); const gamma = r.data.id; ok(r.status === 201, 'I1 consultant adds a customer and invites them');
const it = await outboxToken(admin, 'gina@gamma.test', '/invite.html'); r = await anon.post('/api/auth/invite/accept', { token: it, name: 'Gina', password: PW }); ok(r.status === 200, 'I2 invitation accepted');
const G = new Client(); await G.post('/api/auth/login', { email: 'gina@gamma.test', password: PW }); r = await G.get('/api/auth/me'); ok(r.data.orgs.length === 1 && r.data.orgs[0].name === 'Gamma Ltd' && r.data.user.emailVerified, 'I3 invited user belongs to Gamma, email confirmed');
r = await admin.post(`/api/admin/orgs/${me.orgs[0].id}/delete-records`, { reason: 'End of retention', confirm: 'wrong' }); ok(r.status === 400, 'D1 deleting all records needs the reference typed');
r = await admin.post(`/api/admin/orgs/${me.orgs[0].id}/delete-records`, { reason: 'End of retention', confirm: me.orgs[0].id }); ok(r.status === 200, 'D2 all of A\'s records deleted');
await A.post('/api/auth/login', { email: 'alice@alpha.test', password: PW });
r = await A.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 404, 'D3 the report is gone');
r = await admin.get('/api/admin/audit'); ok(r.data.audit.some(a => a.action === 'org.records.deleted') && r.data.audit.some(a => a.action === 'user.login.failed'), 'D4 audit records deletions and failed sign-ins');

// --- owner control centre and the showcase account (13 Dec 2026, "final build")
r = await G.post('/api/admin/showcase', { email: 'x@x.test' }); ok(r.status === 403, 'O1 a customer cannot create accounts or reach any owner route');
r = await G.get('/api/admin/payments'); const r2 = await G.get('/api/admin/prices'), r3 = await G.get('/api/admin/customers'); ok(r.status === 403 && r2.status === 403 && r3.status === 403, 'O2 payments, prices and customer lists are owner-only');
r = await admin.post('/api/admin/showcase', { email: 'showcase@chain.test', name: 'Showcase' }); const scPw = r.data.password;
ok(r.status === 200 && /^[A-Za-z2-9]{5}(-[A-Za-z2-9]{5}){3}$/.test(scPw || ''), 'O3 the owner creates the showcase account; a strong initial password is shown once (4 groups of 5, no look-alike characters)');
ok((await admin.post('/api/admin/showcase', { email: 'second@chain.test' })).status === 400, 'O4 only one showcase account');
const SC = new Client(); r = await SC.post('/api/auth/login', { email: 'showcase@chain.test', password: scPw }); const scMe = (await SC.get('/api/auth/me')).data;
ok(r.status === 200 && scMe.user.role === 'customer' && scMe.user.mustChangePassword, 'O5 the showcase account signs in as a customer (never admin) and must choose its own password');
r = await SC.get('/api/cases'); ok(r.status === 403 && r.data.code === 'password_change_required', 'O6 nothing else works until it has chosen its own password');
ok((await SC.post('/api/auth/password', { current: scPw, password: scPw })).status === 400, 'O7 it cannot keep the initial password');
r = await SC.post('/api/auth/password', { current: scPw, password: 'demo account own passphrase 2026' }); ok(r.status === 200 && !(await SC.get('/api/auth/me')).data.user.mustChangePassword && (await SC.get('/api/cases')).status === 200, 'O8 after choosing its own password the full customer dashboard opens');
ok((await SC.get('/api/admin/overview')).status === 403 && (await SC.get(`/api/cases/${caseA}`)).status === 404, 'O9 the showcase account has no admin access and cannot see another business\'s assessment');
r = await SC.get('/api/billing'); ok(r.status === 200 && r.data.showcase === true, 'O10 billing says the showcase account has every service included');
r = await SC.post('/api/cases', { title: 'Showcase full diagnostic', package: 'diagnostic-stock' }); const scCase = r.data.id;
ok(r.status === 201 || r.status === 200, 'O11 the showcase account starts a full-price Diagnostic', r.status);
r = await SC.post('/api/billing/checkout', { product: 'diagnostic-stock' }); ok(r.status === 400, 'O12 the showcase account is never sent to payment (no fake payments)');
r = await admin.get('/api/admin/business'); ok(r.status === 200 && r.data.payingCustomers === 0, 'O13 the showcase account is not a paying customer, and nor is A, whose uses were granted free of charge (no money taken)', { paying: r.data.payingCustomers });
r = await admin.get('/api/admin/customers'); ok(r.status === 200 && r.data.customers.some(u => u.email === 'showcase@chain.test' && u.showcase) && r.data.paying === 0, 'O14 the customer list marks it "Showcase" and counts neither it nor a free-of-charge grant as paying');
r = await admin.post('/api/admin/showcase/password'); const scPw2 = r.data.password; ok(r.status === 200 && scPw2 && scPw2 !== scPw && (await SC.get('/api/cases')).status === 401, 'O15 the owner can issue a new initial password; the account is signed out everywhere');
// prices and availability
r = await admin.put('/api/admin/prices/diagnostic-stock', { price: '495', note: 'excluding VAT', available: true }); ok(r.status === 200, 'P1 the owner sets a price');
ok((await admin.put('/api/admin/prices/diagnostic-stock', { price: '-5' })).status === 400 && (await admin.put('/api/admin/prices/health-check', { price: '10' })).status === 400, 'P2 negative prices and a charge for the Free Health Check are refused');
r = await anon.get('/api/prices'); const ds = (r.data.prices || []).find(p => p.key === 'diagnostic-stock'), hc = (r.data.prices || []).find(p => p.key === 'health-check');
ok(r.status === 200 && ds.price === 495 && ds.note === 'excluding VAT' && hc.price === 0 && (r.data.prices.find(p => p.key === 'findings-review') || {}).price === null, 'P3 the website reads the prices without signing in; unset prices are "on request"');
r = await admin.put('/api/admin/prices/findings-review', { price: '', available: false }); r = await G.get('/api/catalog');
ok(!r.data.products.some(p => p.key === 'findings-review') && r.data.products.find(p => p.key === 'diagnostic-stock').price === 495, 'P4 a product the owner stops offering disappears from the portal; prices show there too');
r = await admin.get('/api/admin/payments'); ok(r.status === 200 && Array.isArray(r.data.payments) && r.data.online === false, 'P5 the payments page lists every payment and says whether Stripe is connected');

// --- heading intelligence and rules (19 Dec 2026)
r = await G.post('/api/admin/heading-rules', { heading: 'Qty Free', sheet: 'Inventory', field: 'On_Hand_Qty' }); ok(r.status === 403 && (await G.get('/api/admin/headings')).status === 403, 'H1 customers cannot see heading intelligence or add rules');
r = await admin.post('/api/admin/heading-rules', { heading: 'Zorbo Count', sheet: 'Inventory', field: 'On_Order_Qty' }); const hrid = r.data.id;
ok(r.status === 200 && (await admin.post('/api/admin/heading-rules', { heading: 'zorbo_count', sheet: 'Inventory', field: 'On_Hand_Qty' })).status === 400, 'H2 the owner adds a heading rule; a second active rule for the same heading (read by meaning) is refused');
ok((await admin.post('/api/admin/heading-rules', { heading: 'X', sheet: 'Nonsense', field: 'On_Hand_Qty' })).status === 400, 'H3 a rule must name a real SCIE sheet');
r = await G.get('/api/heading-rules'); ok(r.status === 200 && r.data.rules.some(x => x.heading === 'Zorbo Count' && x.field === 'On_Order_Qty'), 'H4 the matching screen reads active rules (signed-in users)');
await admin.post(`/api/admin/heading-rules/${hrid}/off`); r = await G.get('/api/heading-rules'); ok(!r.data.rules.some(x => x.heading === 'Zorbo Count'), 'H5 a rule switched off is no longer used');
r = await admin.get('/api/admin/headings'); ok(r.status === 200 && Array.isArray(r.data.headings) && Array.isArray(r.data.waiting) && Array.isArray(r.data.helps) && r.data.rules.length === 1, 'H6 the Headings page lists unused headings, matchings waiting, help requests and rules', Object.keys(r.data));
ok((await anon.get('/api/heading-rules')).status === 401, 'H7 heading rules are not public');

console.log(`\nplatform-api: ${pass} passed, ${fail} failed`); if (fail) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
