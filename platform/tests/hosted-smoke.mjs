// The first test against the HOSTED site, after the owner deploys it (GO-LIVE.md). Read-only unless
// SMOKE_WRITE=1. Never point it at a portal holding real customers' data with SMOKE_WRITE=1.
//   PORTAL_URL=https://chain-genius.<account>.workers.dev node tests/hosted-smoke.mjs
//   + SMOKE_WRITE=1 SMOKE_ADMIN_EMAIL=... SMOKE_ADMIN_PASSWORD=... SMOKE_TOTP_SECRET=...  (the staging consultant account)
// What it proves on Cloudflare itself: HTTPS and the security headers; secure cookies; customer separation; the render API
// refusing strangers; the database and storage bindings; and, with SMOKE_WRITE, a full journey with the automatic PDF built by
// Cloudflare Browser Rendering (the one thing the local tests cannot prove).
import crypto from 'node:crypto';
const BASE = (process.env.PORTAL_URL || '').replace(/\/$/, ''); const LOCAL = process.env.SMOKE_ALLOW_HTTP === '1'; // only to check this script against a local portal (tests/run.mjs)
if (!/^https:\/\//.test(BASE) && !LOCAL) { console.log('BLOCKED: set PORTAL_URL to the hosted https:// address'); process.exit(3); }
let pass = 0, fail = 0; const ok = (c, m, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 300))); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body, raw) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; let b = body; if (body !== undefined && !raw) { h['Content-Type'] = 'application/json'; b = JSON.stringify(body); }
    const r = await fetch(BASE + path, { method, headers: h, body: b, redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { this.set = sc; const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, headers: r.headers, data: ct.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer()) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } put(p, b) { return this.req('PUT', p, b); } }
const anon = new Client();
let r = await anon.get('/api/health'); ok(r.status === 200 && r.data.ok && r.data.db, 'HS1 the Worker answers and reaches its D1 database');
const h = r.headers; ok(/max-age=\d{7,}/.test(h.get('strict-transport-security') || '') && /default-src 'self'/.test(h.get('content-security-policy') || '') && h.get('x-content-type-options') === 'nosniff' && /DENY|SAMEORIGIN/.test(h.get('x-frame-options') || ''), 'HS2 security headers on Cloudflare: HSTS, CSP, nosniff, frame protection', Object.fromEntries(h));
if (!LOCAL) { r = await fetch(BASE.replace(/^https/, 'http') + '/api/health', { redirect: 'manual' }).catch(() => null); ok(!r || [301, 302, 307, 308].includes(r.status) || r.status === 403, 'HS3 plain http is not served (redirected to https)', r && r.status); }
r = await anon.post('/api/auth/login', { email: 'nobody@example.invalid', password: 'wrong password here' }); ok(r.status === 401 || r.status === 400, 'HS4 sign-in refuses unknown accounts');
r = await anon.req('POST', '/api/auth/login', { email: 'x@y.z', password: 'x' }); const csrf = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); ok(csrf.status === 403, 'HS5 a call without the request header is refused (cross-site protection)');
r = await anon.get('/api/admin/overview'); ok(r.status === 401, 'HS6 the admin API needs a signed-in consultant');
r = await fetch(BASE + '/scie/', { redirect: 'manual' }); ok(r.status === 302, 'HS7 SCIE is not served to anyone signed out');
r = await fetch(BASE + '/api/render/job', { headers: { 'X-CG-Render': crypto.randomBytes(32).toString('base64url') } }); ok(r.status === 401, 'HS8 the report renderer\'s API refuses an unknown token');
// 29 Dec 2026: the font and a report image added by the website redesign, so a pass shows the live site serves that release
for (const p of ['/', '/packages.html', '/resources/fonts/inter-latin-wght-normal.woff2', '/resources/img/report-cover.webp', '/signin.html', '/site-inline.css', '/prices.js', '/dashboard.html', '/help.html', '/resources/data-requirements-guide.html', '/resources/SCIE-data-template.xlsx', '/examples/manifest.json', '/vendor/resale-ordering.js']) { const x = await fetch(BASE + p); ok(x.status === 200, `HS9 ${p} served`, x.status); }
r = await anon.get('/api/prices'); ok(r.status === 200 && Array.isArray(r.data.prices), 'HS11 the website reads prices from the platform');
// 27 Dec 2026: Product Test Centre (owner-only) and search and sharing; customers keep the real catalogue
r = await anon.get('/api/admin/test-centre'); ok(r.status === 401, 'HS12 the Test Centre exists and needs the signed-in owner');
r = await anon.post('/api/test-centre/return'); ok(r.status === 200 && r.data.wasTest === false, 'HS13 without the owner\'s session the Test Centre opens nothing', r.data);
r = await anon.get('/api/catalog'); { const P = k => (r.data.products || []).find(x => x.key === k); ok(!r.data.testCentre && P('diagnostic-stock') && P('diagnostic-stock').price === 39.99 && P('diagnostic-manufacturing').price === 59.99, 'HS14 visitors see the approved prices (Stock £39.99, Manufacturing £59.99), never a test price', (r.data.products || []).map(x => [x.key, x.price, x.buy])); console.log('INFO: online payments ' + r.data.payments + '; buy buttons: ' + (r.data.products || []).map(x => x.key + '=' + x.buy).join(', ')); }
{ const rb = await fetch(BASE + '/robots.txt'), rt = await rb.text(), sm = await fetch(BASE + '/sitemap.xml'), st = await sm.text(), hm = await (await fetch(BASE + '/', { redirect: 'follow' })).text();
  ok(rb.status === 200 && /Disallow: \/api\//.test(rt) && /Sitemap: https:\/\//.test(rt), 'HS15 robots.txt keeps the portal and API out of search and names the sitemap');
  ok(sm.status === 200 && (st.match(/<loc>/g) || []).length >= 15, 'HS16 sitemap.xml lists the public pages', (st.match(/<loc>/g) || []).length);
  ok(/rel="canonical"/.test(hm) && /property="og:title"/.test(hm) && /name="twitter:card"/.test(hm), 'HS17 the home page has canonical and sharing tags'); }
if (!LOCAL) { r = await fetch(BASE + '/api/test/sweep', { method: 'POST', headers: { 'X-CG-Request': '1' } }); ok(r.status === 404, 'HS10 test-only routes do not exist on the hosted portal'); }

if (process.env.SMOKE_WRITE === '1') {
  const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = (s, off = 0) => { let bits = 0, val = 0; const out = []; for (const c of s) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
    const step = Math.floor(Date.now() / 30000) + off, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(step / 2 ** 32), 0); msg.writeUInt32BE(step >>> 0, 4); const hm = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = hm[19] & 15; return String(((hm[o] & 127) << 24 | hm[o + 1] << 16 | hm[o + 2] << 8 | hm[o + 3]) % 1e6).padStart(6, '0'); };
  const admin = new Client(); r = await admin.post('/api/auth/login', { email: process.env.SMOKE_ADMIN_EMAIL, password: process.env.SMOKE_ADMIN_PASSWORD });
  ok(/Secure/.test(admin.set || '') && /HttpOnly/.test(admin.set || '') && /SameSite=Strict/.test(admin.set || '') && /__Host-/.test(admin.set || ''), 'HW1 the session cookie is Secure, HttpOnly, SameSite=Strict and __Host- on the hosted portal');
  r = await admin.post('/api/auth/mfa', { code: totp(process.env.SMOKE_TOTP_SECRET) }); r = await admin.get('/api/admin/overview'); ok(r.status === 200, 'HW2 the consultant signs in with two-step');
  ok(r.data.reports === 'automatic', 'HW3 automatic reports are set up (Browser Rendering binding and the portal address)', r.data.reports);
  { const sy = (await admin.get('/api/admin/system')).data, rb = (sy.heartbeats || []).find(x => x.name === 'reports');
    ok(rb && Date.now() - Date.parse(rb.at) < 15 * 60000, 'HW6 Cloudflare runs the scheduled report builds (last run within 15 minutes)', rb);
    ok(sy.integrations && sy.integrations.site === BASE, 'HW7 the portal knows its own address (links in emails, the report renderer)', sy.integrations && sy.integrations.site);
    console.log(`INFO: version ${sy.version}; email: ${sy.integrations.email.configured ? 'keys set' : 'not connected'}${sy.integrations.email.lastCheck ? ' (' + sy.integrations.email.lastCheck.detail.slice(0, 80) + ')' : ''}; payments: ${sy.integrations.payments.configured ? sy.integrations.payments.mode + ' keys set' : 'not connected'}${sy.integrations.payments.lastCheck ? ' (' + sy.integrations.payments.lastCheck.detail.slice(0, 80) + ')' : ''}`); }
  // an example business, matched with SCIE's own Certain/Likely proposals as the portal would, then built by Cloudflare's browser
  const c = (await admin.get('/api/admin/cases')).data.cases.find(x => x.example === 'pet-shop' && x.status !== 'closed');
  if (!c) console.log('NOTE: start the pet shop example as a test customer, complete its matching in the portal, then run again to build its PDF on Cloudflare.');
  else { const t0 = Date.now(); r = await admin.post(`/api/admin/cases/${c.id}/reports/build`); ok(r.status === 200 && r.data.bytes > 50000, `HW4 Cloudflare Browser Rendering built the pet shop report (${Date.now() - t0} ms, ${r.data && r.data.bytes} bytes)`, r.data);
    const d = (await admin.get(`/api/admin/cases/${c.id}`)).data, f = d.files.find(x => x.id === r.data.file); r = await admin.get(`/api/cases/${c.id}/files/${f.id}/download`);
    ok(r.data.slice(0, 4).toString() === '%PDF' && crypto.createHash('sha256').update(r.data).digest('hex') === f.sha256, 'HW5 the stored PDF matches its recorded fingerprint'); }
}
console.log(`\nhosted smoke: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
