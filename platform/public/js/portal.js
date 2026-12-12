// Customer dashboard: assessments, secure upload, shared links, checking and matching, reports, messages, account.
(function () {
  'use strict';
  const { api, esc, date, dateTime, size, STATUS, STEPS, msg, form, busy } = CG, view = document.getElementById('view');
  let me = null, cache = {}; // cache: parsed files of the open assessment, kept in memory only
  const TYPES = { support: 'Support', 'follow-up': 'Follow-up work', deletion: 'Delete my data', question: 'Question' };
  const PKG = { 'health-check': 'Free Health Check', 'diagnostic-stock': 'SCIE Diagnostic: Stock', 'diagnostic-manufacturing': 'SCIE Diagnostic: Manufacturing',
    'quarterly-stock': 'Quarterly Stock Review: Stock', 'quarterly-manufacturing': 'Quarterly Stock Review: Manufacturing', 'findings-review': 'Findings Review', 'custom': 'Custom Support' };

  function nav() {
    document.getElementById('topnav').innerHTML = `<a href="#/">Assessments</a><a href="#/messages">Messages</a><a href="#/account">Account</a><button type="button" class="cg-link" id="out">Sign out</button>`;
    document.getElementById('out').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = 'index.html'; };
  }
  function banners() {
    let h = '';
    if (!me.user.emailVerified) h += `<div class="cg-banner">Please confirm your email address using the link we sent you. <button type="button" class="cg-link" id="resend">Send the link again</button> <span id="resend-msg"></span></div>`;
    if (!me.user.termsAccepted) h += `<form class="cg-banner" id="terms"><label><input type="checkbox" name="accept" required> I have read and accept the <a href="terms.html" target="_blank" rel="noopener">engagement terms and data-handling statement</a> (version ${esc(me.user.termsVersion)}).</label> <button class="cg-btn cg-small">Accept</button></form>`;
    return h;
  }
  function wireBanners() {
    const r = document.getElementById('resend'); if (r) r.onclick = async () => { try { await api('/api/auth/resend-verification', { method: 'POST' }); msg(document.getElementById('resend-msg'), 'Sent.', 'ok'); } catch (e) { msg(document.getElementById('resend-msg'), e.message, 'err'); } };
    const t = document.getElementById('terms'); if (t) t.onsubmit = async e => { e.preventDefault(); await api('/api/auth/terms', { method: 'POST', body: { accept: true, version: me.user.termsVersion } }); me = await api('/api/auth/me'); route(); };
  }
  const badge = s => `<span class="cg-status cg-s-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
  function stepper(s) {
    if (s === 'closed' || s === 'not-proceeding') return `<p>${badge(s)}</p>`;
    const at = s === 'more-data' ? STEPS.indexOf('checking') : STEPS.indexOf(s);
    return `<ol class="cg-steps">${STEPS.map((x, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}">${esc(STATUS[x])}</li>`).join('')}</ol>`;
  }

  async function home() {
    const { cases } = await api('/api/cases');
    view.innerHTML = banners() + `<h1>Your assessments</h1>
      ${cases.length ? `<div class="cg-list">${cases.map(c => `<a class="cg-item" href="#/case/${esc(c.id)}"><strong>${esc(c.title)}</strong> ${badge(c.status)}<span class="cg-hint">${esc(c.packageName)} · ${esc(c.id)} · started ${date(c.createdAt)}</span></a>`).join('')}</div>` : '<p>You have no assessments yet.</p>'}
      <section class="cg-card"><h2>Start a new assessment</h2><form id="new"><label>Package <select name="package">${Object.entries(PKG).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
      <label>Name for this assessment (optional) <input name="title" maxlength="120" placeholder="For example: Stock review, December 2026"></label>
      ${me.orgs.length > 1 ? `<label>Business <select name="orgId">${me.orgs.map(o => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select></label>` : ''}
      <button class="cg-btn">Start</button><p class="cg-msg" id="new-msg"></p></form>
      <p class="cg-hint">Prices are confirmed in writing before any work starts. Starting an assessment commits you to nothing.</p></section>`;
    wireBanners();
    document.getElementById('new').onsubmit = async e => { e.preventDefault(); try { const r = await api('/api/cases', { method: 'POST', body: form(e.target) }); location.hash = '#/case/' + r.id; } catch (err) { msg(document.getElementById('new-msg'), err.message, 'err'); } };
  }

  async function casePage(id) {
    const d = await api('/api/cases/' + encodeURIComponent(id)), c = d.case;
    if (cache.id !== id) cache = { id, files: {} };
    const data = d.files.filter(f => f.kind !== 'report'), reports = d.files.filter(f => f.kind === 'report');
    const open = ['draft', 'submitted', 'checking', 'more-data'].includes(c.status), editable = ['draft', 'more-data'].includes(c.status);
    const live = data.filter(f => !f.deletedAt);
    view.innerHTML = banners() + `<p><a href="#/">‹ All assessments</a></p><h1>${esc(c.title)}</h1><p class="cg-hint">${esc(c.packageName)} · ${esc(c.id)}</p>${stepper(c.status)}
      ${c.status === 'more-data' && c.statusNote ? `<div class="cg-banner"><strong>We need a little more:</strong> ${esc(c.statusNote)}</div>` : ''}
      ${reports.length ? `<section class="cg-card"><h2>Your reports</h2><ul class="cg-files">${reports.map(f => `<li><a href="/api/cases/${esc(c.id)}/files/${esc(f.id)}/download">${esc(f.name)}</a> <span class="cg-hint">released ${date(f.releasedAt)}</span></li>`).join('')}</ul>
        <p class="cg-hint">Want to go through it together, or book the next review? <a href="#" data-req="follow-up">Ask for follow-up work</a>.</p></section>` : ''}
      ${open ? `<section class="cg-card"><h2>1. Send your files</h2>
        <p>Excel (.xlsx, .xls) or CSV, up to 50 MB each. Send whatever your system exports; the <a href="/resources/data-requirements-guide.html" target="_blank" rel="noopener">data guide</a> explains what helps.</p>
        <label class="cg-drop" id="drop"><input type="file" id="pick" multiple accept=".xlsx,.xls,.xlsm,.csv"><span>Choose files, or drop them here</span></label>
        <div id="up"></div>
        <details class="cg-more"><summary>Share from OneDrive, SharePoint or Google Drive instead</summary>
          <form id="link"><label>Sharing link to one file <input name="url" type="url" required placeholder="https://…"></label><button class="cg-btn cg-small">Add link</button></form>
          <p class="cg-hint">Set the file's sharing to "Anyone with the link can view" so we can collect it, then switch sharing off once the file shows below. Links that need a sign-in are kept, and we will contact you.</p><p class="cg-msg" id="link-msg"></p></details></section>` : ''}
      <section class="cg-card"><h2>${open ? '2. ' : ''}Files</h2>${data.length ? `<table class="cg-table"><thead><tr><th>File</th><th>Size</th><th>From</th><th>Added</th><th></th></tr></thead><tbody>${data.map(f => `<tr class="${f.deletedAt ? 'cg-gone' : ''}"><td>${f.kind === 'link' ? esc(f.name) + `<br><span class="cg-hint">${esc(f.linkNote || '')}</span>` : f.deletedAt ? esc(f.name) : `<a href="/api/cases/${esc(c.id)}/files/${esc(f.id)}/download">${esc(f.name)}</a>`}${f.profile ? `<br><span class="cg-hint">${f.profile.sheets.map(s => `${esc(s.name)}: ${s.rows} rows, ${s.columns} columns`).join('; ')}</span>` : ''}</td>
          <td>${size(f.size)}</td><td>${esc(f.source)}</td><td>${f.deletedAt ? 'Deleted ' + date(f.deletedAt) : date(f.uploadedAt)}</td><td>${editable && !f.deletedAt ? `<button type="button" class="cg-link" data-del="${esc(f.id)}">Remove</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p>No files yet.</p>'}
        ${c.dataDeletedAt ? `<p class="cg-hint">Data files deleted on ${date(c.dataDeletedAt)}, as agreed.</p>` : c.deleteDataBy ? `<p class="cg-hint">Your data files will be deleted on ${date(c.deleteDataBy)}, as agreed.</p>` : ''}</section>
      ${open && live.some(f => f.kind === 'data') ? `<section class="cg-card"><h2>3. Check and match your columns</h2><p>We read your files in your browser and suggest which of your columns hold each item SCIE uses. Please check the suggestions; it saves time and avoids misunderstandings.</p>
        <button type="button" class="cg-btn" id="check">Check my files</button><div id="match"></div><div id="result"></div></section>` : ''}
      ${editable ? `<section class="cg-card"><h2>4. Send for assessment</h2><form id="submit"><label>Anything we should know? (optional) <textarea name="message" maxlength="2000" rows="3"></textarea></label><button class="cg-btn"${live.length ? '' : ' disabled'}>Send for assessment</button><p class="cg-msg" id="submit-msg"></p></form></section>` : ''}
      <section class="cg-card"><h2>Messages about this assessment</h2>${d.requests.map(q => `<div class="cg-req"><strong>${esc(TYPES[q.type])}</strong> <span class="cg-hint">${dateTime(q.createdAt)}</span><p>${esc(q.message)}</p>${q.response ? `<p class="cg-reply"><strong>Reply:</strong> ${esc(q.response)}</p>` : '<p class="cg-hint">Awaiting reply</p>'}</div>`).join('') || '<p class="cg-hint">None yet.</p>'}
        <form id="req"><label>Type <select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>Message <textarea name="message" required maxlength="4000" rows="3"></textarea></label><button class="cg-btn cg-small">Send message</button><p class="cg-msg" id="req-msg"></p></form></section>
      <section class="cg-card"><h2>History</h2><ul class="cg-timeline">${d.timeline.map(e => `<li><span class="cg-hint">${dateTime(e.at)}</span> ${esc(EVENT[e.action] || e.action)}${e.action === 'case.status' && e.detail ? ': ' + esc(STATUS[e.detail] || e.detail) : ''}</li>`).join('')}</ul></section>`;
    wireBanners(); wireCase(c, d);
  }
  const EVENT = { 'case.created': 'Assessment started', 'case.submitted': 'Data sent for assessment', 'file.uploaded': 'File uploaded', 'link.added': 'Shared link added',
    'link.fetched': 'File collected from a shared link', 'file.removed': 'File removed', 'mapping.saved': 'Column matching saved', 'case.status': 'Status changed',
    'report.released': 'Report released', 'case.files.deleted': 'Data files deleted', 'request.created': 'Message sent', 'request.answered': 'Reply received' };

  function upload(caseId, file, onProgress) {
    return new Promise((res, rej) => { const x = new XMLHttpRequest();
      x.open('POST', `/api/cases/${encodeURIComponent(caseId)}/files?name=${encodeURIComponent(file.name)}`); x.setRequestHeader('X-CG-Request', '1');
      x.upload.onprogress = e => e.lengthComputable && onProgress(Math.round(100 * e.loaded / e.total));
      x.onload = () => { let d = null; try { d = JSON.parse(x.responseText); } catch (e) { /* */ } x.status < 300 ? res(d) : rej(new Error((d && d.error) || 'Upload failed.')); };
      x.onerror = () => rej(new Error('The connection was interrupted. Please try again.')); x.send(file); });
  }
  async function sendFiles(c, list) {
    const box = document.getElementById('up');
    for (const file of list) {
      const row = document.createElement('p'); row.className = 'cg-msg'; box.appendChild(row); row.textContent = `${file.name}: checking…`;
      try {
        if (file.size > 50 * 1048576) throw new Error('larger than 50 MB. Split it, or send a sharing link.');
        const buf = await file.arrayBuffer(); let prof = null;
        try { prof = CGIntake.profile(file.name, buf); } catch (e) { throw new Error(e.message.replace(file.name + ': ', '')); }
        const r = await upload(c.id, file, p => { row.textContent = `${file.name}: uploading ${p}%`; });
        await api(`/api/cases/${encodeURIComponent(c.id)}/files/${r.id}/profile`, { method: 'POST', body: { profile: prof } });
        cache.files[r.id] = { name: r.name, buf };
        msg(row, `${file.name}: received (${prof.sheets.map(s => `${s.name}: ${s.rows} rows`).join(', ')})${r.duplicateOf ? `. This is the same as ${r.duplicateOf}, already sent.` : ''}`, 'ok');
      } catch (e) { msg(row, `${file.name}: ${e.message}`, 'err'); }
    }
    setTimeout(() => casePage(c.id), 900);
  }
  async function loadFiles(c, d) {
    const out = [];
    for (const f of d.files.filter(f => f.kind === 'data' && !f.deletedAt)) {
      if (!cache.files[f.id]) { const r = await fetch(`/api/cases/${encodeURIComponent(c.id)}/files/${f.id}/download`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(`${f.name} could not be read.`); cache.files[f.id] = { name: f.name, buf: await r.arrayBuffer() }; }
      out.push(cache.files[f.id]);
    }
    return out;
  }
  function showResult(el, v) {
    el.innerHTML = `${v.ok ? '<p class="cg-msg cg-ok">Everything SCIE needs is matched.</p>' : '<p class="cg-msg cg-err">Some items need your attention:</p>'}
      ${v.errors.length ? `<ul class="cg-err-list">${v.errors.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${v.warnings.length ? `<details open><summary>Points to check (${v.warnings.length})</summary><ul>${v.warnings.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}
      ${v.info && v.info.length ? `<details><summary>Notes (${v.info.length})</summary><ul>${v.info.map(x => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}`;
  }
  function wireCase(c, d) {
    document.querySelectorAll('[data-req]').forEach(a => a.onclick = e => { e.preventDefault(); const f = document.getElementById('req'); f.type.value = a.dataset.req; f.message.focus(); });
    const pick = document.getElementById('pick'), drop = document.getElementById('drop');
    if (pick) { pick.onchange = () => { sendFiles(c, [...pick.files]); pick.value = ''; };
      drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('over'); }); drop.addEventListener('dragleave', () => drop.classList.remove('over'));
      drop.addEventListener('drop', e => { e.preventDefault(); drop.classList.remove('over'); sendFiles(c, [...e.dataTransfer.files]); }); }
    const lf = document.getElementById('link'); if (lf) lf.onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b, true);
      try { const r = await api(`/api/cases/${encodeURIComponent(c.id)}/links`, { method: 'POST', body: form(e.target) });
        msg(document.getElementById('link-msg'), r.fetched ? `Collected ${r.name} (${size(r.size)}). You can switch sharing off now.` : r.note, r.fetched ? 'ok' : 'err'); setTimeout(() => casePage(c.id), 1500);
      } catch (err) { msg(document.getElementById('link-msg'), err.message, 'err'); } finally { busy(b, false); } };
    document.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Remove this file? It is deleted from our storage.')) return; await api(`/api/cases/${encodeURIComponent(c.id)}/files/${b.dataset.del}`, { method: 'DELETE' }); delete cache.files[b.dataset.del]; casePage(c.id); });
    const ck = document.getElementById('check'); if (ck) ck.onclick = async () => {
      busy(ck, true); const res = document.getElementById('result');
      try { const files = await loadFiles(c, d), { wb, sources } = CGIntake.combine(files);
        if (CGIntake.exact(wb) && files.length === 1) { res.innerHTML = '<p class="cg-msg cg-ok">Your file already uses the SCIE layout. Nothing to match.</p>'; await api(`/api/cases/${encodeURIComponent(c.id)}/mapping`, { method: 'PUT', body: { plan: [], result: { ok: true, exact: true, errors: [], warnings: [] } } }); return; }
        const saved = d.mapping && d.mapping.plan && d.mapping.plan.length ? d.mapping : null, p = CGIntake.plan(wb, saved, c.package), m = CGIntake.matcher(document.getElementById('match'), wb, p, saved && saved.result && saved.result.opts ? saved.result.opts : CGIntake.defaultOpts(c.package));
        res.innerHTML = `<p class="cg-hint">Read ${sources.length} file${sources.length > 1 ? 's' : ''}: ${sources.map(s => esc(s.file)).join(', ')}.</p><button type="button" class="cg-btn" id="save">Check and save matching</button><div id="vres"></div>`;
        document.getElementById('save').onclick = async () => { const v = m.check(), sum = Object.assign(CGIntake.summary(v), { opts: m.opts, files: sources.map(s => s.file) });
          showResult(document.getElementById('vres'), v); await api(`/api/cases/${encodeURIComponent(c.id)}/mapping`, { method: 'PUT', body: { plan: m.plan, result: sum } });
          document.getElementById('vres').insertAdjacentHTML('beforeend', '<p class="cg-hint">Saved. You can come back and change it until you send the assessment.</p>'); };
        if (d.mapping && d.mapping.result && !d.mapping.result.exact) showResult(document.getElementById('vres'), d.mapping.result);
      } catch (e) { res.innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p>`; } finally { busy(ck, false); } };
    const sf = document.getElementById('submit'); if (sf) sf.onsubmit = async e => { e.preventDefault(); const b = e.submitter; busy(b, true);
      try { await api(`/api/cases/${encodeURIComponent(c.id)}/submit`, { method: 'POST', body: form(e.target) }); casePage(c.id); } catch (err) { msg(document.getElementById('submit-msg'), err.message, 'err'); busy(b, false); } };
    document.getElementById('req').onsubmit = async e => { e.preventDefault(); const f = form(e.target); f.caseId = c.id;
      try { await api('/api/requests', { method: 'POST', body: f }); casePage(c.id); } catch (err) { msg(document.getElementById('req-msg'), err.message, 'err'); } };
  }

  async function messages() {
    const { requests } = await api('/api/requests');
    view.innerHTML = `<h1>Messages</h1>${requests.map(q => `<div class="cg-req"><strong>${esc(TYPES[q.type])}</strong> ${q.caseId ? `<a href="#/case/${esc(q.caseId)}">${esc(q.caseId)}</a>` : ''} <span class="cg-hint">${dateTime(q.createdAt)}</span><p>${esc(q.message)}</p>${q.response ? `<p class="cg-reply"><strong>Reply:</strong> ${esc(q.response)}</p>` : '<p class="cg-hint">Awaiting reply</p>'}</div>`).join('') || '<p>No messages yet.</p>'}
      <section class="cg-card"><h2>New message</h2><form id="req"><label>Type <select name="type">${Object.entries(TYPES).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>Message <textarea name="message" required maxlength="4000" rows="4"></textarea></label><button class="cg-btn">Send</button><p class="cg-msg" id="req-msg"></p></form></section>`;
    document.getElementById('req').onsubmit = async e => { e.preventDefault(); try { await api('/api/requests', { method: 'POST', body: form(e.target) }); messages(); } catch (err) { msg(document.getElementById('req-msg'), err.message, 'err'); } };
  }

  async function account() {
    const u = me.user;
    view.innerHTML = banners() + `<h1>Account</h1><section class="cg-card"><p><strong>${esc(u.name)}</strong><br>${esc(u.email)}${u.emailVerified ? '' : ' (not yet confirmed)'}</p><p>Business: ${me.orgs.map(o => esc(o.name)).join(', ')}</p></section>
      <section class="cg-card"><h2>Change password</h2><form id="pw"><label>Current password <input type="password" name="current" autocomplete="current-password" required></label><label>New password <input type="password" name="password" autocomplete="new-password" minlength="12" required></label><button class="cg-btn">Change password</button><p class="cg-msg" id="pw-msg"></p></form></section>
      <section class="cg-card"><h2>Two-step sign-in</h2>${u.mfaEnabled ? `<p>On. You enter a code from your authenticator app when you sign in.</p><form id="mfa-off"><label>Password <input type="password" name="password" required></label><button class="cg-btn cg-ghost">Turn off</button><p class="cg-msg" id="mfa-msg"></p></form>`
        : `<p>Recommended. Adds a code from an authenticator app (Google Authenticator, Microsoft Authenticator or similar) when you sign in.</p><button type="button" class="cg-btn" id="mfa-on">Set up</button><div id="mfa-set"></div>`}</section>`;
    wireBanners();
    document.getElementById('pw').onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/password', { method: 'POST', body: form(e.target) }); e.target.reset(); msg(document.getElementById('pw-msg'), 'Password changed. Other devices have been signed out.', 'ok'); } catch (err) { msg(document.getElementById('pw-msg'), err.message, 'err'); } };
    const on = document.getElementById('mfa-on'); if (on) on.onclick = () => mfaSetup(document.getElementById('mfa-set'), async () => { me = await api('/api/auth/me'); account(); });
    const off = document.getElementById('mfa-off'); if (off) off.onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/mfa/disable', { method: 'POST', body: form(e.target) }); me = await api('/api/auth/me'); account(); } catch (err) { msg(document.getElementById('mfa-msg'), err.message, 'err'); } };
  }
  async function mfaSetup(el, done) {
    const s = await api('/api/auth/mfa/setup', { method: 'POST' });
    el.innerHTML = `<ol><li>In your authenticator app, add an account by entering this key: <code class="cg-key">${esc(s.secret.replace(/(.{4})/g, '$1 ').trim())}</code> (time-based).</li><li>Enter the 6-digit code it shows:</li></ol><form id="mfa-en"><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required aria-label="Code"> <button class="cg-btn cg-small">Turn on</button><p class="cg-msg" id="mfa-en-msg"></p></form>`;
    document.getElementById('mfa-en').onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/mfa/enable', { method: 'POST', body: form(e.target) }); done(); } catch (err) { msg(document.getElementById('mfa-en-msg'), err.message, 'err'); } };
  }
  window.CGMfaSetup = mfaSetup;

  async function route() {
    const h = location.hash || '#/'; let m;
    try {
      if ((m = h.match(/^#\/case\/([\w-]+)$/))) await casePage(m[1]);
      else if (h === '#/messages') await messages(); else if (h === '#/account') await account(); else await home();
    } catch (e) { if (e.status === 401) location.href = 'index.html'; else view.innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p><p><a href="#/">Back</a></p>`; }
  }
  (async () => {
    try { me = await api('/api/auth/me'); } catch (e) { me = { user: null }; }
    if (!me.user || me.mfaPending) { location.href = 'index.html'; return; }
    if (me.user.role === 'admin') { location.href = 'admin.html'; return; }
    nav(); addEventListener('hashchange', route); route();
  })();
})();
