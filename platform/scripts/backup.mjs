// Encrypted database backups (owner approval 21 Dec 2026). Runs in GitHub Actions (.github/workflows/backup.yml); free.
//   backup <db> <config> <out>      export the whole database (read-only), encrypt it, write <out>.cgbk and <out>.manifest.json
//   restore-test <file.cgbk> <manifest.json> <config-of-scratch>
//                                    decrypt, load into the SEPARATE scratch database "chain-genius-restore-test", compare every
//                                    table's row count and key totals with the manifest, then the workflow deletes the scratch
//   decrypt <file.cgbk> <out.sql>   decrypt and prepare for a restore by hand (BACKUP_KEY in the environment)
// Encryption: AES-256-GCM (authenticated: a changed or truncated file is refused), key from BACKUP_KEY by scrypt with a random
// salt per backup. File: "CGBK1\n" + salt(16) + iv(12) + ciphertext + tag(16). The key is read from the environment only and is
// never printed. The manifest holds only table names, row counts and totals: no customer data.
// The live database is only ever READ (export). Nothing here writes to it.
import crypto from 'node:crypto'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [mode, a1, a2, a3] = process.argv.slice(2), KEY = process.env.BACKUP_KEY || '', die = m => { console.log('STOP: ' + m); process.exit(1); };
if (KEY.length < 32) die('BACKUP_KEY must be set and at least 32 characters.');
const MAGIC = Buffer.from('CGBK1\n');
const derive = salt => crypto.scryptSync(KEY, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
const encrypt = buf => { const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), c = crypto.createCipheriv('aes-256-gcm', derive(salt), iv); const ct = Buffer.concat([c.update(buf), c.final()]); return Buffer.concat([MAGIC, salt, iv, ct, c.getAuthTag()]); };
const decrypt = buf => { if (!buf.subarray(0, 6).equals(MAGIC)) die('not a Chain Genius backup file'); const salt = buf.subarray(6, 22), iv = buf.subarray(22, 34), tag = buf.subarray(buf.length - 16), d = crypto.createDecipheriv('aes-256-gcm', derive(salt), iv);
  d.setAuthTag(tag); try { return Buffer.concat([d.update(buf.subarray(34, buf.length - 16)), d.final()]); } catch (e) { die('decryption failed: wrong key, or the file was changed or is incomplete'); } };
const q = (db, cfg, sql) => JSON.parse(execFileSync('npx', ['wrangler', 'd1', 'execute', db, '--remote', '--json', '--config', cfg, '--command', sql], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 << 20 }))[0].results;
// what is compared after a restore: every table's row count, plus totals that would expose a partial or altered restore
function facts(db, cfg) {
  const tables = q(db, cfg, "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name").map(r => r.name);
  const counts = {}; for (let i = 0; i < tables.length; i += 20) Object.assign(counts, q(db, cfg, 'SELECT ' + tables.slice(i, i + 20).map(t => `(SELECT count(*) FROM "${t}") AS "${t}"`).join(', '))[0]); // D1 allows few compound terms
  const one = sql => { try { return q(db, cfg, sql)[0]; } catch (e) { return null; } };
  // record fingerprints: SHA-256 of every row of the business tables, and of each stored file part's key, size and its first and
  // last 32 bytes (the full contents are covered by the byte total and the export checksum)
  const fp = sql => { try { return crypto.createHash('sha256').update(JSON.stringify(q(db, cfg, sql))).digest('hex').slice(0, 16); } catch (e) { return null; } };
  const records = {}; for (const t of ['users', 'orgs', 'cases', 'orders', 'subscriptions', 'entitlements', 'reports', 'file_meta']) if (t in counts) records[t] = fp(`SELECT * FROM "${t}" ORDER BY rowid`);
  if ('file_blobs' in counts) records.file_blobs = fp('SELECT key, part, length(data) n, hex(substr(data,1,32)) a, hex(substr(data,-32)) z FROM file_blobs ORDER BY key, part');
  return { tables: counts, records, totals: { fileBytes: one('SELECT coalesce(sum(length(data)),0) v FROM file_blobs'), fileSizes: one('SELECT coalesce(sum(size),0) v FROM file_meta'),
    lastAudit: one('SELECT max(id) v FROM audit'), ordersPence: one("SELECT coalesce(sum(amount_pence),0) v FROM orders WHERE status='paid'"), users: one('SELECT count(*) v FROM users') } };
}
// D1 refuses any statement over 100 KB, and the export writes each stored file part (up to 1,000,000 bytes) as one INSERT. For a
// restore, each such INSERT is rewritten as an INSERT of the first 40 KB followed by UPDATEs that append the rest, so every
// statement fits. Any other over-size statement stops the restore rather than being changed.
function restorable(sql) {
  const out = [], CH = 80000, BIG = 90000; let split = 0;
  for (const line of sql.toString('utf8').split('\n')) {
    if (line.length <= BIG) { out.push(line); continue; }
    const m = /^INSERT INTO "?file_blobs"? (\("key", ?"part", ?"data"\) )?VALUES ?\(('(?:[^']|'')*'),(\d+),X'([0-9A-Fa-f]+)'\);$/.exec(line);
    if (!m) die('an over-size statement that is not a stored file part: ' + line.slice(0, 60));
    const [, , key, part, hex] = m; split++;
    out.push(`INSERT INTO "file_blobs" ("key","part","data") VALUES(${key},${part},X'${hex.slice(0, CH)}');`);
    for (let i = CH; i < hex.length; i += CH) out.push(`UPDATE "file_blobs" SET data = CAST(data || X'${hex.slice(i, i + CH)}' AS BLOB) WHERE key = ${key} AND part = ${part};`);
  }
  console.log(`STEP prepared for restore: ${split} stored file part(s) split into statements D1 accepts`);
  return out.join('\n');
}
if (mode === 'backup') { const [db, cfg, out] = [a1, a2, a3];
  execFileSync('npx', ['wrangler', 'd1', 'export', db, '--remote', '--output', out + '.sql', '--config', cfg], { stdio: ['ignore', 'ignore', 'inherit'] });
  const sql = fs.readFileSync(out + '.sql'), f = facts(db, cfg); fs.rmSync(out + '.sql');
  const enc = encrypt(sql); fs.writeFileSync(out + '.cgbk', enc);
  const man = { database: db, createdAt: new Date().toISOString(), sqlBytes: sql.length, sqlSha256: crypto.createHash('sha256').update(sql).digest('hex'), encryptedBytes: enc.length, ...f };
  fs.writeFileSync(out + '.manifest.json', JSON.stringify(man, null, 2));
  console.log(`BACKUP ${db}: ${Object.keys(f.tables).length} tables, ${Object.values(f.tables).reduce((s, n) => s + n, 0)} rows, ${(sql.length / 1e6).toFixed(2)} MB SQL -> ${(enc.length / 1e6).toFixed(2)} MB encrypted`);
} else if (mode === 'restore-test') { const [file, manifest, cfg] = [a1, a2, a3], man = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  const sql = decrypt(fs.readFileSync(file)); if (crypto.createHash('sha256').update(sql).digest('hex') !== man.sqlSha256) die('the decrypted export does not match the manifest');
  console.log('STEP decrypted and checked against the manifest (SHA-256 matches)'); fs.writeFileSync('restore.sql', restorable(sql));
  try { execFileSync('npx', ['wrangler', 'd1', 'execute', 'chain-genius-restore-test', '--remote', '--yes', '--file', 'restore.sql', '--config', cfg], { stdio: ['ignore', 'ignore', 'inherit'] }); } finally { fs.rmSync('restore.sql'); }
  const got = facts('chain-genius-restore-test', cfg); let bad = 0;
  for (const [t, n] of Object.entries(man.tables)) { const g = got.tables[t]; if (g !== n) { bad++; console.log(`MISMATCH table ${t}: backup ${n}, restored ${g}`); } }
  for (const [t, h] of Object.entries(man.records || {})) { if (h !== got.records[t]) { bad++; console.log(`MISMATCH records of ${t}`); } }
  console.log(`STEP record fingerprints compared: ${Object.keys(man.records || {}).join(', ')}`);
  for (const [k, v] of Object.entries(man.totals)) { if (JSON.stringify(v) !== JSON.stringify(got.totals[k])) { bad++; console.log(`MISMATCH ${k}: backup ${JSON.stringify(v)}, restored ${JSON.stringify(got.totals[k])}`); } }
  console.log(`RESTORE-TEST ${man.database} backup of ${man.createdAt}: ${Object.keys(man.tables).length} tables, ${Object.values(man.tables).reduce((s, n) => s + n, 0)} rows, file bytes ${JSON.stringify(man.totals.fileBytes)}: ${bad ? bad + ' MISMATCHES' : 'every table count and total matches'}`);
  process.exit(bad ? 1 : 0);
} else if (mode === 'decrypt') { fs.writeFileSync(a2, restorable(decrypt(fs.readFileSync(a1)))); console.log('decrypted to ' + a2 + ' (ready for wrangler d1 execute --file)');
} else die('mode: backup | restore-test | decrypt');
