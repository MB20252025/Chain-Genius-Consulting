# Paused versus discontinued: what a classification WOULD be worth, and what its errors would cost. SYNTHETIC; ANALYSIS ONLY (no policy is
# proposed for implementation here). Depends on: fading-stage1/impl-replay-lt{30,60}.json (run-impl.js, the implemented code).
# Run from stage3-design/stage3c/phase2: python3 tools/fading-stage1/pvd-consequences.py > fading-stage1/pvd-consequences.json
#
# Every figure is a sum of individual replayed products (3 seeds pooled): 240 discontinued long fades + 120 discontinued library fades
# ("discontinued", the synthetic construction's label), 240 paused products (gap-return construction), 240 repeated-gap products.
# Per product the replay already holds three policies applied WHILE THE PRODUCT IS SUSPECTED (identical otherwise):
#   'c24'            Stage 1 (implemented): Occasional policy, approved floors, normal reorders
#   'currentRunDown' the v4 shadow as literally specified: no reorder while suspected ("run down")
#   'approved'       the approved policy throughout
# Scenarios (what policy each product gets while suspected):
#   stage1_all        today's Stage 1 shadow: everything suspected gets Stage 1
#   v4_all            the v4 shadow: everything suspected is run down
#   oracle            a PERFECT classifier: discontinued -> run down, paused / repeated -> Stage 1 (an upper bound; no such classifier exists)
#   classifierToApproved  the same classifier, but a product called discontinued gets the APPROVED policy instead of being run down
#   errors e/f        paused or repeated products wrongly called discontinued at rate e (run down), discontinued wrongly called paused
#                     at rate f (Stage 1); which products are misclassified is fixed by a hash of the product id (deterministic,
#                     and unrelated to how the synthetic products were constructed; an earlier every-n-th rule happened to line up
#                     with the construction's zero / residual alternation and was replaced)
# Subgroups of the discontinued long fades: 'discZero' (no demand at all in the replayed months) and 'discResidual' (3-12% of the old
# level keeps selling): the policy consequences differ sharply between them.
# Quantities: average stock VALUE, average EXCESS value (stock not needed in the next 90 days), stock-out events per year, units not served
# per year and their value AT UNIT COST. These are inventory values and unit counts, NOT money lost or saved.
import json
import hashlib
def wrong(r, pid, rate):  # deterministic pseudo-random misclassification: SHA-256 of the product id, independent of how the data were built
    return rate > 0 and int(hashlib.sha256(pid.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF < rate
def tot(items):
    t = {'stockGBP': 0, 'excessGBP': 0, 'stockoutsPerYear': 0, 'unitsNotServedPerYear': 0, 'notServedAtCostGBPperYear': 0}
    for r, p in items:
        a = r['p'][p]; d = a[4]
        if not d: continue
        y = d / 365; t['stockGBP'] += a[5] / d; t['excessGBP'] += a[6] / d; t['stockoutsPerYear'] += a[2] / y; u = (a[1] - a[0]) / y; t['unitsNotServedPerYear'] += u; t['notServedAtCostGBPperYear'] += u * r['cost']
    return {k: round(v, 1) for k, v in t.items()}
OUT = {'note': 'SYNTHETIC; inventory values, not money; the oracle is an upper bound that no real classifier reaches', 'byLeadTime': {}}
for lt in (30, 60):
    D = json.load(open('fading-stage1/impl-replay-lt%d.json' % lt)); by = {'disc': [], 'paused': [], 'repeat': []}; sub = {'discZero': [], 'discResidual': [], 'discLibrary': []}
    for S in D['seeds'].values():
        for pid, r in S['perProduct'].items():
            if not r.get('cost'): continue
            r = dict(r, id=pid); g = r['g']; k = 'disc' if g in ('longFade', 'genuine') else 'paused' if g == 'gapReturn' else 'repeat' if g == 'repeat4' else None
            if k: by[k].append(r)
            if g == 'longFade': sub['discZero' if r['p']['approved'][1] == 0 else 'discResidual'].append(r)
            if g == 'genuine': sub['discLibrary'].append(r)
    L = OUT['byLeadTime'][lt] = {'counts': {k: len(v) for k, v in by.items()}, 'byGroupAndPolicy': {}, 'scenarios': {}}
    for k, v in list(by.items()) + list(sub.items()):
        L['byGroupAndPolicy'][k] = {'products': len(v), **{p: tot([(r, p) for r in v]) for p in ('approved', 'currentRunDown', 'c24')}}
    def scen(e, f, discPolicy='currentRunDown', allp=None):
        items = []
        for k, v in by.items():
            for r in v:
                if allp: items.append((r, allp)); continue
                isDisc = (k == 'disc') != wrong(r, r['id'], e if k != 'disc' else f)  # classified as discontinued?
                items.append((r, discPolicy if isDisc else 'c24'))
        return tot(items)
    L['scenarios']['stage1_all'] = scen(0, 0, allp='c24'); L['scenarios']['v4_all'] = scen(0, 0, allp='currentRunDown'); L['scenarios']['approved_all'] = scen(0, 0, allp='approved')
    for e in (0, 0.05, 0.10, 0.25):
        for f in (0, 0.10, 0.25, 0.50):
            L['scenarios']['classifier_e%d_f%d' % (round(e * 100), round(f * 100))] = scen(e, f)
            L['scenarios']['classifierToApproved_e%d_f%d' % (round(e * 100), round(f * 100))] = scen(e, f, 'approved')
print(json.dumps(OUT, indent=1))
