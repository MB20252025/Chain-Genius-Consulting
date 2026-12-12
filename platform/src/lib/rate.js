// Fixed-window counters in D1. Enough for login and upload abuse limits at this scale.
export async function hit(env, key, limit, windowSec) {
  const t = Math.floor(Date.now() / 1000), w = t - (t % windowSec);
  const row = await env.DB.prepare('SELECT count, window_start FROM rate WHERE key=?').bind(key).first();
  if (!row || row.window_start !== w) { await env.DB.prepare('INSERT OR REPLACE INTO rate (key,count,window_start) VALUES (?,1,?)').bind(key, w).run(); return 1 <= limit; }
  await env.DB.prepare('UPDATE rate SET count=count+1 WHERE key=?').bind(key).run(); return row.count + 1 <= limit;
}
