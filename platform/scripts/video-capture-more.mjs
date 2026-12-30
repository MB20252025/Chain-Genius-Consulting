// VIDEO CAPTURE, SCIE MONITOR AND CONSULTANCY (owner brief 30 Dec 2026, sections 6 and 7). One fictional customer (Paws & Claws):
//   1. a Stock Diagnostic on October's data (paid as in the Diagnostic capture), released by the owner;
//   2. SCIE Monitor: the Monitor offer and Stripe's hosted TEST checkout for it are filmed. Stripe's card page cannot be scripted,
//      so the subscription is then started with a staging-only demonstration voucher (the same subscription and monthly refresh a
//      paid one gives); then November's refresh with the saved column matching, SCIE's build, release, "Since last report";
//   3. consultancy: a question through Messages, the consultant's reply and a written quotation in the portal (no payment).
// Presentation only, as before: the staging banner, and the demonstration banner and voucher box (staging-only), are hidden.
// Based on the Diagnostic capture, whose description follows. VIDEO CAPTURE, PAID DIAGNOSTICS (29 Dec 2026). Based on
// video-capture.mjs (the Free Health Check). Payment: the customer presses Buy and Stripe's hosted TEST checkout opens (filmed);
// Stripe's card page cannot be scripted, so the payment notification is delivered as Stripe delivers it, signed with staging's own
// webhook secret, exactly as the staging journey does (J9b). Original description of the Health Check capture follows.
// Films the real customer journey on STAGING with fictional
// data only (Paws & Claws Pet Supplies, SCIE's own example business): the public pages, registration through the real form, the
// email link, the terms, a Free Health Check, uploading the example spreadsheets, checking and matching, sending, SCIE's report
// (held for the owner and released through the owner's normal approval, as for every first report) and the customer's report page.
// Saves 1920x1080 screenshots at 1.5x pixel density, the positions of the controls shown (for highlights in the video) and the
// released PDF into CAPTURE_OUT. Never the live Worker or database: PORTAL_URL must be the staging address (or a local test
// portal). Prints no credentials, tokens or email addresses.
// Presentation only: the staging banner and the staging-only "fictional data" confirmation are hidden in the screenshots
// (after the box is ticked), as the live site shows neither.
import fs from 'node:fs'; import { petShopOctober } from './demo-data.mjs'; import crypto from 'node:crypto'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), BASE = process.env.PORTAL_URL || '', OUT = process.env.CAPTURE_OUT || '/tmp/video-capture', SEED = process.env.SEED || '';
const STAGING = /^https:\/\/chain-genius-staging\./.test(BASE), LOCAL = /^http:\/\/127\.0\.0\.1:\d+$/.test(BASE);
if (!STAGING && !LOCAL) { console.log('STOP: PORTAL_URL is neither the staging address nor a local test portal'); process.exit(1); }
const APP = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine';
fs.mkdirSync(OUT + '/shots', { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms)), log = (...a) => console.log(...a);
const hmac = k => crypto.createHmac('sha256', SEED).update(k).digest('base64url'), esc = s => String(s).replace(/'/g, "''");
const d1 = sql => { try { return JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-staging', '--remote', '--json', '--config', 'wrangler.staging.toml', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results; } catch { return null; } };
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', totp = s => { let bits = 0, val = 0; const out = []; for (const c of s.replace(/\s/g, '')) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000), m = Buffer.alloc(8); m.writeUInt32BE(Math.floor(st / 2 ** 32), 0); m.writeUInt32BE(st >>> 0, 4); const h = crypto.createHmac('sha1', Buffer.from(out)).update(m).digest(), o = h[19] & 15;
  return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); };
class Client { constructor() { this.cookie = ''; }
  async req(method, path, body) { const h = { 'X-CG-Request': '1' }; if (this.cookie) h.Cookie = this.cookie; if (body !== undefined) h['Content-Type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' }), sc = r.headers.get('set-cookie'); if (sc) { const v = sc.split(';')[0]; this.cookie = v.endsWith('=') ? '' : v; }
    const ct = r.headers.get('content-type') || ''; return { status: r.status, data: ct.includes('json') ? await r.json().catch(() => ({})) : Buffer.from(await r.arrayBuffer()) }; }
  get(p) { return this.req('GET', p); } post(p, b) { return this.req('POST', p, b ?? {}); } }

// ---- the owner (staging: the staging-only owner account, as in the journey; local: a test owner) ---------------------------------
const owner = new Client();
if (STAGING) {
  const OE = 'owner@chain-genius-staging.internal', OP = 'Stg-' + hmac('cg-staging-owner-v1').slice(0, 24);
  await owner.post('/api/auth/login', { email: OE, password: OP });
  if ((await owner.get('/api/admin/overview')).status !== 200) { const row = (d1(`SELECT totp_secret FROM users WHERE email='${esc(OE)}'`) || [])[0]; if (row && row.totp_secret) await owner.post('/api/auth/mfa', { code: totp(row.totp_secret) }); }
} else {
  await new Client().post('/api/setup', { token: 'test-setup-token-123456', email: 'owner@local.test', password: 'river lantern orchard 2026', name: 'Owner' });
  await owner.post('/api/auth/login', { email: 'owner@local.test', password: 'river lantern orchard 2026' });
  const sec = (await owner.post('/api/auth/mfa/setup')).data.secret; if (sec) await owner.post('/api/auth/mfa/enable', { code: totp(sec) });
}
const ownerOk = (await owner.get('/api/admin/overview')).status === 200; log('owner session:', ownerOk ? 'ok' : 'NOT AVAILABLE');


// ---- the fictional business: October for the Diagnostic, November for the first Monitor refresh ------------------------------------
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console }); W.window = W; W.globalThis = W;
vm.runInContext(fs.readFileSync(APP + '/assets/xlsx.mini.min.js', 'utf8'), W);
const GEN = require(APP + '/examples/generate.js'), fdir = fs.mkdtempSync('/tmp/cgv-');
const paths = (b, sub) => { fs.mkdirSync(fdir + '/' + sub); return GEN.toBuffers(W.XLSX, b).map(f => { const p = fdir + '/' + sub + '/' + f.name; fs.writeFileSync(p, Buffer.from(f.buf)); return p; }); };
const octPaths = paths(petShopOctober(GEN), 'oct'), novPaths = paths(GEN.build().find(b => b.id === 'pet-shop'), 'nov');
const JOBS = [{ key: 'v', pkg: 'diagnostic-stock', name: 'Jo Fletcher', business: 'Paws & Claws Pet Supplies (fictional)', user: 'jo', domain: 'paws-and-claws.example', files: octPaths, pence: 3999 }];
if (ownerOk) for (const [k, v] of [['diagnostic-stock', '39.99'], ['monitor-monthly', '29.99'], ['monitor-annual', '299.99']]) await owner.req('PUT', '/api/admin/prices/' + k, { price: v, available: true }); // the agreed prices, on staging

// ---- the browser ---------------------------------------------------------------------------------------------------------------------
const pptr = require('puppeteer-core');
let exe = '/usr/bin/google-chrome'; if (!fs.existsSync(exe)) exe = await require('@sparticuz/chromium').executablePath();
const manifest = { capturedAt: new Date().toISOString(), environment: STAGING ? 'staging' : 'local', viewport: [1920, 1080], scale: 1.5, shots: [] }, errors = [];
async function customer(job) {
  const br = await pptr.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--font-render-hinting=none'] });
  const pg = await br.newPage(); await pg.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1.5 });
  await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  pg.on('dialog', d => { log(job.key, 'dialog accepted:', d.type()); d.accept().catch(() => {}); }); // a confirmation box would otherwise stop the capture
  pg.on('pageerror', e => errors.push(job.key + ': ' + e.message)); pg.on('console', c => { if (c.type() === 'error' && !/favicon|Failed to load resource|402/.test(c.text())) errors.push(job.key + ': ' + c.text()); });
  const tidy = () => pg.evaluate(() => { for (const el of document.querySelectorAll('body *')) { if (el.children.length < 3 && /^TEST ENVIRONMENT: use fictional data only/.test((el.textContent || '').trim())) el.style.setProperty('display', 'none', 'important'); }
    const f = document.querySelector('#register [name=fictionalOnly]'); if (f) f.closest('label').style.setProperty('display', 'none', 'important');
    for (const q of ['.cg-demo-banner', '.cg-voucher']) document.querySelectorAll(q).forEach(e => e.style.setProperty('display', 'none', 'important')); }).catch(() => {});
  let n = 0;
  const shot = async (name, sel = {}, note = '') => { await tidy(); await sleep(350);
    const rects = await pg.evaluate(s => { const o = {}; for (const [k, q] of Object.entries(s)) { const e = document.querySelector(q); if (e) { const r = e.getBoundingClientRect(); if (r.width && r.height) o[k] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; } } return o; }, sel).catch(() => ({}));
    const file = `${job.key}-${String(++n).padStart(2, '0')}-${name}.jpg`; await pg.screenshot({ path: `${OUT}/shots/${file}`, type: 'jpeg', quality: 92 });
    manifest.shots.push({ file, name: `${job.key}-${name}`, url: pg.url().startsWith(BASE) ? pg.url().replace(BASE, '').replace(/verify\.html#.*/, 'verify.html') : new URL(pg.url()).host, rects, note }); log('shot', file, Object.keys(rects).join(' ')); };
  const go = async p => { await pg.goto(BASE + p, { waitUntil: 'networkidle0' }); await sleep(800); };
  const scrollTo = async q => { await pg.evaluate(s => { const e = document.querySelector(s); if (e) { scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - 96)); } }, q); await sleep(900); };
  const waitText = (re, t = 20000) => pg.waitForFunction(r => new RegExp(r).test(document.body.innerText), { timeout: t }, re.source).then(() => true).catch(() => false);
  const typeSlow = async (q, v) => { await pg.click(q); await pg.type(q, v, { delay: 20 }); };
  const S = { job, pg, br, shot, go, scrollTo, waitText, typeSlow };
  const stamp = new Date().toISOString().slice(0, 16).replace(/\D/g, ''), email = `${job.user}.${stamp}@${job.domain}`, pw = 'Demo-' + crypto.randomBytes(9).toString('base64url');
  // register, confirm, terms
  await go('/signin.html'); await pg.click('[data-tab=reg]'); await sleep(400);
  await typeSlow('#register [name=name]', job.name); await typeSlow('#register [name=business]', job.business); await typeSlow('#register [name=email]', email); await typeSlow('#register [name=password]', pw); await typeSlow('#register [name=password2]', pw);
  const fc = await pg.$('#register [name=fictionalOnly]'); if (fc) await fc.click();
  await shot('register-filled', { form: '#register', button: '#register button', email: '#register [name=email]' });
  await pg.click('#register button'); await waitText(/you can now sign in/i);
  await pg.click('[data-tab=in]'); await sleep(300); await typeSlow('#login [name=email]', email); await typeSlow('#login [name=password]', pw); await pg.click('#login button'); await waitText(/Your assessments/);
  let vt = null;
  if (STAGING) { const row = (d1(`SELECT body FROM outbox WHERE to_email='${esc(email)}' AND body LIKE '%verify.html#%' ORDER BY created_at DESC LIMIT 1`) || [])[0]; vt = row && (row.body.match(/verify\.html#([\w-]+)/) || [])[1]; }
  else { const ob = ((await owner.get('/api/admin/outbox')).data.outbox || []).find(m => m.to_email === email); vt = ob && (ob.body.match(/verify\.html#([\w-]+)/) || [])[1]; }
  if (vt) { await go('/verify.html#' + vt); await waitText(/email address is confirmed/i); }
  await go('/dashboard.html'); await pg.waitForSelector('#terms', { timeout: 8000 }).catch(() => {});
  if (await pg.$('#terms')) { await pg.click('#terms input[name=accept]'); await pg.click('#terms button'); await sleep(1500); }
  // choose the Diagnostic
  await go('/dashboard.html'); await pg.select('#new select[name=package]', job.pkg); await sleep(300); await scrollTo('#new');
  await shot('choose', { select: '#new select[name=package]', button: '#new button' });
  await pg.click('#new button'); await waitText(/Send your files/); await sleep(800); await scrollTo('#pick'); await shot('case-new', { pick: '#pick' });
  // upload, check, match
  await (await pg.$('#pick')).uploadFile(...job.files);
  await pg.waitForSelector('#check', { timeout: 90000 }); await sleep(2000); await scrollTo('#check'); await shot('upload-received', { check: '#check' });
  await pg.click('#check'); await pg.waitForSelector('#match fieldset, #vres', { timeout: 60000 }).catch(() => {}); await sleep(1500);
  if (await pg.$('#match fieldset')) { await scrollTo('#match'); await shot('matching', { match: '#match' });
    await pg.evaluate(() => { const b = [...document.querySelectorAll('#match [data-expand]')].find(x => /Show/.test(x.textContent)); if (b) b.click(); }); await sleep(600);
    await scrollTo('#match fieldset'); await shot('matching-detail', { fieldset: '#match fieldset' });
    await pg.$eval('#match select[aria-label="Inventory: Quantity allocated or reserved"]', s => { const o = [...s.options].find(x => /None/.test(x.textContent)); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } }).catch(() => {});
    { const s = await pg.$('[data-skip-rest]'); if (s) await s.click(); }
    for (let i = 0; i < 40; i++) { const b = await pg.$('#match [data-acc], #match [data-acc-sheet], [data-accept-likely]'); if (!b) break; await b.click(); await sleep(120); }
    { const d = await pg.$('[data-dord="dmy"]'); if (d) { await d.click(); await sleep(500); } }
  }
  if (await pg.$('#save')) { await pg.click('#save'); }
  const saved = await waitText(/Saved \(complete|matching is complete/i, 40000); log(job.key, 'matching complete:', saved);
  await sleep(1200); if (await pg.$('#vres')) { await scrollTo('#vres'); await shot('checked', { vres: '#vres' }); }
  // send: payment first (Stripe only)
  await pg.reload({ waitUntil: 'networkidle0' }); await sleep(1200); await scrollTo('#submit');
  await pg.type('#submit textarea', 'Fictional demonstration data.', { delay: 10 }).catch(() => {}); await shot('send', { submit: '#submit', button: '#submit > button' });
  if (LOCAL && ownerOk) { S.caseId = (pg.url().match(/case\/([\w-]+)/) || [])[1]; // local rehearsal only: a demonstration voucher pays, as there is no Stripe here
    const v = (await owner.post('/api/admin/demo/vouchers', { product: job.pkg, maxUses: 1, note: 'Local rehearsal' })).data; await pg.evaluate(async (code, caseId) => (await fetch('/api/vouchers/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CG-Request': '1' }, body: JSON.stringify({ code, caseId }) })).status, v && v.code, S.caseId); await pg.reload({ waitUntil: 'networkidle0' }); await sleep(1000); }

  if (!LOCAL) await pg.click('#submit > button'); await pg.waitForSelector('#buynow', { timeout: LOCAL ? 1000 : 20000 }).catch(() => {}); await sleep(800); await scrollTo('#submit'); await shot('buy', { buy: '#buynow', submit: '#submit' });
  S.caseId = S.caseId || (pg.url().match(/case\/([\w-]+)/) || [])[1];
  if (await pg.$('#buynow')) { await Promise.all([pg.waitForNavigation({ timeout: 30000 }).catch(() => {}), pg.click('#buynow')]); await sleep(5000);
    if (/stripe\.com/.test(pg.url())) { await pg.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {}); await sleep(1500); await shot('stripe-checkout', {}, "Stripe's hosted checkout, TEST mode on staging"); } else log(job.key, 'checkout did not open:', pg.url().slice(0, 40)); }
  // the payment notification, as Stripe delivers it (staging webhook secret), then send
  if (STAGING && S.caseId) { const o = (d1(`SELECT id, provider_session s FROM orders WHERE case_id='${esc(S.caseId)}' ORDER BY created_at DESC LIMIT 1`) || [])[0], WH = (d1("SELECT value FROM settings WHERE name='stripe_webhook_secret'") || [])[0];
    if (o && WH) { const ev = { id: 'evt_video_' + Date.now() + job.key, type: 'checkout.session.completed', data: { object: { id: o.s, client_reference_id: o.id, payment_status: 'paid', amount_total: job.pence, currency: 'gbp', payment_intent: null, customer: null, metadata: { order: o.id, product: job.pkg, case: S.caseId } } } }, body = JSON.stringify(ev), ts = Math.floor(Date.now() / 1000);
      const wh = await fetch(BASE + '/api/payments/webhook', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Stripe-Signature': `t=${ts},v1=${crypto.createHmac('sha256', WH.value).update(`${ts}.${body}`).digest('hex')}` }, body }); log(job.key, 'payment notification:', wh.status); }
    else log(job.key, 'no order or webhook secret found'); }
  await go('/dashboard.html#/case/' + S.caseId); await sleep(1000); await scrollTo('#submit'); await shot('paid-send', { submit: '#submit', button: '#submit > button' });
  // the payment notification may still be settling: try the real Send button a few times, logging the portal's own message
  let sent = false;
  for (let i = 0; i < 6 && !sent; i++) {
    if (i) { await sleep(8000); await go('/dashboard.html#/case/' + S.caseId); await sleep(800); }
    if (!(await pg.$('#submit > button'))) { sent = /Analysis in progress|Checking your data|analysing/i.test(await pg.evaluate(() => document.body.innerText)); break; }
    // wait for the portal's own answer to Send (30 Dec 2026): reading page text could match the step list and navigate away mid-request
    const answer = pg.waitForResponse(r => /\/api\/cases\/[^/]+\/submit$/.test(r.url().split('?')[0]) && r.request().method() === 'POST', { timeout: 30000 }).catch(() => null);
    await pg.click('#submit > button'); const r = await answer; sent = !!(r && r.ok()); if (sent) await waitText(/Analysis in progress|Checking your data|analysing/i, 15000);
    if (!sent) log(job.key, 'send attempt', i + 1, 'not sent:', (await pg.evaluate(() => (document.getElementById('submit-msg') || {}).textContent || '').catch(() => '')).slice(0, 200));
  }
  log(job.key, 'sent:', sent); if (sent) { await sleep(1200); await pg.evaluate(() => scrollTo(0, 0)); await shot('sent', {}); }
  await go('/dashboard.html#/'); await sleep(800); await shot('dashboard-sent', {});
  return S;
}
async function release(S, tag) { // SCIE builds the report; the owner approves and releases it, as for every first report
  if (!ownerOk || !S.caseId) return false; const t0 = Date.now(); let rep = null;
  while (Date.now() - t0 < 30 * 60e3) { if (LOCAL) await owner.post('/api/test/queue'); const d = (await owner.get(`/api/admin/cases/${S.caseId}`)).data; rep = (d.files || []).filter(f => f.kind === 'report' && f.source === 'scie').at(-1); if (rep) break; await sleep(LOCAL ? 2000 : 15e3); }
  log(tag, 'SCIE report built:', !!rep, Math.round((Date.now() - t0) / 1000) + 's'); if (!rep) return false;
  const a = await owner.post(`/api/admin/cases/${S.caseId}/reports/${rep.id}/approve`, { confirm: true }), b = await owner.post(`/api/admin/cases/${S.caseId}/reports/${rep.id}/release`);
  log(tag, 'released:', a.status === 200 && b.status === 200); return a.status === 200 && b.status === 200;
}
async function monitorAndConsultancy(S) {
  const { pg, br, shot, go, scrollTo, waitText, typeSlow } = S;
  if (!(await release(S, 'october'))) { await br.close(); return; }
  await go('/dashboard.html#/case/' + S.caseId); await waitText(/Your report/, 20000); await shot('oct-report-ready', { download: 'a[href*="/download"]' });
  // SCIE Monitor: the offer, then Stripe's hosted checkout (TEST mode)
  await go('/dashboard.html#/billing'); await sleep(1200); await scrollTo('#monitor'); await shot('mon-offer', { monitor: '#monitor', agree: '#mon-agree', monthly: '[data-mon="monitor-monthly"]', annual: '[data-mon="monitor-annual"]' });
  if (await pg.$('#mon-agree')) { await pg.click('#mon-agree'); await sleep(300); await shot('mon-agree', { monitor: '#monitor', agree: '#mon-agree', monthly: '[data-mon="monitor-monthly"]' });
    await Promise.all([pg.waitForNavigation({ timeout: 30000 }).catch(() => {}), pg.click('[data-mon="monitor-monthly"]')]); await sleep(5000);
    if (/stripe\.com/.test(pg.url())) { await pg.waitForNetworkIdle({ idleTime: 800, timeout: 20000 }).catch(() => {}); await sleep(1500); await shot('mon-stripe', {}, "Stripe's hosted checkout for SCIE Monitor, TEST mode on staging"); } else log('monitor checkout did not open:', pg.url().slice(0, 40)); }
  // the subscription starts (staging-only demonstration voucher in place of the card payment Stripe's page cannot take from a script)
  const v = (await owner.post('/api/admin/demo/vouchers', { product: 'monitor-monthly', maxUses: 1, note: 'Video capture: starts the filmed Monitor subscription (payment step filmed in Stripe test mode)' })).data;
  await go('/dashboard.html'); const red = await pg.evaluate(async code => (await fetch('/api/vouchers/redeem', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CG-Request': '1' }, body: JSON.stringify({ code, product: 'monitor' }) })).status, v && v.code); log('monitor started:', red);
  await go('/dashboard.html#/billing'); await sleep(1200); await scrollTo('#monitor'); await shot('mon-active', { monitor: '#monitor', start: '#mon-start' });
  await go('/dashboard.html'); await sleep(1200); const sm = await pg.$('#startmon'); if (sm) { await scrollTo('#startmon'); await shot('mon-refresh-card', { start: '#startmon' }); }
  // November's refresh: upload, the saved matching, send (no payment: this month's refresh is included)
  if (sm) { await pg.click('#startmon'); await waitText(/Send your files/, 20000); await sleep(800); S.caseId = (pg.url().match(/case\/([\w-]+)/) || [])[1]; await scrollTo('#pick'); await shot('mon-case-new', { pick: '#pick' });
    await (await pg.$('#pick')).uploadFile(...novPaths); await pg.waitForSelector('#check', { timeout: 90000 }); await sleep(2000); await scrollTo('#check'); await shot('mon-upload', { check: '#check' });
    await pg.click('#check'); await pg.waitForSelector('#match fieldset, #vres', { timeout: 60000 }).catch(() => {}); await sleep(1500);
    if (await pg.$('#match')) { await scrollTo('#match'); await shot('mon-matching', { match: '#match' });
      for (let i = 0; i < 40; i++) { const b = await pg.$('#match [data-acc], #match [data-acc-sheet], [data-accept-likely]'); if (!b) break; await b.click(); await sleep(120); }
      { const d = await pg.$('[data-dord="dmy"]'); if (d) { await d.click(); await sleep(500); } } }
    if (await pg.$('#save')) await pg.click('#save'); log('monitor matching complete:', await waitText(/Saved \(complete|matching is complete/i, 40000));
    await sleep(1200); if (await pg.$('#vres')) { await scrollTo('#vres'); await shot('mon-checked', { vres: '#vres' }); }
    await pg.reload({ waitUntil: 'networkidle0' }); await sleep(1200); await scrollTo('#submit'); await shot('mon-send', { submit: '#submit', button: '#submit > button' });
    const answer = pg.waitForResponse(r => /\/api\/cases\/[^/]+\/submit$/.test(r.url().split('?')[0]) && r.request().method() === 'POST', { timeout: 30000 }).catch(() => null);
    await pg.click('#submit > button'); const r = await answer; log('monitor sent:', !!(r && r.ok()));
    if (await release(S, 'monitor')) { await go('/dashboard.html#/case/' + S.caseId); await waitText(/Your report/, 20000); await sleep(1000); await shot('mon-report-ready', { download: 'a[href*="/download"]', results: 'a[data-rs]' });
      const href = await pg.$eval('a[href*="/download"]', a => a.getAttribute('href')).catch(() => null);
      if (href) { const pdf = await pg.evaluate(async u => { const r = await fetch(u); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }, href); fs.writeFileSync(`${OUT}/mon-report.pdf`, Buffer.from(pdf, 'base64')); }
      if (await pg.waitForSelector('a[data-rs]:not([hidden])', { timeout: 15000 }).then(() => true).catch(() => false)) {
        await pg.click('a[data-rs]'); await pg.waitForSelector('.rs-tabs', { timeout: 20000 }).catch(() => {}); await sleep(1500);
        for (const t of ['since', 'overview']) { if (t !== 'overview') { await pg.click(`.rs-tabs a[href$="/${t}"]`).catch(() => {}); await sleep(1800); } else { await pg.click('.rs-tabs a[href$="/overview"]').catch(() => {}); await sleep(1500); }
          await pg.evaluate(() => scrollTo(0, 0)); await sleep(500); await shot('mon-results-' + t, { tabs: '.rs-tabs', tiles: '.rs-tiles', c1: '.rs-body .rs-card', table: '.rs-table', exp: '.rs-exp' });
          const cards = await pg.$$eval('.rs-body .rs-card', els => els.length);
          for (let i = 1; i < Math.min(cards, 4); i++) { await pg.evaluate(k => { const e = document.querySelectorAll('.rs-body .rs-card')[k]; scrollTo(0, Math.max(0, e.getBoundingClientRect().top + scrollY - 90)); }, i); await sleep(800); await shot(`mon-results-${t}-${i}`, { card: `.rs-body .rs-card:nth-of-type(${i + 1})`, table: '.rs-table', exp: '.rs-exp' }); } }
        await go('/dashboard.html'); await sleep(1200); if (await pg.$('#history')) { await scrollTo('#history'); await shot('mon-history', { history: '#history' }); } } } }
  // consultancy: a question, the consultant's reply, a written quotation (filmed without paying)
  await go('/dashboard.html#/messages'); await sleep(1200);
  if (await pg.$('#req')) { await pg.select('#req select[name=type]', 'question').catch(() => {}); await scrollTo('#req');
    await typeSlow('#req textarea[name=message]', 'Our dog food keeps running short even when we reorder on time. Could you investigate why, and what we should change? Fictional demonstration.');
    await shot('c-ask', { form: '#req', button: '#req button' }); await pg.click('#req button'); await sleep(2000); await shot('c-sent', { view: '#view' });
    const rq = (((await owner.get('/api/admin/requests')).data.requests) || []).find(x => /dog food keeps running short/.test(x.message || ''));
    if (rq) { await owner.post(`/api/admin/requests/${rq.id}/answer`, { response: 'Thank you, Jo. This needs a closer look than an automated report: we would compare your order dates, supplier deliveries and sales week by week, find where the gap opens, and agree the changes with you. I have sent you a written quotation in your portal, under Billing. Nothing is charged unless you accept it.' }); }
    const org = ((await owner.get(`/api/admin/cases/${S.caseId}`)).data.org || {}).id;
    const q = org ? await owner.post(`/api/admin/orgs/${org}/quotes`, { product: 'problem-investigation', title: 'Problem Investigation: recurring dog food shortages', description: 'Scope: your last 12 months of orders, deliveries and sales for the affected products; where and why the shortages start; agreed changes to reorder points and supplier arrangements; a written summary and a call to go through it.', amount: 350, validDays: 30 }) : null;
    log('answered:', !!rq, 'quote:', q && q.status);
    await go('/dashboard.html#/messages'); await sleep(1500); await shot('c-reply', { view: '#view' });
    await go('/dashboard.html#/billing'); await sleep(1500); if (await pg.$('#quotes')) { await scrollTo('#quotes'); await shot('c-quote', { quotes: '#quotes', item: '#quotes .cg-item', agree: '[data-qagree]', button: '[data-quote]' }); } }
  await br.close();
}
try { const S = await customer(JOBS[0]); await monitorAndConsultancy(S); } catch (e) { log('ERROR', (e && e.message || String(e)).replace(/[\w.+-]+@[\w.-]+/g, '<email>')); }
manifest.errors = errors.slice(0, 20).map(s => s.replace(/[\w.+-]+@[\w.-]+/g, '<email>'));
fs.writeFileSync(OUT + '/manifest.json', JSON.stringify(manifest, null, 1)); log('shots:', manifest.shots.length, 'page errors:', errors.length);
if (process.env.CAPTURE_TO_LOG) for (const f of ['manifest.json', 'mon-report.pdf', ...fs.readdirSync(OUT + '/shots').map(x => 'shots/' + x)]) {
  if (!fs.existsSync(OUT + '/' + f)) continue; const b = fs.readFileSync(OUT + '/' + f).toString('base64'), parts = Math.ceil(b.length / 60000);
  for (let i = 0; i < parts; i++) log(`CAPCHUNK ${f} ${i + 1}/${parts} ${b.slice(i * 60000, (i + 1) * 60000)}`); }
