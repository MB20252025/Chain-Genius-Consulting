# Cloudflare credentials: where they live and how they are checked (1 Jan 2027)

No token value is ever printed, committed or stored outside GitHub's encrypted environment secrets. Checks show only Cloudflare's
token ID, which identifies a token but cannot be used as one.

| GitHub environment | Secret | Used by | Cloudflare account | Permissions (least privilege) | Last verified |
|---|---|---|---|---|---|
| `production` (needs the owner's approval) | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | deploy, rollback, live check, account check, token check | live | Workers Scripts Edit · D1 Edit · Account Settings Read. No R2. | 1 Jan 2027: live check run 53164790107 read the live database |
| `backup` | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `BACKUP_KEY` | encrypted backup, restore test, verify | live | Needs D1 Edit: it exports the database, then creates and deletes the scratch restore database. No R2 needed. | 1 Jan 2027: runs 53122040848 (backup and restore test) and 53142095613 (verify) |
| `staging` | its own token and account ID, plus the Stripe TEST key | staging deploy, journey, demo seed, captures | separate staging account | Workers Scripts Edit · D1 Edit (staging account only) | 1 Jan 2027: staging deploys f9ecdf0 and caeb6a1 |

- **No repository-level token exists.** It was deleted on 26 Dec 2026, and the token check confirms "none". Every job that uses
  Cloudflare names its environment at job level, so a workflow cannot fall back to another environment's token.
- **Staging is separated from live:** every staging deploy checks whether its token can see the live database. The 1 Jan 2027 deploys reported
  "chain-genius is not visible to the staging token". A staging database that is the live one stops the deploy.
- **R2 is not used:** files are kept in D1. The "error 10000" that earlier deploy logs showed came from an informational R2 listing
  that the token is not allowed to make. That listing was removed on 1 Jan 2027. It was never a token failure.

## To check (read-only)

- **Production token:** add a line to `platform/TOKEN-CHECK.txt`, then approve the run. It shows the token ID, that the token is
  active, and that it can read Workers and D1.
- **Backup token:** any backup run. Its log shows the export, the encryption and the restore test.

## To rotate (the owner, in Cloudflare; same steps as 26 Dec 2026)

1. Create the replacement token with the permissions above.
2. Put it in the environment secret (GitHub › Settings › Environments › <environment> › Secrets).
3. Verify it: the token check for production, a backup run for backup, a staging deploy for staging.
4. Only then revoke the old token in Cloudflare.
