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
const XLSX = (await import('/home/claude/scie/applications/inventory-intelligence-engine/assets/xlsx.mini.min.js').catch(() => null))?.default || null;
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
  vm.runInThisContext(fs.readFileSync('/home/claude/scie/applications/inventory-intelligence-engine/assets/xlsx.mini.min.js', 'utf8'));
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
r = await A.get('/scie/'); ok(r.status === 302, 'R9 a customer cannot open the SCIE copy');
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

// --- matching and submit
r = await A.put(`/api/cases/${caseA}/mapping`, { plan: [{ sheet: 'Inventory', src: 'Stock', cols: [] }], result: { ok: false, errors: ['x'], warnings: [] } }); ok(r.status === 200, 'P1 matching saved');
r = await A.post(`/api/cases/${caseA}/submit`, { message: 'Thanks' }); ok(r.status === 200, 'P2 assessment sent');
r = await A.get(`/api/cases/${caseA}`); ok(r.data.case.status === 'submitted' && r.data.mapping && r.data.timeline.some(e => e.action === 'case.submitted'), 'P3 status, matching and history visible to A');
ok(!r.data.timeline.some(e => e.action === 'file.download'), 'P4 internal events are not shown to the customer');
r = await A.del(`/api/cases/${caseA}/files/${fileA}`); ok(r.status === 400, 'P5 files cannot be removed after sending');
r = await admin.get('/api/admin/outbox'); ok(r.data.outbox.some(m => m.to_email === 'consultant@example.test' && m.subject.includes(caseA)), 'P6 consultant notified');

// --- admin work
r = await admin.get(`/api/admin/cases/${caseA}`); ok(r.status === 200 && r.data.files.length >= 4 && r.data.org.name === 'Alpha Ltd', 'W1 consultant sees the case, files and customer');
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
r = await admin.post(`/api/admin/cases/${caseA}/reports/${rep}/release`); ok(r.status === 200, 'W11 report released');
r = await A.get(`/api/cases/${caseA}`); const dd = r.data.case.deleteDataBy;
ok(r.data.case.status === 'report-ready' && r.data.files.some(f => f.kind === 'report'), 'W12 A sees the report');
ok(dd && Math.abs(Date.parse(dd) - Date.now() - 30 * 864e5) < 3600e3, 'W13 data deletion set for 30 days after release');
r = await A.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 200 && r.data.slice(0, 4).toString() === '%PDF', 'W14 A downloads the report');
r = await Bc.get(`/api/cases/${caseA}/files/${rep}/download`); ok(r.status === 404, 'W15 B cannot download A\'s report');

// --- requests
r = await A.post('/api/requests', { caseId: caseA, type: 'follow-up', message: 'Can we book a Findings Review?' }); const rq = r.data.id; ok(r.status === 201, 'Q1 A asks for follow-up work');
r = await admin.post(`/api/admin/requests/${rq}/answer`, { response: 'Yes: Thursday works.', close: false }); ok(r.status === 200, 'Q2 consultant replies');
r = await A.get('/api/requests'); ok(r.data.requests.some(q => q.response === 'Yes: Thursday works.'), 'Q3 A sees the reply');
r = await Bc.get('/api/requests'); ok(!r.data.requests.length, 'Q4 B sees none of A\'s messages');

// --- retention
r = await anon.post('/api/test/sweep?at=' + new Date(Date.now() + 29 * 864e5).toISOString()); ok(r.status === 200 && r.data.deleted === 0, 'T1 nothing deleted before 30 days');
await admin.post(`/api/admin/cases/${caseA}/hold`, { reason: 'Customer asked to keep for next review' });
r = await anon.post('/api/test/sweep?at=' + new Date(Date.now() + 31 * 864e5).toISOString()); ok(r.data.deleted === 0, 'T2 a hold with a reason stops automatic deletion');
await admin.post(`/api/admin/cases/${caseA}/hold`, { reason: null });
r = await anon.post('/api/test/sweep?at=' + new Date(Date.now() + 31 * 864e5).toISOString()); ok(r.data.deleted === 1, 'T3 data files deleted after 30 days');
r = await A.get(`/api/cases/${caseA}/files/${fileA}/download`); ok(r.status === 404, 'T4 a deleted file cannot be downloaded');
r = await admin.get(`/api/admin/cases/${caseA}`); const del = r.data.deletions[0];
ok(del && del.objects.objects.length >= 5 && del.objects.downloads.length >= 1 && /30 days/.test(del.remaining), 'T5 deletion record lists objects removed, downloaded copies and what may remain');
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

console.log(`\nplatform-api: ${pass} passed, ${fail} failed`); if (fail) { console.log('Failures:\n - ' + failures.join('\n - ')); process.exit(1); }
