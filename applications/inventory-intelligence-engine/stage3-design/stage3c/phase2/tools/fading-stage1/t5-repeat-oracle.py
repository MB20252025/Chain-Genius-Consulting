# Fading Stage 1 v3, T5 repeated-gap oracle. An INDEPENDENT re-implementation of the profile rule TEXT (forecasting.js header comment
# lines 100-106 and lifecycle lines 161-172, transcribed by hand; it does not call or copy the engine) for constant series without
# blanks. Compares its expected segment with the engine's (v3-t5-repeat-engine.json). Depends on: run-t5-repeat.js output.
# Usage: python3 tools/fading-stage1/t5-repeat-oracle.py > fading-stage1/v3-t5-repeat.json   (exit 1 on any difference)
import json, math, sys, statistics as st
TH = dict(adi=1.32, minU=12, minD=4, win=24, newM=6, fadeMin=5, fadeAdi=4, collapse=0.25)
def expect(v):
    M = len(v); first = next((i for i, x in enumerate(v) if x > 0), -1)
    w0 = max(first, M - TH['win']); U = M - w0; D = sum(1 for x in v[w0:] if x > 0)
    isNew = first >= M - TH['newM']; labelled = U >= TH['minU'] and D >= TH['minD']; route = None
    z = 0; lastPos = -1
    for i in range(M - 1, -1, -1):
        if v[i] == 0: z += 1
        else: lastPos = i; break
    if lastPos >= 0 and z:
        before = v[max(first, lastPos - TH['win'] + 1):lastPos + 1][::-1]; Db = sum(1 for x in before if x > 0); adiB = len(before) / Db
        if Db >= TH['minD'] and z >= max(TH['fadeMin'], math.ceil(TH['fadeAdi'] * adiB)): route = 'zero: %d zeros >= max(5, ceil(4 x %.3f))' % (z, adiB)
    if not route:
        rec = v[first:][::-1]; l6 = rec[:6]; pr = rec[6:24]; prD = sum(1 for x in pr if x > 0)
        if len(l6) >= 6 and len(pr) >= 8 and prD and len(pr) / prD <= TH['adi']:
            mp = st.median(pr)
            if mp > 0 and sum(l6) / 6 <= TH['collapse'] * mp: route = 'collapse: last-6 mean %.2f <= 25%% of %g' % (sum(l6) / 6, mp)
        elif len(l6) >= 6 and len(pr) >= 8 and prD: route_note = 'collapse not applicable: ADI of the 18 before = %.2f > 1.32' % (len(pr) / prD)
    if isNew: return 'New', None
    if not labelled: return 'Too little history', 'U %d, D %d' % (U, D)
    if route: return 'Fading', route
    return ('Fast & steady' if U / D <= TH['adi'] else 'Occasional'), 'ADI %.2f, CV2 0' % (U / D)
E_ = json.load(open('fading-stage1/v3-t5-repeat-engine.json')); res = []; bad = 0
for c in E_:
    seg, why = expect(c['values']); ok = seg == c['segment']; bad += not ok
    res.append({'series': c['series'], 'months': c['months'], 'lastValue': c['lastValue'], 'expected': seg, 'expectedReason': why, 'engine': c['segment'], 'engineWhy': c['why'], 'pass': ok})
seq = {}
L1 = {'Fading': 'F', 'Occasional': 'O', 'Too little history': 'T', 'Fast & steady': 'S', 'Variable': 'V', 'New': 'N'}
for r in res: seq.setdefault(r['series'], []).append(L1[r['engine']])
print(json.dumps({'cases': len(res), 'passed': len(res) - bad, 'failed': bad, 'sequences (first character = the cut after the first zero month; S Fast & steady, F Fading, O Occasional, T Too little history)': {k: ''.join(v) for k, v in seq.items()}, 'results': res}, indent=1))
sys.exit(1 if bad else 0)
