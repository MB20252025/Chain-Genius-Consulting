// Static guards on the platform's own code and configuration (no server needed).
import fs from 'node:fs';
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? 'PASS: ' : 'FAIL: ') + m); };
const read = f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const toml = read('wrangler.toml');
ok(!/^\s*TEST_MODE\s*=/m.test(toml) && !/^\s*SETUP_TOKEN\s*=/m.test(toml) && !/RESEND_API_KEY\s*=/.test(toml), 'G1 wrangler.toml sets no test mode and holds no secrets');
{ const live = toml.replace(/^\s*#.*$/gm, ''), wf = fs.readFileSync(new URL('../../.github/workflows/deploy.yml', import.meta.url), 'utf8');
  ok(!/r2_buckets/.test(live) && /d1 create chain-genius --location weur/.test(wf) && /workers_dev\s*=\s*true/.test(live), 'G2 Workers Free design: files in the D1 database created in Western Europe, no R2 bucket; the free workers.dev address (no domain yet)'); }
const html = fs.readdirSync(new URL('../public/', import.meta.url)).filter(f => f.endsWith('.html'));
ok(html.every(f => { const s = read('public/' + f); return !/<script(?![^>]*\bsrc=)[^>]*>/.test(s) && !/\son[a-z]+=/i.test(s) && !/<script[^>]*src="https?:/.test(s); }), 'G3 portal pages: no inline scripts, no inline handlers, no outside scripts (strict CSP)');
const cust = read('src/routes/customer.js'), blocks = cust.split(/\n  r\.on\(/).slice(1);
ok(blocks.length >= 12 && blocks.every(b => /require(Customer|User)\(ctx\)/.test(b)), 'G4 every customer route checks the signed-in user');
ok(blocks.filter(b => /:id/.test(b.split('\n')[0])).every(b => /caseFor\(/.test(b)), 'G5 every customer route with an assessment number goes through caseFor (customer separation)');
ok(!/FROM notes/.test(cust), 'G6 customer routes never read consultant notes');
const adm = read('src/routes/admin.js'), ab = adm.split(/\n  r\.on\(/).slice(1);
ok(ab.length >= 20 && ab.every(b => /requireAdmin\(ctx\)/.test(b)), 'G7 every admin route requires the consultant with two-step sign-in');
ok(!/\.prepare\(`[^`]*\$\{(?!orgs\.map|ph|kinds)/.test(cust + adm + read('src/lib/retention.js')), 'G8 SQL built only with bound parameters (placeholders only in templates)');
ok(!/console\.log\(/.test(read('src/worker.js') + cust + adm), 'G9 no request data logged');
{ const { compareHtml, START, END } = await import('../scripts/site-compare.mjs'), pk = fs.readFileSync(new URL('../../packages.html', import.meta.url), 'utf8');
  ok(pk.includes(START + '\n' + compareHtml() + '\n' + END), 'W1 the website comparison matches what each service includes (run scripts/site-compare.mjs after changing it)');
  const site = fs.readdirSync(new URL('../../', import.meta.url)).filter(f => f.endsWith('.html')).map(f => fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8')).join('');
  ok(!/stored[^.<]{0,40}in the (EU|European Union)/i.test(site), 'W2 the website does not claim EU storage (the database has a Western Europe location hint, not an EU jurisdiction)'); }
console.log(`\nplatform-static: ${pass} passed, ${fail} failed`); if (fail) process.exit(1);
