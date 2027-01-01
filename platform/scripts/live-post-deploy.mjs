// LIVE post-deploy check (read-only; owner instruction 23 Dec 2026): what is deployed and whether it is healthy, plus a read-only
// check of the Test Centre and search and sharing (27 Dec 2026). It changes nothing, signs in as no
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
// 2. (27 Dec 2026) Product Test Centre and search and sharing: present, owner-only, and customers unaffected
for (const [p, want] of [['/api/admin/test-centre', 401], ['/api/test-centre/return', null]]) { const r = await fetch(BASE + p, { method: p.endsWith('return') ? 'POST' : 'GET', headers: { 'X-CG-Request': '1' } }); step('route ' + p + ' (signed out)', { http: r.status, expected: want ?? 'not 404' }); }
const adm = await fetch(BASE + '/admin.html', { redirect: 'follow' }).then(r => r.text()).catch(() => ''), ajs = await fetch(BASE + '/js/admin.js').then(r => r.text()).catch(() => '');
step('owner area includes the Test Centre tab', { adminPage: adm.length > 0, tab: /#\/test-centre\|Test Centre/.test(ajs) });
step('test business and test orders (counts only)', { testBusinesses: ((d1("SELECT COUNT(*) n FROM orgs WHERE test=1") || [])[0] || {}).n ?? null, testOrders: ((d1("SELECT COUNT(*) n FROM orders WHERE test=1") || [])[0] || {}).n ?? null, openTestSessions: ((d1("SELECT COUNT(*) n FROM sessions WHERE test_of IS NOT NULL") || [])[0] || {}).n ?? null });
const robots = await fetch(BASE + '/robots.txt'); const rt = await robots.text(); step('robots.txt', { http: robots.status, disallowsApi: /Disallow: \/api\//.test(rt), sitemap: /Sitemap: /.test(rt) });
const sm = await fetch(BASE + '/sitemap.xml'); const st = await sm.text(); step('sitemap.xml', { http: sm.status, urls: (st.match(/<loc>/g) || []).length, type: sm.headers.get('content-type') });
const home = await fetch(BASE + '/', { redirect: 'follow' }).then(r => r.text()).catch(() => '');
step('home page sharing tags', { title: (home.match(/<title>([^<]*)/) || [])[1], canonical: (home.match(/rel="canonical" href="([^"]+)"/) || [])[1], ogTitle: /property="og:title"/.test(home), ogImage: /property="og:image"/.test(home), twitter: /name="twitter:card"/.test(home) });
step('live price links stored (count only)', ((d1("SELECT COUNT(*) n FROM prices WHERE stripe_price IS NOT NULL AND stripe_price<>''") || [])[0] || {}).n ?? 'not read');
step('real orders by status (counts only, test orders excluded)', d1("SELECT status, COUNT(*) n FROM orders WHERE test=0 GROUP BY status") || []);
// release 2 pre-check (1 Jan 2027): the cases the new scheduled repair would give a build (analysing, submitted, no build since
// submission), and every build still open; case ids, packages and dates only (no names), read-only
step('cases the scheduled repair would build (ids only)', d1("SELECT c.id, c.package, c.submitted_at, o.test, o.showcase FROM cases c JOIN orgs o ON o.id=c.org_id WHERE c.status='analysing' AND c.example IS NULL AND c.submitted_at IS NOT NULL AND NOT EXISTS (SELECT 1 FROM render_jobs j WHERE j.case_id=c.id AND (j.status IN ('queued','running') OR j.created_at >= c.submitted_at))") || 'not read');
step('builds still open', d1("SELECT id, case_id, status, attempts, created_at, substr(error,1,80) error FROM render_jobs WHERE status IN ('queued','running')") || 'not read');
// 1 Jan 2027 (owner request): the origin of each real paid order. Ids, products, amounts, dates and audit actions only: no names,
// emails or addresses. Audit detail is cut to 60 characters and any address in it is masked.
const mask = t => String(t == null ? '' : t).replace(/[^\s@]+@[^\s@]+/g, '***@***').slice(0, 60);
const paid = d1("SELECT o.id, o.org_id, o.product, o.mode, o.provider, o.status, o.amount_pence, o.currency, o.created_at, o.paid_at, o.case_id, o.quote_id, (o.provider_payment IS NOT NULL) has_provider_payment, (o.provider_session IS NOT NULL) has_provider_session, g.test org_test, g.showcase org_showcase, g.created_at org_created FROM orders o JOIN orgs g ON g.id=o.org_id WHERE o.test=0 AND o.status='paid'") || [];
step('real paid orders: origin (no names)', paid);
for (const o of paid) {
  step(`entitlements for ${o.id}`, d1(`SELECT id, product, uses_total, uses_left, status, created_at FROM entitlements WHERE order_id='${o.id.replace(/'/g, '')}'`) || []);
  step(`audit for the business of ${o.id} (actions, no names)`, (d1(`SELECT at, action, case_id, detail, (user_id IS NOT NULL) by_user FROM audit WHERE org_id='${o.org_id.replace(/'/g, '')}' ORDER BY at`) || []).map(r => ({ ...r, detail: mask(r.detail) })));
}
step('provider (Stripe) events ever received (count, types)', d1("SELECT type, COUNT(*) n, MAX(received_at) last FROM payment_events GROUP BY type") || 'not read');
// 1 Jan 2027 (owner request): who the businesses are that are neither test nor showcase. The repository is public, so no names
// or addresses are printed: each address is classed only (the fictional test address, the owner's own Gmail or a plus-address of it,
// a fictional domain, or another address); business and file names are shown only as whether they read as fictional or test data.
const GM = String(process.env.GMAIL_ADDRESS || '').trim().toLowerCase(), gmUser = GM.split('@')[0], gmDom = GM.split('@')[1];
const cls = a => { a = String(a || '').toLowerCase(); if (EMAIL && a === EMAIL) return 'LIVE_TEST_EMAIL'; if (GM && a === GM) return 'owner Gmail';
  const [u, d] = a.split('@'); if (GM && d === gmDom && u.split('+')[0] === gmUser) return 'owner Gmail plus-address'; if (/\.(internal|example|test|invalid)$/.test(d || '')) return 'fictional domain (' + d.split('.').pop() + ')'; return 'other address'; };
const FICT = /fictional|test|demo|sample|northstar|paws|chain.?genius|verification|example|SCIE_/i;
const realOrgs = d1("SELECT id, created_at, status, last_service_at, name FROM orgs WHERE test=0 AND showcase=0") // no demo column on production before migration 0016 || [];
step('businesses neither test nor showcase (count)', realOrgs.length);
for (const g of realOrgs) {
  const q = s => d1(s.replace(/\$ORG/g, g.id.replace(/'/g, ''))) || [];
  step(`business ${g.id}`, { created: g.created_at, status: g.status, lastService: g.last_service_at, nameReadsFictionalOrTest: FICT.test(g.name || ''), nameLength: String(g.name || '').length });
  step(`members of ${g.id}`, q("SELECT u.email, u.role, m.role member_role, u.created_at, u.email_verified_at IS NOT NULL verified, u.disabled_at FROM memberships m JOIN users u ON u.id=m.user_id WHERE m.org_id='$ORG'").map(r => ({ address: cls(r.email), role: r.role, memberRole: r.member_role, created: r.created_at, verified: !!r.verified, disabled: r.disabled_at })));
  step(`cases of ${g.id}`, q("SELECT id, package, status, created_at, submitted_at, entitlement_id IS NOT NULL has_entitlement FROM cases WHERE org_id='$ORG' ORDER BY created_at"));
  step(`files of ${g.id} (names classed only)`, q("SELECT case_id, kind, name, uploaded_at, released_at, deleted_at FROM files WHERE org_id='$ORG' ORDER BY uploaded_at").map(r => ({ case: r.case_id, kind: r.kind, nameReadsFictionalOrTest: FICT.test(r.name || ''), uploaded: r.uploaded_at, released: r.released_at, deleted: r.deleted_at })));
  step(`orders of ${g.id}`, q("SELECT id, product, mode, provider, status, amount_pence, test, created_at, paid_at FROM orders WHERE org_id='$ORG'"));
  step(`entitlements of ${g.id}`, q("SELECT id, product, uses_total, uses_left, status, created_at FROM entitlements WHERE org_id='$ORG'"));
  step(`subscriptions and quotes of ${g.id}`, { subscriptions: q("SELECT id, product, status, updated_at FROM subscriptions WHERE org_id='$ORG'"), quotes: q("SELECT id, product, status, created_at FROM quotes WHERE org_id='$ORG'") });
  step(`audit of ${g.id} (actions, addresses masked)`, q("SELECT at, action, case_id, detail, user_id IS NOT NULL by_user FROM audit WHERE org_id='$ORG' ORDER BY at").map(r => ({ at: r.at, action: r.action, case: r.case_id, detail: mask(r.detail).replace(/\"name\":\"[^\"]*/g, '"name":"…'), byUser: !!r.by_user })));
  step(`emails to ${g.id} (subjects only, first 40 characters)`, q("SELECT o.created_at, o.sent_at IS NOT NULL sent, o.error IS NOT NULL failed, substr(o.subject,1,40) subject FROM outbox o JOIN users u ON lower(u.email)=lower(o.to_email) JOIN memberships m ON m.user_id=u.id WHERE m.org_id='$ORG' ORDER BY o.created_at"));
}
step('cases by status (counts only, test and showcase businesses excluded)', d1("SELECT c.status, COUNT(*) n FROM cases c JOIN orgs o ON o.id=c.org_id WHERE o.test=0 AND o.showcase=0 AND c.example IS NULL GROUP BY c.status") || 'not read');
