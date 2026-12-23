// LIVE controlled email test (owner approval 22 Dec 2026, limited to exactly this):
//   - ONE clearly labelled fictional test account, "Chain Genius Live Test (fictional)", at the address in the LIVE_TEST_EMAIL secret;
//   - ONE fictional Free Health Check, with the built-in garden centre example's fictional files;
//   - the three customer emails: confirmation (sent at registration), data received (sent when the Health Check is sent) and report
//     ready (sent when the owner releases the report).
// It never: upgrades, buys, starts any paid assessment, sends messages, signs in as the owner, or uses the confirmation link itself
// (the owner clicks it in the real inbox, which proves both delivery and the link). It continues from where the account has got to,
// so it is run again after each owner step. Prints statuses, subject starts and HTTP statuses only: no token, password or address.
// Usage (CI): PORTAL_URL=... SEED=... LIVE_TEST_EMAIL=... node scripts/live-email-test.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL, APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
const step = (k, v) => console.log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const EMAIL = String(process.env.LIVE_TEST_EMAIL || '').trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(EMAIL) || /\.internal$/.test(EMAIL)) { step('stop', 'LIVE_TEST_EMAIL is not set to a real address: nothing was done'); process.exit(1); }
const PW = 'Cg-' + crypto.createHmac('sha256', process.env.SEED).update('cg-live-email-test-v1').digest('base64url').slice(0, 22) + '-7e', BUSINESS = 'Chain Genius Live Test (fictional)';
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const esc = s => String(s).replace(/'/g, "''");
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, raw = false) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json() : null }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }

// --- the account (registration sends the confirmation email)
const cu = new Client(); let r = await cu.post('/api/auth/login', { email: EMAIL, password: PW });
if (r.status !== 200) { r = await cu.post('/api/auth/register', { name: 'Live Test', business: BUSINESS, email: EMAIL, password: PW }); step('registered the fictional test account', { status: r.status }); r = await cu.post('/api/auth/login', { email: EMAIL, password: PW }); }
let me = (await cu.get('/api/auth/me')).data; if (!me || !me.user) {
  // read-only: is this address already a live account (registration then sends an "account already exists" notice instead)?
  const u = (d1(`SELECT u.role, substr(u.created_at,1,10) created, (u.email_verified_at IS NOT NULL) verified, (SELECT group_concat(o.name,' | ') FROM memberships m JOIN orgs o ON o.id=m.org_id WHERE m.user_id=u.id) business FROM users u WHERE u.email='${esc(EMAIL)}'`) || [])[0];
  step('stop', u ? { reason: 'this address already belongs to a live account, so no test account was created', existingAccount: { role: u.role, created: u.created, verified: !!u.verified, business: u.business } } : 'could not sign in to the test account');
  step('emails to this address (latest 3)', (d1(`SELECT substr(created_at,1,16) at, substr(subject,1,45) subject, (sent_at IS NOT NULL) sent FROM outbox WHERE to_email='${esc(EMAIL)}' ORDER BY created_at DESC LIMIT 3`) || []));
  process.exit(1); }
step('account', { business: BUSINESS, emailConfirmed: !!me.user.emailVerified });

// --- the three emails: delivery status as the live outbox records it, and whether each link opens
const outbox = () => d1(`SELECT substr(created_at,1,16) at, subject, body, (sent_at IS NOT NULL) sent, provider, attempts, substr(COALESCE(error,''),1,40) err FROM outbox WHERE to_email='${esc(EMAIL)}' ORDER BY created_at`) || [];
const report = async () => { const rows = outbox(), want = [['confirmation', /confirm/i], ['data received', /^Data received/], ['report ready', /report is ready/i]];
  for (const [k, re] of want) { const m = rows.filter(x => re.test(x.subject)).pop(); if (!m) { step(`email: ${k}`, 'not sent yet'); continue; }
    const links = [...new Set((m.body.match(/https:\/\/[^\s)]+/g) || []))], checked = [];
    for (const u of links) { const tokenLink = /#[\w-]{20,}/.test(u); // a one-time link: opened as a page only, its token never used here
      try { const x = await fetch(u.replace(/#.*$/, ''), { redirect: 'manual' }); checked.push({ link: new URL(u).pathname + (tokenLink ? ' (one-time link: page only)' : ''), http: x.status }); } catch (e) { checked.push({ link: 'unreadable', http: 'error' }); } }
    step(`email: ${k}`, { at: m.at, subject: m.subject.slice(0, 50), sentByPlatform: !!m.sent, provider: m.provider, attempts: m.attempts, error: m.err || null, links: checked }); }
  step('all emails to the test address', rows.map(x => ({ at: x.at, subject: x.subject.slice(0, 40), sent: !!x.sent }))); };
if (!me.user.emailVerified) { await report(); step('OWNER ACTION', 'open the confirmation email in your LIVE_TEST_EMAIL inbox and click its link (this proves it arrived and the link works); then run this test again'); process.exit(0); }
if (me.user.termsVersion && !me.user.termsAccepted) { r = await cu.post('/api/auth/terms', { accept: true, version: me.user.termsVersion }); step('terms accepted for the test account', { status: r.status }); }

// --- the one Free Health Check, fictional files
let hc = ((await cu.get('/api/cases')).data.cases || []).find(c => !c.example && c.package === 'health-check');
if (!hc) { r = await cu.post('/api/cases', { package: 'health-check', title: 'Free Health Check (fictional live email test)' }); step('Health Check started', { status: r.status }); hc = ((await cu.get('/api/cases')).data.cases || []).find(c => !c.example && c.package === 'health-check'); }
if (hc.status === 'draft') {
  const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console, btoa, atob }); W.window = W; W.globalThis = W; W.document = { readyState: 'complete', getElementById: () => null, addEventListener() {} };
  for (const f of [APP + '/assets/xlsx.mini.min.js', APP + '/js/import/customer-matching.js', APP + '/js/import/data-intel.js', APP + '/js/resale/resale-ordering.js', 'public/js/common.js', 'public/js/intake.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), W, { filename: f });
  const X = W.XLSX, IN = W.CGIntake, L = W.CGMap.logic, GEN = require(APP + '/examples/generate.js'), files = GEN.toBuffers(X, GEN.build().find(b => b.id === 'garden-centre'));
  const d = (await cu.get(`/api/cases/${hc.id}`)).data;
  if (!d.files.some(f => f.kind === 'data')) { for (const f of files) r = await cu.req('POST', `/api/cases/${hc.id}/files?name=${encodeURIComponent(f.name)}`, f.buf, true); step('fictional files uploaded', { count: files.length, last: r.status }); }
  const { wb } = IN.combine(files.map(f => ({ name: f.name, buf: f.buf.buffer.slice(f.buf.byteOffset, f.buf.byteOffset + f.buf.byteLength) })));
  const P = IN.plan(wb, null, null, 'health-check').plan, o = { gbp: true, dates: 'dmy', productOnly: true, salesLines: false, sumLocations: false, itemPolicy: true, caseFold: false, wide: [] };
  P.forEach(p => { if (!p.src) p.src = L.SKIP; p.srcAccepted = true; p.cols.forEach(c => { if (c.src) c.accepted = true; if (c.name === 'Allocated_Qty' && !c.src && p.src !== L.SKIP) { c.src = L.ZERO; c.accepted = true; } }); });
  const ol = L.oldOpenLines(wb, P, o); if (ol && ol.lines.length) o.oldLines = { decided: true, coming: ol.lines.map(x => x.key), notComing: [], unsure: [], total: ol.lines.length, at: new Date().toISOString().slice(0, 10) };
  const res = IN.check(wb, P, o); r = await cu.put(`/api/cases/${hc.id}/mapping`, { plan: IN.forSave(P), result: res, signatures: IN.signatures(wb, P) }); step('matching saved', { status: r.status, matching: r.data && r.data.status });
  r = await cu.post(`/api/cases/${hc.id}/submit`, { message: 'Live email test with fictional data: please treat as a test.' }); step('Health Check sent (data received email)', { status: r.status, caseStatus: r.data && r.data.status });
}
hc = (await cu.get(`/api/cases/${hc.id}`)).data.case;
step('Health Check', { id: hc.id, status: hc.status, released: !!hc.releasedAt });
await report();
if (!hc.releasedAt) step('OWNER ACTION', `when the Health Check report for ${hc.id} shows in the admin area, check, approve and release it (a customer's first report is always checked by you); then confirm the three emails arrived, click the report-ready email's link, and run this test again`);
else step('done', 'all three emails have been sent; please confirm they arrived and their links worked');
process.stdout.write('', () => process.exit(0));
