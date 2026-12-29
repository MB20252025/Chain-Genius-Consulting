// Workers Free browser rendering: 10 browser-minutes a day per Cloudflare account, back at 00:00 UTC (29 Dec 2026).
// Cloudflare's answer when the day's time is used: "Unable to create new browser: code: 429: message: Browser time limit exceeded for today".
export const DAILY_LIMIT = /time limit exceeded|\b429\b/i;
// a build that met the limit is queued for five minutes past the next UTC midnight
export const nextUtcDay = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 5)).toISOString();
