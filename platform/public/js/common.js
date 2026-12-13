// Shared portal helpers: API calls (with the request header the API requires), escaping and formatting.
(function (G) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  async function api(path, opts) {
    const o = Object.assign({ method: 'GET' }, opts || {}), h = { 'X-CG-Request': '1' };
    let body = o.body;
    if (body !== undefined && !(body instanceof Blob) && !(body instanceof ArrayBuffer) && !(body instanceof Uint8Array)) { h['Content-Type'] = 'application/json'; body = JSON.stringify(body); }
    const r = await fetch(path, { method: o.method, headers: h, body, credentials: 'same-origin' });
    let data = null; try { data = await r.json(); } catch (e) { data = null; }
    if (!r.ok) { const e = new Error((data && data.error) || 'Something went wrong. Please try again.'); e.status = r.status; e.code = data && data.code; e.buy = data && data.buy; throw e; }
    return data;
  }
  const date = iso => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  const dateTime = iso => iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const size = n => n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(0) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  const STATUS = { 'draft': 'Preparing', 'submitted': 'Data sent', 'checking': 'Checking your data', 'more-data': 'More information needed',
    'analysing': 'Analysis in progress', 'report-ready': 'Report ready', 'closed': 'Closed', 'not-proceeding': 'Not proceeding' };
  const STEPS = ['draft', 'submitted', 'checking', 'analysing', 'report-ready'];
  function msg(el, text, kind) { if (!el) return; el.textContent = text || ''; el.className = 'cg-msg' + (kind ? ' cg-' + kind : ''); }
  function form(el) { const o = {}; new FormData(el).forEach((v, k) => { o[k] = typeof v === 'string' ? v : v; }); return o; }
  function busy(btn, on) { if (!btn) return; btn.disabled = !!on; btn.dataset.label = btn.dataset.label || btn.textContent; btn.textContent = on ? 'Please wait…' : btn.dataset.label; }
  const token = () => decodeURIComponent((location.hash || '').slice(1));
  G.CG = { esc, api, date, dateTime, size, STATUS, STEPS, msg, form, busy, token };
  // the private test environment says so on every page, and sign-up asks for confirmation of fictional data only
  if (typeof location !== 'undefined' && typeof document !== 'undefined' && document.body !== undefined && typeof fetch === 'function' && !/render\.html$/.test(location.pathname)) fetch('/api/health').then(r => r.json()).then(h => { if (!h || h.environment !== 'staging') return;
    const show = () => { const d = document.createElement('div'); d.className = 'cg-testenv'; d.setAttribute('role', 'note');
      d.textContent = 'TEST ENVIRONMENT: use fictional data only. Do not upload real business or customer data.';
      d.style.cssText = 'background:#8a1c1c;color:#fff;text-align:center;padding:8px 12px;font-weight:600;font-size:14px'; document.body.prepend(d);
      const reg = document.getElementById('register'); if (reg && !reg.querySelector('[name=fictionalOnly]')) { const l = document.createElement('label');
        l.innerHTML = '<input type="checkbox" name="fictionalOnly" required> I will use fictional test data only (this is a test environment)'; const btn = reg.querySelector('button'); reg.insertBefore(l, btn); } };
    document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', show) : show(); }).catch(() => null);
})(window);
