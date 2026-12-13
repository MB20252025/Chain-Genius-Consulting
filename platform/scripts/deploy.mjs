// One command for the owner to deploy, after approving it (DEPLOY-RUNBOOK.md). Nothing is deployed by anyone else, and
// nothing by pushing to GitHub. It stops before changing anything if the configuration is not ready.
//   node scripts/deploy.mjs --env staging              checks, builds, applies database changes, deploys staging
//   node scripts/deploy.mjs --env staging --dry-run    the same checks and a full bundle, without contacting Cloudflare
//   node scripts/deploy.mjs --env production           also needs: a clean copy of the code, APP_URL and ADMIN_EMAIL set,
//                                                      and typing "production" to confirm
// Database changes are additive (new tables and columns only), applied before the new code, so the running version keeps
// working while they apply. To undo a deployment: npx wrangler rollback (the database changes stay; they are harmless).
import { spawnSync } from 'node:child_process'; import { readFileSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { fileURLToPath } from 'node:url';
import readline from 'node:readline/promises';
const here = join(dirname(fileURLToPath(import.meta.url)), '..'), arg = n => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : null; };
const envName = arg('env'), dry = process.argv.includes('--dry-run');
const die = m => { console.error('\nStopped, nothing deployed: ' + m); process.exit(1); };
const run = (cmd, args, opts = {}) => { console.log('\n> ' + [cmd, ...args].join(' ')); const r = spawnSync(cmd, args, { cwd: here, stdio: 'inherit', shell: process.platform === 'win32', ...opts }); if (r.status !== 0) die(`"${[cmd, ...args].join(' ')}" failed.`); };
if (!['staging', 'production'].includes(envName)) die('choose --env staging or --env production.');
const prod = envName === 'production', toml = readFileSync(join(here, 'wrangler.toml'), 'utf8');
const sect = prod ? toml.split(/^\[env\./m)[0] : (toml.split(/^\[env\.staging\]/m)[1] || '');
const dbName = (sect.match(/database_name\s*=\s*"([^"]+)"/) || [])[1];
if (!dbName) die('no database configured for ' + envName + ' in wrangler.toml.');
if (!dry && /database_id\s*=\s*"0{8}-/.test(sect)) die(`the ${envName} database ID is still the placeholder. Create it (DEPLOY-RUNBOOK.md step 2) and paste its ID into wrangler.toml.`);
if (prod) {
  if (!/^\s*APP_URL\s*=/m.test(sect) || !/^\s*ADMIN_EMAIL\s*=/m.test(sect)) die('production needs APP_URL and ADMIN_EMAIL set under [vars].');
  const git = spawnSync('git', ['status', '--porcelain'], { cwd: here, encoding: 'utf8' }); if (git.status === 0 && git.stdout.trim()) die('there are uncommitted changes: production is deployed only from committed code.');
  if (!dry) { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); const a = await rl.question('This deploys to REAL customers. Type "production" to continue: '); rl.close(); if (a.trim() !== 'production') die('not confirmed.'); }
}
const commit = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: here, encoding: 'utf8' }).stdout.trim() || 'unknown';
console.log(`Deploying ${envName}${dry ? ' (dry run: nothing leaves this computer)' : ''} from commit ${commit}.`);
run(process.execPath, ['scripts/preflight.mjs', ...(prod ? [] : ['--env', 'staging'])]);
run(process.execPath, ['build.mjs']);
const w = ['wrangler', ...(prod ? [] : ['--env', 'staging'])], npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
if (dry) { run(npx, ['wrangler', 'deploy', '--dry-run', '--outdir', join(here, '.wrangler', 'dry-run'), ...(prod ? [] : ['--env', 'staging'])]); console.log('\nDry run complete: the configuration is ready and the Worker bundles. Nothing was deployed.'); process.exit(0); }
run(npx, ['wrangler', 'd1', 'migrations', 'apply', dbName, '--remote', ...w.slice(1)]);
run(npx, ['wrangler', 'deploy', '--var', `DEPLOYED_COMMIT:${commit}`, ...w.slice(1)]);
console.log(`\nDeployed ${envName} (commit ${commit}). Next:
  1. First time only: create the consultant account (DEPLOY-RUNBOOK.md step 5).
  2. Open the portal once in your browser, sign in, open System and press "Check connections now".
  3. Run the hosted test: PORTAL_URL=https://<address> node tests/hosted-smoke.mjs
If anything is wrong: npx wrangler rollback ${prod ? '' : '--env staging'}`);
