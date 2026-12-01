# Fading Stage 1: compact machine-readable summary of T1-T5 (run from stage3-design/stage3c/phase2). Reads fading-stage1/*.json.
import json
S = {'note': 'SYNTHETIC evidence only; analysis-only prototype of Stage 1 (no production code changed). T6 and T7 are not executable before an implementation / real data.', 'tests': {}}
for lt in (30, 60):
    d = json.load(open('fading-stage1/t1-t4-lt%d.json' % lt))
    for sd, R in d['seeds'].items():
        k = 'lead %d days, seed %s' % (lt, sd); g = R['replay']
        S['tests'][k] = {
            'T1': {'suspectedCutsWithDemand': R['T1']['cuts'], 'fails': R['T1']['failCount'], 'pass': R['T1']['pass']},
            'T2': {'flaggedIntermittentLumpyCuts': R['T2']['flaggedCuts'], 'flaggedPass': R['T2']['flaggedPass'], 'unflaggedCuts': R['T2']['unflaggedCuts'], 'unflaggedIdentical': R['T2']['unflaggedIdentical']},
            'T3': {grp: {'stage1MinusApprovedPts': g[grp]['T3']['diffPts'], 'pass': g[grp]['T3']['pass']} for grp in g},
            'T4': {grp: g[grp]['T4'] for grp in ('genuine', 'longFade', 'gapReturn')},
            'floor': R['floor'], 'stateChanges': R['stateChanges']}
t5 = json.load(open('fading-stage1/t5-detection.json')); S['tests']['T5'] = {'cases': t5['cases'], 'passed': t5['passed'], 'failed': t5['failed']}
S['tests']['exitLag'] = json.load(open('fading-stage1/exit-lag.json'))
allT = [v for k, v in S['tests'].items() if k.startswith('lead')]
S['overall'] = {'T1': all(v['T1']['pass'] for v in allT), 'T2': all(v['T2']['flaggedPass'] and v['T2']['unflaggedIdentical'] for v in allT),
    'T3': all(x['pass'] for v in allT for x in v['T3'].values()), 'T4_genuine_vsApproved': all(v['T4']['genuine']['pass'] for v in allT),
    'T4_longFade_vsApproved': all(v['T4']['longFade']['pass'] for v in allT), 'T4_gapReturn_stockouts': all(v['T4']['gapReturn']['pass'] for v in allT), 'T5': t5['failed'] == 0}
print(json.dumps(S, indent=1))
