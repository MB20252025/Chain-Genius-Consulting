import { now, addDays, id, randomToken, sha256Hex, str, isEmail, bad, denied, forbidden, HttpError } from '../lib/util.js';
import { json, readJson } from '../lib/http.js';
import { hashPassword, newPasswordHash, targetIter, needsRehash, verifyPassword, passwordProblem, newTotpSecret, checkTotp, safeEqual } from '../lib/crypto.js';
import { createSession, endSession, endAllSessions, requireUser, endTestSession } from '../lib/auth.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { sendMail } from '../lib/mail.js';

export const TERMS_VERSION = '2026-12-24'; // Version B, owner-approved 24 Dec 2026 (was '2026-12-draft'): every account accepts it again before sending data or paying; // the owner's engagement terms and data-handling statement, version shown to customers
const appUrl = (ctx) => ctx.env.APP_URL || new URL(ctx.req.url).origin;
const GENERIC_REGISTER = { ok: true, message: 'Thank you. If this email address can be used, you can now sign in, and we have sent a link to confirm your email address.' };

async function issueToken(env, purpose, fields, days) {
  const token = randomToken(32);
  await env.DB.prepare('INSERT INTO one_time_tokens (hash,purpose,user_id,org_id,email,expires_at,created_at,created_by) VALUES (?,?,?,?,?,?,?,?)')
    .bind(await sha256Hex(token), purpose, fields.user || null, fields.org || null, fields.email || null, addDays(now(), days), now(), fields.by || null).run();
  return token;
}
async function takeToken(env, token, purpose) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) throw bad('That link is not valid.', 'token');
  const h = await sha256Hex(token);
  const t = await env.DB.prepare('SELECT * FROM one_time_tokens WHERE hash=? AND purpose=?').bind(h, purpose).first();
  if (!t || t.used_at || Date.parse(t.expires_at) < Date.now()) throw bad('That link has expired or has already been used.', 'token');
  const r = await env.DB.prepare('UPDATE one_time_tokens SET used_at=? WHERE hash=? AND used_at IS NULL').bind(now(), h).run();
  if (!r.meta.changes) throw bad('That link has expired or has already been used.', 'token');
  return t;
}
export async function sendVerification(ctx, user) {
  const token = await issueToken(ctx.env, 'verify', { user: user.id }, 7);
  await sendMail(ctx.env, user.email, 'Confirm your email address for Chain Genius',
    `Hello ${user.name},\n\nPlease confirm your email address:\n\n${appUrl(ctx)}/verify.html#${token}\n\nThis email only confirms your address. It is not your SCIE analysis or report: nothing has been analysed yet. Once your address is confirmed you can send your data, and we email you separately when your report is ready.\n\nThis link works once and expires in 7 days. If you did not create an account, you can ignore this email.\n\nChain Genius Consulting`);
}
export async function createInvite(ctx, org, email, role = 'owner') {
  const token = await issueToken(ctx.env, 'invite', { org: org.id, email, by: ctx.user.id }, 14);
  await sendMail(ctx.env, email, `Your Chain Genius account for ${org.name}`,
    `Hello,\n\nChain Genius Consulting has set up a secure account for ${org.name}. Use this link to choose your password and sign in:\n\n${appUrl(ctx)}/invite.html#${token}\n\nThis link works once and expires in 14 days.\n\nChain Genius Consulting`);
  return token;
}

async function newUser(env, { email, name, password, role, verified }) {
  const p = await newPasswordHash(env, password); const u = { id: id('u_'), email, name, role };
  await env.DB.prepare('INSERT INTO users (id,email,name,role,pw_hash,pw_salt,pw_iter,pw_v,email_verified_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
    .bind(u.id, email, name, role, p.hash, p.salt, p.iter, p.v, verified ? now() : null, now()).run();
  return env.DB.prepare('SELECT * FROM users WHERE id=?').bind(u.id).first();
}
export function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name, role: u.role, emailVerified: !!u.email_verified_at, mfaEnabled: !!u.totp_enabled,
    termsAccepted: u.terms_version === TERMS_VERSION, termsVersion: TERMS_VERSION, mustChangePassword: !!u.must_change_pw };
}

// Test Centre: the test business's customer has no password of its own and is opened only from the owner's session
const isTestUser = (env, uid) => env.DB.prepare('SELECT 1 FROM memberships m JOIN orgs o ON o.id=m.org_id WHERE m.user_id=? AND o.test=1').bind(uid).first().then(x => !!x);
export function authRoutes(r) {
  r.on('POST', '/api/setup', async ctx => { // first admin only; needs the SETUP_TOKEN secret
    const b = await readJson(ctx.req);
    if (!ctx.env.SETUP_TOKEN || !safeEqual(String(b.token || ''), ctx.env.SETUP_TOKEN)) throw forbidden('Setup is not available.');
    if (await ctx.env.DB.prepare("SELECT 1 FROM users WHERE role='admin'").first()) throw forbidden('Setup has already been completed.');
    const email = str(b.email, 'Email', { max: 254 }).toLowerCase(); if (!isEmail(email)) throw bad('Enter a valid email address.');
    const pp = passwordProblem(b.password, email); if (pp) throw bad(pp, 'password');
    const u = await newUser(ctx.env, { email, name: str(b.name, 'Name', { max: 100 }), password: b.password, role: 'admin', verified: true });
    ctx.user = u; await audit(ctx.env, ctx, 'admin.setup'); return json({ ok: true });
  });

  r.on('POST', '/api/auth/register', async ctx => {
    const b = await readJson(ctx.req);
    if (!await hit(ctx.env, 'reg:' + ctx.ip, 5, 3600)) throw new HttpError(429, 'Too many attempts. Please try again later.', 'rate');
    const email = str(b.email, 'Email', { max: 254 }).toLowerCase(); if (!isEmail(email)) throw bad('Enter a valid email address.');
    const name = str(b.name, 'Your name', { max: 100 }), business = str(b.business, 'Business name', { max: 150 });
    const pp = passwordProblem(b.password, email); if (pp) throw bad(pp, 'password');
    // the private test environment holds fictional data only: every account confirms it at sign-up
    if (ctx.env.ENVIRONMENT === 'staging' && !b.fictionalOnly) throw bad('This is a test environment. Tick the box to confirm you will use fictional test data only.', 'test_only');
    const existing = await ctx.env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first();
    if (existing) { // same answer either way, so the form cannot be used to find out who has an account
      await sendMail(ctx.env, email, 'Chain Genius account', `Hello,\n\nSomeone tried to create a Chain Genius account with this email address, which already has one. You can sign in at ${appUrl(ctx)}/ or reset your password there.\n\nChain Genius Consulting`);
      return json(GENERIC_REGISTER);
    }
    const u = await newUser(ctx.env, { email, name, password: b.password, role: 'customer', verified: false });
    const orgId = id('o_'), t = now();
    await ctx.env.DB.batch([
      ctx.env.DB.prepare('INSERT INTO orgs (id,name,created_at) VALUES (?,?,?)').bind(orgId, business, t),
      ctx.env.DB.prepare("INSERT INTO memberships (user_id,org_id,role,created_at) VALUES (?,?,'owner',?)").bind(u.id, orgId, t)]);
    ctx.user = u; await audit(ctx.env, ctx, 'user.register', { org: orgId }); await sendVerification(ctx, u);
    return json(GENERIC_REGISTER);
  });

  r.on('POST', '/api/auth/login', async ctx => {
    const b = await readJson(ctx.req);
    if (!await hit(ctx.env, 'login:' + ctx.ip, 30, 900)) throw new HttpError(429, 'Too many attempts. Please wait 15 minutes and try again.', 'rate');
    const email = String(b.email || '').trim().toLowerCase(), pw = String(b.password || '');
    const u = email ? await ctx.env.DB.prepare('SELECT * FROM users WHERE email=?').bind(email).first() : null;
    const fail = () => { throw denied('That email address and password do not match.'); };
    if (!u) { await hashPassword(pw || 'x', null, targetIter(ctx.env), ctx.env.PASSWORD_PEPPER || null); fail(); } // spend the same time as a real check
    if (u.disabled_at || (u.expires_at && Date.parse(u.expires_at) <= Date.now()) || await isTestUser(ctx.env, u.id)) fail(); // expires_at: guest demonstration accounts (30 Dec 2026)
    if (u.locked_until && Date.parse(u.locked_until) > Date.now()) throw new HttpError(429, 'This account is locked for 15 minutes after several failed attempts.', 'locked');
    if (!await verifyPassword(pw, u, ctx.env)) {
      const n = u.failed_logins + 1;
      await ctx.env.DB.prepare('UPDATE users SET failed_logins=?, locked_until=? WHERE id=?').bind(n >= 5 ? 0 : n, n >= 5 ? new Date(Date.now() + 15 * 60e3).toISOString() : null, u.id).run();
      ctx.user = u; await audit(ctx.env, ctx, 'user.login.failed'); ctx.user = null; fail();
    }
    await ctx.env.DB.prepare('UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=?').bind(u.id).run();
    if (needsRehash(u, ctx.env)) { const p = await newPasswordHash(ctx.env, pw); await ctx.env.DB.prepare('UPDATE users SET pw_hash=?, pw_salt=?, pw_iter=?, pw_v=? WHERE id=?').bind(p.hash, p.salt, p.iter, p.v, u.id).run(); } // stronger settings: upgraded now
    const cookie = await createSession(ctx, u, !u.totp_enabled); ctx.user = u; await audit(ctx.env, ctx, 'user.login');
    return json({ ok: true, mfaRequired: !!u.totp_enabled, mfaSetupRequired: u.role === 'admin' && !u.totp_enabled }, 200, { 'Set-Cookie': cookie });
  });

  r.on('POST', '/api/auth/mfa', async ctx => {
    if (!ctx.user) throw denied(); const b = await readJson(ctx.req);
    if (!await hit(ctx.env, 'mfa:' + ctx.user.id, 10, 900)) throw new HttpError(429, 'Too many attempts. Please wait 15 minutes.', 'rate');
    const st = await checkTotp(ctx.user.totp_secret, b.code, ctx.user.totp_last_step); if (!ctx.user.totp_enabled || st == null) throw bad('That code is not right. Use the current code from your authenticator app.', 'mfa');
    await ctx.env.DB.batch([ctx.env.DB.prepare('UPDATE users SET totp_last_step=? WHERE id=?').bind(st, ctx.user.id),
      ctx.env.DB.prepare('UPDATE sessions SET mfa_ok=1 WHERE id_hash=?').bind(ctx.sessionHash)]);
    await audit(ctx.env, ctx, 'user.mfa.ok'); return json({ ok: true });
  });

  // in the Test Centre, signing out of the test business returns to the owner (the owner's own session is kept)
  r.on('POST', '/api/auth/logout', async ctx => ctx.testMode ? json({ ok: true, testCentre: true }, 200, { 'Set-Cookie': await endTestSession(ctx) }) : (ctx.user && ctx.user.role === 'admin' && await ctx.env.DB.prepare('DELETE FROM sessions WHERE test_of=?').bind(ctx.user.id).run(), json({ ok: true }, 200, { 'Set-Cookie': await endSession(ctx) })));

  r.on('GET', '/api/auth/me', async ctx => {
    if (!ctx.user) return json({ user: null });
    const pending = ctx.user.totp_enabled && !ctx.session.mfa_ok;
    const orgs = ctx.user.role === 'customer' && !pending ? (await ctx.env.DB.prepare('SELECT o.id, o.name, m.role FROM orgs o JOIN memberships m ON m.org_id=o.id WHERE m.user_id=?').bind(ctx.user.id).all()).results : [];
    return json({ user: publicUser(ctx.user), mfaPending: !!pending, orgs, ...(ctx.testMode ? { testCentre: true } : {}) });
  });

  r.on('POST', '/api/auth/verify', async ctx => {
    const t = await takeToken(ctx.env, (await readJson(ctx.req)).token, 'verify');
    await ctx.env.DB.prepare('UPDATE users SET email_verified_at=COALESCE(email_verified_at,?) WHERE id=?').bind(now(), t.user_id).run();
    await ctx.env.DB.prepare('INSERT INTO audit (at,user_id,action) VALUES (?,?,?)').bind(now(), t.user_id, 'user.email.verified').run();
    return json({ ok: true });
  });
  r.on('POST', '/api/auth/resend-verification', async ctx => {
    const u = requireUser(ctx); if (u.email_verified_at) return json({ ok: true });
    if (!await hit(ctx.env, 'verify:' + u.id, 3, 3600)) throw new HttpError(429, 'Please wait before asking again.', 'rate');
    await sendVerification(ctx, u); return json({ ok: true });
  });

  r.on('POST', '/api/auth/forgot', async ctx => {
    const b = await readJson(ctx.req); const email = String(b.email || '').trim().toLowerCase();
    if (!await hit(ctx.env, 'forgot:' + ctx.ip, 5, 3600)) throw new HttpError(429, 'Too many attempts. Please try again later.', 'rate');
    const u = isEmail(email) ? await ctx.env.DB.prepare('SELECT * FROM users WHERE email=? AND disabled_at IS NULL').bind(email).first() : null;
    if (u && !await isTestUser(ctx.env, u.id)) { const token = await issueToken(ctx.env, 'reset', { user: u.id }, 1);
      await sendMail(ctx.env, u.email, 'Reset your Chain Genius password', `Hello ${u.name},\n\nUse this link to choose a new password:\n\n${appUrl(ctx)}/reset.html#${token}\n\nIt works once and expires in 24 hours. If you did not ask for this, ignore this email; your password has not changed.\n\nChain Genius Consulting`); }
    return json({ ok: true, message: 'If that email address has an account, we have sent a link to reset the password.' });
  });
  r.on('POST', '/api/auth/reset', async ctx => {
    const b = await readJson(ctx.req); const t = await takeToken(ctx.env, b.token, 'reset');
    const u = await ctx.env.DB.prepare('SELECT * FROM users WHERE id=?').bind(t.user_id).first(); if (!u || await isTestUser(ctx.env, u.id)) throw bad('This link is not valid.'); const pp = passwordProblem(b.password, u.email); if (pp) throw bad(pp, 'password');
    const p = await newPasswordHash(ctx.env, b.password);
    await ctx.env.DB.prepare('UPDATE users SET pw_hash=?, pw_salt=?, pw_iter=?, pw_v=?, must_change_pw=0, failed_logins=0, locked_until=NULL, email_verified_at=COALESCE(email_verified_at,?) WHERE id=?').bind(p.hash, p.salt, p.iter, p.v, now(), u.id).run();
    await endAllSessions(ctx.env, u.id); ctx.user = u; await audit(ctx.env, ctx, 'user.password.reset');
    // 21 Dec 2026 (security review): any other reset link still outstanding stops working, and the account holder is told
    await ctx.env.DB.prepare("UPDATE one_time_tokens SET used_at=? WHERE user_id=? AND purpose='reset' AND used_at IS NULL").bind(now(), u.id).run();
    await sendMail(ctx.env, u.email, 'Your Chain Genius password was changed', `Hello ${u.name},\n\nThe password for your Chain Genius account was just changed using a reset link, and you were signed out everywhere else.\n\nIf this was you, there is nothing more to do. If it was not, reset your password now from the sign-in page (${appUrl(ctx)}/, "Forgotten password") and reply to this email so we can help.\n\nChain Genius Consulting`);
    return json({ ok: true });
  });

  r.on('POST', '/api/auth/invite/accept', async ctx => {
    const b = await readJson(ctx.req); const t = await takeToken(ctx.env, b.token, 'invite');
    const org = await ctx.env.DB.prepare('SELECT * FROM orgs WHERE id=?').bind(t.org_id).first(); if (!org) throw bad('That invitation is no longer valid.');
    let u = await ctx.env.DB.prepare('SELECT * FROM users WHERE email=?').bind(t.email).first();
    if (!u) { const pp = passwordProblem(b.password, t.email); if (pp) throw bad(pp, 'password');
      u = await newUser(ctx.env, { email: t.email, name: str(b.name, 'Your name', { max: 100 }), password: b.password, role: 'customer', verified: true }); }
    else if (u.role !== 'customer') throw bad('That invitation cannot be used with this account.');
    await ctx.env.DB.prepare("INSERT OR IGNORE INTO memberships (user_id,org_id,role,created_at) VALUES (?,?,'owner',?)").bind(u.id, org.id, now()).run();
    await ctx.env.DB.prepare('UPDATE users SET email_verified_at=COALESCE(email_verified_at,?) WHERE id=?').bind(now(), u.id).run();
    ctx.user = u; await audit(ctx.env, ctx, 'user.invite.accepted', { org: org.id }); return json({ ok: true, email: u.email });
  });

  r.on('POST', '/api/auth/password', async ctx => {
    const u = requireUser(ctx), b = await readJson(ctx.req);
    if (ctx.testMode) throw bad('The Test Centre business has no password of its own.');
    if (u.guest_label) throw bad('Demonstration account passwords are set by Chain Genius, so the details you were given keep working. Ask us if you need a new one.', 'guest_password');
    if (!await verifyPassword(String(b.current || ''), u, ctx.env)) throw bad('Your current password is not right.', 'password');
    const pp = passwordProblem(b.password, u.email); if (pp) throw bad(pp, 'password');
    if (u.must_change_pw && String(b.password) === String(b.current)) throw bad('Choose a new password, different from the one you were given.', 'password');
    const p = await newPasswordHash(ctx.env, b.password); await ctx.env.DB.prepare('UPDATE users SET pw_hash=?, pw_salt=?, pw_iter=?, pw_v=?, must_change_pw=0 WHERE id=?').bind(p.hash, p.salt, p.iter, p.v, u.id).run();
    await endAllSessions(ctx.env, u.id, ctx.sessionHash); await audit(ctx.env, ctx, 'user.password.changed'); return json({ ok: true });
  });

  r.on('POST', '/api/auth/mfa/setup', async ctx => {
    if (ctx.testMode) throw bad('Two-step sign-in is not used for the Test Centre business.');
    const u = requireUser(ctx); if (u.totp_enabled) throw bad('Two-step sign-in is already on.');
    const secret = newTotpSecret(); await ctx.env.DB.prepare('UPDATE users SET totp_secret=? WHERE id=?').bind(secret, u.id).run();
    const label = encodeURIComponent('Chain Genius:' + u.email);
    return json({ secret, uri: `otpauth://totp/${label}?secret=${secret}&issuer=Chain%20Genius&algorithm=SHA1&digits=6&period=30` });
  });
  r.on('POST', '/api/auth/mfa/enable', async ctx => {
    const u = requireUser(ctx), b = await readJson(ctx.req); if (u.totp_enabled || !u.totp_secret) throw bad('Start the set-up first.');
    const st = await checkTotp(u.totp_secret, b.code, null); if (st == null) throw bad('That code is not right. Check the time on your phone and try the current code.', 'mfa');
    await ctx.env.DB.batch([ctx.env.DB.prepare('UPDATE users SET totp_enabled=1, totp_last_step=? WHERE id=?').bind(st, u.id),
      ctx.env.DB.prepare('UPDATE sessions SET mfa_ok=1 WHERE id_hash=?').bind(ctx.sessionHash)]);
    await endAllSessions(ctx.env, u.id, ctx.sessionHash); await audit(ctx.env, ctx, 'user.mfa.enabled'); return json({ ok: true });
  });
  r.on('POST', '/api/auth/mfa/disable', async ctx => {
    const u = requireUser(ctx), b = await readJson(ctx.req); if (u.role === 'admin') throw forbidden('Two-step sign-in cannot be turned off for the consultant account.');
    if (!await verifyPassword(String(b.password || ''), u, ctx.env)) throw bad('Your password is not right.', 'password');
    await ctx.env.DB.prepare('UPDATE users SET totp_enabled=0, totp_secret=NULL, totp_last_step=NULL WHERE id=?').bind(u.id).run();
    await audit(ctx.env, ctx, 'user.mfa.disabled'); return json({ ok: true });
  });

  r.on('POST', '/api/auth/terms', async ctx => {
    const u = requireUser(ctx), b = await readJson(ctx.req); if (b.version !== TERMS_VERSION || b.accept !== true) throw bad('Please confirm you accept the terms.');
    await ctx.env.DB.prepare('UPDATE users SET terms_version=?, terms_accepted_at=? WHERE id=?').bind(TERMS_VERSION, now(), u.id).run();
    await audit(ctx.env, ctx, 'user.terms.accepted', { detail: TERMS_VERSION }); return json({ ok: true });
  });
}
