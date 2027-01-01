// THE SCIE MONITOR FILM (owner brief 30 Dec 2026, section 6): the same fictional pet shop after its Stock Diagnostic, captured on
// the local test portal running the platform's own code (assets/shots-mon): the Monitor offer, the monthly refresh with saved
// matching, "Since last report" (SCIE's real October-to-November comparison) and the report history. Stock only; no consultant.
(() => {
const LEAD = 0.4, T = DATA.timing, S = (id, i) => LEAD + T[id].sentences[i].start;
const { el, ramp, easeOut } = H, dur = (id, tail = .45) => +(LEAD + T[id].duration + tail).toFixed(2);
const fadeUp = (e, t, a, d = 22) => { const k = easeOut(ramp(t, a, a + .6)); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * d}px)`; return k; };
const card = (kicker, title, sub, note) => ({ type: 'html', t0: 0, t1: 99, build(L, b) {
    b.k = el('div', 'title', `<div style="font-size:22px;letter-spacing:.14em;text-transform:uppercase;color:#9CC3A0;font-weight:700">${kicker}</div><div style="font-size:84px;margin-top:22px">${title}</div><div style="font-size:34px;font-weight:500;color:#C3D1D7;margin-top:24px;letter-spacing:0">${sub}</div>`); b.k.style.cssText += 'left:260px;top:300px'; L.appendChild(b.k);
    b.n = el('div', 'note', note); b.n.style.cssText += 'left:262px;top:760px;font-size:20px'; L.appendChild(b.n); },
  draw(L, t, b) { fadeUp(b.k, t, .15); fadeUp(b.n, t, 1.2, 10); } });
const intro = { id: 'intro', lead: LEAD, dur: dur('intro'), fadeIn: .01, beats: [card('SCIE Monitor', 'Keep watching your stock,<br>month by month.', 'For businesses that buy and sell stock', 'Shown with a fictional business, Paws &amp; Claws Pet Supplies, on our test system.')] };
const s1 = S('subscribe', 1);
const subscribe = { id: 'subscribe', lead: LEAD, dur: dur('subscribe'), chapter: '01', name: 'Subscribe', tag: true, notes: [{ t0: .4, text: 'Test system: no real payment' }], beats: [
  { type: 'screen', shot: 'v-mon-offer2', url: '/dashboard#/billing', t0: 0, t1: s1 - .2, from: { cx: 960, cy: 400, z: 1.45 }, to: { cx: 960, cy: 400, z: 1.55 } },
  { type: 'screen', shot: 'v-mon-agree2', url: '/dashboard#/billing', t0: s1 - .2, t1: 99, move: 'none', from: { cx: 900, cy: 460, z: 1.55 }, hl: [{ r: 'monthly', t0: s1 + .4, pad: 6 }] },
] };
const r1 = S('refresh', 1);
const refresh = { id: 'refresh', lead: LEAD, dur: dur('refresh'), chapter: '02', name: 'Monthly refresh', tag: true, beats: [
  { type: 'screen', shot: 'v-mon-refresh-card', url: '/dashboard', t0: 0, t1: r1 - .2, move: 'none', from: { cx: 960, cy: 300, z: 1.5 }, hl: [{ r: 'start', t0: .8, pad: 6 }], cursor: [[.6, 1200, 520], [2.6, 'r:start', 'r:start', true]] },
  { type: 'screen', shot: 'v-mon-matching', url: '/dashboard', t0: r1 - .2, t1: 99, from: { cx: 960, cy: 420, z: 1.35 }, to: { cx: 960, cy: 520, z: 1.4 } },
] };
const send = { id: 'send', lead: LEAD, dur: dur('send'), chapter: '03', name: 'Check and send', tag: true, beats: [
  { type: 'screen', shot: 'v-mon-send', url: '/dashboard', t0: 0, t1: 99, move: 'none', from: { cx: 960, cy: 300, z: 1.6 }, hl: [{ r: 'button', t0: S('send', 1), pad: 6 }], cursor: [[S('send', 1) - .4, 1200, 520], [S('send', 1) + 1.4, 'r:button', 'r:button', true]] },
] };
const since = { id: 'since', lead: LEAD, dur: dur('since'), chapter: '04', name: 'Changes over time', tag: true, beats: [
  { type: 'screen', shot: 'v3o-since', url: '/dashboard#/results', t0: 0, t1: S('since', 2) + 3.2, from: { cx: 960, cy: 620, z: 1.3 }, to: { cx: 960, cy: 660, z: 1.45 },
    hl: [{ r: 'tabs', t0: S('since', 1) - .2, t1: S('since', 2), pad: 4 }, { r: 'tiles', t0: S('since', 2), pad: 6 }] },
  { type: 'screen', shot: 'v3o-since-trend', url: '/dashboard#/results', t0: S('since', 2) + 3.2, t1: S('since', 3) - .3, from: { cx: 960, cy: 560, z: 1.35 }, to: { cx: 960, cy: 600, z: 1.5 }, hl: [{ r: 'trend', t0: S('since', 2) + 3.6, pad: 6 }] },
  { type: 'screen', shot: 'v3o-since-why', url: '/dashboard#/results', t0: S('since', 3) - .3, t1: 99, from: { cx: 960, cy: 420, z: 1.4 }, to: { cx: 960, cy: 460, z: 1.55 }, hl: [{ r: 'chg', t0: S('since', 3), pad: 6 }] },
] };
const h1 = S('history', 1);
const history = { id: 'history', lead: LEAD, dur: dur('history'), chapter: '05', name: 'Your history', tag: true, beats: [
  { type: 'screen', shot: 'v3o-overview', url: '/dashboard', t0: 0, t1: h1 - .2, from: { cx: 960, cy: 380, z: 1.4 }, to: { cx: 960, cy: 420, z: 1.5 } },
  { type: 'screen', shot: 'v-mon-history', url: '/dashboard', t0: h1 - .2, t1: 99, move: 'none', from: { cx: 960, cy: 230, z: 1.7 }, hl: [{ r: 'history', t0: h1 + .4, pad: 8 }] },
] };
const outro = { id: 'outro', lead: LEAD, dur: dur('outro', 2.4), fadeOut: 1.0, beats: [
  { type: 'html', t0: 0, t1: 99, build(L, b) { b.l = el('div', 'title', 'SCIE Monitor'); b.l.style.cssText += 'left:260px;top:230px;font-size:84px';
      b.p = el('div', 'title', '<em>£29.99</em> <span style="font-size:34px;font-weight:500;color:#C3D1D7">a month</span> &nbsp;<span style="font-size:40px;color:#8DAE90">or</span>&nbsp; <em>£299.99</em> <span style="font-size:34px;font-weight:500;color:#C3D1D7">a year</span>'); b.p.style.cssText += 'left:260px;top:350px;font-size:60px';
      b.u = el('div', '', '<ul style="margin:0;padding-left:30px;font-size:30px;line-height:1.7;color:#E7F0E8"><li>One refreshed stock analysis each month</li><li>Annual: 12 monthly refreshes across the year</li><li>Stock analysis only · no consultant services · cancel any time</li></ul>'); b.u.style.cssText = 'position:absolute;left:260px;top:480px';
      b.n = el('div', 'note', 'Paws &amp; Claws Pet Supplies is a fictional business. Filmed on our test system.'); b.n.style.cssText += 'left:262px;top:800px;font-size:19px'; L.append(b.l, b.p, b.u, b.n); },
    draw(L, t, b) { fadeUp(b.l, t, .1); fadeUp(b.p, t, .5); fadeUp(b.u, t, 1.0); fadeUp(b.n, t, 1.8, 10); } }] };
window.TIMELINE = { scenes: [intro, subscribe, refresh, send, since, history, outro] };
})();
