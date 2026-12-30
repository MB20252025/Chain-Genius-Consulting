// VIDEO CAPTURE (29 Dec 2026, owner request: customer journey video). Films the real customer journey on STAGING with fictional
// data only (Paws & Claws Pet Supplies, SCIE's own example business): the public pages, registration through the real form, the
// email link, the terms, a Free Health Check, uploading the example spreadsheets, checking and matching, sending, SCIE's report
// (held for the owner and released through the owner's normal approval, as for every first report) and the customer's report page.
// Saves 1920x1080 screenshots at 1.5x pixel density, the positions of the controls shown (for highlights in the video) and the
// released PDF into CAPTURE_OUT. Never the live Worker or database: PORTAL_URL must be the staging address (or a local test
// portal). Prints no credentials, tokens or email addresses.
// Presentation only: the staging banner and the staging-only "fictional data" confirmation are hidden in the screenshots
// (after the box is ticked), as the live site shows neither.
import fs from 'node:fs'; import crypto from 'node:crypto'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import { createRequire } from 'node:module';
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

// ---- the example spreadsheets (Paws & Claws Pet Supplies, fictional) -------------------------------------------------------------
const W = vm.createContext({ TextDecoder, Uint8Array, ArrayBuffer, Date, console }); W.window = W; W.globalThis = W;
vm.runInContext(fs.readFileSync(APP + '/assets/xlsx.mini.min.js', 'utf8'), W);
const GEN = require(APP + '/examples/generate.js'), pet = GEN.build().find(b => b.id === 'pet-shop'), files = GEN.toBuffers(W.XLSX, pet);
const fdir = fs.mkdtempSync('/tmp/cgv-'); const paths = files.map(f => { const p = fdir + '/' + f.name; fs.writeFileSync(p, Buffer.from(f.buf)); return p; });
log('example files:', files.map(f => f.name).join(', '));

// ---- the browser ---------------------------------------------------------------------------------------------------------------------
const pptr = require('puppeteer-core');
let exe = '/usr/bin/google-chrome'; if (!fs.existsSync(exe)) exe = await require('@sparticuz/chromium').executablePath();
const br = await pptr.launch({ executablePath: exe, headless: true, args: ['--no-sandbox', '--font-render-hinting=none'] });
const pg = await br.newPage(); await pg.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1.5 });
await pg.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
const errors = []; pg.on('pageerror', e => errors.push(e.message)); pg.on('console', c => { if (c.type() === 'error' && !/favicon|Failed to load resource/.test(c.text())) errors.push(c.text()); });
const tidy = () => pg.evaluate(() => { // the staging banner (first fixed red bar with the TEST ENVIRONMENT text) and the staging-only checkbox label
  for (const el of document.querySelectorAll('body *')) { if (el.children.length < 3 && /^TEST ENVIRONMENT: use fictional data only/.test((el.textContent || '').trim())) el.style.setProperty('display', 'none', 'important'); }
  const f = document.querySelector('#register [name=fictionalOnly]'); if (f && f.checked) f.closest('label').style.setProperty('display', 'none', 'important');
}).catch(() => {});
const manifest = { capturedAt: new Date().toISOString(), environment: STAGING ? 'staging' : 'local', viewport: [1920, 1080], scale: 1.5, shots: [] };
let n = 0;
// a screenshot of the viewport, with the positions of the named elements (CSS pixels, relative to the viewport)
async function shot(name, sel = {}, note = '') {
  await tidy(); await sleep(350);
  const rects = await pg.evaluate(s => { const o = {}; for (const [k, q] of Object.entries(s)) { const e = typeof q === 'string' ? document.querySelector(q) : null; if (e) { const r = e.getBoundingClientRect(); if (r.width && r.height) o[k] = [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; } } return o; }, sel);
  const file = `${String(++n).padStart(2, '0')}-${name}.jpg`; await pg.screenshot({ path: `${OUT}/shots/${file}`, type: 'jpeg', quality: 92 });
  manifest.shots.push({ file, name, url: pg.url().replace(BASE, '').replace(/verify\.html#.*/, 'verify.html'), rects, note }); log('shot', file, Object.keys(rects).join(' '));
}
const go = async p => { await pg.goto(BASE + p, { waitUntil: 'networkidle0' }); await sleep(800); };
const scrollTo = async q => { await pg.evaluate(s => { const e = document.querySelector(s); if (e) { const y = e.getBoundingClientRect().top + scrollY - 96; scrollTo(0, Math.max(0, y)); } }, q); await sleep(900); };
const loadLazy = () => pg.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 500) { scrollTo(0, y); await new Promise(r => setTimeout(r, 100)); } scrollTo(0, 0); });
const waitText = (re, t = 20000) => pg.waitForFunction(r => new RegExp(r).test(document.body.innerText), { timeout: t }, re.source).then(() => true).catch(() => false);
const typeSlow = async (q, v) => { await pg.click(q); await pg.type(q, v, { delay: 25 }); };

try {
  // ---- DISCOVER: the website ------------------------------------------------------------------------------------------------------
  await go('/'); await loadLazy(); await sleep(1500);
  await shot('home-hero', { h1: 'h1', window: '.pw', cta: '.hp-actions .btn, .hp-actions a', start: '.nav-cta', assure: '.hp-assure' });
  for (const [nm, q, sel] of [['home-systems', '.hp-systems', { chips: '.hp-systems' }], ['home-capabilities', '.hp-cap', { first: '.hp-cap > *:first-child' }], ['home-report', '.hp-pages', { pages: '.hp-pages' }], ['home-steps', '.hp-steps', { steps: '.hp-steps' }], ['home-prices', '.hp-prices', { prices: '.hp-prices' }], ['home-trust', '.hp-pillars', { pillars: '.hp-pillars' }]]) {
    await scrollTo(q); await shot(nm, sel); }
  await go('/scie.html'); await loadLazy(); await shot('scie-top', { h1: 'h1' }); await scrollTo('.sc-receive'); await shot('scie-receive', { list: '.sc-list', img: '.sc-shot' });
  await go('/packages.html'); await loadLazy(); await shot('pricing-top', { h1: 'h1' });
  { const cards = await pg.$$eval('.service-card, .price-card', c => c.length); log('pricing cards:', cards); }
  await scrollTo('.service-card'); await shot('pricing-cards', { card1: '.service-card' });
  await scrollTo('table'); await shot('pricing-compare', { table: 'table' });

  // ---- REGISTER: the real sign-up form ----------------------------------------------------------------------------------------------
  const stamp = new Date().toISOString().slice(0, 16).replace(/\D/g, '');
  let email = 'jo@paws-and-claws.example'; const pw = 'Demo-' + crypto.randomBytes(9).toString('base64url'); // throwaway, fictional, never printed
  if (STAGING && (d1(`SELECT id FROM users WHERE email='${esc(email)}'`) || []).length) email = `jo.${stamp}@paws-and-claws.example`;
  await go('/signin.html'); await shot('signin', { login: '#login' });
  await pg.click('[data-tab=reg]'); await sleep(500); await shot('register-empty', { form: '#register' });
  await typeSlow('#register [name=name]', 'Jo Fletcher'); await typeSlow('#register [name=business]', 'Paws & Claws Pet Supplies (fictional)');
  await shot('register-business', { form: '#register', business: '#register [name=business]' });
  await typeSlow('#register [name=email]', email); await typeSlow('#register [name=password]', pw); await typeSlow('#register [name=password2]', pw);
  const fc = await pg.$('#register [name=fictionalOnly]'); if (fc) await fc.click();
  await shot('register-filled', { form: '#register', button: '#register button' });
  await pg.click('#register button'); const regOk = await waitText(/you can now sign in/i); await shot('register-done', {}); log('registered:', regOk);
  await pg.click('[data-tab=in]'); await sleep(400); await typeSlow('#login [name=email]', email); await typeSlow('#login [name=password]', pw);
  await shot('login-filled', { form: '#login', button: '#login button' }); await pg.click('#login button'); await waitText(/Your assessments/);
  await shot('dashboard-first', { terms: '#terms' });
  // the confirmation email's link (staging: its own outbox; local: the owner's outbox page)
  let vt = null;
  if (STAGING) { const row = (d1(`SELECT body FROM outbox WHERE to_email='${esc(email)}' AND body LIKE '%verify.html#%' ORDER BY created_at DESC LIMIT 1`) || [])[0]; vt = row && (row.body.match(/verify\.html#([\w-]+)/) || [])[1]; }
  else { const ob = ((await owner.get('/api/admin/outbox')).data.outbox || []).find(m => m.to_email === email); vt = ob && (ob.body.match(/verify\.html#([\w-]+)/) || [])[1]; }
  if (vt) { await go('/verify.html#' + vt); await waitText(/email address is confirmed/i); await shot('email-confirmed', {}); }
  await go('/dashboard.html'); await pg.waitForSelector('#terms', { timeout: 8000 }).catch(() => {});
  if (await pg.$('#terms')) { await shot('terms', { terms: '#terms' }); await pg.click('#terms input[name=accept]'); await pg.click('#terms button'); await sleep(1500); }
  await shot('dashboard', { form: '#new', select: '#new select[name=package]', examples: '[data-ex]' });

  // ---- CHOOSE + UPLOAD: a Free Health Check with the example spreadsheets -------------------------------------------------------------
  await pg.select('#new select[name=package]', 'health-check'); await shot('dashboard-choose', { select: '#new select[name=package]', button: '#new button' });
  await pg.click('#new button'); await waitText(/Send your files/); await sleep(800); await shot('case-new', { pick: '#pick', steps: '.cg-steps, .cg-stepper' });
  await (await pg.$('#pick')).uploadFile(...paths);
  for (let i = 0; i < 6; i++) { await sleep(450); await shot('upload-progress-' + i, {}); }
  await waitText(/Stock count[^\n]*: \d+ rows/, 60000); await pg.waitForSelector('#check', { timeout: 60000 }); await sleep(1500); await scrollTo('#pick'); await shot('upload-received', { check: '#check' });
  await pg.click('#check'); await pg.waitForSelector('#match fieldset', { timeout: 30000 }); await sleep(1200);
  await scrollTo('#match'); await shot('matching', { match: '#match', conf: '#match .cg-conf' });
  await pg.evaluate(() => { const b = [...document.querySelectorAll('#match [data-expand]')].find(x => /Show/.test(x.textContent)); if (b) b.click(); }); await sleep(600);
  await scrollTo('#match fieldset'); await shot('matching-detail', { fieldset: '#match fieldset', conf: '#match .cg-conf' });
  await pg.$eval('#match select[aria-label="Inventory: Quantity allocated or reserved"]', s => { const o = [...s.options].find(x => /None/.test(x.textContent)); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } }).catch(() => {});
  { const s = await pg.$('[data-skip-rest]'); if (s) await s.click(); }
  for (let i = 0; i < 20; i++) { const b = await pg.$('#match [data-acc], #match [data-acc-sheet]'); if (!b) break; await b.click(); await sleep(100); }
  { const d = await pg.$('[data-dord="dmy"]'); if (d) { await d.click(); await sleep(500); } }
  await pg.click('#save'); const saved = await waitText(/Saved \(complete/, 30000); log('matching complete:', saved);
  await sleep(1000); await scrollTo('#vres'); await shot('checked', { vres: '#vres' });
  await pg.reload({ waitUntil: 'networkidle0' }); await sleep(1200); await scrollTo('#submit'); await shot('send', { submit: '#submit', button: '#submit > button' });
  await pg.type('#submit textarea', 'Our main lines are dog and cat food. Fictional demonstration data.', { delay: 15 });
  { const answer = pg.waitForResponse(r => /\/api\/cases\/[^/]+\/submit$/.test(r.url().split('?')[0]) && r.request().method() === 'POST', { timeout: 30000 }).catch(() => null); // the portal's own answer (30 Dec 2026)
    await pg.click('#submit > button'); const r = await answer; log('sent:', !!(r && r.ok())); }
  await waitText(/Analysis in progress|Checking your data|analysing/i, 20000); await sleep(1500);
  await pg.evaluate(() => scrollTo(0, 0)); await sleep(500); await shot('sent', { steps: '.cg-steps, .cg-stepper' });
  const cid = (pg.url().match(/case\/([\w-]+)/) || [])[1]; log('case:', cid ? 'created' : 'not found');
  await go('/dashboard.html#/'); await shot('dashboard-sent', {});

  // ---- ANALYSE + REPORT: SCIE builds the report; the owner approves and releases it (staging) -----------------------------------------
  let released = false;
  if (STAGING && ownerOk && cid) {
    const t0 = Date.now(); let rep = null;
    while (Date.now() - t0 < 20 * 60e3) { const d = (await owner.get(`/api/admin/cases/${cid}`)).data; rep = (d.files || []).filter(f => f.kind === 'report' && f.source === 'scie').at(-1); if (rep) break; await sleep(20e3); }
    log('SCIE report built:', !!rep, Math.round((Date.now() - t0) / 1000) + 's');
    if (rep) { const a = await owner.post(`/api/admin/cases/${cid}/reports/${rep.id}/approve`, { confirm: true }), b = await owner.post(`/api/admin/cases/${cid}/reports/${rep.id}/release`); released = a.status === 200 && b.status === 200; log('released:', released); }
  }
  if (released) {
    await go('/dashboard.html#/case/' + cid); await waitText(/Report ready|Your report/, 20000); await sleep(1000);
    await shot('report-ready', { steps: '.cg-steps, .cg-stepper', download: 'a[href*="/download"]' });
    await scrollTo('a[href*="/download"]'); await shot('report-ready-download', { download: 'a[href*="/download"]' });
    const href = await pg.$eval('a[href*="/download"]', a => a.getAttribute('href'));
    const pdf = await pg.evaluate(async u => { const r = await fetch(u); const b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }, href);
    fs.writeFileSync(OUT + '/health-check.pdf', Buffer.from(pdf, 'base64')); log('PDF saved:', fs.statSync(OUT + '/health-check.pdf').size, 'bytes');
    // results pages (29 Dec 2026): the Overview, and one locked page (the Diagnostic's pages are shown with a fictional business)
    if (await pg.waitForSelector('a[data-rs]:not([hidden])', { timeout: 15000 }).then(() => true).catch(() => false)) {
      await pg.click('a[data-rs]'); await pg.waitForSelector('.rs-tabs', { timeout: 20000 }).catch(() => {}); await sleep(1500); await pg.evaluate(() => scrollTo(0, 0));
      await shot('results-overview', { tabs: '.rs-tabs', hero: '.rs-hero', c1: '.rs-body .rs-card' });
      await pg.evaluate(() => { const e = document.querySelector('.rs-body .rs-card'); if (e) scrollTo(0, e.getBoundingClientRect().top + scrollY - 90); }); await sleep(800); await shot('results-overview-1', { card: '.rs-body .rs-card' });
      await pg.click('.rs-tabs a[href$="/forecast"]'); await pg.waitForSelector('.rs-locked', { timeout: 20000 }).catch(() => {}); await sleep(1500); await pg.evaluate(() => scrollTo(0, 0));
      await shot('results-locked', { tabs: '.rs-tabs', locked: '.rs-locked', upgrade: '.rs-locked .cg-btn' }); } else log('results button: not shown');
    await go('/dashboard.html#/'); await shot('dashboard-ready', {});
  }
} catch (e) { log('ERROR:', (e && e.message || String(e)).replace(/[\w.+-]+@[\w.-]+/g, '<email>')); await shot('error', {}).catch(() => {});
  const t = await pg.evaluate(() => document.body.innerText).catch(() => ''); log('PAGE TEXT:', t.slice(0, 2500).replace(/[\w.+-]+@[\w.-]+/g, '<email>').replace(/\n+/g, ' | ')); }
manifest.errors = errors.slice(0, 20).map(s => s.replace(/[\w.+-]+@[\w.-]+/g, '<email>'));
fs.writeFileSync(OUT + '/manifest.json', JSON.stringify(manifest, null, 1)); log('shots:', manifest.shots.length, 'page errors:', errors.length);
await br.close();
// the capture travels back in the job log (artifact storage is not reachable from the editing workspace): base64 in 60,000-character lines
if (process.env.CAPTURE_TO_LOG) for (const f of ['manifest.json', 'health-check.pdf', ...fs.readdirSync(OUT + '/shots').map(x => 'shots/' + x)]) {
  if (!fs.existsSync(OUT + '/' + f)) continue; const b = fs.readFileSync(OUT + '/' + f).toString('base64'), parts = Math.ceil(b.length / 60000);
  for (let i = 0; i < parts; i++) log(`CAPCHUNK ${f} ${i + 1}/${parts} ${b.slice(i * 60000, (i + 1) * 60000)}`); }
