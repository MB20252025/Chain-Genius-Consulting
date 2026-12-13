// The portal's own address: APP_URL when set (production: always set it), otherwise the address of the first request the
// platform received, recorded once. A staging deployment on *.workers.dev therefore works without knowing its address
// beforehand: scheduled report builds, reminder emails and report links use the recorded address.
import { now } from './util.js';
let learned = null;
export async function siteUrl(env) {
  if (env.APP_URL) return env.APP_URL.replace(/\/$/, '');
  if (learned) return learned;
  const r = await env.DB.prepare("SELECT value FROM settings WHERE name='origin'").first().catch(() => null);
  return (learned = r ? r.value : '');
}
export async function learnOrigin(env, req) {
  if (env.APP_URL || learned) return;
  const o = new URL(req.url).origin; if (!/^https:\/\//.test(o) && !/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(o)) return;
  await env.DB.prepare("INSERT OR IGNORE INTO settings (name,value,updated_at) VALUES ('origin',?,?)").bind(o, now()).run().catch(() => null);
  learned = (await env.DB.prepare("SELECT value FROM settings WHERE name='origin'").first().catch(() => null) || {}).value || null;
}
export const knownSite = env => (env.RENDER_BASE || env.APP_URL || learned || '').replace(/\/$/, '');
