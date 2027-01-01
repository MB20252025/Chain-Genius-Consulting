// portal: none
// Investigation capabilities (1 Jan 2027): runs the engine's own tests for the Root Cause & Consequence Investigator, the Monitor Change
// Explainer and the Decision-Sensitivity Checker, so they gate every push with the platform suites. Each check is counted once, here.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const APP = fileURLToPath(new URL('../../applications/inventory-intelligence-engine/', import.meta.url));
let pass = 0, fail = 0;
for (const t of ['test-investigate.js', 'test-change-explain.js', 'test-sensitivity.js']) {
  let out = ''; try { out = execFileSync('node', [APP + 'tests/' + t], { encoding: 'utf8', maxBuffer: 32 << 20, env: process.env }); } catch (e) { out = String(e.stdout || '') + '\nFAIL: ' + t + ' did not finish: ' + String(e.message).slice(0, 200); }
  for (const l of out.split('\n')) if (/^(PASS|FAIL): /.test(l)) { l.startsWith('PASS') ? pass++ : fail++; console.log(l.replace(/^(PASS|FAIL): /, `$1: [${t.replace(/^test-|\.js$/g, '')}] `)); }
}
console.log(`investigations: ${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
