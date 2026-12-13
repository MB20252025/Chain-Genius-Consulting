// portal-vars: ENVIRONMENT=staging
// The one-time consultant set-up page (setup.html) and the staging banner, in headless Chrome on a phone-sized screen.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 300))); };
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const p = await br.newPage(), errors = []; p.on('pageerror', e => errors.push(e.message)); await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const text = () => p.evaluate(() => document.body.innerText), wait = re => p.waitForFunction(r => new RegExp(r).test(document.body.innerText), { timeout: 15000 }, re.source).then(() => true).catch(() => false);
const fill = async v => { for (const [k, x] of Object.entries(v)) { await p.$eval(`#setup [name=${k}]`, e => { e.value = ''; }); await p.type(`#setup [name=${k}]`, x); } };
await p.goto(BASE + '/setup.html', { waitUntil: 'networkidle0' });
ok(await wait(/TEST ENVIRONMENT: use fictional data only/), 'SP1 the staging banner shows on the set-up page');
await fill({ token: 'wrong-code-wrong-code', name: 'Benn', email: 'benn@chain.test', password: 'river lantern orchard 2026', password2: 'river lantern orchard 2026' }); await p.click('#setup button');
ok(await wait(/Setup is not available/), 'SP2 a wrong set-up code is refused');
await fill({ token: 'test-setup-token-123456' }); await p.click('#setup button');
ok(await wait(/Done\. Sign in now/), 'SP3 the right code creates the consultant account and says what to do next');
ok(await p.waitForFunction(() => /\/signin(\.html)?$/.test(location.pathname), { timeout: 8000 }).then(() => true).catch(() => false), 'SP4 then it goes to the sign-in page');
await p.goto(BASE + '/setup.html', { waitUntil: 'networkidle0' }); await fill({ token: 'test-setup-token-123456', name: 'X', email: 'x@chain.test', password: 'another long password 99', password2: 'another long password 99' }); await p.click('#setup button');
ok(await wait(/already been completed/), 'SP5 once a consultant exists, the page refuses to create another');
ok(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1) && !errors.length, 'SP6 fits a phone screen, no script errors', errors);
await p.goto(BASE + '/signin.html', { waitUntil: 'networkidle0' }); await p.evaluate(() => { const t = [...document.querySelectorAll('[data-tab]')].find(x => /reg/.test(x.dataset.tab)); if (t) t.click(); });
ok(await p.waitForSelector('#register [name=fictionalOnly]', { timeout: 8000 }).then(() => true).catch(() => false), 'SP7 the registration form shows the "fictional test data only" box on staging');
await br.close(); console.log(`setup-page: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
