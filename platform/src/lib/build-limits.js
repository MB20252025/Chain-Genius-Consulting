// Workers Free browser rendering: 10 browser-minutes a day per Cloudflare account, back at 00:00 UTC (29 Dec 2026).
// Cloudflare's answer when the day's time is used: "Unable to create new browser: code: 429: message: Browser time limit exceeded for today".
export const DAILY_LIMIT = /time limit exceeded|\b429\b/i;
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
  const exhausted = !!(await env.DB.prepare("SELECT 1 FROM render_jobs WHERE status='queued' AND next_attempt_at > ? AND (error LIKE '%time limit exceeded%' OR error LIKE '%429%') LIMIT 1").bind(nowIso).first());
  const avgMs = done ? Math.round(doneMs / done) : 60e3;
  return { day, limitMs, usedMs, remainingMs: exhausted ? 0 : Math.max(0, limitMs - usedMs), builds, avgBuildMs: avgMs, exhausted, waitingForTomorrow: waiting, resetsAt: nextUtcDay(at).slice(0, 11) + '00:00:00.000Z' };
}
