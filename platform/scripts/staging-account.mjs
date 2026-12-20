// Creates ONE fictional customer account on STAGING for the owner's manual test (20 Dec 2026). Never touches live.
//   - email on example.com (reserved for examples), business name marked FICTIONAL TEST; sign-up confirms fictional data;
//   - a random temporary password, printed ONLY encrypted with scripts/handover.pub.pem (the private key is not in the
//     repository), because workflow logs are public;
//   - the email address is confirmed from staging's own outbox (staging sends no email); the terms are left for the owner to
//     accept as part of the journey; no payment, no subscription; the showcase account is not touched.
import crypto from 'node:crypto'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const BASE = process.env.PORTAL_URL; if (!/chain-genius-staging\./.test(BASE || '')) { console.log('STOP: staging only'); process.exit(1); }
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-staging', '--remote', '--json', '--config', 'wrangler.staging.toml', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
let cookie = ''; const req = async (m, p, b, keep = true) => { const h = { 'X-CG-Request': '1', 'Content-Type': 'application/json' }; if (cookie && keep) h.Cookie = cookie;
  const r = await fetch(BASE + p, { method: m, headers: h, body: b ? JSON.stringify(b) : undefined }); const sc = r.headers.get('set-cookie'); if (sc && keep) cookie = sc.split(';')[0]; return { status: r.status, data: await r.json().catch(() => ({})) }; };
const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '') + '-' + crypto.randomBytes(3).toString('hex');
const email = `fictional-test-${stamp}@example.com`, pw = 'Tmp-' + crypto.randomBytes(12).toString('base64url') + '-9', business = `FICTIONAL TEST Garden Supplies (staging only) ${stamp}`;
const before = (d1("SELECT count(*) n FROM users WHERE email='showcase@chain-genius.internal'") || [{}])[0];
let r = await req('POST', '/api/auth/register', { name: 'Fictional Tester', business, email, password: pw, fictionalOnly: true }, false); console.log('STEP register:', r.status);
r = await req('POST', '/api/auth/login', { email, password: pw }); console.log('STEP first login:', r.status);
const v = (d1(`SELECT body FROM outbox WHERE to_email='${email}' AND body LIKE '%verify.html#%' ORDER BY created_at DESC LIMIT 1`) || [])[0], tok = v && (v.body.match(/verify\.html#([\w-]+)/) || [])[1];
r = await req('POST', '/api/auth/verify', { token: tok }); console.log('STEP email confirmed:', r.status);
cookie = ''; r = await req('POST', '/api/auth/login', { email, password: pw }); const me = (await req('GET', '/api/auth/me')).data;
const org = (me.orgs || [])[0] || {}, orgRow = org.id ? (d1(`SELECT showcase, provider_customer FROM orgs WHERE id='${org.id}'`) || [])[0] : null, subs = org.id ? (d1(`SELECT count(*) n FROM subscriptions WHERE org_id='${org.id}'`) || [{}])[0].n : null, orders = org.id ? (d1(`SELECT count(*) n FROM orders WHERE org_id='${org.id}'`) || [{}])[0].n : null;
const after = (d1("SELECT count(*) n FROM users WHERE email='showcase@chain-genius.internal'") || [{}])[0];
const ok = r.status === 200 && me.user && me.user.role === 'customer' && me.user.emailVerified && orgRow && !orgRow.showcase && subs === 0 && orders === 0;
console.log('CHECK', JSON.stringify({ login: r.status, role: me.user && me.user.role, emailVerified: me.user && me.user.emailVerified, termsAccepted: me.user && me.user.termsAccepted, business: org.name, showcase: orgRow && orgRow.showcase, stripeCustomer: !!(orgRow && orgRow.provider_customer), subscriptions: subs, orders, showcaseAccountUnchanged: JSON.stringify(before) === JSON.stringify(after) }));
console.log('ACCOUNT ' + email);
const enc = crypto.publicEncrypt({ key: fs.readFileSync(new URL('./handover.pub.pem', import.meta.url)), oaepHash: 'sha256', padding: crypto.constants.RSA_PKCS1_OAEP_PADDING }, Buffer.from(pw)).toString('base64');
console.log('SEALED ' + enc); console.log(ok ? 'RESULT ok' : 'RESULT problem'); process.exit(ok ? 0 : 1);
