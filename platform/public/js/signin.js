// Sign in, register and forgotten password (index.html), and the one-time-link pages (verify, reset, invite).
(function () {
  'use strict';
  const { api, msg, form, busy, token } = CG, $ = id => document.getElementById(id);
  const go = u => { location.href = u.role === 'admin' ? 'admin.html' : 'dashboard.html'; };
  function tabs() {
    document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
      document.querySelectorAll('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b ? 'true' : 'false'));
      document.querySelectorAll('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== b.dataset.tab; });
    }));
  }
  async function index() {
    tabs();
    try { const me = await api('/api/auth/me'); if (me.user && !me.mfaPending) return go(me.user); if (me.mfaPending) showMfa(); } catch (e) { /* not signed in */ }
    $('login').addEventListener('submit', async e => {
      e.preventDefault(); const b = e.submitter; busy(b, true); msg($('login-msg'));
      try { const r = await api('/api/auth/login', { method: 'POST', body: form(e.target) });
        if (r.mfaRequired) return showMfa();
        const me = await api('/api/auth/me'); go(me.user);
      } catch (err) { msg($('login-msg'), err.message, 'err'); } finally { busy(b, false); }
    });
    $('mfa').addEventListener('submit', async e => {
      e.preventDefault(); const b = e.submitter; busy(b, true);
      try { await api('/api/auth/mfa', { method: 'POST', body: form(e.target) }); go((await api('/api/auth/me')).user); }
      catch (err) { msg($('mfa-msg'), err.message, 'err'); } finally { busy(b, false); }
    });
    $('register').addEventListener('submit', async e => {
      e.preventDefault(); const b = e.submitter, f = form(e.target); busy(b, true); msg($('register-msg'));
      if (f.password !== f.password2) { busy(b, false); return msg($('register-msg'), 'The two passwords do not match.', 'err'); }
      try { const r = await api('/api/auth/register', { method: 'POST', body: f }); e.target.reset(); msg($('register-msg'), r.message, 'ok'); }
      catch (err) { msg($('register-msg'), err.message, 'err'); } finally { busy(b, false); }
    });
    $('forgot').addEventListener('submit', async e => {
      e.preventDefault(); const b = e.submitter; busy(b, true);
      try { const r = await api('/api/auth/forgot', { method: 'POST', body: form(e.target) }); msg($('forgot-msg'), r.message, 'ok'); }
      catch (err) { msg($('forgot-msg'), err.message, 'err'); } finally { busy(b, false); }
    });
  }
  function showMfa() { $('signin-box').hidden = true; $('mfa-box').hidden = false; $('mfa').querySelector('input').focus(); }
  async function verify() {
    try { await api('/api/auth/verify', { method: 'POST', body: { token: token() } }); msg($('out'), 'Thank you. Your email address is confirmed. You can now send data for your assessment.', 'ok'); }
    catch (err) { msg($('out'), err.message, 'err'); }
    history.replaceState(null, '', location.pathname);
  }
  function reset() {
    const t = token(); history.replaceState(null, '', location.pathname);
    $('reset').addEventListener('submit', async e => {
      e.preventDefault(); const f = form(e.target), b = e.submitter; if (f.password !== f.password2) return msg($('out'), 'The two passwords do not match.', 'err');
      busy(b, true); try { await api('/api/auth/reset', { method: 'POST', body: { token: t, password: f.password } }); e.target.hidden = true; msg($('out'), 'Your password has been changed. You can now sign in.', 'ok'); }
      catch (err) { msg($('out'), err.message, 'err'); } finally { busy(b, false); }
    });
  }
  function invite() {
    const t = token(); history.replaceState(null, '', location.pathname);
    $('invite').addEventListener('submit', async e => {
      e.preventDefault(); const f = form(e.target), b = e.submitter; if (f.password !== f.password2) return msg($('out'), 'The two passwords do not match.', 'err');
      busy(b, true); try { const r = await api('/api/auth/invite/accept', { method: 'POST', body: { token: t, name: f.name, password: f.password } }); e.target.hidden = true; msg($('out'), `Your account (${r.email}) is ready. You can now sign in.`, 'ok'); }
      catch (err) { msg($('out'), err.message, 'err'); } finally { busy(b, false); }
    });
  }
  const page = document.body.dataset.page; ({ index, verify, reset, invite })[page]();
})();
