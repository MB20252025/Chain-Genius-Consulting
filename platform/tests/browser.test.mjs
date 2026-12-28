// portal-vars: QC_TODAY=2026-12-13
// End-to-end in headless Chrome: registration, sign-in, upload, checking and matching, sending, the consultant's two-step
// set-up, opening the case in SCIE, report release, and the customer reading the report. Also checks for script errors
// (including Content-Security-Policy refusals) and for sideways scrolling on a phone-sized screen.
import { createRequire } from 'node:module'; import crypto from 'node:crypto'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL || 'http://127.0.0.1:8790', SHOTS = process.env.SHOTS || '/tmp/portal-shots';
const NS = new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine/tests/fixtures/northstar/Chain_Genius_Project_001_Northstar_Dataset_1.xlsx';
fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(secret, off = 0) { let bits = 0, val = 0; const out = []; for (const c of secret.replace(/\s/g, '')) { val = (val << 5) | B32.indexOf(c); bits += 5; if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; } }
  const st = Math.floor(Date.now() / 30000) + off, msg = Buffer.alloc(8); msg.writeUInt32BE(Math.floor(st / 2 ** 32), 0); msg.writeUInt32BE(st >>> 0, 4);
  const h = crypto.createHmac('sha1', Buffer.from(out)).update(msg).digest(), o = h[19] & 15; return String(((h[o] & 127) << 24 | h[o + 1] << 16 | h[o + 2] << 8 | h[o + 3]) % 1e6).padStart(6, '0'); }
const tmp = fs.mkdtempSync('/tmp/cgb-'), custXlsx = tmp + '/Our stock export.xlsx', custCsv = tmp + '/sales-2026.csv', pdf = tmp + '/Diagnostic.pdf';
{ const vm = await import('node:vm'); vm.runInThisContext(fs.readFileSync(new URL('../../', import.meta.url).pathname + 'applications/inventory-intelligence-engine/assets/xlsx.mini.min.js', 'utf8'));
  const X = globalThis.XLSX, wb = X.utils.book_new();
  X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet([['Item Ref', 'Description', 'Quantity In Stock', 'Unit Price', 'Snapshot date'], ['A1', 'Widget', 10, 2.5, new Date('2026-10-31')], ['A2', 'Bolt', 5, 0.2, new Date('2026-10-31')]]), 'Stock list');
  fs.writeFileSync(custXlsx, X.write(wb, { type: 'buffer', bookType: 'xlsx' })); fs.writeFileSync(custCsv, 'Item code,Month,Quantity sold\nA1,2026-09-01,4\nA2,2026-09-01,9\nA1,2026-10-01,6\n'); fs.writeFileSync(pdf, '%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF'); }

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
ok(await waitText(ad, /Needs you/), 'B2 two-step on; the Work page opens (with the work queue)');
await ad.screenshot({ path: SHOTS + '/admin-work.png' });

// customer registers and signs in on a phone
const cu = await newPage('customer', true, browser2); await cu.goto(BASE + '/signin.html', { waitUntil: 'networkidle0' });
ok(await noSideways(cu), 'B3 sign-in page fits a phone screen');
await cu.click('[data-tab=reg]'); await cu.type('#register [name=name]', 'Alice Smith'); await cu.type('#register [name=business]', 'Alpha Pet Supplies');
await cu.type('#register [name=email]', 'alice@alpha.test'); await cu.type('#register [name=password]', 'correct horse battery staple'); await cu.type('#register [name=password2]', 'correct horse battery staple');
await cu.click('#register button'); ok(await waitText(cu, /you can now sign in/), 'B4 registration confirmed');
await cu.click('[data-tab=in]'); await cu.type('#login [name=email]', 'alice@alpha.test'); await cu.type('#login [name=password]', 'correct horse battery staple'); await cu.click('#login button');
ok(await waitText(cu, /Your assessments/), 'B5 customer reaches the dashboard');
ok(/confirm your email/i.test(await text(cu)) && /accept the/i.test(await text(cu)), 'B6 email and terms reminders shown');
const ob = (await api(ad, 'GET', '/api/admin/outbox')).d.outbox.find(m => m.to_email === 'alice@alpha.test'); const vt = ob.body.match(/verify\.html#([\w-]+)/)[1];
await cu.goto(BASE + '/verify.html#' + vt, { waitUntil: 'networkidle0' }); ok(await waitText(cu, /email address is confirmed/), 'B7 email confirmed through the link page');
ok(!(await cu.url()).includes(vt), 'B8 the link token is removed from the address bar');
await cu.goto(BASE + '/dashboard.html', { waitUntil: 'networkidle0' }); await cu.waitForSelector('#terms');
await cu.click('#terms input[name=accept]'); await cu.click('#terms button'); ok(await cu.waitForFunction(() => !document.getElementById('terms'), { timeout: 10000 }).then(() => true).catch(() => false), 'B9 terms accepted; the reminder goes');
await cu.select('#new select[name=package]', 'diagnostic-stock'); await cu.click('#new button');
ok(await waitText(cu, /Send your files/), 'B10 assessment page opens with the upload step');
const inp = await cu.$('#pick'); await inp.uploadFile(custXlsx, custCsv);
ok(await waitText(cu, /Our stock export\.xlsx: received[\s\S]*sales-2026\.csv: received/, 30000), 'B11 two files checked in the browser and uploaded');
await sleep(1500); await cu.waitForSelector('#check');
ok(/Stock list: 2 rows/.test(await text(cu)), 'B12 file profile shown (rows and columns)');
await cu.click('#check'); await cu.waitForSelector('#match fieldset', { timeout: 20000 });
const fs1 = await cu.$$eval('#match fieldset legend', l => l.map(x => x.textContent)); ok(fs1.includes('Inventory') && fs1.includes('Demand History'), 'B13 matching screen lists SCIE\'s sheets');
const sheetSel = await cu.$$eval('#match select[data-s]:not([data-c])', s => s.map(x => [x.getAttribute('aria-label'), x.value]));
ok(sheetSel.some(([a, v]) => /Inventory/.test(a) && /Our stock export/.test(v)) && sheetSel.some(([a, v]) => /Demand History/.test(a) && /sales/.test(v)), 'B14 SCIE works out which file holds stock and which holds sales');
const conf = await cu.$$eval('#match .cg-conf', b => b.map(x => x.textContent)); ok(conf.includes('Certain') && (conf.includes('Likely') || conf.includes('Unsure')), 'B14b each match shows Certain, Likely or Unsure');
ok(/e\.g\./.test(await cu.$eval('#match', e => e.innerText)) && /common heading|SCIE's own name|shares the word/.test(await cu.$eval('#match', e => e.innerText)), 'B14c each match gives its reason and a preview of the data');
await cu.click('#save'); await cu.waitForSelector('#vres h3', { timeout: 20000 });
ok(/To confirm \(\d+\)/.test(await text(cu)), 'B15 unconfirmed matches are listed, not silently accepted');
ok(await waitText(cu, /Saved \(some matches still wait for confirmation\)/, 15000), 'B15b saved as waiting for confirmation');
const acc = await cu.$('[data-accept-likely]'); if (acc) await acc.click();
for (let i = 0; i < 30; i++) { const b = await cu.$('#match [data-acc], #match [data-acc-sheet]'); if (!b) break; await b.click(); }
await cu.click('[data-skip-rest]'); await cu.select('#match select[aria-label="Inventory: Quantity allocated or reserved"]', '__zero__').catch(() => {});
await cu.$eval('#match select[aria-label="Inventory: Quantity allocated or reserved"]', s => { const o = [...s.options].find(x => /None/.test(x.textContent)); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
await cu.click('#save');
ok(await waitText(cu, /Saved \(complete/, 15000), 'B15c with everything answered, the matching is complete');
ok(!/To confirm \(/.test(await cu.$eval('#vres', e => e.innerText)), 'B16 after accepting, nothing waits for confirmation');
ok(/What SCIE can do with this data/.test(await text(cu)) && /Demand forecasting/.test(await text(cu)) && /More information required|Ready with limitations|Ready/.test(await text(cu)), 'B16b readiness by analysis shown in plain language');
ok(await noSideways(cu), 'B17 assessment page and matching fit a phone screen');
await cu.screenshot({ path: SHOTS + '/customer-case-mobile.png', fullPage: true });
{ const cs = await api(cu, 'GET', '/api/cases'); const oc = (cs.d.cases || cs.d)[0].orgId; await api(ad, 'POST', `/api/admin/orgs/${oc}/entitlements`, { product: 'diagnostic-stock', uses: 1 }); } /* Stripe only (22 Dec 2026): the purchase in place, granted by the owner here; online purchase: automation.test.mjs */
await cu.type('#submit textarea', 'Our first export.'); await cu.click('#submit button'); ok(await waitText(cu, /Data sent/), 'B18 assessment sent');

// files: an unreadable file is received and explained; Replace swaps it
const broken = tmp + '/damaged.xlsx'; fs.writeFileSync(broken, Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), Buffer.alloc(300, 7)]));
const c3 = (await api(cu, 'POST', '/api/cases', { package: 'diagnostic-stock', title: 'Spring review' })).d.id;
await cu.goto(BASE + '/dashboard.html#/case/' + c3, { waitUntil: 'networkidle0' }); await (await cu.waitForSelector('#pick')).uploadFile(broken);
ok(await waitText(cu, /damaged\.xlsx: received, but it could not be read\..*Save As/, 20000), 'B18b a damaged file is received with plain instructions');
await sleep(1500); await cu.waitForSelector('[data-rep]'); ok(/Could not be read/.test(await text(cu)), 'B18c its status shows in the file list');
await cu.click('[data-rep]'); await (await cu.$('#rep-pick')).uploadFile(custXlsx);
ok(await waitText(cu, /It replaces damaged\.xlsx/, 20000), 'B18d Replace swaps in a corrected file');
await sleep(1500); ok(/Replaced by Our stock export\.xlsx/.test(await text(cu)), 'B18e the old file shows as replaced');
await (await cu.waitForSelector('#pick')).uploadFile(custCsv); await waitText(cu, /sales-2026\.csv: received/, 20000); await sleep(1500);
await cu.click('#check'); await cu.waitForSelector('#match fieldset', { timeout: 20000 });
ok(/Matching from your last assessment/.test(await text(cu)) || (await cu.$$('#match .cg-wait')).length === 0, 'B18f the next assessment starts from the remembered matching');

// an example business: chosen, checked, matched and analysed by SCIE in the customer's browser
await cu.goto(BASE + '/dashboard.html#/', { waitUntil: 'networkidle0' }); await cu.waitForSelector('[data-ex="pet-shop"]');
ok(/Explore an example business/.test(await text(cu)) && (await cu.$$('[data-ex]')).length === 6 && /fictional demonstrations/i.test(await text(cu)), 'B18g six example businesses offered (Green, Amber and Red; 13 Dec 2026), labelled as fictional');
await cu.click('[data-ex="pet-shop"]'); ok(await waitText(cu, /Fictional demonstration\./, 30000), 'B18h the example opens as its own assessment, labelled fictional');
await cu.waitForSelector('#check'); ok(/Sales by month: 600 rows \(probably demand history\)/.test(await text(cu)) && /Stock count Nov 2026: 25 rows \(probably inventory\)/.test(await text(cu)), 'B18i its five files are received and recognised', (await text(cu)).slice(0, 300));
await cu.click('#check'); await cu.waitForSelector('#match fieldset', { timeout: 30000 });
await cu.$eval('#match select[aria-label="Inventory: Quantity allocated or reserved"]', s => { const o = [...s.options].find(x => /None/.test(x.textContent)); s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); });
const skip = await cu.$('[data-skip-rest]'); if (skip) await skip.click();
for (let i = 0; i < 20; i++) { const b = await cu.$('#match [data-acc], #match [data-acc-sheet]'); if (!b) break; await b.click(); }
await cu.evaluate(() => { for (let k = 0; k < 10; k++) { const b = [...document.querySelectorAll('#match [data-expand]')].find(x => /Show/.test(x.textContent)); if (!b) break; b.click(); } }); // recognised matches are hidden by default (19 Dec 2026)
ok(await cu.$eval('#match select[aria-label="Purchase Orders: Purchase order number"]', s => s.value === 'PO number') && !/SCIE reads purchase orders for materials only/.test(await cu.$eval('#match', e => e.innerText)), 'B18j a reseller\'s purchase orders are matched for the reseller reordering analysis (13 Dec 2026; previously set aside)');
// stock-date correction (28 Dec 2026): the pet shop's count dates are text (30/11/2026); the customer accepts the day-first reading SCIE
// offers, as the stock date can no longer be left unread (it used to fall back to 1 Jan 1970 without a word)
{ const d = await cu.$('[data-dord="dmy"]'); if (d) { await d.click(); await sleep(500); } }
await cu.click('#save'); ok(await waitText(cu, /Saved \(complete/, 20000), 'B18k the example\'s matching completes');
await cu.reload({ waitUntil: 'networkidle0' }); await cu.waitForSelector('#exrep:not([disabled])');
await cu.click('#exrep'); ok(await waitText(cu, /Quality check: AMBER/, 120000), 'B18l the customer prepares the example report: SCIE analyses it automatically and shows the quality decision (AMBER, with why a real report would be held)');
ok(/stock count shows|on order|disagree/i.test(await text(cu)) && (await cu.$$('a[href*="/download"]')).length > 0, 'B18m the reason is explained in plain words and the example report can be downloaded');
await cu.screenshot({ path: SHOTS + '/example-pet-shop-report.png', fullPage: true });
{ const sc = await cu.goto(BASE + '/scie/', { waitUntil: 'networkidle0' }); ok(!/\/scie\//.test(cu.url()), 'B18o SCIE itself is not open to customers (consultant only)', cu.url()); await cu.goBack({ waitUntil: 'networkidle0' }); } // 20 Dec 2026: wait for the return to finish loading (it raced the next page opening: ERR_ABORTED about 1 run in 3, before and after the Monitor work)
ok(!/Send for assessment/.test(await text(cu)), 'B18n an example is never sent to the consultant');

// a second assessment with Northstar (SCIE layout), opened in SCIE by the consultant
const c2 = (await api(cu, 'POST', '/api/cases', { package: 'diagnostic-manufacturing', title: 'Northstar test' })).d.id;
await cu.goto(BASE + '/dashboard.html#/case/' + c2, { waitUntil: 'networkidle0' }); await (await cu.waitForSelector('#pick')).uploadFile(NS);
ok(await waitText(cu, /Chain_Genius_Project_001_Northstar_Dataset_1\.xlsx: received/, 40000), 'B19 Northstar workbook uploaded');
await sleep(1200); await api(cu, 'POST', `/api/cases/${c2}/submit`, {});
await ad.goto(BASE + '/admin.html#/case/' + c2, { waitUntil: 'networkidle0' }); await ad.waitForSelector('#scie');
const before = (await browser.pages()).length; await ad.click('#scie');
let sc = null; for (let i = 0; i < 40 && !sc; i++) { await sleep(500); const ps = await browser.pages(); if (ps.length > before) sc = ps[ps.length - 1]; }
ok(!!sc, 'B20 Analyse in SCIE opens SCIE in a new tab');
if (sc) { sc.on('pageerror', e => errors.push('scie: ' + e.message));
  const ran = await sc.waitForFunction(() => document.body.classList.contains('scie-on') && /What needs attention first/.test((document.getElementById('scie-view') || {}).innerText || ''), { timeout: 90000 }).then(() => true).catch(() => false);
  ok(ran, 'B21 SCIE analyses the case files straight from the portal (no download)');
  ok(/case=CG-/.test(sc.url()), 'B22 SCIE opens in the case\'s own settings scope'); await sc.screenshot({ path: SHOTS + '/scie-from-portal.png' }); await sc.close(); }

// consultant uploads and releases a report for the first assessment
const c1 = (await api(cu, 'GET', '/api/cases')).d.cases.find(c => c.title === 'SCIE Diagnostic: Stock').id;
await ad.goto(BASE + '/admin.html#/case/' + c1, { waitUntil: 'networkidle0' }); await ad.waitForSelector('#rep');
ok(/Matching: complete/.test(await text(ad)) && /analyses ready/.test(await text(ad)), 'B23 consultant sees the matching status and readiness');
await (await ad.$('#rep')).uploadFile(pdf); ok(await waitText(ad, /Version 1[\s\S]*Draft/), 'B24 report uploaded as a draft version');
await ad.type('[data-com] textarea', 'Act first on the products at risk. Fictional test commentary.'); await ad.click('[data-appr] input[name=confirm]'); await ad.click('[data-appr] button');
ok(await waitText(ad, /Approved \(frozen\)/), 'B24b consultant adds commentary, confirms the review and approves (frozen)');
ad.once('dialog', d => d.accept()); const relb = await ad.$('[data-rel]'); if (relb) await relb.click(); ok(await waitText(ad, /Released/), 'B25 report released');
await ad.screenshot({ path: SHOTS + '/admin-case.png', fullPage: true });
await cu.goto(BASE + '/dashboard.html#/case/' + c1, { waitUntil: 'networkidle0' }); ok(await waitText(cu, /Your report[\s\S]*Diagnostic\.pdf/) && /Consultant's commentary[\s\S]*Act first on the products at risk/.test(await text(cu)) && /will be deleted on/.test(await text(cu)), 'B26 customer sees the report, the consultant\'s commentary and the data-deletion date');
await cu.screenshot({ path: SHOTS + '/customer-report-mobile.png', fullPage: true });
ok(/What next[\s\S]*Findings Review[\s\S]*Quarterly Stock Review[\s\S]*A new assessment/.test(await text(cu)) && await noSideways(cu), 'B26b after the report: "What next" offers a Findings Review, the Quarterly Stock Review and a new assessment, and fits a phone screen');
await cu.click('[data-next="findings-review"]'); ok(await waitText(cu, /we have your request/i), 'B26c with online payment off, "Ask us" sends the request and says so');
await cu.goto(BASE + '/dashboard.html#/billing', { waitUntil: 'networkidle0' }); ok(await waitText(cu, /Payments[\s\S]*SCIE Diagnostic: Stock/) && /Standard: automated SCIE service/.test(await text(cu)) && await noSideways(cu), 'B26d Billing on a phone: packages, and the Diagnostic (granted free of charge by the consultant here)');

// account page and messages on a phone
await cu.goto(BASE + '/dashboard.html#/account', { waitUntil: 'networkidle0' }); await cu.click('#mfa-on'); await cu.waitForSelector('.cg-key');
ok(await noSideways(cu), 'B27 account and two-step set-up fit a phone screen');
await cu.goto(BASE + '/dashboard.html#/messages', { waitUntil: 'networkidle0' }); await cu.type('#req textarea', 'Can we book a Findings Review?'); await cu.click('#req button');
ok(await waitText(cu, /Awaiting reply/), 'B28 customer sends a message');
await ad.goto(BASE + '/admin.html#/requests', { waitUntil: 'networkidle0' }); ok(await waitText(ad, /Findings Review/), 'B29 consultant sees it');
const cspOrErr = errors.filter(e => !/net::ERR|Failed to fetch/.test(e)); ok(cspOrErr.length === 0, 'B30 no script errors or policy refusals' + (cspOrErr.length ? ': ' + cspOrErr.slice(0, 3).join(' | ') : ''));
await browser.close(); await browser2.close(); fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\nplatform-browser: ${pass} passed, ${fail} failed`); if (fail) process.exit(1);
