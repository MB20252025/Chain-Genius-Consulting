// Entry point for the test runner (tests/run-all.sh; registry entry 'synthetic-gs2', gate GS2-7, owner approval 6 Dec 2026).
// The runner starts node tests with no arguments, so this file runs the GS2 suite exactly as `node synthetic/run.js --registered`:
// every GS2 test except the build-phase protection.test.js (the runner's control-file and checksum checks take over its job).
'use strict';
process.argv.push('--registered');
require('./run.js');
