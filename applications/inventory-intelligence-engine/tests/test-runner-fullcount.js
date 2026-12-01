// Round 8 recovery (owner authorisation 30 Nov 2026, item 4): tests the runner's registered full-count validation.
// Runs the REAL run-all.sh (copied into a temporary folder) against a temporary registry of small dummy tests, one per case.
// The real registry is never touched. Checks: wrong registered counts are detected; missing and unexpectedly added checks are named;
// complete and incomplete runs are told apart; mismatches are reported clearly; accepted counts are never lowered (the runner never
// writes the registry); and NORMAL tests keep their existing exact-count rules.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
let pass = 0, fail = 0; const ok = (c, m) => { c ? (pass++, process.env.VERBOSE && console.log('PASS:', m)) : (fail++, console.log('FAIL:', m)) };
const REAL = JSON.parse(fs.readFileSync(path.join(__dirname, 'accepted-results.json'), 'utf8'));
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'fullcount-')), T = path.join(D, 'tests'); fs.mkdirSync(T);
fs.copyFileSync(path.join(__dirname, 'run-all.sh'), path.join(T, 'run-all.sh'));
fs.mkdirSync(path.join(D, 'present', 'js'), {recursive: true}); fs.writeFileSync(path.join(D, 'present', 'js', 'app.js'), '');
// dummy test: prints "<pass> passed, <fail> failed" (and optionally a skip marker); exits 1 when anything failed
const dummy = (name, p, f, marker) => fs.writeFileSync(path.join(T, name + '.js'), (marker ? 'console.log(' + JSON.stringify(marker) + ');' : '') + 'console.log("' + name + ': ' + p + ' passed, ' + f + ' failed");process.exit(' + (f ? 1 : 0) + ')');
const blk = d => ({kind: 'dir', env: 'FC_NOPE', default: path.join(D, d), needs: 'js/app.js'});
const tests = [
  ['normal-ok', 3, 0, null, {accepted: 3}],
  ['normal-drop', 2, 0, null, {accepted: 3}],
  ['normal-fail', 2, 1, null, {accepted: 3}],
  ['red-incomplete', 2, 0, '(FC_A not set', {accepted: 2, status: 'REDUCED', full: 4, reduced_condition: {env_unset: 'FC_A', marker: '(FC_A not set'}, reason: 'needs FC_A'}],
  ['red-complete', 4, 0, null, {accepted: 2, status: 'REDUCED', full: 4, reduced_condition: {env_unset: 'FC_B'}, reason: 'needs FC_B'}],
  ['red-added', 5, 0, null, {accepted: 2, status: 'REDUCED', full: 4, reduced_condition: {env_unset: 'FC_B'}, reason: 'needs FC_B'}],
  ['red-missing', 3, 0, null, {accepted: 2, status: 'REDUCED', full: 4, reduced_condition: {env_unset: 'FC_B'}, reason: 'needs FC_B'}],
  ['red-complete-fail', 3, 1, null, {accepted: 2, status: 'REDUCED', full: 4, reduced_condition: {env_unset: 'FC_B'}, reason: 'needs FC_B'}],
  ['red-short-fail', 2, 1, null, {accepted: 2, status: 'REDUCED', full: 4, reduced_condition: {env_unset: 'FC_B'}, reason: 'needs FC_B'}],
  ['blk-complete', 3, 0, null, {status: 'BLOCKED', full: 3, blocker: blk('present'), reason: 'needs tree'}],
  ['blk-missing', 2, 0, null, {status: 'BLOCKED', full: 3, blocker: blk('present'), reason: 'needs tree'}],
  ['blk-nofull', 3, 0, null, {status: 'BLOCKED', blocker: blk('present'), reason: 'needs tree'}],
  ['blk-blocked', 3, 0, null, {status: 'BLOCKED', full: 3, blocker: blk('absent'), reason: 'needs tree'}]];
for (const [n, p, f, m] of tests) dummy(n, p, f, m);
const reg = {zones_two: ['UTC'], zones_five: ['UTC'], timeout_seconds: 60, environment: REAL.environment,
  tests: tests.map(([n, , , , e]) => Object.assign({name: n, type: 'node', file: n + '.js', zones: 'one', tiers: ['fast']}, e))};
const regText = JSON.stringify(reg, null, 1); fs.writeFileSync(path.join(T, 'accepted-results.json'), regText);
const env = Object.assign({}, process.env, {FC_B: '1'}); delete env.FC_A;
const r = cp.spawnSync('bash', [path.join(T, 'run-all.sh'), '--fast'], {encoding: 'utf8', env, timeout: 300000});
const out = (r.stdout || '') + (r.stderr || ''), row = n => (out.split('\n').find(l => l.split(/\s+/)[1] === n) || ''), st = n => row(n).split(/\s+/)[0];
if (process.env.DBG) console.log(out);
ok(/PASS\s+pre-flight/.test(out), 'P0 runner pre-flight passes in the temporary folder (' + (out.match(/^\S+\s+pre-flight.*$/m) || ['missing'])[0].slice(0, 120) + ')');
ok(st('normal-ok') === 'PASS', 'N1 NORMAL test at its accepted count: PASS');
ok(st('normal-drop') === 'FAIL' && /COUNT DROPPED/.test(row('normal-drop')) && !/FULL COUNT/.test(row('normal-drop')), 'N2 NORMAL test below its accepted count: the existing COUNT DROPPED rule, unchanged');
ok(st('normal-fail') === 'FAIL' && !/FULL COUNT/.test(row('normal-fail')), 'N3 NORMAL test with a failed check: FAIL, message unchanged');
ok(st('red-incomplete') === 'REDUCED' && /runs 2 of 4 \(2 missing\)/.test(row('red-incomplete')), 'C1 incomplete run (documented reason applies): REDUCED, judged against the accepted count, "2 of 4"');
ok(st('red-complete') === 'PASS' && /complete run: 4 of 4/.test(row('red-complete')), 'C2 complete run of a REDUCED test at its full count: PASS, labelled "complete run"');
{const L=out.split('\n'),i=L.findIndex(l=>l.split(/\s+/)[1]==='red-complete');ok(i>=0&&/WARNING: registry status REDUCED/.test(L[i+1]||''), 'C3 ...with a warning that the registry status is unchanged and needs the owner');}
ok(st('red-added') === 'FAIL' && /REGISTERED FULL COUNT MISMATCH: complete run executed 5 checks .*registered full count 4 \(1 unexpectedly added\)/.test(row('red-added')), 'M1 complete run with one check more than registered: FAIL, "1 unexpectedly added"');
ok(st('red-missing') === 'FAIL' && /REGISTERED FULL COUNT MISMATCH: complete run executed 3 checks .*\(1 missing\)/.test(row('red-missing')), 'M2 complete run with one check fewer than registered: FAIL, "1 missing"');
ok(st('red-complete-fail') === 'FAIL' && !/MISMATCH/.test(row('red-complete-fail')) && /1 check\(s\) failed/.test(row('red-complete-fail')), 'M3 complete run with the right count but a failing check: FAIL for the check, no count mismatch');
ok(st('red-short-fail') === 'FAIL' && /MISMATCH.*\(1 missing\).*1 check\(s\) failed/.test(row('red-short-fail')), 'M4 failing checks AND a wrong count: both reported');
ok(st('blk-complete') === 'PASS' && /complete run: 3 of 3/.test(row('blk-complete')), 'B1 BLOCKED test whose prerequisite is present: complete run at its full count, PASS');
ok(st('blk-missing') === 'FAIL' && /\(1 missing\)/.test(row('blk-missing')), 'B2 BLOCKED test that ran short of its full count: FAIL, "1 missing"');
ok(st('blk-nofull') === 'FAIL' && /no full count/.test(row('blk-nofull')), 'B3 BLOCKED test that ran but has no registered full count: FAIL, asks for it to be recorded');
ok(st('blk-blocked') === 'BLOCKED', 'B4 BLOCKED test whose blocker is present: still BLOCKED, not run');
ok(/Registered counts: 5 MISMATCH\(ES\): red-added, red-missing, red-short-fail, blk-missing, blk-nofull;/.test(out), 'S1 the summary names every mismatch (' + ((out.match(/Registered counts:[^\n]*/) || [''])[0].slice(0, 160)) + ')');
ok(/2 BLOCKED\/REDUCED test\(s\) ran completely/.test(out) && /1 incomplete/.test(out), 'S2 the summary separates complete runs (2) from incomplete ones (1)');
ok(fs.readFileSync(path.join(T, 'accepted-results.json'), 'utf8') === regText, 'L1 the runner did not change the registry: accepted counts are never lowered automatically');
ok(r.status === 1, 'L2 the runner exits 1 when there is a count mismatch');
fs.rmSync(D, {recursive: true, force: true});
console.log(`test-runner-fullcount: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
