// portal-vars: HELP_NOW=2027-01-20T12:00:00Z
// The consultant's work list and case page in headless Chrome with customers who may need help: what the consultant sees,
// on desktop and on a phone-sized screen (fictional data). Screenshots for a person to look at go to SHOTS.
import { createRequire } from 'node:module'; import crypto from 'node:crypto'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL || 'http://127.0.0.1:8790', SHOTS = process.env.SHOTS || '/tmp/portal-shots';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, off = 0) { let bits = 0, val = 0; const out = []; for (const c of secret.replace(/\s/g, '')) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000) + off, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(st / 2 ** 32), 0); msg.writeUInt32BE(st >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }

const launch = async () => puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const browser = await launch(), browser2 = await launch(); // separate cookie stores: consultant and customer
const errors = [];
async function newPage(ctxLabel, mobile, b = browser) {
  const p = await b.newPage(); p.on('pageerror', e => errors.push(ctxLabel + ': ' + e.message));
  p.on('console', c => { if (c.type() === 'error' && !/favicon|401|404|Failed to load resource/.test(c.text())) errors.push(ctxLabel + ': ' + c.text()); });
  await p.setViewport(mobile ? { width: 390, height: 844, isMobile: true, hasTouch: true } : { width: 1280, height: 900 }); return p;
}
const api = async (p, method, path, body) => p.evaluate(async (m, u, b) => { const r = await fetch(u, { method: m, headers: { 'X-CG-Request': '1', 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, d: await r.json().catch(() => null) }; }, method, path, body);
const noSideways = p => p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);
const text = p => p.evaluate(() => document.body.innerText);
const waitText = (p, re, t = 15000) => p.waitForFunction(r => new RegExp(r).test(document.body.innerText), { timeout: t }, re.source).then(() => true).catch(() => false);

// consultant account (setup token), then the consultant sets up two-step in the browser
const ad = await newPage('admin', false); await ad.goto(BASE + '/signin.html', { waitUntil: 'networkidle0' });
await api(ad, 'POST', '/api/setup', { token: 'test-setup-token-123456', email: 'benn@chain.test', password: 'river lantern orchard 2026', name: 'Benn' });
await ad.type('#login input[name=email]', 'benn@chain.test'); await ad.type('#login input[name=password]', 'river lantern orchard 2026'); await ad.click('#login button');
ok(await waitText(ad, /Required before you can use the admin area/), 'B1 consultant is sent to two-step set-up first');
await ad.waitForSelector('#mfa-secret'); const secret = await ad.$eval('#mfa-secret', e => e.textContent); await ad.type('#mfa-en input', totp(secret)); await ad.click('#mfa-en button');
ok(await waitText(ad, /Needs you/), 'D1 consultant signed in with two-step; the Work page opens');
// a customer, through the API from a second browser: three assessments needing help, one that does not
const cu = await newPage('customer', false, browser2); await cu.goto(BASE + '/signin.html', { waitUntil: 'networkidle0' });
await api(cu, 'POST', '/api/auth/register', { name: 'Robin', business: 'Fictional Hardware Ltd', email: 'robin@hardware.test', password: 'correct horse battery staple' });
const ob = (await api(ad, 'GET', '/api/admin/outbox')).d.outbox.find(m => m.to_email === 'robin@hardware.test' && m.body.includes('/verify.html#'));
await api(cu, 'POST', '/api/auth/verify', { token: ob.body.match(/verify\.html#([\w-]+)/)[1] }); await api(cu, 'POST', '/api/auth/login', { email: 'robin@hardware.test', password: 'correct horse battery staple' });
const me = (await api(cu, 'GET', '/api/auth/me')).d; await api(cu, 'POST', '/api/auth/terms', { accept: true, version: me.user.termsVersion });
const mk = async t => { const r = await api(cu, 'POST', '/api/cases', { package: 'diagnostic-stock', title: t }); await cu.evaluate(async id => fetch(`/api/cases/${id}/files?name=stock.csv`, { method: 'POST', headers: { 'X-CG-Request': '1' }, body: 'SKU,Units\nA,1\n' }), r.d.id); return r.d.id; };
const A = await mk('Spring stock review'), B = await mk('Old orders check'), C = await mk('Purchase order export');
await api(cu, 'PUT', `/api/cases/${B}/mapping`, { plan: [], result: { ok: false, toConfirm: 1, waiting: ['Purchase Orders: 4 old open order lines (over 60 days past due) need your answer: still coming, not coming or unsure.'], errors: [], opts: { oldLines: { unsure: ['k1', 'k2', 'k3'], coming: ['k4'], notComing: [], total: 8 } } } });
await api(cu, 'POST', '/api/requests', { caseId: C, type: 'question', message: 'Our system exports purchase orders in two files: which one do you need?' });
await api(cu, 'POST', '/api/cases', { package: 'diagnostic-stock', title: 'Not started' });
// the consultant's view
await ad.goto(BASE + '/admin.html#/', { waitUntil: 'networkidle0' }); await waitText(ad, /Customer needs help/);
const t = await text(ad);
ok(/3\s*Customers who may need help/.test(t), 'D2 the overview shows 3 customers who may need help');
ok((t.match(/Customer needs help/g) || []).length === 3 && (await ad.$$eval('.cg-queue > li', ls => ls[0].className)) === 'cg-q-help', 'D3 one help row for each of the 3 assessments, at the top of the work list (points listed inside)');
const u0 = ad.url(); await ad.click('[data-jump="needs"]'); await sleep(600); ok(ad.url() === u0 && !ad.url().includes('#needs') && /Needs you/.test(await text(ad)), 'D3b tapping the count jumps to the list without leaving the page');
ok(/unsure whether 3 old open order lines/.test(t) && /4 old open order lines/.test(t) && /not been sent/.test(t) && /two files/.test(t), 'D4 each says what was seen');
await ad.screenshot({ path: SHOTS + '/dashboard-help-desktop.png', fullPage: true });
const caseLink = await ad.$$eval('a[href^="#/case/"]', (as, id) => (as.find(a => a.getAttribute('href').includes(id)) || {}).href, B);
await ad.goto(caseLink || BASE + '/admin.html#/case/' + B, { waitUntil: 'networkidle0' }); await waitText(ad, /The customer may need help/);
const tc = await text(ad);
ok(/The customer may need help/.test(tc) && /Offer to go through them with the customer/.test(tc) && /Old open orders/.test(tc), 'D5 the case page shows the help box and the customer\'s old-order answers');
await ad.screenshot({ path: SHOTS + '/case-help-desktop.png', fullPage: true });
const ph = await newPage('admin-phone', true); await ph.goto(BASE + '/admin.html#/', { waitUntil: 'networkidle0' }); await waitText(ph, /Customer needs help/);
ok(await noSideways(ph), 'D6 the work list fits a phone-sized screen (no sideways scrolling)'); await ph.screenshot({ path: SHOTS + '/dashboard-help-phone.png', fullPage: true });
await ph.goto(caseLink || BASE + '/admin.html#/case/' + B, { waitUntil: 'networkidle0' }); await waitText(ph, /The customer may need help/);
ok(await noSideways(ph), 'D7 the case page fits a phone-sized screen'); await ph.screenshot({ path: SHOTS + '/case-help-phone.png', fullPage: true });
await cu.goto(BASE + '/dashboard.html', { waitUntil: 'networkidle0' }); const own = await text(cu);
ok(!/may need help|Customer needs help/.test(own), 'D8 the customer\'s own dashboard shows none of this');
ok(!errors.length, 'D9 no script errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
await browser.close(); await browser2.close();
console.log(`dashboard-help: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
