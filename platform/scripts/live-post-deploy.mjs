// LIVE post-deploy check (read-only; owner instruction 23 Dec 2026): what is deployed and whether it is healthy, plus a read-only
// diagnosis of the deferred report-ready email for the fictional test case CG-20261223-ADQK. It changes nothing, signs in as no
// one and sends nothing. The repository is public: real addresses are never printed (masked); .internal ones are fictional.
import { execFileSync } from 'node:child_process';
const BASE = process.env.PORTAL_URL, EMAIL = String(process.env.LIVE_TEST_EMAIL || '').trim().toLowerCase();
const step = (k, v) => console.log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch (e) { return null; } };
const show = a => { a = String(a || '').toLowerCase(); return a === EMAIL ? 'LIVE_TEST_EMAIL' : /\.internal$/.test(a) ? a : a.replace(/^(.).*@/, '$1***@'); };
// 1. deployed version and database
step('migrations applied', (d1("SELECT name FROM d1_migrations ORDER BY id") || []).map(r => r.name));
step('new tables present', (d1("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('quotes','entitlements','subscriptions') ORDER BY name") || []).map(r => r.name));
const h = await fetch(BASE + '/api/health'); step('health', { http: h.status, body: await h.json().catch(() => null) });
// customer pages (24 Dec 2026: Cloudflare redirects /x.html to /x with 307, as designed; the portal's sign-in is /signin.html and its
// terms /service-terms.html, renamed at build time beside the website's own pages); redirects are followed and reported
for (const p of ['/', '/packages.html', '/terms.html', '/portal.html', '/signin.html', '/service-terms.html', '/data-protection.html']) { const r = await fetch(BASE + p, { redirect: 'follow' }); step('page ' + p, { http: r.status, endsAt: new URL(r.url).pathname }); }
const cat = await fetch(BASE + '/api/catalog').then(r => r.json()).catch(() => null);
step('catalogue as customers see it', cat && (cat.products || cat).map ? (cat.products || cat).map(p => ({ key: p.key, name: p.name, price: p.price ?? p.amount ?? null, buy: p.buy ?? null })) : cat);
step('payments', { stripeSettingsStored: ((d1("SELECT COUNT(*) n FROM settings WHERE name LIKE 'stripe%'") || [])[0] || {}).n ?? null, note: 'checkout opens only when the live key, the webhook signing secret (owner: Payments > Connect) and a linked price all exist' });
// 2. deferred report-ready email: whose was the .internal one, and where the test case stands
const rr = d1("SELECT o.to_email, substr(o.subject,1,90) subject, substr(o.created_at,1,19) created, substr(o.sent_at,1,19) sent, o.attempts, substr(COALESCE(o.error,''),1,100) error, (SELECT og.name FROM users u JOIN memberships m ON m.user_id=u.id JOIN orgs og ON og.id=m.org_id WHERE u.email=o.to_email LIMIT 1) business FROM outbox o WHERE o.subject LIKE 'Your report is ready%' AND o.created_at > datetime('now','-4 days') ORDER BY o.created_at") || [];
step('report-ready emails in the last 4 days', rr.map(r => ({ ...r, to_email: show(r.to_email) })));
const c = (d1("SELECT c.id, c.title, c.status, substr(c.submitted_at,1,19) submitted, substr(c.released_at,1,19) released, substr(c.delete_data_by,1,10) deleteDataBy, o.name business FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.id='CG-20261223-ADQK'") || [])[0];
step('test case CG-20261223-ADQK', c || 'not found');
step('its files', (d1("SELECT kind, name, version, report_status, substr(released_at,1,19) released FROM files WHERE case_id='CG-20261223-ADQK' ORDER BY uploaded_at") || []));
step('its report builds', (d1("SELECT status, reason, substr(created_at,1,19) created, substr(finished_at,1,19) finished, attempts, substr(COALESCE(error,''),1,160) error FROM render_jobs WHERE case_id='CG-20261223-ADQK' ORDER BY created_at") || []));
step('recent releases (any case, fictional or not: case ids and business names only)', (d1("SELECT a.case_id, substr(a.at,1,19) at, a.action, (SELECT name FROM orgs WHERE id=a.org_id) business FROM audit a WHERE a.action LIKE 'report.released%' AND a.at > datetime('now','-4 days') ORDER BY a.at") || []));
