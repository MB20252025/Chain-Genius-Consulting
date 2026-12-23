// LIVE, owner request 23 Dec 2026 20:57, limited to the fictional live email test case CG-20261223-ADQK:
// its report-ready email was addressed to a fictional .internal address, which the platform never sends (no mailbox), so
// the outbox showed it as "Sending" for ever. This script:
//   1. reports (read-only) the case's business members and the history that put the .internal address there;
//   2. re-addresses ONLY that one unsent report-ready email to LIVE_TEST_EMAIL and records why (outbox error field + an
//      audit entry). It does not mark it sent: the platform's own 5-minute email retry hands it to Gmail SMTP and records
//      the result exactly as for any other email;
//   3. waits for that result and checks the report link and the customer's download.
// It changes no account, case, report, release or audit entry. Real customers' emails always go to their registered address.
// The repository is public: real addresses are never printed (shown as LIVE_TEST_EMAIL / masked); .internal ones are fictional.
import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const BASE = process.env.PORTAL_URL, CASE = 'CG-20261223-ADQK', BUSINESS = 'Chain Genius Live Test (fictional)';
const step = (k, v) => console.log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const EMAIL = String(process.env.LIVE_TEST_EMAIL || '').trim().toLowerCase();
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(EMAIL) || /\.internal$/.test(EMAIL)) { step('stop', 'LIVE_TEST_EMAIL is not a real address: nothing was done'); process.exit(1); }
const PW = 'Cg-' + crypto.createHmac('sha256', process.env.SEED).update('cg-live-email-test-v1').digest('base64url').slice(0, 22) + '-7e';
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const esc = s => String(s).replace(/'/g, "''");
const show = a => { a = String(a || '').toLowerCase(); return a === EMAIL ? 'LIVE_TEST_EMAIL' : /\.internal$/.test(a) ? a : a.replace(/^(.).*@/, '$1***@'); };
const c = (d1(`SELECT c.id, c.org_id, c.status, substr(c.released_at,1,19) released, o.name business FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.id='${CASE}'`) || [])[0];
if (!c || c.business !== BUSINESS) { step('stop', 'case not found or not the fictional test business: nothing was done'); process.exit(1); }
step('case', { id: c.id, business: c.business, status: c.status, released: c.released });
const members = d1(`SELECT u.id, u.email, u.name, u.role, substr(u.created_at,1,19) created, (u.email_verified_at IS NOT NULL) confirmed, (u.disabled_at IS NOT NULL) disabled, m.role orgRole, substr(m.created_at,1,19) joined FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.org_id='${c.org_id}' ORDER BY m.created_at`) || [];
step('business members', members.map(m => ({ email: show(m.email), name: m.name, created: m.created, joined: m.joined, confirmed: !!m.confirmed, disabled: !!m.disabled, orgRole: m.orgRole })));
const hist = d1(`SELECT substr(a.at,1,19) at, a.action, a.case_id, substr(COALESCE(a.detail,''),1,160) detail FROM audit a WHERE a.org_id='${c.org_id}' OR a.user_id IN (SELECT user_id FROM memberships WHERE org_id='${c.org_id}') ORDER BY a.at`) || [];
step('account history (audit, details with addresses masked)', hist.map(h => ({ ...h, detail: h.detail.replace(/[^\s"',]+@[^\s"',]+/g, show) })));
const rows = () => d1(`SELECT id, to_email, substr(subject,1,60) subject, substr(created_at,1,19) created, substr(sent_at,1,19) sent, provider, attempts, substr(COALESCE(error,''),1,160) error FROM outbox WHERE subject LIKE 'Your report is ready%' AND created_at >= '${esc((c.released || '9999').slice(0, 16))}' AND body LIKE '%Free Health Check (fictional live email test)%' ORDER BY created_at`) || [];
const view = r => ({ to: show(r.to_email), subject: r.subject, created: r.created, sent: r.sent, provider: r.provider, attempts: r.attempts, error: r.error || null });
let rr = rows(); step('report-ready emails for this business, before', rr.map(view));
const already = rr.find(r => r.to_email === EMAIL && r.sent);
const stuck = rr.filter(r => /\.internal$/i.test(r.to_email) && !r.sent );
if (already) step('no change', 'a report-ready email to LIVE_TEST_EMAIL is already recorded as accepted: nothing re-addressed');
else if (stuck.length !== 1) { step('stop', `expected exactly one unsent .internal report-ready email after the release, found ${stuck.length}: nothing changed`); process.exit(1); }
else {
  const m = stuck[0], t = new Date().toISOString(), note = `Re-addressed by the owner for the fictional live email test (was ${m.to_email}, which has no mailbox); sent by the normal email retry`;
  d1(`UPDATE outbox SET to_email='${esc(EMAIL)}', error='${esc(note)}', last_try_at=NULL WHERE id='${esc(m.id)}' AND sent_at IS NULL AND to_email='${esc(m.to_email)}'`);
  d1(`INSERT INTO audit (at, user_id, org_id, case_id, action, detail, ip) VALUES ('${t}', NULL, '${c.org_id}', '${CASE}', 'outbox.readdressed', '${esc(JSON.stringify({ outbox: m.id, from: m.to_email, to: 'LIVE_TEST_EMAIL (owner instruction 23 Dec 2026, fictional live test only)' }))}', 'ci')`);
  step('re-addressed', { outbox: m.id, from: m.to_email, to: 'LIVE_TEST_EMAIL', audit: 'outbox.readdressed' });
  let r; for (let i = 0; i < 24; i++) { await new Promise(s => setTimeout(s, 30000)); r = (rows().find(x => x.id === m.id)); if (r && (r.sent || (r.attempts > 0))) break; }
  step('result from the normal email retry', r ? view(r) : 'row not found');
  step('meaning', r && r.sent ? 'Gmail SMTP accepted it (250 after the message). That is acceptance, not proof of inbox receipt: only the inbox can show receipt.' : 'not accepted yet: see attempts/error (the retry runs every 5 minutes)');
}
// the email's wording and link, and the customer's report
const body = ((d1(`SELECT body FROM outbox WHERE to_email='${esc(EMAIL)}' AND subject LIKE 'Your report is ready%' ORDER BY created_at DESC LIMIT 1`) || [])[0] || {}).body || '';
step('email wording', body.replace(/[^\s]+@[^\s]+/g, show));
for (const u of [...new Set(body.match(/https:\/\/[^\s)]+/g) || [])]) { const x = await fetch(u, { redirect: 'manual' }); step('email link', { link: u, http: x.status }); }
let cookie = ''; const req = async (m, p, b) => { const h = { 'X-CG-Request': '1', 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie; const x = await fetch(BASE + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined, redirect: 'manual' }); const sc = x.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0]; return x; };
const li = await req('POST', '/api/auth/login', { email: EMAIL, password: PW }); step('customer sign-in', { status: li.status });
const cd = await (await req('GET', `/api/cases/${CASE}`)).json().catch(() => ({}));
const rep = (cd.files || []).filter(f => f.kind === 'report' && f.reportStatus === 'released').pop();
step('report on the case', rep ? { name: rep.name, status: rep.reportStatus || rep.report_status, version: rep.version } : 'no report file listed');
if (rep) { const dl = await req('GET', `/api/cases/${CASE}/files/${rep.id}/download`); const buf = Buffer.from(await dl.arrayBuffer()); step('customer download of the report', { http: dl.status, type: dl.headers.get('content-type'), bytes: buf.length }); }
step('data deletion date', ((d1(`SELECT substr(delete_data_by,1,10) d FROM cases WHERE id='${CASE}'`) || [])[0] || {}).d || 'not recorded');
