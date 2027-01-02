// THE INTRODUCTION FILM: what Chain Genius and SCIE do, for whom, and why it matters. Product screens are the new website's
// demonstration pages (fictional businesses) and the customer portal; text animations use only claims from the published site.
(() => {
const LEAD = 0.45, T = DATA.timing, S = (id, i) => LEAD + T[id].sentences[i].start, E = (id, i) => LEAD + T[id].sentences[i].end;
const { el, ramp, easeOut, lerp, ease } = H, dur = (id, tail = .5) => +(LEAD + T[id].duration + tail).toFixed(2);
const fadeUp = (e, t, a, d = 22) => { const k = easeOut(ramp(t, a, a + .6)); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * d}px)`; return k; };
const LOGO = `<div class="mark">CG</div><div class="word"><b>Chain Genius</b><small>CONSULTING</small></div>`;

// 1. the problem: the information is there, scattered
const FILES = [['Stock count', 'xlsx'], ['Monthly sales', 'csv'], ['Purchase orders', 'xlsx'], ['Supplier list', 'csv'], ['Bills of materials', 'xlsx']];
const ISSUES = [['Shortages', 'bad'], ['Excess stock', 'warn'], ['Late suppliers', 'bad'], ['Missing materials', 'warn']];
const POS = [[300, 360], [760, 300], [1220, 360], [470, 640], [1010, 660]], IPOS = [[560, 500], [1060, 470], [300, 820], [1330, 590]];
const problem = { id: 'problem', lead: LEAD, dur: dur('problem', .4), fadeIn: .01, beats: [{ type: 'html', t0: 0, t1: 99,
  build(L, b) { b.h = el('div', 'title', 'The information is there.<br><em>The picture isn\'t.</em>'); b.h.style.cssText += 'left:260px;top:120px;font-size:64px'; L.appendChild(b.h);
    b.f = FILES.map(([n, x], i) => { const d = el('div', 'filecard', `<span class="fx">${x.toUpperCase()}</span><b>${n}</b><i></i><i></i><i></i>`); d.style.left = POS[i][0] + 'px'; d.style.top = (POS[i][1] + 40) + 'px'; L.appendChild(d); return d; });
    b.i = ISSUES.map(([n, tone], i) => { const d = el('div', 'issue ' + tone, n); d.style.left = IPOS[i][0] + 'px'; d.style.top = (IPOS[i][1] + 40) + 'px'; L.appendChild(d); return d; }); },
  draw(L, t, b) { fadeUp(b.h, t, .3); const s1 = S('problem', 1), s3 = S('problem', 3);
    b.f.forEach((d, i) => { const k = fadeUp(d, t, s1 + .8 + i * .75); d.style.transform += ` rotate(${[-4, 3, -2, 4, -3][i] * k}deg)`; });
    b.i.forEach((d, i) => { const k = easeOut(ramp(t, s3 + .5 + i * .7, s3 + 1.1 + i * .7)); d.style.opacity = k; d.style.transform = `scale(${lerp(.7, 1, k)})`; });
    const fade = 1 - ramp(t, E('problem', 4) - .2, E('problem', 4) + .4); b.f.forEach(d => d.style.filter = `blur(${(1 - fade) * 3}px)`); } }] };

// 2. the solution: SCIE turns the files into ranked, evidenced findings
const FIND = [['Act now', 'tier-now', 'Product at critical risk of running out', '£1,141 a month of sales'], ['Act now', 'tier-now', 'Purchases needed now or this week', '£788'], ['Act this week', 'tier-week', 'Sales relying on one often-late supplier', '£27,201 a year'], ['Monitor', 'tier-mon', 'Stock beyond 90 days of cover', '£1,122']];
const solution = { id: 'solution', lead: LEAD, dur: dur('solution', .4), chapter: '', beats: [{ type: 'html', t0: 0, t1: 99,
  build(L, b) { b.logo = el('div', 'logo', LOGO); b.logo.style.cssText = 'position:absolute;left:260px;top:120px;transform:scale(.7);transform-origin:0 50%'; L.appendChild(b.logo);
    b.t = el('div', 'title', '<span style="font-size:120px;letter-spacing:-.04em">SCIE</span><div style="font-size:44px;font-weight:600;margin-top:10px;color:#fff">Supply Chain <em>Intelligence</em> Engine</div>'); b.t.style.cssText += 'left:260px;top:250px'; L.appendChild(b.t);
    b.steps = ['Reads the exports you already have', 'Checks what the data can support', 'Analyses every product, material and supplier'].map((s, i) => { const d = el('div', 'chip', s); d.style.left = '260px'; d.style.top = (560 + i * 86) + 'px'; L.appendChild(d); return d; });
    b.card = el('div', 'fcard', '<div class="fcard-h"><b>What needs doing first</b><span>Paws &amp; Claws (fictional)</span></div>' + FIND.map(f => `<div class="frow"><span class="tier ${f[1]}">${f[0]}</span><span class="ft">${f[2]}</span><b>${f[3]}</b></div>`).join('') + '<div class="fev">Each with the products affected, why it matters, what to do, and the evidence.</div>');
    b.card.style.cssText = 'position:absolute;left:1000px;top:250px;width:700px'; L.appendChild(b.card); b.rows = [...b.card.querySelectorAll('.frow')]; },
  draw(L, t, b) { fadeUp(b.logo, t, .1); b.logo.style.transform = 'scale(.7) ' + b.logo.style.transform; fadeUp(b.t, t, .5);
    const s1 = S('solution', 1); b.steps.forEach((d, i) => fadeUp(d, t, s1 + .4 + i * 1.6));
    const s2 = S('solution', 2); fadeUp(b.card, t, s2 - .2); b.rows.forEach((r, i) => fadeUp(r, t, s2 + .6 + i * .55, 12)); fadeUp(b.card.querySelector('.fev'), t, S('solution', 3) + 1, 10); } }] };

// 3. Stock and 4. Manufacturing: the real demonstration pages (fictional businesses)
const stock = { id: 'stock', lead: LEAD, dur: dur('stock', .4), chapter: 'For stock businesses', name: 'SCIE Diagnostic: Stock', tag: true, beats: [
  { type: 'screen', shot: 'v3s-stock', url: '/dashboard#/results', t0: 0, t1: 4.4, from: { cx: 960, cy: 640, z: 1.35 }, to: { cx: 960, cy: 660, z: 1.45 }, hl: [{ r: 'card1', t0: 1.0, pad: 6 }] },
  { type: 'screen', shot: 'v3s-buy', url: '/dashboard#/results', t0: 4.4, t1: 7.6, from: { cx: 960, cy: 560, z: 1.45 }, to: { cx: 960, cy: 560, z: 1.55 }, hl: [{ r: 'card1', t0: 4.8, pad: 6 }] },
  { type: 'screen', shot: 'v3s-money', url: '/dashboard#/results', t0: 7.6, t1: 10.4, from: { cx: 960, cy: 600, z: 1.35 }, to: { cx: 960, cy: 600, z: 1.45 }, hl: [{ r: 'tiles', t0: 8.0, pad: 6 }] },
  { type: 'screen', shot: 'v3s-suppliers', url: '/dashboard#/results', t0: 10.4, t1: 99, from: { cx: 900, cy: 580, z: 1.5 }, to: { cx: 800, cy: 580, z: 1.65 }, hl: [{ r: 'card1', t0: 10.8, pad: 6 }] },
] };
const mfg = { id: 'mfg', lead: LEAD, dur: dur('mfg', .4), chapter: 'For manufacturers', name: 'SCIE Diagnostic: Manufacturing', tag: true, beats: [
  { type: 'screen', shot: 'v3m-buy', url: '/dashboard#/results', t0: 0, t1: 6.6, from: { cx: 960, cy: 600, z: 1.35 }, to: { cx: 960, cy: 600, z: 1.5 }, hl: [{ r: 'card1', t0: 1.6, pad: 6 }] },
  { type: 'screen', shot: 'v3m-make-1', url: '/dashboard#/results', t0: 6.6, t1: 99, from: { cx: 960, cy: 520, z: 1.4 }, to: { cx: 960, cy: 540, z: 1.55 }, hl: [{ r: 'card', t0: 7.2, pad: 6 }] },
] };

// 4b. the customer portal and results (2 Jan 2027, owner brief: the homepage film shows the portal)
const pq = i => S('portal', i);
const portal = { id: 'portal', lead: LEAD, dur: dur('portal', .4), chapter: 'Your portal', name: 'Your results, item by item', tag: true, beats: [
  { type: 'screen', shot: 'v3s-overview', url: '/dashboard#/results', t0: 0, t1: 2.8, from: { cx: 960, cy: 560, z: 1.25 }, to: { cx: 960, cy: 600, z: 1.4 }, hl: [{ r: 'tabs', t0: .4, t1: 2.6, pad: 4 }] },
  { type: 'screen', shot: 'v3s-why', url: '/dashboard#/results', t0: 2.8, t1: 5.4, from: { cx: 960, cy: 560, z: 1.5 }, to: { cx: 880, cy: 600, z: 1.65 }, hl: [{ r: 'card1', t0: 3.1, pad: 6 }] },
  { type: 'screen', shot: 'v3s-stock-search', url: '/dashboard#/results', t0: 5.4, t1: 7.8, from: { cx: 860, cy: 330, z: 1.65 }, to: { cx: 860, cy: 330, z: 1.75 }, hl: [{ r: 'ftrow', t0: 5.8, pad: 4 }] },
  { type: 'screen', shot: 'v3s-xl-top', url: '/dashboard#/results', t0: 7.8, t1: 99, from: { cx: 960, cy: 300, z: 1.5 }, to: { cx: 960, cy: 300, z: 1.6 }, hl: [{ r: 'xl', t0: 8.2, pad: 8 }] },
] };

// 5. the value, and the safeguards
const value = { id: 'value', lead: LEAD, dur: dur('value', .5), beats: [
  { type: 'docs', t0: 0, t1: 99, pages: [{ img: 'dg-02.jpg', x: 1060, y: 170, w: 520, rot: 4, in: .2 }, { img: 'dg-06.jpg', x: 360, y: 170, w: 520, rot: -4, in: .4 }, { img: 'dg-01.jpg', x: 720, y: 130, w: 560, in: 0 }], keys: [[0, 960, 600, .9], [99, 960, 560, 1.0]] },
  { type: 'html', t0: 0, t1: 99, build(L, b) {
      b.a = ['Order before a shortage', 'Hold back on slow stock', 'Talk to a supplier'].map((s, i) => { const d = el('div', 'chip', s); d.style.left = (330 + i * 430) + 'px'; d.style.top = '90px'; L.appendChild(d); return d; });
      b.b = ['SCIE suggests. You decide.', 'Every report says how far the data can be relied on', 'First report checked by a consultant', 'Never used to train AI'].map((s, i) => { const d = el('div', 'badge', s); d.style.left = (i % 2 ? 1000 : 230) + 'px'; d.style.top = (700 + Math.floor(i / 2) * 96) + 'px'; L.appendChild(d); return d; }); },
    draw(L, t, b) { const s0 = S('value', 0); b.a.forEach((d, i) => fadeUp(d, t, s0 + 2.0 + i * 1.3, 14)); const s1 = S('value', 1), s2 = S('value', 2); fadeUp(b.b[0], t, s1, 14); fadeUp(b.b[1], t, s2 + .2, 14); fadeUp(b.b[2], t, s2 + 3.0, 14); fadeUp(b.b[3], t, s2 + 5.0, 14); } },
] };

// 6. close
const outro = { id: 'outro', lead: LEAD, dur: dur('outro', 1.8), fadeOut: 1.2, beats: [{ type: 'html', t0: 0, t1: 99,
  build(L, b) { b.logo = el('div', 'logo', LOGO); b.logo.style.cssText = 'position:absolute;left:260px;top:180px;transform:scale(.8);transform-origin:0 50%'; L.appendChild(b.logo);
    b.cta = el('div', '', '<span class="cta">Start with a free Health Check →</span>'); b.cta.style.cssText = 'position:absolute;left:260px;top:360px';
    b.l1 = el('div', 'title', 'Smarter Decisions.'); b.l1.style.cssText += 'left:260px;top:520px;font-size:96px'; b.l2 = el('div', 'title', '<em>A More Resilient Supply Chain.</em>'); b.l2.style.cssText += 'left:260px;top:630px;font-size:96px';
    b.n = el('div', 'note', 'Demonstrations shown with fictional businesses.'); b.n.style.cssText += 'left:262px;top:830px'; L.append(b.cta, b.l1, b.l2, b.n); },
  draw(L, t, b) { fadeUp(b.logo, t, .05); b.logo.style.transform = 'scale(.8) ' + b.logo.style.transform; fadeUp(b.cta, t, .4); fadeUp(b.l1, t, S('outro', 1) - .1); fadeUp(b.l2, t, S('outro', 2) - .1); fadeUp(b.n, t, S('outro', 2) + .8); } }] };

window.TIMELINE = { scenes: [problem, solution, stock, mfg, portal, value, outro] };
})();
