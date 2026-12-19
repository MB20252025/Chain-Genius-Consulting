// Consultant admin area: every customer and assessment, data handling, reports, requests, retention, outbox and audit.
(function () {
  'use strict';
  const { api, esc, date, dateTime, size, STATUS, msg, form, busy } = CG, view = document.getElementById('view');
  let me = null;
  const PKG = { 'health-check': 'Free Health Check', 'diagnostic-stock': 'SCIE Diagnostic: Stock', 'diagnostic-manufacturing': 'SCIE Diagnostic: Manufacturing',
    'quarterly-stock': 'Quarterly Stock Review: Stock', 'quarterly-manufacturing': 'Quarterly Stock Review: Manufacturing', 'custom': 'Custom Support' };
  const QKIND = { 'build-failed': 'Report failed', matching: 'Matching', data: 'Data', review: 'Review', release: 'Release', building: 'Preparing' };
  const RSTATUS = { draft: 'Draft', approved: 'Approved (frozen)', released: 'Released', superseded: 'Superseded', withdrawn: 'Withdrawn', deleted: 'Deleted' };
  const badge = s => `<span class="cg-status cg-s-${esc(s)}">${esc(STATUS[s] || s)}</span>`;
  const enc = encodeURIComponent;
  function nav() {
    document.getElementById('topnav').innerHTML = ['#/|Work', '#/business|Business', '#/payments|Payments', '#/prices|Prices', '#/system|System', '#/customers|Customers', '#/showcase|Showcase', '#/headings|Headings', '#/requests|Requests', '#/retention|Retention', '#/outbox|Outbox', '#/audit|Audit', '#/account|Account']
      .map(x => { const [h, t] = x.split('|'); return `<a href="${h}">${t}</a>`; }).join('') + '<button type="button" class="cg-link" id="out">Sign out</button>';
    document.getElementById('out').onclick = async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = 'index.html'; };
  }
  const caseRow = c => `<tr><td><a href="#/case/${esc(c.id)}">${esc(c.id)}</a></td><td>${esc(c.orgName || '')}</td><td>${esc(c.title)}${c.upgradedFrom ? ' <span class="cg-tag">Upgraded from Health Check</span>' : ''}</td><td>${badge(c.status)}</td><td>${date(c.updatedAt)}</td></tr>`;
  const caseTable = cs => cs.length ? `<table class="cg-table"><thead><tr><th>Case</th><th>Customer</th><th>Assessment</th><th>Status</th><th>Updated</th></tr></thead><tbody>${cs.map(caseRow).join('')}</tbody></table>` : '<p class="cg-hint">None.</p>';

  async function work() {
    const o = await api('/api/admin/overview'), r = o.retention;
    view.innerHTML = `<h1>Work</h1><div class="cg-kpis">${['submitted', 'checking', 'more-data', 'analysing', 'report-ready'].map(s => `<div><strong>${(o.byStatus.find(x => x.status === s) || { n: 0 }).n}</strong>${esc(STATUS[s])}</div>`).join('')}
      <div><strong>${o.openRequests}</strong><a href="#/requests">Open requests</a></div><div><strong>${o.outboxUnsent}</strong><a href="#/outbox">Emails to send</a></div></div>
      ${o.email === 'manual' && o.outboxUnsent ? '<p class="cg-banner">No email provider is set up, so emails wait in the <a href="#/outbox">outbox</a> for you to send by hand.</p>' : ''}
      ${o.unverified ? `<p class="cg-hint">${o.unverified} customer account(s) have not confirmed their email yet (see Customers).</p>` : ''}
      <section class="cg-card"><h2>Needs you</h2>${o.queue && o.queue.length ? `<ul class="cg-queue">${o.queue.map(q => `<li class="cg-q-${esc(q.kind)}"><span class="cg-qk">${esc(QKIND[q.kind] || q.kind)}</span> <a href="#/case/${esc(q.caseId)}">${esc(q.title)}</a> <span class="cg-hint">${esc(q.orgName || '')}</span><br>${esc(q.text)} <strong>${esc(q.action)}</strong></li>`).join('')}</ul>` : '<p class="cg-hint">Nothing needs you. Profiling, matching suggestions, checks, analysis and draft reports run on their own; you are told when a draft is ready or something needs a decision.</p>'}
        <p class="cg-hint">Reports: ${o.reports === 'automatic' ? 'built automatically by SCIE when a customer sends a complete matching, then reviewed by you.' : 'automatic reports are not set up on this portal, so analyse in SCIE and upload the PDF.'}</p></section>
      <section class="cg-card"><h2>In progress</h2>${caseTable(o.work)}</section>
      <section class="cg-card"><h2>Retention</h2>${r.data.length ? `<p>Data deletions due within 7 days or held:</p><ul>${r.data.map(x => `<li><a href="#/case/${esc(x.id)}">${esc(x.id)}</a> ${esc(x.org)}: ${x.hold_reason ? 'held: ' + esc(x.hold_reason) : 'deleted automatically on ' + date(x.delete_data_by)}</li>`).join('')}</ul>` : '<p class="cg-hint">No data deletions due this week.</p>'}
        ${r.records.length ? `<p>Records past 12 months since last service: ${r.records.map(x => `<a href="#/customer/${esc(x.id)}">${esc(x.name)}</a>`).join(', ')}</p>` : ''}</section>
      <section class="cg-card"><h2>All assessments</h2><div id="all"></div></section>`;
    const { cases } = await api('/api/admin/cases'); document.getElementById('all').innerHTML = caseTable(cases);
  }

  async function customers() {
    const { orgs } = await api('/api/admin/orgs');
    view.innerHTML = `<h1>Customers</h1><table class="cg-table"><thead><tr><th>Business</th><th>Users</th><th>Assessments</th><th>Since</th><th>Status</th></tr></thead><tbody>${orgs.map(o => `<tr><td><a href="#/customer/${esc(o.id)}">${esc(o.name)}</a></td><td>${o.users}</td><td>${o.cases}</td><td>${date(o.created_at)}</td><td>${esc(o.status)}</td></tr>`).join('')}</tbody></table>
      <section class="cg-card"><h2>Add a customer</h2><form id="neworg"><label>Business name <input name="name" required maxlength="150"></label><label>Contact email (sends an invitation) <input name="email" type="email"></label><button class="cg-btn">Add customer</button><p class="cg-msg" id="neworg-msg"></p></form></section>`;
    document.getElementById('neworg').onsubmit = async e => { e.preventDefault(); try { const r = await api('/api/admin/orgs', { method: 'POST', body: form(e.target) }); location.hash = '#/customer/' + r.id; } catch (err) { msg(document.getElementById('neworg-msg'), err.message, 'err'); } };    view.insertAdjacentHTML('beforeend', await people());
    document.querySelectorAll('[data-uact]').forEach(b => b.onclick = async () => { if (b.dataset.uact === 'disable' && !confirm('Suspend this person? They are signed out and cannot sign in until restored.')) return;
      await api(`/api/admin/users/${enc(b.dataset.uid)}/${b.dataset.uact}`, { method: 'POST' }); customers(); });
  }
  async function customer(id) {
    const d = await api('/api/admin/orgs/' + enc(id)), o = d.org;
    view.innerHTML = `<p><a href="#/customers">‹ Customers</a></p><h1>${esc(o.name)}</h1><p class="cg-hint">${esc(o.id)} · since ${date(o.created_at)} · last service ${date(o.last_service_at) || 'none'} · ${esc(o.status)}</p>
      <section class="cg-card"><h2>People</h2><table class="cg-table"><tbody>${d.members.map(m => `<tr><td>${esc(m.name)}<br><span class="cg-hint">${esc(m.email)}</span></td><td>${m.email_verified_at ? 'Email confirmed' : `Not confirmed <button type="button" class="cg-link" data-u="verify:${esc(m.id)}">Mark confirmed</button>`}</td><td>${m.totp_enabled ? 'Two-step on' : 'Two-step off'}</td><td>${m.terms_version ? 'Terms ' + esc(m.terms_version) : 'Terms not accepted'}</td><td>${m.disabled_at ? `Disabled <button type="button" class="cg-link" data-u="enable:${esc(m.id)}">Enable</button>` : `<button type="button" class="cg-link" data-u="disable:${esc(m.id)}">Disable</button>`}</td></tr>`).join('')}</tbody></table>
        <form id="inv" class="cg-inline"><input name="email" type="email" required placeholder="email@business.co.uk" aria-label="Email to invite"> <button class="cg-btn cg-small">Invite someone</button> <span class="cg-msg" id="inv-msg"></span></form></section>
      <section class="cg-card"><h2>Assessments</h2>${caseTable(d.cases.map(c => Object.assign(c, { orgName: o.name })))}
        <form id="newcase" class="cg-inline"><select name="package" aria-label="Package">${Object.entries(PKG).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select> <input name="title" placeholder="Title (optional)" aria-label="Title"> <button class="cg-btn cg-small">Start assessment</button></form></section>
      <section class="cg-card"><h2>Record a purchase paid another way</h2><p class="cg-hint">For an invoice paid by bank transfer: gives the customer uses of a package, recorded as a manual order.</p>
        <form id="grant" class="cg-inline"><select name="product" aria-label="Package">${Object.entries(PKG).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}<option value="consultant-review">Consultant review and commentary</option><option value="findings-review">Findings Review</option></select> <input name="uses" type="number" min="1" max="52" value="1" aria-label="Uses"> <button class="cg-btn cg-small">Record</button> <span class="cg-msg" id="grant-msg"></span></form></section>
      <section class="cg-card"><h2>Requests</h2>${d.requests.map(q => `<p><strong>${esc(q.type)}</strong> ${esc(q.status)} · ${dateTime(q.created_at)}<br>${esc(q.message)}</p>`).join('') || '<p class="cg-hint">None.</p>'}</section>
      <details class="cg-card cg-danger"><summary>Delete all records for this customer</summary><p>Deletes every data file and report in storage for all their assessments, closes the account and records the deletion. Use at the end of the 12-month retention period or on request.</p>
        <form id="delorg"><label>Reason <input name="reason" required maxlength="300"></label><label>Type <code>${esc(o.id)}</code> to confirm <input name="confirm" required></label><button class="cg-btn cg-danger-btn">Delete all records</button><p class="cg-msg" id="delorg-msg"></p></form></details>`;
    document.querySelectorAll('[data-u]').forEach(b => b.onclick = async () => { const [a, u] = b.dataset.u.split(':'); await api(`/api/admin/users/${enc(u)}/${a}`, { method: 'POST' }); customer(id); });
    document.getElementById('inv').onsubmit = async e => { e.preventDefault(); try { await api(`/api/admin/orgs/${enc(id)}/invite`, { method: 'POST', body: form(e.target) }); msg(document.getElementById('inv-msg'), 'Invitation in the outbox.', 'ok'); e.target.reset(); } catch (err) { msg(document.getElementById('inv-msg'), err.message, 'err'); } };
    document.getElementById('grant').onsubmit = async e => { e.preventDefault(); const f = form(e.target); f.uses = +f.uses; try { await api(`/api/admin/orgs/${enc(id)}/entitlements`, { method: 'POST', body: f }); msg(document.getElementById('grant-msg'), 'Recorded.', 'ok'); } catch (err) { msg(document.getElementById('grant-msg'), err.message, 'err'); } };
    document.getElementById('newcase').onsubmit = async e => { e.preventDefault(); const f = form(e.target); f.orgId = id; const r = await api('/api/admin/cases', { method: 'POST', body: f }); location.hash = '#/case/' + r.id; };
    document.getElementById('delorg').onsubmit = async e => { e.preventDefault(); if (!confirm('Delete every file and report for this customer? This cannot be undone.')) return; try { await api(`/api/admin/orgs/${enc(id)}/delete-records`, { method: 'POST', body: form(e.target) }); customer(id); } catch (err) { msg(document.getElementById('delorg-msg'), err.message, 'err'); } };
  }

  async function fetchFiles(c, files) {
    const out = []; for (const f of files) { const r = await fetch(`/api/cases/${enc(c.id)}/files/${enc(f.id)}/download`, { credentials: 'same-origin' }); if (!r.ok) throw new Error(f.name + ' could not be read.'); out.push({ name: f.name, buf: await r.arrayBuffer() }); }
    return out;
  }
  async function analyse(c, d) {
    const files = d.files.filter(f => f.kind === 'data' && !f.deletedAt && f.checkStatus !== 'unreadable'); if (!files.length) throw new Error('No data files to analyse.');
    await CGIntake.openInScie(c.id, d.org.name, await fetchFiles(c, files), d.mapping);
    await api(`/api/admin/cases/${enc(c.id)}/notes`, { method: 'POST', body: { text: `Opened in SCIE (${files.length} file${files.length > 1 ? 's' : ''}).` } });
  }
  // what the consultant reviews before approving: every finding in the built report, urgent first; the reseller findings apart
  function reviewList(f) {
    const s = f.summary, act = (s.findings || []).filter(x => /^Act/.test(x.tier)), rest = (s.findings || []).filter(x => !/^Act/.test(x.tier));
    const li = x => `<li><span class="cg-qk">${esc(x.tier)}</span> ${esc(x.title)} <span class="cg-hint">${esc(x.impact || '')}${x.confidence ? ' · data confidence ' + esc(x.confidence) : ''}${x.status ? ' · ' + esc(x.status) : ''}</span></li>`;
    const qc = s.qc, qcBox = qc ? `<p class="cg-qc cg-qc-${esc(qc.level)}"><strong>Automatic quality check: ${esc(qc.level.toUpperCase())}</strong>${qc.rules.length ? '</p><ul>' + qc.rules.map(r => `<li><code>${esc(r.id)}</code> ${esc(r.text)}</li>`).join('') + '</ul>' : ' every release rule passed.</p>'}${qc.evidence ? `<details><summary>Evidence for this decision (rules ${esc(qc.version || 'earlier')})</summary><p class="cg-hint">${Object.entries(qc.evidence).filter(([, v]) => v !== null && !(Array.isArray(v) && !v.length)).map(([k, v]) => `${esc(EVID[k] || k)}: <strong>${esc(Array.isArray(v) ? v.join('; ') : String(v).replace(/T00:00:00(\.000)?Z$/, ''))}</strong>`).join(' · ')}</p></details>` : ''}` : '';
    return `${qcBox}<details class="cg-box" open><summary>Findings to review: ${act.length} to act on, ${rest.length} more</summary><ul class="cg-queue">${act.map(li).join('')}</ul>${rest.length ? `<details><summary>The other ${rest.length}</summary><ul>${rest.map(li).join('')}</ul></details>` : ''}
      ${s.resale ? `<p class="cg-hint">Reseller section: ${s.resale.products} products from ${s.resale.lines} purchase-order lines (${s.resale.open} open); ${s.resale.actNow} to reorder now${s.resale.notAssessed ? `, ${s.resale.notAssessed} not assessed` : ''}.</p>` : ''}
      ${(s.notes || []).concat(s.pageErrors || []).length ? `<p class="cg-msg cg-err">${(s.notes || []).concat(s.pageErrors || []).map(esc).join('<br>')}</p>` : ''}
      <p class="cg-hint">Sections: ${(s.sections || []).map(esc).join(' · ')}. Built ${dateTime(f.builtAt)}.</p></details>`;
  }
  // Business (13 Dec 2026): customers, work, quality, automation and money
  async function business() {
    const b = await api('/api/admin/business'), money = b.revenue.map(m => `<tr><td>${esc(m.month)}</td><td>${esc((m.currency || '').toUpperCase())} ${(m.pence / 100).toFixed(2)}</td><td>${m.n} orders</td></tr>`).join('');
    const rel = Object.fromEntries(b.releases30.map(x => [x.release_mode || 'consultant', x.n])), qc = Object.fromEntries(b.quality30.map(x => [x.qc_level || 'none', x.n]));
    view.innerHTML = `<h1>Business</h1><div class="cg-kpis"><div><strong>${b.payingCustomers}</strong>Paying customers (showcase excluded)</div><div><strong>${b.customers}</strong>Customers (${b.newCustomers30} new in 30 days)</div><div><strong>${b.assessments30}</strong>Assessments sent, 30 days</div>
      <div><strong>${rel.automatic || 0} / ${rel.consultant || 0}</strong>Reports released automatically / by you, 30 days</div><div><strong>${b.turnaroundDays90 == null ? '–' : b.turnaroundDays90 + ' days'}</strong>Average from sending to report (90 days)</div>
      <div><strong>${qc.green || 0} · ${qc.amber || 0} · ${qc.red || 0}</strong>Green · Amber · Red, 30 days</div><div><strong>${b.buildsWaiting} / ${b.buildsFailed30}</strong>Builds waiting / failed (30 days)</div>
      <div><strong>${b.subscriptionsActive}</strong>Active subscriptions</div><div><strong>${b.usesUnspent}</strong>Bought, not yet used</div></div>
      <section class="cg-card"><h2>Settings in force</h2><p>Automatic release: <strong>${b.autoRelease === 'green' ? 'on for GREEN reports of automated packages' : 'off: every report waits for your approval'}</strong>. Online payments: <strong>${b.payments ? 'on' : 'off (prices agreed in writing)'}</strong>.</p></section>
      <section class="cg-card"><h2>Validating the release rules</h2><p class="cg-hint">Before automatic release is switched on: what you decided on reports the rules graded. Green reports you approved without change support switching it on; Green reports you withdrew show where a rule is missing.</p>
        ${b.validation.length ? `<table class="cg-table"><thead><tr><th>Rules said</th><th>You</th><th>Reports</th><th>With your commentary</th></tr></thead><tbody>${b.validation.map(v => `<tr><td>${esc((v.qc_level || '').toUpperCase())}</td><td>${esc(v.decision)}</td><td>${v.n}</td><td>${v.withCommentary}</td></tr>`).join('')}</tbody></table>` : '<p class="cg-hint">No decisions yet.</p>'}</section>
      <section class="cg-card"><h2>Reports held now, by rule</h2>${Object.keys(b.heldNow).length ? `<ul>${Object.entries(b.heldNow).map(([k, n]) => `<li><code>${esc(k)}</code>: ${n}</li>`).join('')}</ul>` : '<p class="cg-hint">None.</p>'}</section>
      <section class="cg-card"><h2>Revenue by month</h2>${money ? `<table class="cg-table"><tbody>${money}</tbody></table>` : '<p class="cg-hint">No paid orders yet.</p>'}<p class="cg-hint">As charged by the payment provider, before its fees. VAT and accounting figures come from the provider's reports.</p></section>`;
  }
  // System (13 Dec 2026): scheduled runs, report builds waiting or failed (with retry), recent server errors
  const EVID = { months: 'months of sales', items: 'items analysed', mapping: 'matching', readiness: 'readiness', findings: 'findings', actNowLowConfidence: '"Act now" on low-confidence data', verifyFirst: '"Verify first" findings',
    dataQualityHigh: 'high data-quality issues', noCostPct: '% stocked items without cost', assumedLeadTimePct: '% lead times assumed', stockCount: 'stock count date', latestSalesMonth: 'latest sales month', resaleNotAssessed: 'products bought in not assessed', buildProblems: 'build problems' };
  async function system() {
    const s = await api('/api/admin/system'), ago = iso => iso ? dateTime(iso) : 'never';
    const I = s.integrations, chk = h => h ? `<br><span class="cg-hint">Last check ${dateTime(h.at)}: ${esc(h.detail)}</span>` : '<br><span class="cg-hint">Not checked yet.</span>';
    const intg = `<section class="cg-card"><h2>Connections</h2><table class="cg-table"><tbody>
      <tr><td>Version</td><td>${esc(s.version)}</td></tr><tr><td>Portal address</td><td>${I.site ? esc(I.site) : 'not known yet'}${I.fixedAddress ? '' : '<br><span class="cg-hint">Recorded from the first visit. Set APP_URL before going live.</span>'}</td></tr>
      <tr><td>Email</td><td><strong>${I.email.configured ? (I.email.lastCheck && /^OK/.test(I.email.lastCheck.detail) ? 'Connected and verified' : 'Keys set, not verified') : 'Not connected'}</strong>${I.email.configured ? '' : ': emails wait in the outbox for you to send'}${I.email.unsent ? `<br>${I.email.unsent} email(s) not delivered (${I.email.gaveUp} given up; the rest are retried automatically)` : ''}${chk(I.email.lastCheck)}</td></tr>
      <tr><td>Payments</td><td><strong>${I.payments.configured ? (I.payments.lastCheck && /^OK/.test(I.payments.lastCheck.detail) ? 'Connected and verified' : 'Keys set, not verified') : 'Not connected'}</strong>${I.payments.mode ? ` (${I.payments.mode === 'live' ? 'LIVE: real money' : I.payments.mode + ' mode'})` : ''} · ${I.payments.pricesSet} of ${I.payments.sellable} products have an online price${I.payments.lastWebhook ? ` · last payment notification ${dateTime(I.payments.lastWebhook)}` : ''}${chk(I.payments.lastCheck)}</td></tr>
      <tr><td>Automatic release</td><td>${I.autoRelease ? '<strong>On</strong> for GREEN reports' : 'Off: every report waits for your approval'}</td></tr>
      </tbody></table><button type="button" class="cg-btn cg-small cg-ghost" id="icheck">Check connections now</button> <span class="cg-hint">Sends you a test email and checks every price with the payment provider.</span> <span class="cg-msg" id="icheck-msg"></span></section>`;
    view.innerHTML = `<h1>System</h1>${intg}<section class="cg-card"><h2>Scheduled work</h2><table class="cg-table"><tbody>${['reports', 'daily', 'error'].map(n => { const h = s.heartbeats.find(x => x.name === n); return `<tr><td>${esc({ reports: 'Report builds (every 5 minutes)', daily: 'Retention and reminders (daily 03:17)', error: 'Last scheduled error' }[n])}</td><td>${h ? ago(h.at) : 'never'}</td><td class="cg-hint">${esc(h ? h.detail : '')}</td></tr>`; }).join('')}</tbody></table>
      <p class="cg-hint">Reports: ${s.reports === 'automatic' ? `built automatically, ${s.concurrency} at a time` : 'automatic reports are not set up on this portal'}. If "Report builds" stops updating, scheduled work is not running: check the Worker's cron triggers in Cloudflare.</p></section>
      <section class="cg-card"><h2>Builds waiting or failed</h2>${s.jobs.length ? `<table class="cg-table"><tbody>${s.jobs.map(j => `<tr><td><a href="#/case/${esc(j.case_id)}">${esc(j.title)}</a><br><span class="cg-hint">${esc(j.reason)} · attempt ${j.attempts}${j.next_attempt_at ? ' · next ' + dateTime(j.next_attempt_at) : ''}</span></td><td>${esc(j.status)}${j.error_kind ? ' (' + esc(j.error_kind) + ')' : ''}</td><td class="cg-hint">${esc(j.error || '')}</td><td>${j.status === 'failed' ? `<button type="button" class="cg-btn cg-small" data-retry="${esc(j.id)}">Retry</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="cg-hint">None.</p>'}<p class="cg-msg" id="sys-msg"></p></section>
      <section class="cg-card"><h2>Recent server errors</h2>${s.errors.length ? `<table class="cg-table"><tbody>${s.errors.map(e => `<tr><td>${dateTime(e.at)}</td><td><code>${esc(e.route)}</code></td><td>${esc(e.message)}</td></tr>`).join('')}</tbody></table>` : '<p class="cg-hint">None recorded.</p>'}</section>`;
    document.getElementById('icheck').onclick = async () => { const m = document.getElementById('icheck-msg'); msg(m, 'Checking…'); try { await api('/api/admin/integrations/check', { method: 'POST' }); system(); } catch (e) { msg(m, e.message, 'err'); } };
    view.querySelectorAll('[data-retry]').forEach(b => b.onclick = async () => { try { await api(`/api/admin/jobs/${enc(b.dataset.retry)}/retry`, { method: 'POST' }); system(); } catch (e) { msg(document.getElementById('sys-msg'), e.message, 'err'); } });
  }
  async function casePage(id) {
    const d = await api('/api/admin/cases/' + enc(id)), c = d.case, data = d.files.filter(f => f.kind !== 'report'), reps = d.files.filter(f => f.kind === 'report');
    const mres = d.mapping && d.mapping.result;
    view.innerHTML = `<p><a href="#/customer/${esc(c.orgId)}">‹ ${esc(d.org.name)}</a></p><h1>${esc(c.title)} ${badge(c.status)}</h1><p class="cg-hint">${esc(c.id)} · ${esc(c.packageName)} · started ${date(c.createdAt)}${c.submittedAt ? ' · sent ' + date(c.submittedAt) : ''}</p>${c.upgradedFrom ? `<p><span class="cg-tag">Upgraded from Free Health Check</span> Started from <a href="#/case/${esc(c.upgradedFrom)}">${esc(c.upgradedFrom)}</a>: its files and matching were copied. This is a paid assessment.</p>` : ''}${d.upgrade && d.upgrade.state === 'upgraded' ? `<p><span class="cg-tag">Upgraded</span> The customer upgraded this Health Check to <a href="#/case/${esc(d.upgrade.caseId)}">${esc(d.upgrade.caseId)}</a>.</p>` : ''}
      <div class="cg-cols"><div>
      <section class="cg-card"><h2>Status</h2><form id="st"><select name="status" aria-label="Status">${['draft', 'submitted', 'checking', 'more-data', 'analysing', 'closed', 'not-proceeding'].map(s => `<option value="${s}"${s === c.status ? ' selected' : ''}>${esc(STATUS[s])}</option>`).join('')}</select>
        <label>Note to the customer (shown for "More information needed"; emailed) <textarea name="note" rows="2" maxlength="2000">${esc(c.statusNote || '')}</textarea></label><label><input type="checkbox" name="notify"> Email the customer about this change</label><button class="cg-btn cg-small">Update</button><p class="cg-msg" id="st-msg"></p></form>
        <p class="cg-hint">"Report ready" is set by releasing a report below.</p></section>
      <section class="cg-card"><h2>Data</h2>${data.length ? `<table class="cg-table"><tbody>${data.map(f => `<tr class="${f.deletedAt ? 'cg-gone' : ''}"><td>${f.deletedAt || !f.size ? esc(f.name) : `<a href="/api/cases/${esc(c.id)}/files/${esc(f.id)}/download">${esc(f.name)}</a>`}${f.kind === 'link' ? `<br><span class="cg-hint">${esc(f.linkStatus)}: ${esc(f.linkNote || '')}</span>` : ''}${f.profile && f.profile.sheets ? `<br><span class="cg-hint">${f.profile.sheets.map(s => `${esc(s.name)} ${s.rows}×${s.columns}${s.guess && s.guess.type ? ' ' + esc(s.guess.type.toLowerCase()) + ' (' + esc(s.guess.confidence) + ')' : ''}`).join('; ')}</span>` : ''}${f.checkStatus && f.checkStatus !== 'checked' ? `<br><span class="cg-hint ${f.checkStatus === 'unreadable' ? 'cg-err' : ''}">${esc(f.checkStatus)}: ${esc(f.checkNote || '')}</span>` : ''}${f.deletedReason ? `<br><span class="cg-hint">${esc(f.deletedReason)}</span>` : ''}</td><td>${size(f.size)}</td><td>${esc(f.source)}</td><td>${f.deletedAt ? 'deleted ' + date(f.deletedAt) : date(f.uploadedAt)}</td></tr>`).join('')}</tbody></table>` : '<p class="cg-hint">No files yet.</p>'}
        <p>${mres ? (mres.exact ? 'File already in SCIE layout.' : `Matching: <strong>${esc({ complete: 'complete', 'needs-confirmation': 'waiting for confirmation', incomplete: 'incomplete' }[d.mapping.status] || 'saved')}</strong> (${dateTime(d.mapping.updatedAt)})${mres.readiness ? ` · ${esc(mres.readiness.label)}: ${esc(mres.readiness.summary)}` : ''}`) : 'No column matching saved yet.'}</p>
        <button type="button" class="cg-btn cg-ghost cg-small" id="review"${data.some(f => !f.deletedAt && f.kind === 'data') ? '' : ' disabled'}>Review the matching</button> <div id="amatch"></div><div id="ares"></div>
        <button type="button" class="cg-btn" id="scie"${data.some(f => !f.deletedAt && f.kind === 'data') ? '' : ' disabled'}>Analyse in SCIE</button> <span class="cg-msg" id="scie-msg"></span>
        <p class="cg-hint">Opens SCIE in a new tab with these files, read in this browser's memory, to explore the results in detail. Downloads are recorded, so the deletion record can list copies to remove.</p></section>
      <section class="cg-card"><h2>Reports</h2>${reps.length ? reps.slice().sort((a, b) => (b.version || 0) - (a.version || 0)).map(f => { const st = f.deletedAt ? 'deleted' : f.reportStatus || (f.releasedAt ? 'released' : 'draft');
          return `<div class="cg-req"><strong>Version ${f.version || '–'}</strong> <span class="cg-status cg-rs-${esc(st)}">${esc(RSTATUS[st] || st)}</span> <a href="/api/cases/${esc(c.id)}/files/${esc(f.id)}/download">${esc(f.name)}</a> <span class="cg-hint">${size(f.size)} · uploaded ${date(f.uploadedAt)}${f.approvedAt ? ' · approved ' + dateTime(f.approvedAt) : ''}${f.releasedAt ? ' · released ' + dateTime(f.releasedAt) : ''}</span>
            ${f.summary && st !== 'released' && st !== 'superseded' ? reviewList(f) : ''}
            ${st === 'draft' && f.commentaryStale ? '<p class="cg-banner">Your commentary changed after this PDF was built. Rebuild the PDF before approving.</p>' : st === 'draft' && f.source === 'scie' ? '<p class="cg-hint">This PDF includes your current commentary.</p>' : ''}
            ${st === 'draft' ? `<form data-com="${esc(f.id)}"><label>Consultant's commentary (shown to the customer with the report) <textarea name="commentary" rows="4" maxlength="20000">${esc(f.commentary || '')}</textarea></label><button class="cg-btn cg-small cg-ghost">Save commentary</button>${f.source === 'scie' ? ' <button type="button" class="cg-btn cg-small cg-ghost" data-rebuild="1">Save and rebuild the PDF</button>' : ''}</form>
              <form data-appr="${esc(f.id)}" class="cg-inline"><label><input type="checkbox" name="confirm" required> I have reviewed the findings, the data limitations and this report</label> <button class="cg-btn cg-small">Approve and freeze</button> <button type="button" class="cg-link" data-wd="${esc(f.id)}">Withdraw</button></form>`
              : `${f.commentary ? `<p class="cg-reply">${esc(f.commentary)}</p>` : ''}`}
            ${st === 'approved' ? `<p class="cg-hint">Frozen: file and commentary cannot change (SHA-256 ${esc(String(f.sha256 || '').slice(0, 16))}…). Release checks the file again.</p><button type="button" class="cg-btn cg-small" data-rel="${esc(f.id)}">Release to customer</button> <button type="button" class="cg-link" data-wd="${esc(f.id)}">Withdraw</button>` : ''}</div>`; }).join('') : '<p class="cg-hint">None yet.</p>'}
        <p><button type="button" class="cg-btn" id="build"${data.some(f => !f.deletedAt && f.kind === 'data') ? '' : ' disabled'}>${reps.some(f => f.reportStatus === 'draft' && f.source === 'scie') ? 'Rebuild the draft PDF' : 'Build the report PDF now'}</button> <span class="cg-msg" id="build-msg"></span></p>
        <details><summary>Or upload a report you made yourself</summary><label class="cg-drop"><input type="file" id="rep" accept=".pdf,.xlsx,.scie,.json"><span>Upload a report as a new draft version (PDF, Excel or record file)</span></label></details><p class="cg-msg" id="rep-msg"></p>
        <p class="cg-hint">SCIE analyses the matched files and prints its own Diagnostic report to PDF, with your commentary on its own page (about 5–15 seconds). Review the findings, add your commentary, rebuild, approve, then release. Releasing emails the customer; the first release also sets the data files to be deleted in 30 days. A later release replaces the earlier version, which the customer can still see.</p></section>
      </div><div>
      <section class="cg-card"><h2>Retention</h2><p>${c.dataDeletedAt ? 'Data files deleted ' + dateTime(c.dataDeletedAt) + '.' : c.deleteDataBy ? 'Data files deleted automatically on ' + date(c.deleteDataBy) + '.' : 'Deletion date set when a report is released or the customer does not proceed.'}</p>
        ${d.holdReason ? `<p class="cg-banner">Automatic deletion held: ${esc(d.holdReason)} <button type="button" class="cg-link" id="unhold">Remove hold</button></p>` : `<details><summary>Hold automatic deletion</summary><form id="hold"><label>Reason (for example, the customer asked us to keep the data for the next review) <input name="reason" required maxlength="500"></label><button class="cg-btn cg-small">Hold</button></form></details>`}
        ${c.dataDeletedAt ? '' : `<details class="cg-danger"><summary>Delete data files now</summary><form id="deldata"><label>Reason <input name="reason" required maxlength="300" placeholder="Customer asked for deletion"></label><button class="cg-btn cg-danger-btn">Delete data files</button><p class="cg-msg" id="deldata-msg"></p></form></details>`}
        ${d.deletions.map(x => `<div class="cg-req"><strong>Deletion record</strong> ${dateTime(x.at)} · ${esc(x.reason)}<br>${x.objects.objects.length} object(s) removed from storage: ${x.objects.objects.map(o => esc(o.name)).join(', ') || 'none'}.
          ${x.objects.downloads.length ? `<br><strong>Downloaded copies to delete on the computers used:</strong> ${x.objects.downloads.map(dl => `${dateTime(dl.at)} ${esc(JSON.parse(dl.detail || '{}').name || '')}`).join('; ')}` : '<br>No downloads were recorded.'}<br><span class="cg-hint">${esc(x.remaining)}</span></div>`).join('')}</section>
      <section class="cg-card"><h2>Messages</h2>${d.requests.map(q => `<div class="cg-req"><strong>${esc(q.type)}</strong> ${esc(q.status)} · ${dateTime(q.createdAt)}<p>${esc(q.message)}</p>${q.response ? `<p class="cg-reply">${esc(q.response)}</p>` : `<form data-ans="${esc(q.id)}"><textarea name="response" rows="2" required aria-label="Reply"></textarea><label><input type="checkbox" name="close"> Close</label> <button class="cg-btn cg-small">Reply</button></form>`}</div>`).join('') || '<p class="cg-hint">None.</p>'}</section>
      <section class="cg-card"><h2>Consultant notes</h2>${d.notes.map(n => `<p><span class="cg-hint">${dateTime(n.created_at)} ${esc(n.author)}</span><br>${esc(n.text)}</p>`).join('')}<form id="note"><textarea name="text" rows="2" required aria-label="Note"></textarea><button class="cg-btn cg-small">Add note</button></form><p class="cg-hint">Never shown to the customer.</p></section>
      <section class="cg-card"><h2>Audit</h2><ul class="cg-timeline">${d.timeline.map(e => `<li><span class="cg-hint">${dateTime(e.at)}</span> ${esc(e.action)} ${e.detail ? '<span class="cg-hint">' + esc(e.detail) + '</span>' : ''}</li>`).join('')}</ul></section>
      </div></div>`;
    const P = (path, body) => api(`/api/admin/cases/${enc(id)}/${path}`, { method: 'POST', body });
    document.getElementById('st').onsubmit = async e => { e.preventDefault(); const f = form(e.target); f.notify = !!f.notify; try { await P('status', f); casePage(id); } catch (err) { msg(document.getElementById('st-msg'), err.message, 'err'); } };
    document.getElementById('review').onclick = async ev => { busy(ev.target, true); const res = document.getElementById('ares');
      try { const files = d.files.filter(f => f.kind === 'data' && !f.deletedAt && f.checkStatus !== 'unreadable'), loaded = await fetchFiles(c, files), { wb } = CGIntake.combine(loaded);
        await CGIntake.loadRules(); const rem = d.mapping ? null : (await api(`/api/cases/${enc(c.id)}/remembered`)).remembered, st = CGIntake.plan(wb, d.mapping, rem, c.package);
        const m = CGIntake.matcher(document.getElementById('amatch'), wb, st.plan, (d.mapping && d.mapping.result && d.mapping.result.opts) || (rem && rem.opts) || CGIntake.defaultOpts(c.package), { changes: st.changes });
        res.innerHTML = '<button type="button" class="cg-btn" id="asave">Check and save for the customer</button><div id="avres"></div>';
        document.getElementById('asave').onclick = async () => { const r = m.result(); CGIntake.showResult(document.getElementById('avres'), r);
          const sv = await api(`/api/admin/cases/${enc(c.id)}/mapping`, { method: 'PUT', body: { plan: CGIntake.forSave(m.plan), result: r, signatures: CGIntake.signatures(wb, m.plan) } });
          document.getElementById('avres').insertAdjacentHTML('beforeend', `<p class="cg-hint">Saved: ${esc(sv.status)}.</p>`); };
        if (mres && mres.readiness) CGIntake.showResult(document.getElementById('avres'), mres);
      } catch (e) { res.innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p>`; } finally { busy(ev.target, false); } };
    document.getElementById('scie').onclick = async ev => { busy(ev.target, true); try { await analyse(c, d); msg(document.getElementById('scie-msg'), 'Opened in a new tab.', 'ok'); } catch (err) { msg(document.getElementById('scie-msg'), err.message, 'err'); } finally { busy(ev.target, false); } };
    document.getElementById('rep').onchange = async e => { const f = e.target.files[0]; if (!f) return;
      try { await api(`/api/admin/cases/${enc(id)}/reports?name=${enc(f.name)}`, { method: 'POST', body: await f.arrayBuffer() }); casePage(id); } catch (err) { msg(document.getElementById('rep-msg'), err.message, 'err'); } };
    document.querySelectorAll('[data-rel]').forEach(b => b.onclick = async () => { if (!confirm('Release this report to the customer and email them?')) return; try { await P(`reports/${enc(b.dataset.rel)}/release`, {}); casePage(id); } catch (e) { msg(document.getElementById('rep-msg'), e.message, 'err'); } });
    document.querySelectorAll('[data-com]').forEach(f => f.onsubmit = async e => { e.preventDefault(); await P(`reports/${enc(f.dataset.com)}/commentary`, form(f)); msg(document.getElementById('rep-msg'), 'Commentary saved.', 'ok'); });
    document.querySelectorAll('[data-rebuild]').forEach(b => b.onclick = async () => { const f = b.closest('form'); busy(b, true); try { await P(`reports/${enc(f.dataset.com)}/commentary`, form(f)); await P('reports/build', {}); casePage(id); } catch (err) { msg(document.getElementById('rep-msg'), err.message, 'err'); busy(b, false); } });
    document.getElementById('build').onclick = async ev => { busy(ev.target, true); msg(document.getElementById('build-msg'), 'SCIE is analysing the files and printing the report…');
      try { await P('reports/build', {}); casePage(id); } catch (err) { msg(document.getElementById('build-msg'), err.message, 'err'); busy(ev.target, false); } };
    document.querySelectorAll('[data-appr]').forEach(f => f.onsubmit = async e => { e.preventDefault(); const cm = document.querySelector(`[data-com="${f.dataset.appr}"]`); if (cm) await P(`reports/${enc(f.dataset.appr)}/commentary`, form(cm));
      try { await P(`reports/${enc(f.dataset.appr)}/approve`, { confirm: true }); casePage(id); } catch (err) { msg(document.getElementById('rep-msg'), err.message, 'err'); } });
    document.querySelectorAll('[data-wd]').forEach(b => b.onclick = async () => { if (!confirm('Withdraw this version? It will not be released.')) return; await P(`reports/${enc(b.dataset.wd)}/withdraw`, {}); casePage(id); });
    const h = document.getElementById('hold'); if (h) h.onsubmit = async e => { e.preventDefault(); await P('hold', form(e.target)); casePage(id); };
    const uh = document.getElementById('unhold'); if (uh) uh.onclick = async () => { await P('hold', { reason: null }); casePage(id); };
    const dd = document.getElementById('deldata'); if (dd) dd.onsubmit = async e => { e.preventDefault(); if (!confirm('Delete all data files for this assessment from storage? This cannot be undone.')) return; try { await P('delete-data', form(e.target)); casePage(id); } catch (err) { msg(document.getElementById('deldata-msg'), err.message, 'err'); } };
    document.querySelectorAll('[data-ans]').forEach(f => f.onsubmit = async e => { e.preventDefault(); const v = form(f); await api(`/api/admin/requests/${enc(f.dataset.ans)}/answer`, { method: 'POST', body: { response: v.response, close: !!v.close } }); casePage(id); });
    document.getElementById('note').onsubmit = async e => { e.preventDefault(); await P('notes', form(e.target)); casePage(id); };
  }

  async function requests() {
    const { requests } = await api('/api/admin/requests');
    view.innerHTML = `<h1>Requests</h1>${requests.map(q => `<div class="cg-card"><strong>${esc(q.type)}</strong> · ${esc(q.status)} · <a href="#/customer/${esc(q.org_id)}">${esc(q.org_name)}</a>${q.case_id ? ` · <a href="#/case/${esc(q.case_id)}">${esc(q.case_id)}</a>` : ''} · ${esc(q.user_name)} &lt;${esc(q.user_email)}&gt; · ${dateTime(q.created_at)}<p>${esc(q.message)}</p>
      ${q.response ? `<p class="cg-reply">${esc(q.response)}</p>` : `<form data-ans="${esc(q.id)}"><textarea name="response" rows="2" required aria-label="Reply"></textarea><label><input type="checkbox" name="close"> Close</label> <button class="cg-btn cg-small">Reply</button></form>`}</div>`).join('') || '<p>No requests.</p>'}`;
    document.querySelectorAll('[data-ans]').forEach(f => f.onsubmit = async e => { e.preventDefault(); const v = form(f); await api(`/api/admin/requests/${enc(f.dataset.ans)}/answer`, { method: 'POST', body: { response: v.response, close: !!v.close } }); requests(); });
  }
  async function outbox() {
    const { outbox } = await api('/api/admin/outbox');
    view.innerHTML = `<h1>Outbox</h1><p class="cg-hint">Every email the portal sends is listed here. Without an email provider, send them from your own email: open, check, send, then mark as sent. Links in them work once and expire.</p>
      ${outbox.map(m => `<div class="cg-card"><strong>${esc(m.subject)}</strong> to ${esc(m.to_email)} · ${dateTime(m.created_at)} · ${m.sent_at ? 'sent ' + dateTime(m.sent_at) + (m.provider ? ' (' + esc(m.provider) + ')' : '') : '<strong>not sent</strong>'}${m.error ? ' · ' + esc(m.error) : ''}
        <pre class="cg-mail">${esc(m.body)}</pre>${m.sent_at ? '' : `<a class="cg-btn cg-small" href="mailto:${esc(m.to_email)}?subject=${enc(m.subject)}&body=${enc(m.body)}">Open in email app</a> <button type="button" class="cg-btn cg-small cg-ghost" data-sent="${esc(m.id)}">Mark as sent</button>`}</div>`).join('') || '<p>Empty.</p>'}`;
    document.querySelectorAll('[data-sent]').forEach(b => b.onclick = async () => { await api(`/api/admin/outbox/${enc(b.dataset.sent)}/sent`, { method: 'POST' }); outbox(); });
  }
  async function retention() {
    const r = await api('/api/admin/retention'), { deletions } = await api('/api/admin/deletions');
    view.innerHTML = `<h1>Retention</h1><p>Data files are deleted automatically 30 days after a report is released or the customer does not proceed (daily, 03:17). Reports and records are listed here 12 months after a customer's last service, for you to delete from the customer's page.</p>
      <section class="cg-card"><h2>Due within 7 days, or held</h2>${r.data.map(x => `<p><a href="#/case/${esc(x.id)}">${esc(x.id)}</a> ${esc(x.org)}: ${x.hold_reason ? 'held: ' + esc(x.hold_reason) : date(x.delete_data_by)}</p>`).join('') || '<p class="cg-hint">Nothing due.</p>'}<button type="button" class="cg-btn cg-small" id="run">Run the daily deletion now</button> <span class="cg-msg" id="run-msg"></span></section>
      <section class="cg-card"><h2>Records past 12 months</h2>${r.records.map(x => `<p><a href="#/customer/${esc(x.id)}">${esc(x.name)}</a> last service ${date(x.last_service_at)}</p>`).join('') || '<p class="cg-hint">None.</p>'}</section>
      <section class="cg-card"><h2>Deletion records</h2><table class="cg-table"><tbody>${deletions.map(x => `<tr><td>${dateTime(x.at)}</td><td>${esc(x.org_name || x.org_id)}</td><td>${x.case_id ? `<a href="#/case/${esc(x.case_id)}">${esc(x.case_id)}</a>` : ''}</td><td>${esc(x.reason)}</td><td>${JSON.parse(x.objects_json).objects.length} object(s)</td></tr>`).join('')}</tbody></table></section>`;
    document.getElementById('run').onclick = async () => { const x = await api('/api/admin/retention/run', { method: 'POST' }); msg(document.getElementById('run-msg'), `${x.deleted} assessment(s) cleared.`, 'ok'); };
  }
  async function audit() {
    const { audit } = await api('/api/admin/audit');
    view.innerHTML = `<h1>Audit log</h1><p class="cg-hint">The latest 500 events.</p><table class="cg-table"><thead><tr><th>When</th><th>Action</th><th>User</th><th>Customer</th><th>Case</th><th>Detail</th><th>IP</th></tr></thead><tbody>${audit.map(a => `<tr><td>${dateTime(a.at)}</td><td>${esc(a.action)}</td><td>${esc(a.user_id || '')}</td><td>${esc(a.org_id || '')}</td><td>${esc(a.case_id || '')}</td><td>${esc(a.detail || '')}</td><td>${esc(a.ip || '')}</td></tr>`).join('')}</tbody></table>`;
  }
  async function account(forced) {
    view.innerHTML = `<h1>Account</h1><section class="cg-card"><p><strong>${esc(me.user.name)}</strong> · ${esc(me.user.email)} · consultant</p></section>
      <section class="cg-card"><h2>Two-step sign-in</h2>${me.user.mfaEnabled ? '<p>On. It cannot be turned off for the consultant account.</p>' : `<p>${forced ? '<strong>Required before you can use the admin area.</strong> ' : ''}Set up an authenticator app now.</p><div id="mfa-set"></div>`}</section>
      <section class="cg-card"><h2>Change password</h2><form id="pw"><label>Current password <input type="password" name="current" required></label><label>New password <input type="password" name="password" minlength="12" required></label><button class="cg-btn">Change</button><p class="cg-msg" id="pw-msg"></p></form></section>`;
    if (!me.user.mfaEnabled) mfa(document.getElementById('mfa-set'));
    document.getElementById('pw').onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/password', { method: 'POST', body: form(e.target) }); msg(document.getElementById('pw-msg'), 'Changed.', 'ok'); e.target.reset(); } catch (err) { msg(document.getElementById('pw-msg'), err.message, 'err'); } };
  }
  async function mfa(el) {
    const s = await api('/api/auth/mfa/setup', { method: 'POST' });
    el.innerHTML = `<ol><li>In your authenticator app, add an account with this key (time-based): <code class="cg-key" id="mfa-secret">${esc(s.secret.replace(/(.{4})/g, '$1 ').trim())}</code></li><li>Enter the code it shows:</li></ol><form id="mfa-en"><input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required aria-label="Code"> <button class="cg-btn cg-small">Turn on</button><p class="cg-msg" id="mfa-msg"></p></form>`;
    document.getElementById('mfa-en').onsubmit = async e => { e.preventDefault(); try { await api('/api/auth/mfa/enable', { method: 'POST', body: form(e.target) }); me = await api('/api/auth/me'); nav(); location.hash = '#/'; route(); } catch (err) { msg(document.getElementById('mfa-msg'), err.message, 'err'); } };
  }

  // ---- owner control centre (13 Dec 2026): payments, prices, people and activity, showcase account ----------------------
  const gbp = (p, cur) => p == null ? '—' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: (cur || 'gbp').toUpperCase() }).format(p / 100);
  async function payments() {
    const st = (location.hash.split('?')[1] || '').replace('status=', ''), d = await api('/api/admin/payments' + (st ? '?status=' + enc(st) : ''));
    const tot = d.totals.map(t => `<li>${esc(t.status)}: ${t.n} · ${gbp(t.pence, t.currency)}${t.refunded ? ' (refunded ' + gbp(t.refunded, t.currency) + ')' : ''}</li>`).join('');
    view.innerHTML = `<h1>Payments</h1><p class="cg-hint">${d.online ? (d.live ? '<strong>Live payments.</strong>' : 'Stripe <strong>test mode</strong>: no real money moves.') : 'Online payments are not connected yet.'} The showcase account never pays and is not counted.</p>
      ${d.keySet && !d.online ? '<section class="cg-card cg-banner"><p>Your Stripe key is in place. One step left: let Stripe tell the platform about payments.</p><button type="button" class="cg-btn" id="connect">Connect payment notifications</button> <span class="cg-msg" id="connect-msg"></span><p class="cg-hint">Then set a price for each product under Prices: the matching Stripe products are created for you.</p></section>' : ''}
      <p>${['', 'paid', 'pending', 'failed', 'refunded', 'cancelled'].map(x => `<a class="cg-btn cg-small ${x === st ? '' : 'cg-ghost'}" href="#/payments${x ? '?status=' + x : ''}">${x || 'All'}</a>`).join(' ')}</p>
      ${tot ? `<section class="cg-card"><h2>Totals (real customers)</h2><ul>${tot}</ul></section>` : ''}
      <div class="cg-scroll"><table class="cg-table"><thead><tr><th>Date</th><th>Customer</th><th>Product</th><th>Status</th><th>Amount</th><th></th></tr></thead><tbody>${d.payments.map(o => `<tr><td>${date(o.paid_at || o.created_at)}</td><td><a href="#/customer/${esc(o.org_id)}">${esc(o.org_name)}</a><br><span class="cg-hint">${esc(o.email || '')}</span></td><td>${esc(o.name)}</td><td>${esc(o.status)}${o.refunded_pence ? `<br><span class="cg-hint">refunded ${gbp(o.refunded_pence, o.currency)}</span>` : ''}</td><td>${gbp(o.amount_pence, o.currency)}</td>
        <td>${o.receipt_url ? `<a href="${esc(o.receipt_url)}" rel="noopener" target="_blank">Receipt</a> ` : ''}${o.invoice_url ? `<a href="${esc(o.invoice_url)}" rel="noopener" target="_blank">Invoice</a> ` : ''}${o.refundable ? `<button type="button" class="cg-btn cg-small cg-ghost" data-refund="${esc(o.id)}" data-left="${((o.amount_pence - (o.refunded_pence || 0)) / 100).toFixed(2)}">Refund</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6">No payments yet.</td></tr>'}</tbody></table></div><p class="cg-msg" id="pay-msg"></p>`;
    const cb = document.getElementById('connect'); if (cb) cb.onclick = async () => { try { const r = await api('/api/admin/payments/connect', { method: 'POST' }); msg(document.getElementById('connect-msg'), `Connected (${r.mode || 'already set up'}).`, 'ok'); setTimeout(payments, 1200); } catch (err) { msg(document.getElementById('connect-msg'), err.message, 'err'); } };
    document.querySelectorAll('[data-refund]').forEach(b => b.onclick = async () => {
      const amount = prompt(`Refund how much (£)? Up to ${b.dataset.left}.`, b.dataset.left); if (amount == null) return;
      if (prompt('Type "refund" to confirm. The money goes back to the customer\'s card.') !== 'refund') return;
      try { const r = await api(`/api/admin/payments/${enc(b.dataset.refund)}/refund`, { method: 'POST', body: { amount, confirm: 'refund' } }); msg(document.getElementById('pay-msg'), r.note, 'ok'); } catch (err) { msg(document.getElementById('pay-msg'), err.message, 'err'); } });
  }
  async function prices() {
    const d = await api('/api/admin/prices'), cat = d;
    const ck = v => v === true ? '✓' : v === 'addon' ? 'Extra' : !v ? '–' : esc(v);
    const table = cat && cat.features ? `<section class="cg-card"><h2>What each service includes</h2><p class="cg-hint">This is what customers see under Billing › Compare services, on the Health Check upgrade and on each finished assessment. It follows what SCIE actually produces for each service, so it changes with the software, not here. You control the price, whether a service is offered, and you can give a business a service without payment (Customers › the business › Grant). Services switched off are not shown to customers.</p>
      <div class="cg-scroll"><table class="cg-table cg-compare"><thead><tr><th></th>${d.products.filter(p => p.offer === 'standard').map(p => `<th scope="col">${esc(p.name)}${p.available ? '' : '<br><span class="cg-tag">Off</span>'}</th>`).join('')}</tr></thead><tbody>
      ${cat.features.map(([f, l]) => `<tr><th scope="row">${esc(l)}</th>${d.products.filter(p => p.offer === 'standard').map(p => `<td>${ck((p.includes || {})[f])}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>` : '';
    view.innerHTML = `<h1>Prices and availability</h1>${table}<p class="cg-hint">What the website and the portal show. Leave a price empty for "price on request". Online checkout charges the price set up in Stripe for that product, so keep the two the same. "Offered" off hides the product and stops new purchases.</p>
      ${d.products.map(p => `<form class="cg-card cg-price" data-key="${esc(p.key)}"><h2>${esc(p.name)} <span class="cg-tag">${p.offer === 'premium' ? 'Consultant' : 'Automated'}</span></h2>
        ${p.free ? '<p>Free (one per business).</p>' : `<label>Price in £ (VAT as you state in the note) <input name="price" inputmode="decimal" value="${p.pence == null ? '' : (p.pence / 100).toFixed(2)}" placeholder="price on request"></label>`}
        <label><input type="checkbox" name="available"${p.available ? ' checked' : ''}> Offered</label>${p.free ? '<input type="hidden" name="note" value="">' : `<label>Note shown with the price (optional) <input name="note" maxlength="200" value="${esc(p.note)}" placeholder="for example: excluding VAT"></label>`}
        <p class="cg-hint">${p.quote ? 'Quoted per job.' : p.checkout ? 'Online checkout: connected.' : p.free ? '' : 'Online checkout: not set up for this product (customers ask by message).'}${p.updatedAt ? ' · changed ' + dateTime(p.updatedAt) : ''}</p>
        <button class="cg-btn cg-small">Save</button> <span class="cg-msg"></span></form>`).join('')}`;
    document.querySelectorAll('form.cg-price').forEach(f => f.onsubmit = async e => { e.preventDefault(); const out = f.querySelector('.cg-msg');
      try { await api('/api/admin/prices/' + enc(f.dataset.key), { method: 'PUT', body: { price: f.price ? f.price.value.trim().replace(/^£/, '') : null, available: f.available.checked, note: f.note.value } }); msg(out, 'Saved.', 'ok'); } catch (err) { msg(out, err.message, 'err'); } });
  }
  async function people() {
    const d = await api('/api/admin/customers');
    return `<section class="cg-card"><h2>People and activity</h2><p class="cg-hint">${d.paying} paying business${d.paying === 1 ? '' : 'es'} (the showcase account is not counted). Suspending signs the person out and stops sign-in; restoring lets them back in. Their data is unchanged.</p>
      <div class="cg-scroll"><table class="cg-table"><thead><tr><th>Person</th><th>Business</th><th>Registered</th><th>Last active</th><th>Assessments</th><th></th></tr></thead><tbody>${d.customers.map(u => `<tr><td>${esc(u.name)}<br><span class="cg-hint">${esc(u.email)}${u.email_verified_at ? '' : ' · email not confirmed'}</span></td>
        <td>${u.org_id ? `<a href="#/customer/${esc(u.org_id)}">${esc(u.org_name)}</a>` : '—'}${u.showcase ? ' <span class="cg-tag">Showcase</span>' : ''}${u.paid_orders ? ' <span class="cg-tag">Paying</span>' : ''}</td><td>${date(u.created_at)}</td><td>${u.last_active ? dateTime(u.last_active) : '—'}</td><td>${u.cases}</td>
        <td>${u.disabled_at ? `<button type="button" class="cg-btn cg-small" data-uact="enable" data-uid="${esc(u.id)}">Restore</button>` : `<button type="button" class="cg-btn cg-small cg-ghost" data-uact="disable" data-uid="${esc(u.id)}">Suspend</button>`}</td></tr>`).join('') || '<tr><td colspan="6">No customers yet.</td></tr>'}</tbody></table></div></section>`;
  }
  async function showcase() {
    const d = await api('/api/admin/showcase'), sc = d.showcase;
    view.innerHTML = `<h1>Showcase account</h1><p class="cg-hint">A customer account for demonstrating and testing the real service: every package included without payment, fictional data only, no admin access, never counted as a customer or as revenue, and it cannot see any other business.</p>
      ${sc ? `<section class="cg-card"><p><strong>${esc(sc.user ? sc.user.email : '')}</strong> · ${esc(sc.name)} · ${sc.cases} assessment${sc.cases === 1 ? '' : 's'}${sc.user && sc.user.must_change_pw ? ' · <strong>has not yet chosen its own password</strong>' : ''}</p>
        <button type="button" class="cg-btn cg-small cg-ghost" id="sc-pw">New initial password</button> <span class="cg-hint">Signs it out everywhere; it must choose a new password at the next sign-in.</span></section>`
      : `<section class="cg-card"><h2>Create it</h2><form id="sc-new"><label>Email address for signing in (it receives report notifications) <input name="email" type="email" required placeholder="you+showcase@gmail.com"></label><label>Name shown <input name="name" maxlength="100" value="Showcase"></label><button class="cg-btn">Create the showcase account</button></form></section>`}
      <div id="sc-out" aria-live="polite"></div>`;
    const show = r => { document.getElementById('sc-out').innerHTML = `<section class="cg-card cg-banner"><h2>Sign-in details: shown once</h2><p>Email: <strong>${esc(r.email)}</strong><br>Initial password: <code class="cg-key">${esc(r.password)}</code></p><p class="cg-hint">Write it down or copy it into your password manager now. It is not stored and cannot be shown again. At first sign-in (at signin.html) the account must choose its own password.</p></section>`; };
    const nf = document.getElementById('sc-new'); if (nf) nf.onsubmit = async e => { e.preventDefault(); try { show(await api('/api/admin/showcase', { method: 'POST', body: form(e.target) })); nf.closest('section').remove(); } catch (err) { document.getElementById('sc-out').innerHTML = `<p class="cg-msg cg-err">${esc(err.message)}</p>`; } };
    const pb = document.getElementById('sc-pw'); if (pb) pb.onclick = async () => { if (!confirm('Give the showcase account a new initial password? It will be signed out everywhere.')) return; show(await api('/api/admin/showcase/password', { method: 'POST' })); };
  }

  // ---- heading intelligence (19 Dec 2026): unused customer headings, matchings waiting, help requests, heading rules ----------
  async function headings() {
    const d = await api('/api/admin/headings'), M = window.CGMap, L = M && M.logic;
    await CGIntake.loadRules();
    const now = (h, sheet) => { const sp = M.SPEC.find(x => x.sheet === sheet); if (!sp) return null; const c = sp.cols.find(col => { const g = L.suggestCol(col, [h], sheet); return g.pick || g.suggest; }); return c ? c.label : null; };
    const fieldOpts = sheet => (M.SPEC.find(x => x.sheet === sheet) || { cols: [] }).cols.map(c => `<option value="${esc(c.name)}">${esc(c.label)}</option>`).join('');
    view.innerHTML = `<h1>Headings</h1><p class="cg-hint">Customer headings SCIE did not use, across every assessment's saved matching (fictional examples left out). Use this to spot headings SCIE should learn. A rule only ever <strong>suggests</strong> a match (the customer still accepts it) and never changes a matching already saved.</p>
      <section class="cg-card"><h2>Matchings waiting for a person (${d.waiting.length})</h2>${d.waiting.length ? `<ul>${d.waiting.map(w => `<li><a href="#/case/${esc(w.caseId)}">${esc(w.title || w.caseId)}</a> · ${esc(w.org)} · ${esc(w.status)}${w.toConfirm ? ` · ${w.toConfirm} to confirm` : ''} · ${esc(w.day)}</li>`).join('')}</ul>` : '<p>None.</p>'}</section>
      <section class="cg-card"><h2>Help requested by customers (${d.helps.length})</h2>${d.helps.length ? `<ul>${d.helps.map(q => `<li>${esc(q.message)} <span class="cg-hint">${esc(q.org)} · ${esc(q.day)} · ${esc(q.status)}</span> <a href="#/requests">Answer</a></li>`).join('')}</ul>` : '<p>None.</p>'}</section>
      <section class="cg-card"><h2>Unused headings (${d.headings.length})</h2><div class="cg-scroll"><table class="cg-table"><thead><tr><th>Heading</th><th>SCIE sheet</th><th>Seen</th><th>SCIE today</th><th>Teach SCIE</th></tr></thead><tbody>
        ${d.headings.map((h, k) => { const why = L.whyNotNeeded(h.heading), rec = now(h.heading, h.sheet);
          return `<tr><td><strong>${esc(h.heading)}</strong>${h.showcaseOnly ? ' <span class="cg-tag">showcase only</span>' : ''}</td><td>${esc(h.sheet)}</td><td>${h.times}× · ${h.businesses} business${h.businesses === 1 ? '' : 'es'}<br><span class="cg-hint">last ${esc(h.last)}</span></td>
            <td>${rec ? `SCIE now suggests <strong>${esc(rec)}</strong>` : why ? `Not needed: ${esc(why)}` : 'Not recognised'}</td>
            <td>${rec ? '' : `<form class="cg-rule" data-k="${k}"><select name="field" aria-label="SCIE field">${fieldOpts(h.sheet)}</select> <button class="cg-btn cg-small">Add rule</button></form>`}</td></tr>`; }).join('') || '<tr><td colspan="5">None yet.</td></tr>'}</tbody></table></div></section>
      <section class="cg-card"><h2>Heading rules (${d.rules.length})</h2>${d.rules.length ? `<ul>${d.rules.map(r => `<li>"${esc(r.heading)}" → ${esc(r.sheet)}: ${esc(r.field)} <span class="cg-hint">${r.active ? 'on' : 'off'} · ${dateTime(r.created_at)}</span> <button type="button" class="cg-btn cg-small cg-ghost" data-rule="${esc(r.id)}" data-act="${r.active ? 'off' : 'on'}">${r.active ? 'Switch off' : 'Switch on'}</button></li>`).join('')}</ul>` : '<p>No rules yet. SCIE already reads unit and currency words alike ("Allocated_Units" = allocated quantity); add a rule only for a heading it cannot work out.</p>'}
        <p class="cg-msg" id="rule-msg"></p></section>`;
    document.querySelectorAll('form.cg-rule').forEach(f => f.onsubmit = async e => { e.preventDefault(); const h = d.headings[+f.dataset.k];
      if (!confirm(`Suggest "${h.heading}" as ${f.field.options[f.field.selectedIndex].text} on ${h.sheet} for future uploads? Customers still accept it; saved matchings are not changed.`)) return;
      try { await api('/api/admin/heading-rules', { method: 'POST', body: { heading: h.heading, sheet: h.sheet, field: f.field.value } }); headings(); } catch (err) { msg(document.getElementById('rule-msg'), err.message, 'err'); } });
    document.querySelectorAll('[data-rule]').forEach(b => b.onclick = async () => { await api(`/api/admin/heading-rules/${enc(b.dataset.rule)}/${b.dataset.act}`, { method: 'POST' }); headings(); });
  }

  async function route() {
    if (!me.user.mfaEnabled) { document.getElementById('topnav').innerHTML = ''; return account(true); }
    const h = location.hash || '#/'; let m;
    try {
      if (h.startsWith('#/payments')) await payments(); else if ((m = h.match(/^#\/case\/([\w-]+)$/))) await casePage(m[1]); else if ((m = h.match(/^#\/customer\/([\w-]+)$/))) await customer(m[1]);
      else ({ '#/business': business, '#/payments': payments, '#/prices': prices, '#/showcase': showcase, '#/headings': headings, '#/system': system, '#/customers': customers, '#/requests': requests, '#/retention': retention, '#/outbox': outbox, '#/audit': audit, '#/account': () => account(false) }[h] || work)();
    } catch (e) { if (e.status === 401) location.href = 'index.html'; else view.innerHTML = `<p class="cg-msg cg-err">${esc(e.message)}</p>`; }
  }
  (async () => {
    try { me = await api('/api/auth/me'); } catch (e) { me = { user: null }; }
    if (!me.user || me.mfaPending) { location.href = 'index.html'; return; }
    if (me.user.role !== 'admin') { location.href = 'dashboard.html'; return; }
    if (me.user.mustChangePassword) { CG.forcePassword(view, () => location.reload()); return; }
    if (me.user.mfaEnabled) nav(); addEventListener('hashchange', route); route();
  })();
})();
