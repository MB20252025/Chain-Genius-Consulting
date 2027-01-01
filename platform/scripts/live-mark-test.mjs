// LIVE, owner approval 1 Jan 2027 22:16: mark the two verification businesses as test businesses, and nothing else.
//   o_866b6e5b53055ff8e3fed807  the automated live journey check of 20 Dec 2026 (fictional .internal address)
//   o_71277e019fc3652e7855436d  the owner's controlled email test of 22-23 Dec 2026 (LIVE_TEST_EMAIL)
// One UPDATE of orgs.test (0 -> 1) for exactly these two ids, only while they are neither test nor showcase, plus one audit entry
// each recording the approval. Nothing is deleted; no case, file, report, order, entitlement, user or email is changed.
// Before and after, it reads (counts only, no names or addresses; the repository is public):
//   - each business: flags and its cases, files, reports, orders, entitlements and audit entries;
//   - the owner area's genuine customer count and revenue totals, computed with the owner area's own conditions;
//   - a fingerprint of every other business's flags, which must not change.
// It stops without writing if anything differs from what the read-only investigation (run 53204820278) found.
import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const IDS = ['o_866b6e5b53055ff8e3fed807', 'o_71277e019fc3652e7855436d'], LIST = IDS.map(i => `'${i}'`).join(',');
const step = (k, v) => console.log(`STEP ${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`);
const d1 = sql => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0].results;
const one = sql => (d1(sql)[0] || {});
let fail = 0; const ok = (c, name, info) => { console.log(`${c ? 'PASS' : 'FAIL'}: ${name}${c ? '' : '  >> ' + JSON.stringify(info)}`); if (!c) fail++; };

const read = () => ({
  businesses: Object.fromEntries(IDS.map(id => [id, {
    flags: one(`SELECT test, showcase, status FROM orgs WHERE id='${id}'`),
    cases: one(`SELECT count(*) n FROM cases WHERE org_id='${id}'`).n,
    caseStatuses: d1(`SELECT id, status FROM cases WHERE org_id='${id}' ORDER BY id`),
    files: one(`SELECT count(*) n, sum(CASE WHEN kind='report' AND released_at IS NOT NULL THEN 1 ELSE 0 END) released, sum(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) deleted FROM files WHERE org_id='${id}'`),
    orders: one(`SELECT count(*) n FROM orders WHERE org_id='${id}'`).n,
    entitlements: one(`SELECT count(*) n FROM entitlements WHERE org_id='${id}'`).n,
    members: one(`SELECT count(*) n FROM memberships WHERE org_id='${id}'`).n,
    audit: one(`SELECT count(*) n FROM audit WHERE org_id='${id}' AND action<>'org.marked_test'`).n }])),
  genuineCustomers: one("SELECT count(*) n FROM orgs WHERE showcase=0 AND test=0").n,
  realReportReadyCases: one("SELECT count(*) n FROM cases c JOIN orgs o ON o.id=c.org_id WHERE o.test=0 AND o.showcase=0 AND c.example IS NULL AND c.status='report-ready'").n,
  revenue: d1("SELECT o.status, o.currency, count(*) n, sum(o.amount_pence) pence, sum(COALESCE(o.refunded_pence,0)) refunded FROM orders o JOIN orgs g ON g.id=o.org_id WHERE g.showcase=0 AND g.test=0 AND o.test=0 GROUP BY o.status, o.currency"),
  testBusinesses: one("SELECT count(*) n FROM orgs WHERE test=1").n,
  otherFlags: crypto.createHash('sha256').update(JSON.stringify(d1(`SELECT id, test, showcase, status FROM orgs WHERE id NOT IN (${LIST}) ORDER BY id`))).digest('hex').slice(0, 16),
  allCases: one('SELECT count(*) n FROM cases').n, allFiles: one('SELECT count(*) n FROM files').n, allOrders: one('SELECT count(*) n FROM orders').n });

const before = read(); step('before', before);
const expected = IDS.every(id => before.businesses[id].flags.test === 0 && before.businesses[id].flags.showcase === 0 && before.businesses[id].orders === 0 && before.businesses[id].entitlements === 0 && before.businesses[id].members === 1);
ok(expected, 'before: both businesses are as the investigation found them (not test, not showcase, one member, no orders or entitlements)', before.businesses);
if (!expected) { console.log('Stopped: nothing was written.'); process.exit(1); }

// the approved change: one statement, guarded by the ids and the current flags
const t = new Date().toISOString();
const upd = JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius', '--remote', '--json', '--command',
  `UPDATE orgs SET test=1 WHERE id IN (${LIST}) AND test=0 AND showcase=0`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }))[0];
const changed = upd.meta && upd.meta.changes; step('rows changed', changed);
ok(changed === 2, 'exactly two businesses were marked as test', upd.meta);
for (const id of IDS) d1(`INSERT INTO audit (at, user_id, org_id, case_id, action, detail) VALUES ('${t}', NULL, '${id}', NULL, 'org.marked_test', 'Marked as a test business with the owner''s approval of 1 Jan 2027 22:16: a verification account with fictional data, not a customer')`);

const after = read(); step('after', after);
for (const id of IDS) { const b = before.businesses[id], a = after.businesses[id];
  ok(a.flags.test === 1 && a.flags.showcase === 0 && a.flags.status === b.flags.status, `${id}: now a test business, status unchanged`, a.flags);
  ok(JSON.stringify([a.cases, a.caseStatuses, a.files, a.orders, a.entitlements, a.members, a.audit]) === JSON.stringify([b.cases, b.caseStatuses, b.files, b.orders, b.entitlements, b.members, b.audit]),
    `${id}: cases, reports, files, orders, entitlements, members and earlier audit entries unchanged`, { before: b, after: a }); }
ok(after.genuineCustomers === before.genuineCustomers - 2, `genuine customers: ${before.genuineCustomers} -> ${after.genuineCustomers} (the two verification accounts left out)`);
ok(after.realReportReadyCases === before.realReportReadyCases - 2, `report-ready cases counted as real: ${before.realReportReadyCases} -> ${after.realReportReadyCases}`);
ok(JSON.stringify(after.revenue) === JSON.stringify(before.revenue), 'revenue totals unchanged (neither business had an order)', { before: before.revenue, after: after.revenue });
ok(after.otherFlags === before.otherFlags, 'every other business is exactly as before (flags fingerprint)');
ok(after.allCases === before.allCases && after.allFiles === before.allFiles && after.allOrders === before.allOrders, 'no case, file or order added or removed anywhere');
ok(after.testBusinesses === before.testBusinesses + 2, `test businesses: ${before.testBusinesses} -> ${after.testBusinesses}`);
console.log(`\nmark-test: ${fail ? 'FAILED checks: ' + fail : 'all checks passed'}`); process.exit(fail ? 1 : 0);
