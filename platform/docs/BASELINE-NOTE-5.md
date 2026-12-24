# Platform baseline: changed check awaiting the next baseline approval (24 Dec 2026)

| Suite | Check | Before | After | Why |
| --- | --- | --- | --- | --- |
| api | T5 deletion record lists objects removed, downloaded copies and what may remain | the "what may remain" text mentions `30 days` | it mentions `7 days`, `90 days` and `contents` | Terms Version B (owner-approved 24 Dec 2026) corrects the deletion note. The old note said file records (names and sizes, not contents) stay recoverable for 30 days. In fact point-in-time recovery holds file contents for 7 days on the Workers Free plan (Cloudflare D1 limits), and encrypted backups hold them for up to 90 days. The check now asserts the corrected facts: stricter, not weaker. |

Counts are unchanged (api: 163). No other check changed. The platform guard compares counts, so CI passes; this note records the change for the next owner-approved platform baseline tag.
