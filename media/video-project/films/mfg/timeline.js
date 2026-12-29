// THE MANUFACTURING DIAGNOSTIC FILM: the paid Manufacturing Diagnostic journey on staging (fictional Northstar), Stripe TEST
// checkout, the analysis behind the report (the website's demonstration charts) and the staging-built report pages (assets/report/m-*.jpg).
(() => {
const LEAD = 0.4, T = DATA.timing, S = (id, i) => LEAD + T[id].sentences[i].start, E = (id, i) => LEAD + T[id].sentences[i].end;
const { el, ramp, easeOut, lerp } = H, dur = (id, tail = .45) => +(LEAD + T[id].duration + tail).toFixed(2), PW = 595.92, pageW = 980, s = pageW / PW;
const fadeUp = (e, t, a, d = 22) => { const k = easeOut(ramp(t, a, a + .6)); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * d}px)`; return k; };
const page = img => ({ img, x: (1920 - pageW) / 2, y: 60, w: pageW });
const card = (kicker, title, sub, note) => ({ type: 'html', t0: 0, t1: 99, build(L, b) {
    b.k = el('div', 'title', `<div style="font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:#9CC3A0;font-weight:700">${kicker}</div><div style="font-size:84px;margin-top:22px">${title}</div><div style="font-size:34px;font-weight:500;color:#C3D1D7;margin-top:24px;letter-spacing:0">${sub}</div>`); b.k.style.cssText += 'left:260px;top:300px'; L.appendChild(b.k);
    b.n = el('div', 'note', note); b.n.style.cssText += 'left:262px;top:760px;font-size:20px'; L.appendChild(b.n); },
  draw(L, t, b) { fadeUp(b.k, t, .15); fadeUp(b.n, t, 1.2, 10); } });
const intro = { id: 'intro', lead: LEAD, dur: dur('intro'), fadeIn: .01, beats: [card('SCIE Diagnostic: Manufacturing', 'For manufacturers with materials<br>and bills of materials.', 'Everything in the Stock Diagnostic, plus materials planning, purchasing and production', 'Shown with a fictional business, Northstar Industrial Components, on our test system.')] };
const understand = { id: 'understand', lead: LEAD, dur: dur('understand'), chapter: '01', name: 'Understand', tag: true, beats: [
  { type: 'screen', shot: 'w-mfg-business', url: '/manufacturing-diagnostic', t0: 0, t1: S('understand', 1) - .3, from: { cx: 720, cy: 420, z: 1.5 }, to: { cx: 720, cy: 420, z: 1.6 }, hl: [{ r: 'facts', t0: .8, pad: 8 }] },
  { type: 'screen', shot: 'w-mfg-business', url: '/manufacturing-diagnostic', t0: S('understand', 1) - .3, t1: 99, from: { cx: 720, cy: 560, z: 1.6 }, to: { cx: 720, cy: 570, z: 1.7 } },
] };
const register = { id: 'register', lead: LEAD, dur: dur('register', .6), chapter: '02', name: 'Choose and register', tag: true, beats: [
  { type: 'screen', shot: 'm-register-filled', url: '/signin', t0: 0, t1: 2.9, move: 'none', from: { cx: 960, cy: 560, z: 1.55 }, cursor: [[.5, 1150, 640], [2.2, 'r:button', 'r:button', true]] },
  { type: 'screen', shot: 'm-choose', url: '/dashboard', t0: 2.9, t1: 99, move: 'none', from: { cx: 960, cy: 220, z: 1.5 }, hl: [{ r: 'select', t0: 3.3, pad: 6 }], cursor: [[3.4, 1300, 420], [5.4, 'r:button', 'r:button', true]] },
] };
const u2 = S('upload', 1);
const upload = { id: 'upload', lead: LEAD, dur: dur('upload'), chapter: '03', name: 'Upload and match', tag: true, beats: [
  { type: 'screen', shot: 'm-case-new', url: '/dashboard', t0: 0, t1: u2 - .3, move: 'none', from: { cx: 960, cy: 220, z: 1.45 }, hl: [{ r: 'pick', t0: .4, pad: 8 }], cursor: [[.3, 1250, 460], [1.8, 'r:pick', 'r:pick', true]] },
  { type: 'screen', shot: 'm-matching-detail', url: '/dashboard', t0: u2 - .3, t1: 99, from: { cx: 960, cy: 520, z: 1.4 }, to: { cx: 990, cy: 560, z: 1.55 }, hl: [{ r: 'sheetok', t0: u2 + .4, pad: 4 }, { r: 'conf', t0: u2 + 2.2, pad: 6 }] },
] };
const validate = { id: 'validate', lead: LEAD, dur: dur('validate'), chapter: '04', name: 'Check', tag: true, beats: [
  { type: 'screen', shot: 'm-checked', url: '/dashboard', t0: 0, t1: 99, from: { cx: 960, cy: 380, z: 1.35 }, to: { cx: 960, cy: 560, z: 1.35 }, moveAt: 2.4, moveTo: 3.6, hl: [{ r: 'ready', t0: .8, pad: 6 }, { r: 'bomrows', t0: 3.8, pad: 6 }] },
] };
const p2 = S('pay', 1);
const pay = { id: 'pay', lead: LEAD, dur: dur('pay', 1.0), chapter: '05', name: 'Pay and send', tag: true, notes: [{ t0: p2 - .2, text: "Stripe test mode on our test system: no real payment" }], beats: [
  { type: 'screen', shot: 'm-buy', url: '/dashboard', t0: 0, t1: p2 - .4, move: 'none', from: { cx: 960, cy: 300, z: 1.5 }, hl: [{ r: 'buy', t0: .8, pad: 6 }], cursor: [[.6, 1150, 560], [2.4, 'r:buy', 'r:buy', true]] },
  { type: 'screen', shot: 'm-stripe-checkout', url: '', t0: p2 - .4, t1: E('pay', 1) + .2, from: { cx: 820, cy: 330, z: 1.5 }, to: { cx: 820, cy: 330, z: 1.62 }, hl: [{ r: 'amount', t0: p2 + .3, pad: 8 }] },
  { type: 'screen', shot: 'm-dashboard-sent', url: '/dashboard', t0: E('pay', 1) + .2, t1: 99, move: 'none', from: { cx: 960, cy: 330, z: 1.55 }, hl: [{ r: 'progress', t0: E('pay', 1) + .6, pad: 6 }] },
] };
const I = k => S('intelligence', k), IE = k => E('intelligence', k), at1 = f => lerp(I(1), IE(1), f);
const intelligence = { id: 'intelligence', lead: LEAD, dur: dur('intelligence'), chapter: '06', name: 'Manufacturing intelligence', tag: true, notes: [{ t0: .2, text: "The analysis behind the report: SCIE's own results" }], beats: [
  { type: 'screen', shot: 'w-mfg-charts1', url: '/manufacturing-diagnostic', t0: 0, t1: at1(.45), from: { cx: 720, cy: 300, z: 1.7 }, to: { cx: 720, cy: 290, z: 1.85 }, hl: [{ r: 'f1', t0: .8, pad: 6 }] },
  { type: 'screen', shot: 'w-mfg-charts1', url: '/manufacturing-diagnostic', t0: at1(.45), t1: I(2) - .2, move: 'none', from: { cx: 1200, cy: 390, z: 1.7 }, hl: [{ r: 'f2', t0: at1(.45) + .3, pad: 6 }] },
  { type: 'screen', shot: 'w-mfg-charts2', url: '/manufacturing-diagnostic', t0: I(2) - .2, t1: I(3) - .2, from: { cx: 720, cy: 400, z: 1.6 }, to: { cx: 720, cy: 410, z: 1.7 }, hl: [{ r: 'f3', t0: I(2) + .3, pad: 6 }] },
  { type: 'screen', shot: 'w-mfg-findings', url: '/manufacturing-diagnostic', t0: I(3) - .2, t1: 99, from: { cx: 960, cy: 420, z: 1.5 }, to: { cx: 960, cy: 430, z: 1.6 }, hl: [{ r: 'list', t0: I(3) + .3, pad: 6 }] },
] };

const findings = { id: 'findings', lead: LEAD, dur: dur('findings'), chapter: '07', name: 'Findings and evidence', tag: true, notes: [{ t0: .2, text: 'The Manufacturing Diagnostic SCIE built on our test system' }], beats: [
  { type: 'docs', t0: 0, t1: 3.6, pages: [page('m-03.jpg')], keys: [[0, 960, 640, .62], [1.0, 960, 640, .62], [3.0, 960, 60 + 330 * s, 1.35], [3.8, 960, 60 + 340 * s, 1.4]] },
  { type: 'docs', t0: 3.6, t1: 7.4, pages: [page('m-06.jpg')], keys: [[3.6, 960, 60 + 260 * s, 1.3], [7.6, 960, 60 + 280 * s, 1.42]] },
  { type: 'docs', t0: 7.4, t1: 99, pages: [page('m-09.jpg')], keys: [[7.4, 960, 60 + 220 * s, 1.25], [99, 960, 60 + 260 * s, 1.38]] },
] };
const r2 = S('receive', 2);
const receive = { id: 'receive', lead: LEAD, dur: dur('receive', 1.6), chapter: '08', name: 'Your report', tag: true, fadeOut: 1.0, beats: [
  { type: 'screen', shot: 'm-report-ready', url: '/dashboard', t0: 0, t1: r2 - .3, from: { cx: 960, cy: 520, z: 1.25 }, to: { cx: 960, cy: 560, z: 1.35 }, hl: [{ r: 'readyStep', t0: .4, t1: 2.4, pad: 6 }, { r: 'incl', t0: 2.4, t1: 4.6, pad: 6 }, { r: 'download', t0: 4.6, pad: 8 }] },
  { type: 'html', t0: r2 - .3, t1: 99, build(L, b) { b.l = el('div', 'title', 'SCIE Diagnostic: Manufacturing'); b.l.style.cssText += 'left:260px;top:300px;font-size:84px'; b.p = el('div', 'title', '<em>£59.99</em> <span style="font-size:34px;font-weight:500;color:#C3D1D7">fixed price, shown before you buy</span>'); b.p.style.cssText += 'left:260px;top:420px;font-size:64px';
      b.c = el('div', '', '<span class="cta">Start with a free Health Check →</span>'); b.c.style.cssText = 'position:absolute;left:260px;top:580px'; b.n = el('div', 'note', 'Northstar Industrial Components is a fictional business. Payment shown in Stripe test mode on our test system.'); b.n.style.cssText += 'left:262px;top:720px;font-size:19px'; L.append(b.l, b.p, b.c, b.n); },
    draw(L, t, b) { const a = r2 - .3; fadeUp(b.l, t, a + .1); fadeUp(b.p, t, a + .5); fadeUp(b.c, t, a + 1.0); fadeUp(b.n, t, a + 1.6, 10); } },
] };
window.TIMELINE = { scenes: [intro, understand, register, upload, validate, pay, intelligence, findings, receive] };
})();
