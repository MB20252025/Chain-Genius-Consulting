# a1-calendar-v1: the approved A1 outputs against the calendar-correct ones, every field. SYNTHETIC. Run from the repository root.
# Depends on: stage3-design/stage3c/phase2/inventory-eval-v4-{30,60}d.json (approved, unchanged) and
# a1-calendar/inventory-eval-a1-calendar-v1-{30,60}d.json (inventory-eval-calendar.js).
import json, re
D = 'applications/inventory-intelligence-engine/stage3-design/stage3c/phase2/'
def leaves(o, p=''):
    if isinstance(o, dict):
        for k, v in o.items(): yield from leaves(v, p + '.' + k)
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from leaves(v, p + '[%d]' % i)
    else: yield p, o
OUT = {'evaluator': 'a1-calendar-v1', 'status': 'comparison only; neither the calendar-correct results nor their verdicts are approved', 'byLeadTime': {}}
for lt in (30, 60):
    A = json.load(open(D + 'inventory-eval-v4-%dd.json' % lt)); B = json.load(open(D + 'a1-calendar/inventory-eval-a1-calendar-v1-%dd.json' % lt)); B.pop('provenance')
    la, lb = dict(leaves(A)), dict(leaves(B)); assert set(la) == set(lb)
    ch = {k: (la[k], lb[k]) for k in la if la[k] != lb[k]}
    metric = {}
    for k in la:
        m = re.sub(r'\[\d+\]', '[]', re.sub(r'^\.segments\.[^.]+', '.segments.<segment>', k)); r = metric.setdefault(m, {'fields': 0, 'changed': 0}); r['fields'] += 1; r['changed'] += k in ch
    segs = {}
    for s in A['segments']:
        a, b = A['segments'][s], B['segments'][s]; row = segs[s] = {'verdict': {'approved': a['verdict'], 'calendar': b['verdict'], 'changed': a['verdict'] != b['verdict']}}
        for k in ('stockRatioAtEqualAvailability', 'ci95', 'availabilityAt95', 'stockAt95Target', 'stockoutsPerProductYear', 'perProductBracketed95', 'ratioFrozenTargetsOnly'):
            if k in a: row[k] = {'approved': a[k], 'calendar': b[k]}
        if 'at95Target' in a: row['at95Target'] = {'approved': a['at95Target'], 'calendar': b['at95Target']}
    OUT['byLeadTime'][lt] = {'fieldsCompared': len(la), 'fieldsChanged': len(ch), 'unchangedFields': sorted(k for k in la if k not in ch)[:200], 'byMetric': metric, 'segments': segs,
                             'verdictChanges': [{'segment': s, **v['verdict'], 'ci95': v.get('ci95')} for s, v in segs.items() if v['verdict']['changed']]}
print(json.dumps(OUT, indent=1))
