// The one-time consultant set-up page (setup.html): posts to /api/setup, which needs the SETUP_TOKEN secret and refuses once a
// consultant account exists. Nothing is kept in the browser.
(function () {
  'use strict';
  const { api, msg, form, busy } = CG, f = document.getElementById('setup'), out = document.getElementById('setup-msg');
  f.addEventListener('submit', async e => {
    e.preventDefault(); const b = e.submitter, v = form(f); msg(out);
    if (v.password !== v.password2) return msg(out, 'The two passwords do not match.', 'err');
    busy(b, true);
    try { await api('/api/setup', { method: 'POST', body: { token: v.token, name: v.name, email: v.email, password: v.password } }); f.reset();
      msg(out, 'Done. Sign in now and set up two-step sign-in.', 'ok'); setTimeout(() => { location.href = 'index.html'; }, 2500); }
    catch (err) { msg(out, err.message, 'err'); } finally { busy(b, false); }
  });
})();
