// Sessions: a random token in an HttpOnly, SameSite=Strict cookie; only its SHA-256 is stored. Admin sessions are short
// and always need the second factor; customers may turn a second factor on.
import { now, randomToken, sha256Hex, denied, forbidden } from './util.js';
import { readCookie, cookieName, sessionCookie, testCookieName, testCookie } from './http.js';

const LIFE = { customer: 7 * 864e5, admin: 12 * 36e5 };
export async function createSession(ctx, user, mfaOk) {
  const token = randomToken(32), t = Date.now(), life = LIFE[user.role];
  await ctx.env.DB.prepare('INSERT INTO sessions (id_hash,user_id,created_at,expires_at,last_seen,mfa_ok,ip,ua) VALUES (?,?,?,?,?,?,?,?)')
    .bind(await sha256Hex(token), user.id, now(), new Date(t + life).toISOString(), now(), mfaOk ? 1 : 0, ctx.ip, (ctx.req.headers.get('User-Agent') || '').slice(0, 200)).run();
  return sessionCookie(ctx.env, token, Math.floor(life / 1000));
}
export async function loadSession(ctx) {
  const token = readCookie(ctx.req, cookieName(ctx.env)); if (!token || token.length > 100) return;
  const h = await sha256Hex(token);
  const s = await ctx.env.DB.prepare('SELECT * FROM sessions WHERE id_hash=?').bind(h).first(); if (!s) return;
  if (Date.parse(s.expires_at) < Date.now()) { await ctx.env.DB.prepare('DELETE FROM sessions WHERE id_hash=?').bind(h).run(); return; }
  const u = await ctx.env.DB.prepare('SELECT * FROM users WHERE id=?').bind(s.user_id).first(); if (!u || u.disabled_at || (u.expires_at && Date.parse(u.expires_at) <= Date.now())) return;
  ctx.session = s; ctx.sessionHash = h; ctx.user = u;
  if (Date.now() - Date.parse(s.last_seen) > 5 * 60e3) await ctx.env.DB.prepare('UPDATE sessions SET last_seen=? WHERE id_hash=?').bind(now(), h).run();
  await loadTestSession(ctx);
}
// Product Test Centre (27 Dec 2026): the owner's own session (owner role, two-step sign-in completed) may carry a second cookie
// for the permanent test business. On customer pages only, the request then acts as that test business's customer: every
// customer check applies unchanged. Owner-area requests (/api/admin/...) always act as the owner. The test cookie alone does
// nothing: without the owner's valid session it is ignored.
async function loadTestSession(ctx) {
  const u = ctx.user; if (!u || u.role !== 'admin' || !u.totp_enabled || !ctx.session.mfa_ok || ctx.session.test_of) return;
  const url = new URL(ctx.req.url); if (url.pathname.startsWith('/api/admin') || url.searchParams.get('area') === 'owner') return; // the owner pages always act as the owner
  const token = readCookie(ctx.req, testCookieName(ctx.env)); if (!token || token.length > 100) return;
  const h = await sha256Hex(token), D = ctx.env.DB;
  const s = await D.prepare('SELECT * FROM sessions WHERE id_hash=? AND test_of=?').bind(h, u.id).first(); if (!s) return;
  if (Date.parse(s.expires_at) < Date.now()) { await D.prepare('DELETE FROM sessions WHERE id_hash=?').bind(h).run(); return; }
  const t = await D.prepare("SELECT us.* FROM users us JOIN memberships m ON m.user_id=us.id JOIN orgs o ON o.id=m.org_id WHERE us.id=? AND us.role='customer' AND o.test=1").bind(s.user_id).first();
  if (!t || t.disabled_at) return;
  ctx.owner = u; ctx.ownerSessionHash = ctx.sessionHash; ctx.testMode = true;
  ctx.session = s; ctx.sessionHash = h; ctx.user = t;
}
export async function createTestSession(ctx, testUser) { // owner-only: the caller has checked requireAdmin
  const token = randomToken(32), t = Date.now(), life = 2 * 36e5; // two hours, renewed by opening it again
  await ctx.env.DB.prepare('INSERT INTO sessions (id_hash,user_id,created_at,expires_at,last_seen,mfa_ok,ip,ua,test_of) VALUES (?,?,?,?,?,?,?,?,?)')
    .bind(await sha256Hex(token), testUser.id, now(), new Date(t + life).toISOString(), now(), 1, ctx.ip, (ctx.req.headers.get('User-Agent') || '').slice(0, 200), ctx.user.id).run();
  return testCookie(ctx.env, token, Math.floor(life / 1000));
}
export async function endTestSession(ctx) {
  if (ctx.testMode && ctx.sessionHash) await ctx.env.DB.prepare('DELETE FROM sessions WHERE id_hash=? AND test_of IS NOT NULL').bind(ctx.sessionHash).run();
  return testCookie(ctx.env, '', 0);
}
export async function endSession(ctx) { if (ctx.sessionHash) await ctx.env.DB.prepare('DELETE FROM sessions WHERE id_hash=?').bind(ctx.sessionHash).run(); return sessionCookie(ctx.env, '', 0); }
export async function endAllSessions(env, userId, keepHash = null) { await env.DB.prepare('DELETE FROM sessions WHERE user_id=? AND id_hash IS NOT ?').bind(userId, keepHash).run(); }

const mfaPending = ctx => ctx.user.totp_enabled && !ctx.session.mfa_ok;
export function requireUser(ctx) {
  if (!ctx.user) throw denied();
  if (mfaPending(ctx)) throw Object.assign(denied('Enter the code from your authenticator app.'), { code: 'mfa_required' });
  return ctx.user;
}
// An account given an initial password (the showcase account) must choose its own before anything else.
const freshPw = u => { if (u.must_change_pw) throw Object.assign(forbidden('Choose your own password first (Account).'), { code: 'password_change_required' }); return u; };
export function requireCustomer(ctx) { const u = requireUser(ctx); if (u.role !== 'customer') throw forbidden(); return freshPw(u); }
export function requireAdmin(ctx) {
  const u = requireUser(ctx); if (u.role !== 'admin') throw forbidden();
  if (!u.totp_enabled) throw Object.assign(forbidden('Set up two-step sign-in before using the admin area.'), { code: 'mfa_setup_required' });
  return freshPw(u);
}
