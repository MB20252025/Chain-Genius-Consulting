// LIVE, owner request 23 Dec 2026 15:17: resend the confirmation email ONCE to the existing fictional test account, through
// the normal route (POST /api/auth/resend-verification, signed in as that account). It creates no account, sends no data,
// starts no assessment and sends no other email. The repository is public, so no address, token or password is printed:
// only whether addresses match, the address shape and the outbox record.
import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const BASE = process.env.PORTAL_URL, step = (k, v) => console.log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const EMAIL = String(process.env.LIVE_TEST_EMAIL || '').trim().toLowerCase(), SENDER = String(process.env.GMAIL_ADDRESS || '').trim().toLowerCase();
const PW = 'Cg-' + crypto.createHmac('sha256', process.env.SEED).update('cg-live-email-test-v1').digest('base64url').slice(0, 22) + '-7e';
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const esc = s => String(s).replace(/'/g, "''");
const box = s => { const [l, d] = s.split('@'); const base = (d === 'gmail.com' || d === 'googlemail.com') ? l.split('+')[0].replace(/\./g, '') + '@gmail.com' : l.split('+')[0] + '@' + d; return base; };
const shape = s => { const [l = '', d = ''] = s.split('@'); return { domain: d, localLength: l.length, plusAlias: l.includes('+') }; };
let cookie = ''; const req = async (m, p, b) => { const h = { 'X-CG-Request': '1', 'Content-Type': 'application/json' }; if (cookie) h.Cookie = cookie;
  const r = await fetch(BASE + p, { method: m, headers: h, body: b === undefined ? undefined : JSON.stringify(b), redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  return { status: r.status, data: await r.json().catch(() => ({})) }; };
const u = (d1(`SELECT u.email, (u.email_verified_at IS NOT NULL) verified, (SELECT group_concat(o.name,' | ') FROM memberships m JOIN orgs o ON o.id=m.org_id WHERE m.user_id=u.id) business FROM users u WHERE u.email='${esc(EMAIL)}'`) || [])[0];
if (!u) { step('stop', 'no live account has the LIVE_TEST_EMAIL address: nothing was sent'); process.exit(1); }
step('registered address', { exactlyEqualsLIVE_TEST_EMAIL: u.email === EMAIL, ...shape(u.email), business: u.business, confirmed: !!u.verified });
step('same Gmail mailbox as the sending account (GMAIL_ADDRESS)', SENDER ? box(u.email) === box(SENDER) : 'GMAIL_ADDRESS not available to this check');
const rows = () => d1(`SELECT id, substr(created_at,1,19) created, substr(sent_at,1,19) sent, provider, attempts, substr(COALESCE(error,''),1,120) error FROM outbox WHERE to_email='${esc(EMAIL)}' AND subject LIKE 'Confirm your email%' ORDER BY created_at`) || [];
const before = rows(); step('confirmation emails before the resend', before.map(({ id, ...r }) => r));
if (u.verified) { step('stop', 'the address is already confirmed: nothing was resent'); process.exit(0); }
const li = await req('POST', '/api/auth/login', { email: EMAIL, password: PW }); if (li.status !== 200) { step('stop', 'could not sign in to the test account: nothing was resent (' + li.status + ')'); process.exit(1); }
const rs = await req('POST', '/api/auth/resend-verification', {}); step('resend through the normal route', { status: rs.status, error: rs.data.error || null });
await new Promise(r => setTimeout(r, 8000));
const after = rows(), fresh = after.filter(r => !before.some(b => b.id === r.id)).map(({ id, ...r }) => r);
step('the resent email', fresh.length ? fresh : 'no new outbox record');
step('meaning', fresh.length && fresh[0].sent ? 'Gmail SMTP accepted it (250 after the message). SMTP acceptance is not proof of inbox delivery; only the inbox can show that.' : 'not accepted yet: see error/attempts');
