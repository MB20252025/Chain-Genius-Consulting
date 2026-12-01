# Fading Stage 1: the implementation's replay against the v3 prototype's (reproduction of the v3 financial results). SYNTHETIC.
# Depends on: fading-stage1/impl-replay-lt{30,60}.json (run-impl.js, implemented code) and fading-stage1/v3-replay-lt{30,60}.json
# (run-v3-replay.js, prototype on the pre-implementation engine). Run from stage3-design/stage3c/phase2.
# Tolerance: per-product replay metrics must be EQUAL (both are rounded to 3 decimals when written); the documented tolerance is
# therefore 0, and any difference is listed. Also summarises the implementation's T1/T2 checks.
# Usage: python3 tools/fading-stage1/compare-impl-v3.py > fading-stage1/impl-vs-v3-reproduction.json   (exit 1 on a difference)
import json, sys
OUT = {'tolerance': 'exact equality of every per-product replay metric (served, demanded, stock-out events, stock-out days, days, stock GBP-days, excess GBP-days, suspected days, suspected excess GBP-days)', 'byLeadTime': {}}; bad = 0
for lt in (30, 60):
    I = json.load(open('fading-stage1/impl-replay-lt%d.json' % lt)); V = json.load(open('fading-stage1/v3-replay-lt%d.json' % lt)); R = OUT['byLeadTime'][lt] = {'engine': I['engine'], 'seeds': {}}
    for sd in I['seeds']:
        pi, pv = I['seeds'][sd]['perProduct'], V['seeds'][sd]['perProduct']; n = 0; diffs = []
        for pid, r in pi.items():
            if not r.get('cost'): continue
            for p in ('approved', 'current', 'currentRunDown', 'c24'):
                n += 1
                if r['p'][p] != pv[pid]['p'][p]: diffs.append({'id': pid, 'group': r['g'], 'policy': p, 'impl': r['p'][p], 'v3': pv[pid]['p'][p]})
        bad += len(diffs)
        chk = {}
        for key in ('checks', 'repeatChecksCuts34to47', 'repeat4ChecksCuts20to33'):
            for g, A in I['seeds'][sd][key].items():
                c = chk.setdefault(g, {k: 0 for k in ('cuts', 'suspected', 'T1cuts', 'T1failCount', 'T2flagged', 'T2failCount', 'unflagged', 'unflaggedDifferCount', 'floorBinds', 'ordersExpected', 'ordersMissing', 'floorMissing')}); c['protoMaxAbsDiff'] = max(c.get('protoMaxAbsDiff', 0), A['protoMaxAbsDiff'])
                for k in list(c):
                    if k != 'protoMaxAbsDiff': c[k] += A[k]
        bad += sum(c['T1failCount'] + c['T2failCount'] + c['unflaggedDifferCount'] + c['ordersMissing'] for c in chk.values()) + sum(1 for c in chk.values() if c['protoMaxAbsDiff'] > 1e-9)
        R['seeds'][sd] = {'productPolicyComparisons': n, 'differences': len(diffs), 'firstDifferences': diffs[:10], 'implementationChecks': chk}
OUT['pass'] = bad == 0
print(json.dumps(OUT, indent=1)); sys.exit(1 if bad else 0)
