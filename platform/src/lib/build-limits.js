// Workers Free browser rendering: 10 browser-minutes a day per Cloudflare account, back at 00:00 UTC (29 Dec 2026).
// Cloudflare's answer when the day's time is used: "Unable to create new browser: code: 429: message: Browser time limit exceeded for today".
export const DAILY_LIMIT = /time limit exceeded/i;
// Workers Free also allows one new browser every 20 seconds; past that Cloudflare answers "code: 429: message: Rate limit exceeded".
// That is not the daily allowance (1 Jan 2027: treating it as one queued two staging builds until the next day): wait and try again.
export const RATE_LIMIT = /rate limit exceeded|\b429\b/i;
// a build that met the limit is queued for five minutes past the next UTC midnight
export const nextUtcDay = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 5)).toISOString();

// Browser budget (1 Jan 2027): how much of today's browser time report builds have used, from the builds' own start and finish times
// (each build opens one browser and closes it when it ends, so a build's length is close to its browser time). Owner-only, read by the
// staging checks before they start so they build what matters most first and defer the rest instead of waiting for tomorrow.
export const DAILY_BROWSER_MS = 10 * 60e3;
export async function browserUsage(env, at = new Date()) {
  const day = at.toISOString().slice(0, 10), start = day + 'T00:00:00.000Z', nowIso = at.toISOString(), limitMs = Math.max(60e3, +env.BROWSER_DAILY_MS || DAILY_BROWSER_MS);
  const rows = (await env.DB.prepare("SELECT status, started_at, finished_at, error, next_attempt_at FROM render_jobs WHERE started_at >= ?").bind(start).all()).results || [];
  let usedMs = 0, builds = 0, done = 0, doneMs = 0;
  for (const r of rows) { const a = Date.parse(r.started_at), b = r.status === 'running' ? at.getTime() : Date.parse(r.finished_at || r.started_at);
    if (!(a > 0 && b >= a)) continue; const ms = Math.min(b - a, 15 * 60e3); usedMs += ms; builds++; if (r.status === 'done') { done++; doneMs += ms; } }
  const waiting = ((await env.DB.prepare("SELECT count(*) n FROM render_jobs WHERE status='queued' AND next_attempt_at > ? AND error IS NOT NULL").bind(nowIso).first()) || {}).n || 0;
  const exhausted = !!(await env.DB.prepare("SELECT 1 FROM render_jobs WHERE status='queued' AND next_attempt_at > ? AND error LIKE '%time limit exceeded%' LIMIT 1").bind(nowIso).first());
  const avgMs = done ? Math.round(doneMs / done) : 60e3;
  // a build still open long after builds normally finish is treated as blocked (1 Jan 2027: when the allowance ran out, builds on staging
  // stalled without Cloudflare's daily-limit message, so waiting for that message alone held checks for up to two hours)
  // age = how long a build has been due and not finished: a running build from its start, a queued one from when it became due
  // (its retry time, else its creation). 2 Jan 2027: measuring from creation counted a build waiting for a planned retry as stuck.
  const open = ((await env.DB.prepare("SELECT case_id, status, created_at, started_at, next_attempt_at, error FROM render_jobs WHERE status IN ('queued','running')").all()).results || [])
    .map(j => { const since = j.status === 'running' ? (j.started_at || j.created_at) : (j.next_attempt_at || j.created_at), due = Date.parse(since) <= at.getTime();
      return { caseId: j.case_id, status: j.status, ageS: due ? Math.round((at.getTime() - Date.parse(since)) / 1000) : 0, waitingUntil: due ? null : since, error: j.error ? String(j.error).slice(0, 160) : null }; });
  // builds are picked up every 5 minutes and a running build is reclaimed after 15, (staging every 15), so only a build open longer than 20 minutes counts
  const stallS = Math.max(1200, Math.round(avgMs * 10 / 1000)), stalled = open.filter(j => j.status === 'running' && j.ageS > stallS).length; // a queued build left waiting means the scheduler is behind, not that browsers are refused; each check still watches its own build
  // 1 Jan 2027: from 14:32 UTC staging's account refused every new browser with "Rate limit exceeded", also 21 seconds after the last
  // attempt and with nothing else running, while builds had recorded 229 s; a build refused twice in the last 20 minutes counts as blocked
  const refused = !!(await env.DB.prepare("SELECT 1 FROM render_jobs WHERE status='queued' AND error LIKE '%refused twice%' AND finished_at > ? LIMIT 1").bind(new Date(at.getTime() - 20 * 60e3).toISOString()).first());
  const blocked = exhausted || stalled > 0 || refused;
  return { day, limitMs, usedMs, remainingMs: blocked ? 0 : Math.max(0, limitMs - usedMs), builds, avgBuildMs: avgMs, exhausted: blocked, limitMessage: exhausted || refused, refusedTwice: refused, stalled, stallAfterS: stallS, open, waitingForTomorrow: waiting, resetsAt: nextUtcDay(at).slice(0, 11) + '00:00:00.000Z' };
}
