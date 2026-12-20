// portal: none
// Platform test guard (20 Dec 2026), the same idea as SCIE's check-control: the platform tests' expected results are recorded in
// tests/accepted-results.json, and the version the owner APPROVED is the one at the Git tag named there (approvedTag).
//   - any suite that fails, or is missing from the run, fails the guard;
//   - once the tag exists: a suite below its approved count, or an approved suite removed, fails the guard;
//   - a new suite, or a count above the approved one, passes but is reported as PENDING (a passing guard is never approval);
//   - until the owner creates the tag, everything is PENDING: the guard reports, and fails only on failing suites.
// Usage: node tests/check-baseline.mjs <results.json from RESULTS_OUT> [--approved <approved accepted-results.json>]
// With no results file it checks only that accepted-results.json lists every suite the runner runs (used by the test runner).
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const here = new URL('.', import.meta.url).pathname, args = process.argv.slice(2), resFile = args.find(a => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--approved');
const cur = JSON.parse(fs.readFileSync(here + 'accepted-results.json', 'utf8')), TAG = cur.approvedTag;
let approved = null, how = '';
if (args.includes('--approved')) { approved = JSON.parse(fs.readFileSync(args[args.indexOf('--approved') + 1], 'utf8')); how = 'given file'; }
else { try { approved = JSON.parse(execFileSync('git', ['show', `${TAG}:platform/tests/accepted-results.json`], { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); how = 'tag ' + TAG; } catch { approved = null; } }
let fail = 0, pending = 0; const F = m => { fail++; console.log('FAIL: ' + m); }, P = m => { pending++; console.log('PENDING: ' + m); }, OK = m => console.log('PASS: ' + m);
const runList = (fs.readFileSync(here + 'run.mjs', 'utf8').match(/const tests = [^\[]*\[([^\]]*)\]/) || [])[1] || '', inRunner = [...runList.matchAll(/'(tests\/[\w.-]+)'/g)].map(m => m[1]);
const listed = Object.keys(cur.suites);
inRunner.filter(t => !listed.includes(t)).forEach(t => F(`${t} runs in CI but has no expected result in accepted-results.json`));
listed.filter(t => !inRunner.includes(t)).forEach(t => F(`${t} has an expected result but the runner no longer runs it`));
if (!resFile) { console.log(`check-baseline (lists only): ${inRunner.length} suites, ${fail} problems`); process.exit(fail ? 1 : 0); }
const res = JSON.parse(fs.readFileSync(resFile, 'utf8'));
console.log(approved ? `Approved baseline: ${how}` : `No approved baseline yet (tag ${TAG} does not exist): every suite is PENDING until the owner approves`);
for (const t of inRunner) {
  const r = res[t], want = cur.suites[t], appr = approved && approved.suites[t];
  if (!r) { F(`${t} did not run`); continue; }
  if (r.exit !== 0 || r.failed !== 0) { F(`${t}: ${r.passed} passed, ${r.failed} failed (exit ${r.exit})`); continue; }
  if (appr != null && r.passed < appr) { F(`${t}: ${r.passed} passed, below the approved ${appr}`); continue; }
  if (want != null && r.passed !== want) P(`${t}: ${r.passed} passed, accepted-results.json says ${want}`);
  if (appr == null) P(`${t}: ${r.passed} passed, not yet approved`); else if (r.passed > appr) P(`${t}: ${r.passed} passed, above the approved ${appr}`); else OK(`${t}: ${r.passed} passed (approved ${appr})`);
}
if (approved) Object.keys(approved.suites).filter(t => !inRunner.includes(t)).forEach(t => F(`${t} was approved but no longer runs`));
console.log(`check-baseline: ${fail} failed, ${pending} pending`);
process.exit(fail ? 1 : 0);
