// Guest demonstrations and demonstration vouchers (owner brief 30 Dec 2026, with section 9: resets, two experiences, expiry).
// STAGING ONLY: every route answers "Not found" unless demoOn (lib/demo.js). The owner's routes need the owner's two-step session.
//   Guest accounts: ordinary customers of their own demonstration business (orgs.demo). Passwords are generated here, shown to the
//   owner once and stored only as a hash. A guest can be given an expiry date, revoked, restored, given a new password, and reset:
//   a ready-made guest is restored from its package's template (a genuine SCIE run on fictional data, saved by the owner), a fresh
//   guest is emptied so the journey can start again. Resetting touches that one demonstration business only.
//   Vouchers: one package each, a number of uses, an optional expiry, revocable. The code is shown once; only its hash is kept.
//   Redeeming one runs the normal paid-order code (billing.js paidOrder) for that package, at £0, as a test order (never revenue).
import { json, readJson } from '../lib/http.js';
import { now, id, str, bad, notFound, forbidden, HttpError } from '../lib/util.js';
import { requireAdmin, requireCustomer } from '../lib/auth.js';
import { orgIdsOf } from '../lib/access.js';
import { audit } from '../lib/audit.js';
import { hit } from '../lib/rate.js';
import { newPasswordHash } from '../lib/crypto.js';
import { CATALOG } from '../lib/catalog.js';
import { grant, canSend, hadDiagnostic, DIAGNOSTIC_FIRST } from '../lib/entitlements.js';
import { reconcile } from '../lib/monitor.js';
import { initialPassword } from './owner.js';
import { paidOrder } from './billing.js';
import { TERMS_VERSION } from './auth.js';
import { demoOn, DEMO_PACKAGES, GUEST_DOMAIN, voucherCode, codeHash, codeHint, normCode, voucherState, guestState, expiresSoon, wipeOrg, copyOrg } from '../lib/demo.js';

const off = () => new HttpError(404, 'Not found.', 'not_found');
const KIND = { ready: 'ready-made', fresh: 'fresh journey' };
const isoOrNull = (v, what) => { if (v == null || v === '') return null; const d = new Date(v); if (isNaN(d)) throw bad(`Enter a valid ${what}.`); return d.toISOString(); };

async function guestRow(D, uid) {
  const u = await D.prepare("SELECT u.*, o.id org_id, o.name org_name, o.demo, o.demo_package, o.demo_template FROM users u JOIN memberships m ON m.user_id=u.id JOIN orgs o ON o.id=m.org_id WHERE u.id=? AND u.guest_label IS NOT NULL").bind(uid).first();
  if (!u || !u.demo) throw notFound('Guest account not found.'); return u;
}
const guestOut = (u, at) => ({ id: u.id, email: u.email, label: u.guest_label, guestFor: u.guest_for, package: u.demo_package, packageName: (DEMO_PACKAGES[u.demo_package] || {}).label || u.demo_package,
  kind: u.demo, kindName: KIND[u.demo] || u.demo, business: u.org_name, expiresAt: u.expires_at, state: guestState(u, at), expiresSoon: expiresSoon(u.expires_at), template: !!u.demo_template,
  created: u.created_at, lastLogin: u.last_login || null, cases: u.cases || 0 });
const voucherOut = (v, at) => ({ id: v.id, hint: v.hint, label: v.label, product: v.product, productName: (DEMO_PACKAGES[v.product] || {}).label || v.product, maxUses: v.max_uses, uses: v.uses,
  expiresAt: v.expires_at, state: voucherState(v, at), expiresSoon: expiresSoon(v.expires_at), note: v.note, created: v.created_at });

async function newGuest(ctx, { pkg, kind, label, guestFor, expiresAt }) {
  const D = ctx.env.DB, P = DEMO_PACKAGES[pkg]; if (!P) throw bad('Choose a package.'); if (!KIND[kind]) throw bad('Choose ready-made or fresh journey.');
  const short = P.short.toLowerCase(), n = ((await D.prepare("SELECT count(*) n FROM users WHERE email LIKE ?").bind(`cg-guest-${short}-${kind}-%`).first()).n || 0) + 1;
  const email = `cg-guest-${short}-${kind}-${n}@${GUEST_DOMAIN}`, name = label || `CG Guest – ${P.label} (${KIND[kind]} ${n})`;
  const tpl = kind === 'ready' ? await D.prepare("SELECT id FROM orgs WHERE demo='template' AND demo_package=?").bind(pkg).first() : null;
  const pw = initialPassword(), h = await newPasswordHash(ctx.env, pw), t = now(), oid = id('o_'), uid = id('u_');
  await D.batch([
    D.prepare("INSERT INTO orgs (id,name,status,created_at,demo,demo_package,demo_template) VALUES (?,?,'active',?,?,?,?)").bind(oid, `${name} · fictional demonstration business`, t, kind, pkg, tpl ? tpl.id : null),
    D.prepare("INSERT INTO users (id,email,name,role,pw_hash,pw_salt,pw_iter,pw_v,email_verified_at,terms_version,terms_accepted_at,created_at,guest_label,guest_for,expires_at) VALUES (?,?,?,'customer',?,?,?,?,?,?,?,?,?,?,?)")
      .bind(uid, email, name, h.hash, h.salt, h.iter, h.v, t, TERMS_VERSION, t, t, name, guestFor || 'internal', expiresAt || null),
    D.prepare("INSERT INTO memberships (user_id,org_id,role,created_at) VALUES (?,?,'owner',?)").bind(uid, oid, t)]);
  if (tpl) await copyOrg(ctx.env, tpl.id, oid);
  await audit(ctx.env, ctx, 'demo.guest_created', { org: oid, detail: `${email}: ${P.label}, ${KIND[kind]}${expiresAt ? ', expires ' + expiresAt.slice(0, 10) : ''}` });
  return { id: uid, email, password: pw, label: name, package: pkg, kind, restoredFromTemplate: !!tpl };
}
async function newVoucher(ctx, { product, maxUses, expiresAt, label, note }) {
  const D = ctx.env.DB, P = DEMO_PACKAGES[product]; if (!P || !P.voucher) throw bad('Choose a paid package: the Free Health Check needs no voucher.');
  const uses = Math.max(1, Math.min(100, Math.round(+maxUses || 1))), code = voucherCode(product), vid = id('v_'), t = now();
  await D.prepare('INSERT INTO vouchers (id,code_hash,hint,label,product,max_uses,uses,expires_at,note,created_by,created_at) VALUES (?,?,?,?,?,?,0,?,?,?,?)')
    .bind(vid, await codeHash(code), codeHint(code), label || `Demonstration voucher: ${P.label}`, product, uses, expiresAt || null, note || null, ctx.user.id, t).run();
  await audit(ctx.env, ctx, 'voucher.created', { detail: `${codeHint(code)}: ${P.label}, ${uses} use${uses === 1 ? '' : 's'}${expiresAt ? ', expires ' + expiresAt.slice(0, 10) : ''}` });
  return { id: vid, code, hint: codeHint(code), product, productName: P.label, maxUses: uses, expiresAt: expiresAt || null };
}

export function demoRoutes(r) {
  // ---- the owner's controls -------------------------------------------------------------------------------------------------
  r.on('GET', '/api/admin/demo', async ctx => {
    requireAdmin(ctx); if (!demoOn(ctx.env)) return json({ on: false }); const D = ctx.env.DB, at = now();
    const guests = (await D.prepare("SELECT u.*, o.id org_id, o.name org_name, o.demo, o.demo_package, o.demo_template, (SELECT max(a.at) FROM audit a WHERE a.user_id=u.id AND a.action='user.login') last_login, (SELECT count(*) FROM cases c WHERE c.org_id=o.id) cases FROM users u JOIN memberships m ON m.user_id=u.id JOIN orgs o ON o.id=m.org_id WHERE u.guest_label IS NOT NULL ORDER BY o.demo_package, o.demo, u.created_at").all()).results;
    const vouchers = (await D.prepare('SELECT * FROM vouchers ORDER BY created_at DESC').all()).results;
    const templates = (await D.prepare("SELECT o.id, o.demo_package, o.created_at, (SELECT count(*) FROM cases c WHERE c.org_id=o.id) cases, (SELECT count(*) FROM files f WHERE f.org_id=o.id AND f.kind='report' AND f.released_at IS NOT NULL) reports FROM orgs o WHERE o.demo='template'").all()).results;
    return json({ on: true, packages: Object.entries(DEMO_PACKAGES).map(([k, p]) => ({ key: k, label: p.label, voucher: p.voucher })), guests: guests.map(g => guestOut(g, at)), vouchers: vouchers.map(v => voucherOut(v, at)), templates });
  });
  r.on('POST', '/api/admin/demo/guests', async ctx => {
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const b = await readJson(ctx.req);
    return json(await newGuest(ctx, { pkg: b.package, kind: b.kind, label: b.label ? str(b.label, 'Name', { max: 100 }) : null, guestFor: b.guestFor ? str(b.guestFor, 'Shared with', { max: 100 }) : 'internal', expiresAt: isoOrNull(b.expiresAt, 'expiry date') }), 201);
  });
  r.on('POST', '/api/admin/demo/guests/:id/password', async (ctx, p) => { // a new password, shown once; signs the guest out everywhere
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, u = await guestRow(D, p.id);
    const pw = initialPassword(), h = await newPasswordHash(ctx.env, pw);
    await D.batch([D.prepare('UPDATE users SET pw_hash=?, pw_salt=?, pw_iter=?, pw_v=?, must_change_pw=0, failed_logins=0, locked_until=NULL WHERE id=?').bind(h.hash, h.salt, h.iter, h.v, u.id), D.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id)]);
    await audit(ctx.env, ctx, 'demo.guest_password', { org: u.org_id, detail: u.email }); return json({ id: u.id, email: u.email, password: pw });
  });
  r.on('POST', '/api/admin/demo/guests/:id/expiry', async (ctx, p) => {
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, u = await guestRow(D, p.id), b = await readJson(ctx.req), e = isoOrNull(b.expiresAt, 'expiry date');
    await D.prepare('UPDATE users SET expires_at=? WHERE id=?').bind(e, u.id).run(); if (e && Date.parse(e) <= Date.now()) await D.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id).run();
    await audit(ctx.env, ctx, 'demo.guest_expiry', { org: u.org_id, detail: `${u.email}: ${e ? e.slice(0, 10) : 'no expiry'}` }); return json({ ok: true, expiresAt: e });
  });
  r.on('POST', '/api/admin/demo/guests/:id/revoke', async (ctx, p) => { // immediately: no sign-in, every session ended
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, u = await guestRow(D, p.id);
    await D.batch([D.prepare('UPDATE users SET disabled_at=? WHERE id=?').bind(now(), u.id), D.prepare('DELETE FROM sessions WHERE user_id=?').bind(u.id)]);
    await audit(ctx.env, ctx, 'demo.guest_revoked', { org: u.org_id, detail: u.email }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/demo/guests/:id/restore', async (ctx, p) => {
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, u = await guestRow(D, p.id);
    await D.prepare('UPDATE users SET disabled_at=NULL, failed_logins=0, locked_until=NULL WHERE id=?').bind(u.id).run();
    await audit(ctx.env, ctx, 'demo.guest_restored', { org: u.org_id, detail: u.email }); return json({ ok: true });
  });
  r.on('POST', '/api/admin/demo/guests/:id/reset', async (ctx, p) => { // back to the original demonstration state (username and password kept)
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, u = await guestRow(D, p.id), b = await readJson(ctx.req);
    if (b.confirm !== true) throw bad('Confirm the reset: it removes everything this guest has done.', 'confirm_required');
    const tpl = u.demo === 'ready' ? (u.demo_template ? await D.prepare("SELECT id FROM orgs WHERE id=? AND demo='template'").bind(u.demo_template).first() : await D.prepare("SELECT id FROM orgs WHERE demo='template' AND demo_package=?").bind(u.demo_package).first()) : null;
    // a ready-made guest with no saved demonstration yet is emptied, ready for one to be set up and saved
    // empty: true (owner, rebuilding a ready-made demonstration): the guest is emptied rather than restored from the old one
    const keep = tpl && b.empty !== true ? tpl : null, gone = await wipeOrg(ctx.env, u.org_id), back = keep ? await copyOrg(ctx.env, keep.id, u.org_id) : null;
    if (keep) await D.prepare('UPDATE orgs SET demo_template=? WHERE id=?').bind(tpl.id, u.org_id).run();
    await D.prepare('UPDATE users SET failed_logins=0, locked_until=NULL WHERE id=?').bind(u.id).run();
    await audit(ctx.env, ctx, 'demo.guest_reset', { org: u.org_id, detail: `${u.email}: removed ${gone.cases} assessment(s); ${back ? `restored ${back.cases} from the ready-made demonstration` : 'empty, ready for a fresh journey'}` });
    return json({ ok: true, removed: gone, restored: back });
  });
  r.on('POST', '/api/admin/demo/guests/:id/save-template', async (ctx, p) => { // this guest's business becomes its package's ready-made demonstration
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, u = await guestRow(D, p.id), b = await readJson(ctx.req);
    if (b.confirm !== true) throw bad('Confirm: this replaces the saved ready-made demonstration for the package.', 'confirm_required');
    if (!(await D.prepare("SELECT 1 FROM files WHERE org_id=? AND kind='report' AND released_at IS NOT NULL").bind(u.org_id).first())) throw bad('Save a demonstration once its report has been released.', 'no_report');
    let tpl = await D.prepare("SELECT id FROM orgs WHERE demo='template' AND demo_package=?").bind(u.demo_package).first();
    if (tpl) await wipeOrg(ctx.env, tpl.id); else { tpl = { id: id('o_') }; await D.prepare("INSERT INTO orgs (id,name,status,created_at,demo,demo_package) VALUES (?,?,'active',?,'template',?)").bind(tpl.id, `Template: ${(DEMO_PACKAGES[u.demo_package] || {}).label} (ready-made demonstration, nobody signs in)`, now(), u.demo_package).run(); }
    const c = await copyOrg(ctx.env, u.org_id, tpl.id, { forTemplate: true });
    await D.prepare("UPDATE orgs SET demo_template=? WHERE demo='ready' AND demo_package=?").bind(tpl.id, u.demo_package).run();
    await audit(ctx.env, ctx, 'demo.template_saved', { org: u.org_id, detail: `${(DEMO_PACKAGES[u.demo_package] || {}).label}: ${c.cases} assessment(s), ${c.files} file(s)` });
    return json({ ok: true, template: tpl.id, copied: c });
  });
  r.on('POST', '/api/admin/demo/vouchers', async ctx => {
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const b = await readJson(ctx.req);
    return json(await newVoucher(ctx, { product: b.product, maxUses: b.maxUses, expiresAt: isoOrNull(b.expiresAt, 'expiry date'), label: b.label ? str(b.label, 'Name', { max: 100 }) : null, note: b.note ? String(b.note).slice(0, 300) : null }), 201);
  });
  r.on('POST', '/api/admin/demo/vouchers/:id/:act', async (ctx, p) => {
    requireAdmin(ctx); if (!demoOn(ctx.env)) throw off(); const D = ctx.env.DB, v = await D.prepare('SELECT * FROM vouchers WHERE id=?').bind(p.id).first(); if (!v) throw notFound('Voucher not found.');
    if (p.act === 'revoke') { await D.prepare('UPDATE vouchers SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').bind(now(), v.id).run(); await audit(ctx.env, ctx, 'voucher.revoked', { detail: v.hint }); return json({ ok: true }); }
    if (p.act === 'expiry') { const b = await readJson(ctx.req), e = isoOrNull(b.expiresAt, 'expiry date'); await D.prepare('UPDATE vouchers SET expires_at=? WHERE id=?').bind(e, v.id).run(); await audit(ctx.env, ctx, 'voucher.expiry', { detail: `${v.hint}: ${e ? e.slice(0, 10) : 'no expiry'}` }); return json({ ok: true, expiresAt: e }); }
    if (p.act === 'regenerate') { // a new code with the same settings; the old one stops working
      await D.prepare('UPDATE vouchers SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').bind(now(), v.id).run();
      const n = await newVoucher(ctx, { product: v.product, maxUses: v.max_uses, expiresAt: v.expires_at, label: v.label, note: v.note }); await audit(ctx.env, ctx, 'voucher.regenerated', { detail: `${v.hint} replaced by ${n.hint}` }); return json(n, 201); }
    throw notFound();
  });

  // ---- what a guest sees about its own account (the portal's banner) ----------------------------------------------------------
  r.on('GET', '/api/demo/me', async ctx => {
    if (!demoOn(ctx.env) || !ctx.user || ctx.user.role !== 'customer') return json({ demo: null, vouchers: false });
    const orgs = await orgIdsOf(ctx.env, ctx.user), o = orgs[0] ? await ctx.env.DB.prepare('SELECT demo, demo_package FROM orgs WHERE id=?').bind(orgs[0]).first() : null;
    return json({ vouchers: true, demo: o && o.demo ? { kind: o.demo, kindName: KIND[o.demo] || o.demo, package: o.demo_package, packageName: (DEMO_PACKAGES[o.demo_package] || {}).label || null, guest: !!ctx.user.guest_label, expiresAt: ctx.user.expires_at || null } : null });
  });

  // ---- redeeming a voucher (the customer's checkout, demonstration only) --------------------------------------------------------
  r.on('POST', '/api/vouchers/redeem', async ctx => {
    if (!demoOn(ctx.env)) throw off(); const u = requireCustomer(ctx), E = ctx.env, D = E.DB, b = await readJson(ctx.req);
    if (!await hit(E, 'voucher:' + u.id, 10, 900) || !await hit(E, 'voucher-ip:' + ctx.ip, 20, 900)) throw new HttpError(429, 'Too many voucher attempts. Please wait 15 minutes.', 'rate');
    if (!u.email_verified_at || u.terms_version !== TERMS_VERSION) throw forbidden('Confirm your email address and accept the terms before using a voucher.');
    const code = normCode(b.code); if (code.length < 8) throw bad('Enter the voucher code.', 'voucher_invalid');
    const v = await D.prepare('SELECT * FROM vouchers WHERE code_hash=?').bind(await codeHash(code)).first();
    if (!v) { await audit(E, ctx, 'voucher.refused', { detail: 'unknown code' }); throw bad('That voucher code is not valid.', 'voucher_invalid'); }
    const st = voucherState(v); if (st !== 'active') { await audit(E, ctx, 'voucher.refused', { detail: `${v.hint}: ${st}` }); throw bad(st === 'expired' ? 'That voucher has expired.' : st === 'revoked' ? 'That voucher has been withdrawn.' : 'That voucher has already been used.', 'voucher_' + st.replace(' ', '_')); }
    const orgs = await orgIdsOf(E, u), orgId = orgs[0]; if (!orgId) throw notFound('Business not found.');
    // what is being paid for: an assessment of this case's package, or a SCIE Monitor plan
    let c = null, product;
    if (b.caseId) { c = await D.prepare('SELECT * FROM cases WHERE id=? AND org_id=?').bind(String(b.caseId), orgId).first(); if (!c) throw notFound('Assessment not found.');
      if (c.status !== 'draft' || c.example) throw bad('This assessment has already been sent.'); product = c.package; }
    else { product = String(b.product || ''); if (product === 'monitor' && /^monitor-/.test(v.product)) product = v.product; } // the Billing page's Monitor box: the voucher names the plan
    if (v.product !== product) { await audit(E, ctx, 'voucher.refused', { org: orgId, detail: `${v.hint}: for ${v.product}, not ${product || 'nothing'}` }); throw bad(`This voucher is for ${(DEMO_PACKAGES[v.product] || {}).label || v.product}, not ${(CATALOG[product] || {}).name || 'this purchase'}.`, 'voucher_wrong_package'); }
    if (c && (await canSend(E, c, true)).ok) throw bad('This assessment is already paid for: you can send it.', 'already_paid');
    const P = CATALOG[product] || {}, monitor = P.grants === 'monitor' || /^monitor-/.test(product);
    if (monitor && await D.prepare("SELECT 1 FROM subscriptions WHERE org_id=? AND status IN ('active','past_due','trialing')").bind(orgId).first()) throw bad('This business already has a SCIE Monitor subscription.', 'already_subscribed');
    if (monitor && !(await hadDiagnostic(E, orgId))) throw bad(DIAGNOSTIC_FIRST, 'diagnostic_first'); // as for a paying customer: Monitor follows a Diagnostic
    const take = await D.prepare('UPDATE vouchers SET uses=uses+1 WHERE id=? AND uses<max_uses AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>?) RETURNING id').bind(v.id, now()).first();
    if (!take) throw bad('That voucher has already been used.', 'voucher_used_up');
    const t = now(), oid = id('ord_'), mode = monitor ? 'subscription' : P.mode === 'subscription' ? 'manual' : 'payment';
    await D.prepare("UPDATE orgs SET demo=COALESCE(demo,'fresh'), demo_package=COALESCE(demo_package,?) WHERE id=?").bind(product, orgId).run(); // a business that used a voucher is a demonstration
    await D.prepare("INSERT INTO orders (id,org_id,user_id,product,mode,status,amount_pence,currency,provider,provider_payment,created_at,updated_at,case_id,test) VALUES (?,?,?,?,?,'pending',0,'gbp','demo-voucher',?,?,?,?,1)")
      .bind(oid, orgId, u.id, product, mode, 'voucher ' + v.hint, t, t, c ? c.id : null).run();
    const o = await D.prepare('SELECT * FROM orders WHERE id=?').bind(oid).first();
    await paidOrder(E, o, { amount: 0, currency: 'gbp', caseId: c ? c.id : null }); // the same code as a payment Stripe confirms
    if (monitor) { // a demonstration subscription: one paid period, set not to renew, never sent to Stripe
      const len = product === 'monitor-annual' ? 365 : 30, end = new Date(Date.now() + len * 864e5).toISOString(), sid = 'demo_sub_' + oid.slice(4).toLowerCase();
      await D.prepare("INSERT INTO subscriptions (id,org_id,product,status,current_period_end,cancel_at_period_end,updated_at,paid_from,paid_until,anchor) VALUES (?,?,?,'active',?,1,?,?,?,?)").bind(sid, orgId, product, end, t, t, end, t).run();
      await D.prepare('UPDATE orders SET provider_subscription=? WHERE id=?').bind(sid, oid).run();
      await reconcile(E, await D.prepare('SELECT * FROM subscriptions WHERE id=?').bind(sid).first());
    } else if (P.mode === 'subscription') await grant(E, { org: orgId, order: oid, product, uses: P.uses || 1 }); // Quarterly Stock Review: one review, as the owner grants it after agreeing terms
    await D.prepare('INSERT INTO voucher_redemptions (id,voucher_id,org_id,user_id,order_id,case_id,at) VALUES (?,?,?,?,?,?,?)').bind(id('vr_'), v.id, orgId, u.id, oid, c ? c.id : null, t).run();
    await audit(E, ctx, 'voucher.redeemed', { org: orgId, case: c ? c.id : null, detail: `${v.hint}: ${P.name || product}, order ${oid}` });
    return json({ ok: true, order: oid, product, productName: P.name || product });
  });
}
