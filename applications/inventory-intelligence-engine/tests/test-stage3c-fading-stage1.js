// Fading Stage 1 (owner authorisation 29 Nov 2026, "Fading Stage 1 - Execute the Approved Work"; specification
// stage3-design/stage3c/phase2/FADING-STAGE1-SPEC-v3.md section 8). SHADOW ONLY. SYNTHETIC DATA ONLY.
// Proves: suspected Fading products receive the approved floors (SS = max(occ.ss, ssR, ropR - occ.ltDemand), ROP = occ.ltDemand + SS,
// engine-calculated ropR / ssR) with a normal order suggestion; the stage3c-p2-v4 branch is kept behind {fadingStage1: false};
// ordinary Occasional and every other segment are unchanged; detection and exits are unchanged; the shadow cannot change the
// customer-facing analysis. Expected values are worked out here from the formula, not read back from the implementation.
// NOT YET REGISTERED in tests/accepted-results.json (registration needs the owner's approval).
const fs = require('fs'), path = require('path'), vm = require('vm');
const XLSX = require('xlsx');
const APP = path.join(__dirname, '..'), js = n => fs.readFileSync(path.join(APP, 'js', n), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL: ' + m); } };
const near = (a, b, e) => Math.abs(a - b) <= (e || 1e-9) * Math.max(1, Math.abs(b));
const ctx = vm.createContext({ XLSX, console, Math, Date, JSON, Intl, WeakMap, Set, document: { querySelector: () => ({ textContent: '', innerHTML: '' }), addEventListener() {}, querySelectorAll: () => [] } });
vm.runInContext([js('calculations.js'), js('forecasting.js'), js('app.js'), js('excel-import.js'), js('engine/engine-api.js')].join('\n;\n') + '\n;this.__go=wb=>{WB=wb;R=analyse();return R};this.__S=CGShadow;this.__P=CGProfile;this.__fc=fcast;this.__fcAll=()=>fcAll();this.__E=CGEngine;this.__CFG=CFG;', ctx);
const S = ctx.__S, P = ctx.__P, DPM = 365 / 12, OFF = { fadingStage1: false };
/* 1. identification and the switch */
ok(S.FADING_S1 === true && S.VER === 'stage3c-p2-v5-fading-s1', 'Stage 1 is identifiable: FADING_S1 true, shadow version stage3c-p2-v5-fading-s1');
/* 2. hand-made suspected product: 24 months of 50, then 8 zero months (lead time 2 months) */
const last = Date.UTC(2026, 9, 1), base = (hc, o) => Object.assign({ id: 'T', hc, h: hc.filter(v => v !== null), lt: 2 * DPM, ltS: 0, cost: 10, av: 50, pos: 50, moq: 0 }, o || {});
const hcF = new Array(24).fill(50).concat(new Array(8).fill(0)), pF = P.profile(hcF);
ok(pF.segment === 'Fading' && /last 8 recorded months are all zero/.test(pF.why), 'detection (unchanged): 24 x 50 then 8 zeros is Fading through the zero route');
const occOf = x => { const F = ctx.__fc(x, last); return { F, occ: S.policy(x, F, Object.assign({}, pF, { segment: 'Occasional' }), last) }; };
const expect = (x, occ) => { const ss = Math.max(occ.ss, isFinite(x.ssR) ? x.ssR : -Infinity, isFinite(x.ropR) ? x.ropR - occ.ltDemand : -Infinity), rop = occ.ltDemand + ss;
  return { ss, rop, order: x.pos <= rop ? Math.max(0, Math.ceil(rop + occ.monthDemand - x.pos)) : 0 }; };
{ // (a) the Occasional policy governs (approved floors below it)
  const x = base(hcF, { ropR: 1, ssR: 0.5 }), { F, occ } = occOf(x), s = S.policy(x, F, pF, last), e = expect(x, occ);
  ok(occ.basis === 'occasional' && occ.ss > 0.5 && occ.rop > 1, 'case (a) set-up: the Occasional policy is above both approved floors');
  ok(s.basis === 'suspected fading' && s.policy === 'reorder point' && near(s.ss, occ.ss) && near(s.rop, occ.rop) && near(s.ltDemand, occ.ltDemand) && !s.fadingStage1.floorBinds, `case (a): SS = occ.ss ${occ.ss.toFixed(3)}, ROP = occ.rop ${occ.rop.toFixed(3)}`);
  ok(s.order === e.order && (x.pos > s.rop || s.order > 0), `case (a): normal order suggestion ${e.order} (position ${x.pos}, ROP ${s.rop.toFixed(2)})`);
  ok(s.why.some(w => /Demand may be fading: 8 recorded months with no sales after regular demand/.test(w)) && s.why.some(w => /never below the approved reorder point/.test(w)), 'case (a): review wording (zero route, months-based)');
}
{ // (b) the approved ROP floor binds: SS = ropR - occ.ltDemand
  const x0 = base(hcF), { occ } = occOf(x0), x = base(hcF, { ropR: occ.rop + 40, ssR: 0 }), F = ctx.__fc(x, last), s = S.policy(x, F, pF, last), e = expect(x, occ);
  ok(near(s.ss, x.ropR - occ.ltDemand) && near(s.rop, x.ropR) && s.fadingStage1.floorBinds && s.rop >= x.ropR - 1e-9, `case (b): ROP raised to the approved ROP ${x.ropR.toFixed(2)}, SS = ropR - ltDemand`);
  ok(s.order === e.order && s.order > 0, `case (b): order ${e.order} = ceil(ROP + month demand - position)`);
  ok(s.why.some(w => /safety stock raised from/.test(w)), 'case (b): the floor is explained');
}
{ // (c) the approved SS floor binds: SS = ssR, ROP = ltDemand + ssR (above ropR)
  const x0 = base(hcF), { occ } = occOf(x0), x = base(hcF, { ropR: 0, ssR: occ.ss + 25 }), F = ctx.__fc(x, last), s = S.policy(x, F, pF, last);
  ok(near(s.ss, x.ssR) && near(s.rop, occ.ltDemand + x.ssR) && near(s.rop, s.ltDemand + s.ss), 'case (c): SS = approved SS; ROP = lead-time demand + SS (consistent)');
}
{ // (d) approved figures not calculable: those floors are skipped and flagged
  const x = base(hcF, { ropR: NaN, ssR: NaN }), { F, occ } = occOf(x), s = S.policy(x, F, pF, last);
  ok(s.floorMissing === true && near(s.ss, occ.ss) && s.why.some(w => /not calculable/.test(w)), 'case (d): ropR / ssR not finite -> floors skipped, product flagged for checking');
}
{ // (e) the workbook policy (ropU / ssU) is NOT the floor
  const x = base(hcF, { ropR: 1, ssR: 0.5, ropU: 10000, ssU: 10000 }), { F, occ } = occOf(x), s = S.policy(x, F, pF, last);
  ok(near(s.rop, occ.rop) && s.rop < 10000, 'case (e): a large workbook ROP / SS (ropU / ssU) does not raise the Stage 1 policy');
}
{ // (f) the switch: {fadingStage1: false} gives the stage3c-p2-v4 behaviour exactly
  const x = base(hcF, { ropR: 1, ssR: 0.5 }), F = ctx.__fc(x, last), s = S.policy(x, F, pF, last, OFF), rec = F.ok ? F.f[0] : 0;
  ok(s.basis === 'fading' && s.ss === 0 && s.order === 0 && s.policy === 'run down' && near(s.rop, rec * 2), 'switch off: no safety stock, no order suggestion, ROP = forecast x lead time (v4)');
}
{ // (g) collapse route wording; MOQ applied to the normal suggestion
  const hc = new Array(18).fill(20).concat(new Array(6).fill(4)), p = P.profile(hc), x = base(hc, { ropR: 0, ssR: 0, pos: 0, moq: 500 }), F = ctx.__fc(x, last), s = S.policy(x, F, p, last);
  ok(p.segment === 'Fading' && s.why.some(w => /sales down to 20% of the typical month/.test(w)), 'collapse route (unchanged detection): wording "sales down to 20%"');
  ok(s.order === 500, 'order raised to the minimum order quantity, as for any reorder-point product');
}
{ // (h) 12+ zero months: Z12 wording (advisory only)
  const hc = new Array(24).fill(10).concat(new Array(13).fill(0)), p = P.profile(hc), x = base(hc, { ropR: 0, ssR: 0 }), F = ctx.__fc(x, last), s = S.policy(x, F, p, last);
  ok(p.segment === 'Fading' && s.why.includes('12 or more months without sales'), '13 zero months: "12 or more months without sales" wording');
}
/* 3. detection and exits unchanged (profiles are computed before, and independently of, the shadow policy) */
{ const cases = [[new Array(24).fill(10).concat(new Array(4).fill(0)), 'Fast & steady'], [new Array(24).fill(10).concat(new Array(5).fill(0)), 'Fading'],
    [new Array(24).fill(10).concat(new Array(5).fill(0), [10]), 'Fading'], [new Array(24).fill(10).concat(new Array(5).fill(0), [10, 10]), 'Fast & steady'],
    [new Array(22).fill(10).concat(new Array(21).fill(0)), 'Too little history'], [new Array(20).fill(10).concat([0, 0, 0, 0, 0, 0, 10, 0, 0, 0, 0]), 'Occasional']];
  cases.forEach(([hc, want], i) => { const p = P.profile(hc), before = JSON.stringify(p), x = base(hc, { ropR: 5, ssR: 2 }); S.policy(x, ctx.__fc(x, last), p, last);
    ok(p.segment === want && JSON.stringify(p) === before, `detection case ${i + 1}: ${want}; the profile is not changed by the shadow policy`); }); }
/* 4. the protected 480-product library workbook: unaffected products identical, suspected products floored, customer outputs untouched */
{ const wb = XLSX.readFile(path.join(APP, 'tests/fixtures/stage3c/stage3c-library-480x36.xlsx'), { cellDates: true });
  const R = ctx.__go(wb), fg0 = JSON.stringify({ fg: R.fg, rm: R.rm }), F = ctx.__fcAll(), prof = ctx.__E.profiles();
  const on = S.forResult(R, F, prof, { service: 0.95 }), off = S.forResult(R, F, prof, { service: 0.95, fadingStage1: false });
  ok(JSON.stringify({ fg: R.fg, rm: R.rm }) === fg0, 'customer-facing analysis rows (R.fg, R.rm) are unchanged after both shadow runs');
  const ids = R.fg.map(x => x.id), seg = id => prof.products[id] && prof.products[id].segment, fad = ids.filter(id => seg(id) === 'Fading'), rest = ids.filter(id => seg(id) !== 'Fading');
  ok(fad.length > 0 && rest.length + fad.length === 480, `library: ${fad.length} suspected Fading, ${rest.length} other products`);
  ok(rest.every(id => JSON.stringify(on.items[id]) === JSON.stringify(off.items[id])), 'every non-Fading product (Fast & steady, Variable, Occasional, New, Too little history) is identical with Stage 1 on and off');
  const occ = rest.filter(id => seg(id) === 'Occasional'); ok(occ.length > 0 && occ.every(id => on.items[id].basis === 'occasional'), `ordinary Occasional products (${occ.length}) keep their own Occasional policy`);
  const byId = Object.fromEntries(R.fg.map(x => [x.id, x]));
  ok(fad.every(id => { const s = on.items[id], x = byId[id]; return s.basis === 'suspected fading' && s.policy === 'reorder point' && s.rop >= x.ropR - 1e-9 && s.ss >= x.ssR - 1e-9 && near(s.rop, s.ltDemand + s.ss) && s.rop >= s.fadingStage1.occRop - 1e-9 && s.ss >= s.fadingStage1.occSs - 1e-9; }),
    'every suspected product: ROP >= approved ROP and Occasional ROP, SS >= approved SS and Occasional SS, ROP = lead-time demand + SS');
  ok(fad.every(id => { const s = on.items[id], x = byId[id]; return !(isFinite(x.pos) && x.pos <= s.rop) || s.order > 0; }), 'every suspected product at or below its ROP gets an order suggestion');
  ok(fad.every(id => off.items[id].basis === 'fading' && off.items[id].order === 0), 'switch off: every suspected product is back on the v4 run-down policy');
  ok(ctx.__E.profiles() === prof || JSON.stringify(ctx.__E.profiles()) === JSON.stringify(prof), 'profiles unchanged by the shadow runs');
  ok(R.fg.every(x => on.items[x.id] && on.items[x.id].ver === S.VER), 'every shadow item carries the Stage 1 version');
}
console.log(`test-stage3c-fading-stage1: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
