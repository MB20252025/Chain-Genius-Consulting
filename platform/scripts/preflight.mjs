// Before deploying (owner brief 13 Dec 2026, section 6): checks the configuration and the code are ready for a hosted test,
// without contacting Cloudflare and without deploying anything. Usage: node scripts/preflight.mjs [--env staging]
// Exit 0: ready apart from the owner's decisions listed; exit 1: something must be fixed first.
import { readFileSync, existsSync, readdirSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
const here = join(dirname(fileURLToPath(import.meta.url)), '..'), envName = (process.argv.indexOf('--env') > 0 ? process.argv[process.argv.indexOf('--env') + 1] : null);
const toml = readFileSync(join(here, 'wrangler.toml'), 'utf8'), lines = [], bad = [], owner = [];
const sect = envName ? (toml.split(new RegExp(`^\\[env\\.${envName}\\]`, 'm'))[1] || '') : toml.split(/^\[env\./m)[0];
const has = (re, s = sect) => re.test(s), check = (cond, ok, fix, who) => { (cond ? lines : (who === 'owner' ? owner : bad)).push(cond ? '✓ ' + ok : '✗ ' + fix); };
check(!has(/database_id\s*=\s*"0{8}-/), 'D1 database ID set', 'D1 database ID is still the placeholder: create the database (wrangler d1 create ... --location weur) and paste its ID', 'owner');
const live = sect.replace(/^\s*#.*$/gm, '');
if (/r2_buckets\]\]/.test(live)) check(/jurisdiction\s*=\s*"eu"/.test(live), 'R2 bucket in the EU jurisdiction', 'R2 bucket must have jurisdiction = "eu"');
else lines.push('· file storage: in the D1 database (no R2 bucket; Workers Free). Uploads limited to ' + ((live.match(/MAX_UPLOAD_MB\s*=\s*"(\d+)"/) || [])[1] || '50') + ' MB');
lines.push('· password rounds: ' + ((live.match(/PBKDF2_ITERATIONS\s*=\s*"(\d+)"/) || [])[1] || '100000') + ' (with the PASSWORD_PEPPER secret)');
lines.push('· address: ' + (has(/workers_dev\s*=\s*true/) ? 'the free workers.dev address (owner decision 13 Dec 2026: no domain until two paying customers)' : 'workers.dev off: a custom domain route is needed'));
check(has(/\[browser\][\s\S]*?binding\s*=\s*"BROWSER"/, toml), 'Browser Rendering binding (automatic PDF reports)', 'no [browser] binding: reports would be uploaded by hand');
check(/nodejs_compat/.test(toml), 'nodejs_compat flag (needed by @cloudflare/puppeteer)', 'add compatibility_flags = ["nodejs_compat"]');
check(/crons\s*=\s*\[[^\]]*"17 3 \* \* \*"[^\]]*"\*\/5 \* \* \* \*"/.test(toml), 'scheduled work: daily retention and reminders, report builds every 5 minutes', 'crons must include "17 3 * * *" and "*/5 * * * *"');
check(!/TEST_MODE\s*=/.test(toml), 'no test-only switches in the configuration', 'TEST_MODE must never be set in wrangler.toml');
if (!/^\s*APP_URL\s*=/m.test(sect)) lines.push('· APP_URL not set: the platform records its own workers.dev address from the first visit');
lines.push('· ADMIN_EMAIL: ' + (/^\s*ADMIN_EMAIL\s*=/m.test(sect) ? 'set in the file' : 'set by the deploy workflow from the OWNER_EMAIL secret'));
lines.push((/STRIPE_PRICE_/.test(sect.replace(/^#.*$/gm, '')) ? '✓ ' : '· ') + 'online payments: ' + (/STRIPE_PRICE_/.test(sect.replace(/^#.*$/gm, '')) ? 'prices configured (secrets STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET also needed)' : 'not configured: prices agreed in writing (owner decision)'));
lines.push('· email: sent automatically when the SMTP_USER and SMTP_PASS secrets are set (the owner\'s Gmail with an app password); otherwise emails wait in the admin outbox');
lines.push('· automatic release: ' + (/^\s*AUTO_RELEASE\s*=\s*"green"/m.test(sect) ? 'ON for GREEN reports' : 'off: every report waits for approval (owner decision)'));
const mig = readdirSync(join(here, 'schema')).filter(f => /^\d{4}_.*\.sql$/.test(f)).sort();
check(mig.every((f, i) => f.startsWith(String(i + 1).padStart(4, '0'))), `${mig.length} database migrations in sequence (${mig.join(', ')})`, 'database migrations are not numbered in sequence');
const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'));
check(pkg.dependencies && pkg.dependencies['@cloudflare/puppeteer'], '@cloudflare/puppeteer is a dependency', 'npm install @cloudflare/puppeteer');
check(existsSync(join(here, 'dist', 'scie', 'index.html')) && existsSync(join(here, 'dist', 'vendor', 'resale-ordering.js')) && existsSync(join(here, 'dist', 'resources', 'data-requirements-guide.html')), 'dist/ built (portal, SCIE copy, vendor files, data guide)', 'run node build.mjs');
const src = readFileSync(join(here, 'src', 'worker.js'), 'utf8');
check(/env\.TEST_MODE === '1'/.test(src), 'test routes only exist when TEST_MODE=1', 'test routes are not guarded');
console.log(lines.join('\n'));
if (owner.length) console.log('\nOwner decisions or set-up still needed:\n' + owner.join('\n'));
console.log('\nSecrets to set with `wrangler secret put`' + (envName ? ` --env ${envName}` : '') + ': SETUP_TOKEN (first admin only; delete after use). Optional, an owner decision: RESEND_API_KEY and MAIL_FROM (an email provider).');
if (bad.length) { console.log('\nMust be fixed:\n' + bad.join('\n')); process.exit(1); }
