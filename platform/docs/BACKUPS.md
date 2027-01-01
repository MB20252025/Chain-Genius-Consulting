# Encrypted backups and restoration

Approved by the owner on 21 December 2026. Monthly schedule, 90-day retention and failure notice approved on 22 December 2026. Uses only free services: GitHub Actions and Cloudflare Workers Free.

## What it does

`.github/workflows/backup.yml` runs when the last line of `platform/BACKUP-REQUEST.txt` on `development/v0.7` changes. It then:

1. **Exports** the database with `wrangler d1 export`. The live database is only read; nothing is written to it.
2. **Encrypts** the export with AES-256-GCM before anything is kept. The key comes from the `BACKUP_KEY` secret using scrypt, with a new random salt each time.
   - GCM is authenticated: a changed, truncated or wrong-key file is refused, not half-restored.
3. **Keeps** the encrypted file (`.cgbk`) and a manifest as a download on the run page.
   - Live backups are kept for **90 days** (3 months). Demonstrations are kept for 1 day.
   - The manifest holds only table names, row counts, totals and short fingerprints. It holds no customer data.
4. **Restore test**, run on every backup:
   - decrypts the file and checks its SHA-256 against the manifest;
   - creates a **new, separate** scratch database, `chain-genius-restore-test`, and loads the backup into it. The workflow first checks the scratch database is neither the live nor the staging database.
5. **Compares** the scratch database with the backup:
   - every table's row count;
   - fingerprints of every row of the users, orgs, cases, orders, subscriptions, entitlements and file_meta tables;
   - every stored file part (key, size, first and last 32 bytes);
   - total stored file bytes, paid order total, latest audit entry and user count.
6. **Deletes** the scratch database.

The workflow never restores into the live or staging database. **A live restoration needs the owner's separate explicit approval** and is done by hand, as described below.

## Monthly schedule and failure notice

- **Schedule:** `23 2 1 * *`, the 1st of every month at 02:23 UTC (next: 1 Jan, 1 Feb, 1 Mar, 1 Apr 2027). It backs up the **live** database with `BACKUP_KEY`, keeps the backup 90 days and restore-tests it in the scratch database.
- **Active since 23 Dec 2026:** `backup.yml` alone was copied to main with the owner's approval (commits 08adc93 and 868f65b), and GitHub lists the workflow as active. A scheduled run checks out `development/v0.7`, where the backup script lives. The first scheduled run is **1 Jan 2027, 02:23 UTC**. It runs in the `backup` GitHub environment, which is independent of the production deployment approval.
- **Failure notice:** if any backup run fails, a separate `notify` job opens a GitHub issue titled "Encrypted backup FAILED". It holds no secrets; its only permission is to write issues. GitHub emails the repository owner about new issues (subject to their notification settings) and shows them in the GitHub app.
  - The repository is public, so the issue is public. It contains only the time and a link to the run.
- **Not detected:** a run that never starts at all, for example if GitHub disables schedules after 60 days without repository activity. A month with no backup in the Actions list is the sign to look for.

## Requests

Put the request on the last line of `platform/BACKUP-REQUEST.txt`:

| Last line | What happens |
|---|---|
| `Request: demonstrate on staging` | The staging database is backed up with a throwaway key made inside the run and discarded at its end, then restore-tested. |
| `Request: rehearse scheduled backup on staging` | Exactly the scheduled path (BACKUP_KEY, 90 days, restore test), on the staging database. |
| `Request: test failure notice` | Fails on purpose before any export, to prove the failure notice arrives. |
| `Request: backup live` | The live database is backed up with `BACKUP_KEY`, kept for 90 days, then restore-tested in the scratch database. |

Cloudflare's own 7-day point-in-time recovery (Time Travel) continues alongside.

## Evidence (21 December 2026, staging, fictional data)

Run 50779552129 (`Encrypted backup`, development/v0.7) succeeded:

- `BACKUP chain-genius-staging: 28 tables, 1078 rows, 6.72 MB SQL -> 6.72 MB encrypted`
- `STEP decrypted and checked against the manifest (SHA-256 matches)`
- `STEP prepared for restore: 11 stored file part(s) split into statements D1 accepts`
- `STEP record fingerprints compared: users, orgs, cases, orders, subscriptions, entitlements, file_meta, file_blobs`
- `RESTORE-TEST ... 28 tables, 1078 rows, file bytes {"v":3092234}: every table count and total matches`
- `Scratch database deleted.`
- The key shows only as `***` in the log.

Problems found and fixed while building this:

- **A raw export cannot be loaded back into D1 as it stands.** Each stored file part, up to 1 MB, is exported as one statement, and D1 refuses statements over 100 KB (`SQLITE_TOOBIG`). The restore step now splits each file part into an insert plus appended updates under the limit, and keeps the data as a BLOB. Any other over-size statement stops the restore.
- Locally, a 1,000,000-byte part was restored byte-identical. A wrong key was refused, and a truncated file was refused.

## Evidence (22 December 2026)

- **Scheduled path rehearsed on staging**, run 51199466825 (success):
  - `BACKUP_KEY secret present.` The key shows only as `***` in the log.
  - `BACKUP chain-genius-staging: 28 tables, 1103 rows, 6.73 MB SQL -> 6.73 MB encrypted`
  - `RESTORE-TEST ...: 28 tables, 1103 rows, file bytes {"v":3092234}: every table count and total matches`
  - Record fingerprints compared: users, orgs, cases, orders, subscriptions, entitlements, file_meta, file_blobs. Scratch database deleted.
- **Retention:** the artifact `cg-backup-chain-genius-staging-2026-12-22-2337` was created on 2026-12-22T23:38Z and expires on **2027-03-22**, 90 days later. GitHub deletes it then.
- **Failure notice:** run with `Request: test failure notice`. The backup job failed on purpose, the notify job succeeded, and it opened issue #1, "Encrypted backup FAILED (push, 2026-12-22 23:40 UTC)".
- **Check your key:** download that staging backup on the laptop and decrypt it with your saved key (below). If it decrypts, the key in your password manager matches the GitHub secret. The data is fictional.

## Hardening (23 December 2026): backups run only reviewed code on main

**Risk found.** The scheduled backup checked out `development/v0.7` and ran its script and packages with the live backup credentials. Any change pushed to the development branch would have run with access to the live database at the next monthly backup.

**What is in place now (free):**

1. **Only main's code runs.** Every live backup run checks out only `.github/backup` from **main**: `backup.mjs`, plus Wrangler 4.173.1 with all 137 dependencies pinned by `package-lock.json` and installed with `npm ci`. No development-branch code is checked out.
2. **Changes to main are caught.** The SCIE protection check pins main's commit (`tests/checksums.txt`), so any change to the backup code on main fails CI until the owner approves a new baseline tag.
3. **Credentials limited to main.** The owner restricts the `backup` environment to main, and the live token and `BACKUP_KEY` exist only there (runbook, sections 2–3). A workflow on any other branch then cannot obtain them.
4. **Staging demonstration kept separate.** `backup-staging-demo.yml` runs in the `staging` environment with a throwaway key, and has no live credentials.
5. **Manual runs from main.** Use GitHub app → Actions → Encrypted backup → Run workflow (branch main): "backup live now", or "verify a kept backup" with a run id.

**Evidence (kit tested from development/v0.7 before promotion):**

- Run 51320904304 verified the original live backup from run 51220844507 with the new kit: decrypted, SHA-256 matched, restored, and every table, fingerprint and file byte matched.
- Run 51321337823 took a live backup through the kit: 28 tables, 269 rows, restore matched. Kept until 2027-03-23; the key shows only as `***`.
- Promoted to main as a682036. GitHub lists the workflow as active, and the schedule is unchanged.

**Residual risk, stated plainly:** someone in control of the GitHub account can still change main or the settings. This protects against unreviewed development changes, not against account compromise.

## First live backup (23 December 2026)

Run 51220844507 (success):
- `BACKUP chain-genius: 28 tables, 269 rows, 12.20 MB SQL -> 12.20 MB encrypted`
- `STEP decrypted and checked against the manifest (SHA-256 matches)`
- `STEP record fingerprints compared: users, orgs, cases, orders, subscriptions, entitlements, file_meta, file_blobs`
- `RESTORE-TEST chain-genius ...: 28 tables, 269 rows, file bytes {"v":5978674}: every table count and total matches`
- Scratch database deleted. The live database was only read.
- Artifact `cg-backup-chain-genius-2026-12-23-0142`, 12.2 MB, expires **2027-03-23** (90 days). The key shows only as `***`.

Independent check of the kept copy: in a separate later run, 51311120072 (`Request: verify stored backup 51220844507`), the stored file was downloaded, decrypted with BACKUP_KEY, matched its SHA-256 and was restored into a new scratch database. Every table count, record fingerprint and file byte matched. Nothing was exported and live was not touched. The same mode will verify the first scheduled backup (1 Jan 2027). (Terms Version B was approved by the owner on 24 Dec 2026 and no longer waits for this check.)

The first attempt, run 51220392547, stopped before any export: the live database id in the configuration was a placeholder. The failure notice worked in practice and opened issue #2, now closed with the fix recorded.

## Before the first live backup (owner, done 22 Dec 2026)

1. **Make a key** of at least 32 characters, for example a password manager's 40-character random password, and save it in your **password manager**.
   - GitHub never shows a secret again after it is saved. A key kept only in GitHub cannot decrypt a backup if you ever lose access to GitHub.
2. **Add the key to GitHub.** On Android Chrome, open github.com/MB20252025/Chain-Genius-Consulting, then Settings, then Secrets and variables, then Actions, then New repository secret.
   - Name: `BACKUP_KEY`. Value: the key.
   - Never paste it into a chat, an issue, a commit or a file.
3. **Ask for the first live backup.** The run will stop with "BACKUP_KEY secret is missing" if the secret is absent, and will export nothing.

## Retrieving and saving a backup on an Android phone

1. In **Chrome**, signed in to GitHub, open the repository's **Actions** tab and choose **Encrypted backup** in the list of workflows.
2. Open the run you want: a green tick, on `development/v0.7`.
3. Scroll to **Artifacts** at the bottom and tap the name `cg-backup-chain-genius-<date>`. Chrome downloads a `.zip` containing the `.cgbk` file and the manifest.
4. **Keep a copy beyond 90 days, if you want one.** Open the **Files** app, find the zip in Downloads, and share or move it to a place you control, for example Google Drive's free storage.
   - The file is encrypted, so it is unreadable without the key.

Decrypting needs Node.js, which means the Windows laptop, not the phone:

```
set BACKUP_KEY=<your key>
node platform\scripts\backup.mjs decrypt cg-backup-...cgbk restore.sql
```

This writes `restore.sql`, already prepared for D1's statement limit.

## Before every production release (required: the terms promise backups "before major updates")

1. On the day of the deploy, before approving it: Actions › Encrypted backup › Run workflow (branch main) › "backup live now".
2. Wait until the run is green. It restore-tests the backup itself; its log shows the table and row counts and "restore test matched".
3. Record the run id in that release's deploy plan (for example `docs/DEPLOY-PLAN-2.md`), then approve the deploy.

What has been done so far: releases #35 and #36 (26–27 Dec 2026) followed backups 51991566243 and 51993618312, both kept until 26 Mar 2027.
A backup taken this way also counts as that month's backup for the catch-up check (PR #4), so it never leads to a duplicate.

## Restoring (live: only with the owner's separate explicit approval)

1. Pick the backup, and record which data would be lost: anything changed after the backup time.
2. Prefer Cloudflare Time Travel if the incident is under 7 days old. It is exact to the minute.
3. Otherwise:
   - decrypt as above;
   - create a fresh database and load `restore.sql` into it;
   - compare it with the manifest using the restore-test step;
   - only then point the Worker at it, or load it into the live database, as the owner approves.
   - Never load it over the live database without a fresh export of the live database taken first.

## Limits, stated plainly

- **A compromised GitHub account is not covered.** Someone in control of the GitHub account (or of a workflow able to read secrets) could read `BACKUP_KEY` and the Cloudflare credential together, and so read backups and change or delete the live database. This scheme protects against loss of the database, mistakes and Cloudflare-side incidents. It does **not** protect against a GitHub account compromise. The mitigations are a strong password and two-factor authentication on GitHub, and keeping a copy of backups and the key outside GitHub.
- **The repository is public.** Anyone signed in to GitHub can download the encrypted backup file. Its contents are unreadable without the key. The manifest shows table names and row counts, for example how many users exist, but no names, emails or files.
- **Deleted data persists in backups.** A backup taken before a deletion keeps the deleted data, including uploaded file contents, until the backup expires at 90 days. The terms must say so.
- **The schedule needs main.** It runs only once the workflow file is on main, as described under Monthly schedule.
- The database is limited to 500 MB on the Free plan. The encrypted backup is about the same size as the export, well within GitHub's free artifact storage at present.

## Live backup ledger (from each run's own log; 24 Dec 2026)

| Run | Taken (UTC) | Tables | Rows | File bytes | Restore test |
| --- | --- | --- | --- | --- | --- |
| 51220844507 | first live backup | 28 | 269 | 5,978,674 | every count matches (verified again by 51320904304 with the main-branch kit) |
| 51321337823 | 23 Dec, through the main-branch kit | 28 | 269 | 5,978,674 | every count matches |
| 51355098859 | 23 Dec 14:23 | 28 | 269 | 5,978,674 | every count matches |
| 51442576401 | 23 Dec 21:30 (pre-deploy) | 28 | 349 | 6,623,482 | every count matches |

**269 and 349 are not a discrepancy.** Between 14:23 and 21:30, the controlled live email test added the fictional test account and its business, case CG-20261223-ADQK with five fictional files, emails and audit entries: +80 rows and +644,808 file bytes. Each figure is correct for its own moment. The latest is the one quoted as current.

## Status on 24 Dec 2026: taken, tested, and still to come

- **Backups taken:** 4 live encrypted backups, all on 23 Dec 2026 (ledger above).
- **Restore tests completed:** 4 of 4, each matching every table count, plus an independent re-check of the first backup's stored copy (51311120072).
- **Monthly schedule:** configured on main (`cron: '23 2 1 * *'`, the 1st of each month at 02:23 UTC); GitHub lists the workflow as **active**. **The first scheduled monthly backup ran, 7 h 31 min late, and passed; a separate restore of the kept copy also passed.**

| Run | What | Result |
| --- | --- | --- |
| 53122040848 (schedule, due 1 Jan 2027 02:23 UTC, started 09:53 UTC) | Live database exported read-only, encrypted with BACKUP_KEY, kept 90 days (expires 1 Apr 2027), restored into a scratch database | 29 tables, 371 rows, 18 stored file parts (6,623,482 bytes of uploaded files): every table count and total matches; scratch deleted; key shown only as ***; failure notice skipped |
| 53142095613 (owner-area "verify a kept backup", 1 Jan 2027 13:01 UTC) | The KEPT copy downloaded, decrypted, restored into a new scratch database | SHA-256 matches the manifest; record fingerprints match for users, orgs, cases, orders, subscriptions, entitlements, file_meta and file_blobs; every table count and total matches; scratch deleted |

Uploaded files are stored in the database itself (file_blobs), so the database backup and restore cover them.

**Why it was late:** GitHub starts scheduled workflows on a best-effort basis: at busy times, above all at the top of the hour and on the 1st of the month, a run can start hours late or be skipped. It was not a fault in the workflow. The live site's uptime check shows the same irregular scheduled starts.

**Catch-up (proposed, needs the owner's approval to merge into main):** pull request #4 adds a daily check from the 2nd to the 28th at 04:47 UTC that takes the month's backup only if none is kept yet, so a late or skipped schedule no longer means a missed month, and there is still one backup a month.** A check of it is booked for 05:00 UTC that day. A failure opens a GitHub issue, which emails the owner.
- **Retention:** 90 days per backup (`retention-days: 90`).

## Public repository: what anyone can see (recorded 24 Dec 2026; no change made)

The repository is public. GitHub lets anyone signed in to GitHub download a public repository's workflow artifacts, so the backup files can be downloaded.

- **`.cgbk` file:** the full database export, encrypted with AES-256-GCM. The key is derived with scrypt from `BACKUP_KEY`. It **cannot be read without the key**. The unencrypted SQL file is deleted before upload.
- **`BACKUP_KEY`:** held only as a GitHub secret in the `backup` environment. It is never in the repository; logs show it as `***`.
- **No unencrypted customer data** is in the artifact or the logs.
- **`.manifest.json`, not encrypted:** holds table names and row counts, one 16-character fingerprint per table (a hash of the whole table, which cannot be reversed), the SHA-256 of the export, the total file bytes, the number of users, the highest audit ID and **the total value of paid orders**. No customer data, but the user count and revenue total are business information visible to anyone who looks. The run logs show the same table and row counts.
- **Options for the owner (none taken):** make the repository private (free, but private repositories have a monthly Actions-minutes allowance on GitHub Free that the test runs may exceed), or move the revenue total and user count into the encrypted file (a change to the backup arrangement, needing approval).
