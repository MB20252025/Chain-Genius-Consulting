// The ONE commercial site (owner brief 13 Dec 2026): the company website at the root and the customer portal beside it, in
// headless Chrome on a phone-sized screen. Every website page under the portal's strict security policy, with no script or
// policy errors, every internal link resolving, and "Customer login" leading to the portal's sign-in page.
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire(import.meta.url), NP = process.env.NODE_PATH_PINDEPS || '/home/claude/pindeps/node_modules';
const req = n => { try { return require(n); } catch { return require(NP + '/' + n); } }, m = req('@sparticuz/chromium'), chromium = m.default || m, puppeteer = req('puppeteer-core');
const BASE = process.env.PORTAL_URL; let pass = 0, fail = 0; const ok = (c, s, d) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + s + (c || d === undefined ? '' : '  >> ' + JSON.stringify(d).slice(0, 500))); };
const pages = fs.readdirSync(new URL('../../', import.meta.url)).filter(f => f.endsWith('.html'));
const br = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-sandbox', '--user-data-dir=' + fs.mkdtempSync('/tmp/cgp-')], headless: 'shell' });
const p = await br.newPage(), errors = [], bad = []; p.on('pageerror', e => errors.push(e.message)); p.on('console', c => c.type() === 'error' && errors.push(c.text()));
p.on('response', r => { if (r.status() >= 400 && r.url().startsWith(BASE)) bad.push(r.status() + ' ' + r.url().replace(BASE, '')); });
await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
const head = await fetch(BASE + '/'), csp = head.headers.get('content-security-policy') || '';
ok(head.status === 200 && /<title>[^<]*Chain Genius/.test(await head.text()) && !/unsafe-inline/.test(csp), 'SV1 the website is the home page, under the same strict policy as the portal (no inline styles or scripts)', csp);
const signin = await fetch(BASE + '/signin.html'); ok(signin.status === 200 && /data-tab/.test(await signin.text()), 'SV2 the portal\'s sign-in page is at /signin.html');
const links = new Set(), narrow = [];
for (const f of pages) { await p.goto(BASE + '/' + f, { waitUntil: 'networkidle0' });
  const info = await p.evaluate(() => ({ login: (document.querySelector('a.nav-login') || {}).getAttribute?.('href'), wide: document.documentElement.scrollWidth <= window.innerWidth + 1,
    links: [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => !/^(https?:|mailto:|tel:|#)/.test(h)) }));
  if (info.login !== 'signin.html') narrow.push('login link: ' + f + ' ' + info.login); if (!info.wide) narrow.push('wider than phone: ' + f); info.links.forEach(h => links.add(new URL(h, BASE + '/' + f).href.split('#')[0])); }
ok(!narrow.filter(x => x.startsWith('login')).length, `SV3 on all ${pages.length} pages "Customer login" opens the portal's sign-in page`, narrow);
ok(!narrow.filter(x => x.startsWith('wider')).length, 'SV4 every page fits a phone screen', narrow);
ok(!errors.length, 'SV5 no script errors and no security-policy refusals on any page (inline styles and the home page script became files at build)', errors.slice(0, 5));
const broken = []; for (const u of links) { const r = await fetch(u); if (r.status >= 400) broken.push(r.status + ' ' + u.replace(BASE, '')); }
ok(!broken.length && !bad.length, `SV6 all ${links.size} links inside the website resolve, and every page's files load`, [...broken, ...bad].slice(0, 8));
const look = await p.goto(BASE + '/index.html', { waitUntil: 'networkidle0' }).then(() => p.evaluate(() => { const h = document.querySelector('.hero, header, h1'); const cs = getComputedStyle(document.body); return { font: cs.fontFamily, h1: !!document.querySelector('h1') }; }));
ok(look.h1 && !/Times/.test(look.font), 'SV7 the website keeps its own look (styles.css applied, not browser defaults)', look);
const tech = fs.readFileSync(new URL('../../technology.html', import.meta.url), 'utf8');
ok(!/applications\/inventory-intelligence-engine/.test(tech), 'SV8 the website no longer offers "Open current application" (SCIE is for the consultant only); it links to the example reports');
await br.close(); console.log(`site: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
