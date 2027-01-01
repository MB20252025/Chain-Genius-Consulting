// Runs each test file against its own fresh portal: the real Workers runtime (wrangler dev) with a new local database and
// storage, so tests never depend on each other. Usage: node tests/run.mjs [test files...]
// WRANGLER=<path> if wrangler is not installed in platform/; NODE_PATH must reach puppeteer-core and @sparticuz/chromium
// for the browser test.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = join(dirname(fileURLToPath(import.meta.url)), '..'), W = process.env.WRANGLER || join(here, 'node_modules', '.bin', 'wrangler');
if (!existsSync(W)) { console.error('wrangler not found: npm install in platform/, or set WRANGLER'); process.exit(2); }
const env = { ...process.env, WRANGLER_SEND_METRICS: 'false' };
// a test file can ask for its own portal settings on a line "// portal-vars: NAME=value NAME=value"
async function withPortal(fn, extra = []) {
  const dir = mkdtempSync(join(tmpdir(), 'cg-portal-')), port = 8800 + Math.floor(Math.random() * 900);
  execFileSync(W, ['d1', 'migrations', 'apply', 'chain-genius', '--local', '--persist-to', dir], { cwd: here, env, stdio: 'ignore' });
  const srv = spawn(W, ['dev', '--port', String(port), '--ip', '127.0.0.1', '--persist-to', dir, '--var', 'COOKIE_SECURE:false', '--var', 'TEST_MODE:1',
    '--var', 'SETUP_TOKEN:test-setup-token-123456', '--var', 'ADMIN_EMAIL:consultant@example.test', '--var', `APP_URL:http://127.0.0.1:${port}`, ...extra.flatMap(v => ['--var', v.replace('=', ':')])], { cwd: here, env, stdio: 'ignore' });
  const url = `http://127.0.0.1:${port}`; let up = false;
  for (let i = 0; i < 60 && !up; i++) { await new Promise(r => setTimeout(r, 1000)); try { up = (await fetch(url + '/api/health')).ok; } catch { /* starting */ } }
  try { if (!up) throw new Error('portal did not start'); return await fn(url); } finally { srv.kill('SIGTERM'); await new Promise(r => setTimeout(r, 500)); rmSync(dir, { recursive: true, force: true }); }
}
const tests = process.argv.slice(2).length ? process.argv.slice(2) : ['tests/static.test.mjs', 'tests/links.test.mjs', 'tests/api.test.mjs', 'tests/browser.test.mjs', 'tests/report.test.mjs', 'tests/upgrade.test.mjs', 'tests/showcase.test.mjs', 'tests/services.test.mjs', 'tests/notifications.test.mjs', 'tests/supplier-performance.test.mjs', 'tests/demand-signals.test.mjs', 'tests/old-orders.test.mjs', 'tests/representative.test.mjs', 'tests/exposure.test.mjs', 'tests/alternative-suppliers.test.mjs', 'tests/owner-help.test.mjs', 'tests/dashboard-help.test.mjs', 'tests/alternatives-review.test.mjs', 'tests/journey.test.mjs', 'tests/po-receipts.test.mjs', 'tests/automation.test.mjs', 'tests/stripe-setup.test.mjs', 'tests/integrations.test.mjs', 'tests/staging.test.mjs', 'tests/setup-page.test.mjs', 'tests/retry.test.mjs', 'tests/intake-offers.test.mjs', 'tests/site.test.mjs', 'tests/smtp.test.mjs', 'tests/stripe-connect.test.mjs', 'tests/heading-recognition.test.mjs', 'tests/mapping-screen.test.mjs', 'tests/monitor-billing.test.mjs', 'tests/monitor-refunds.test.mjs', 'tests/test-centre.test.mjs', 'tests/capacity.test.mjs', 'tests/quotes.test.mjs', 'tests/demo.test.mjs', 'tests/results-access.test.mjs', 'tests/investigations.test.mjs'];
execFileSync(process.execPath, [join(here, 'tests', 'local-chrome.mjs')], { stdio: 'inherit' }); // Browser Rendering's local mode (report.test.mjs)
let code = 0; const results = {};
// RESULTS_OUT (20 Dec 2026): each suite's output is also captured, and its last "N passed, M failed" line recorded per file, for the
// platform test guard (tests/check-baseline.mjs). Without it, output goes straight to the terminal as before.
const runOne = (t, opts) => { if (!process.env.RESULTS_OUT) return execFileSync(process.execPath, [t], { ...opts, stdio: 'inherit' });
  let out = '', err = null; try { out = execFileSync(process.execPath, [t], { ...opts, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28 }); } catch (e) { out = String(e.stdout || ''); err = e; }
  process.stdout.write(out); const m = [...out.matchAll(/(\d+) passed, (\d+) failed/g)].pop();
  results[t] = { passed: m ? +m[1] : 0, failed: m ? +m[2] : null, exit: err ? (err.status ?? 1) : 0 }; if (err) throw err; };
for (const t of tests) {
  const vars = ((readFileSync(join(here, t), 'utf8').match(/^\/\/ portal-vars: (.*)$/m) || [])[1] || '').split(/\s+/).filter(Boolean);
  vars.push(...(process.env.EXTRA_PORTAL_VARS || '').split(/\s+/).filter(Boolean)); // e.g. the Workers Free settings: FILES_IN_D1=1 PBKDF2_ITERATIONS=20000
  const standalone = /^\/\/ portal: none$/m.test(readFileSync(join(here, t), 'utf8')); // a script test that needs no portal running
  try { if (standalone) runOne(t, { cwd: here, env }); else await withPortal(async url => { try { runOne(t, { cwd: here, env: { ...env, PORTAL_URL: url } }); }
    finally { if (process.env.QUERY_COUNTS_OUT) { const q = await fetch(url + '/api/test/query-counts').then(r => r.json()).catch(() => null); if (q) writeFileSync(process.env.QUERY_COUNTS_OUT + '-' + t.replace(/\W+/g, '_') + '.json', JSON.stringify(q, null, 1)); } } }, vars); }
  catch (e) { code = 1; if (!e.status) console.error(t + ': ' + e.message); }
}
if (process.env.RESULTS_OUT) writeFileSync(process.env.RESULTS_OUT, JSON.stringify(results, null, 1));
process.exit(code);
