# Month-length audit: which results change when the replay uses calendar month lengths? SYNTHETIC. Run from stage3-design/stage3c/phase2.
# Depends on: fading-stage1/t1-t4-lt{30,60}.json (v2, shifted month lengths) and fading-stage1/month-length/t1-t4-calendar-lt{30,60}.json
# (run-t1-t4-calendar.js: v2's script with ONLY the month-length list changed, on the pre-implementation engine); and the A1 tool runs
# fading-stage1/month-length/inventory-eval-{asis,calendar}-lt30.json (run-inventory-eval-calendar.sh) plus the saved A1 output
# inventory-eval-v4-30d.json. Usage: python3 tools/fading-stage1/month-length/compare-month-length.py > fading-stage1/month-length/month-length-findings.json
import json
def leaves(o, p=''):
    if isinstance(o, dict):
        for k, v in o.items(): yield from leaves(v, p + '.' + k)
    elif isinstance(o, list):
        for i, v in enumerate(o): yield from leaves(v, p + '[%d]' % i)
    else: yield p, o
OUT = {'fadingV2': {}, 'A1inventoryEval': {}}
for lt in (30, 60):
    a = dict(leaves(json.load(open('fading-stage1/t1-t4-lt%d.json' % lt)))); b = dict(leaves(json.load(open('fading-stage1/month-length/t1-t4-calendar-lt%d.json' % lt))))
    assert set(a) == set(b)
    ch = [k for k in a if a[k] != b[k]]; sec = {}
    for k in a:
        s = k.split('.')[3] if k.count('.') >= 3 else k; d = sec.setdefault(s, {'fields': 0, 'changed': 0}); d['fields'] += 1; d['changed'] += k in ch
    ratios = []
    for k in ch:
        if any(t in k for t in ('.ratio', 'diffPts', '.pass')): ratios.append({'path': k, 'v2': a[k], 'calendar': b[k]})
    passFlips = [r for r in ratios if r['path'].endswith('.pass') and r['v2'] != r['calendar']]
    OUT['fadingV2'][lt] = {'fieldsCompared': len(a), 'fieldsChanged': len(ch), 'bySection': sec, 'changedRatiosAndLabels': ratios, 'passFailFlips': passFlips,
                           'maxAbsRatioChange': max([abs(r['calendar'] - r['v2']) for r in ratios if '.ratio' in r['path'] and isinstance(r['v2'], (int, float)) and isinstance(r['calendar'], (int, float))] or [0]),
                           'maxAbsDiffPtsChange': max([abs(r['calendar'] - r['v2']) for r in ratios if 'diffPts' in r['path']] or [0])}
for tool in ('inventory-eval', 'inventory-eval-scenarios'):
    for lt in (30, 60):
        A = json.load(open('fading-stage1/month-length/%s-asis-lt%d.json' % (tool, lt))); Cc = json.load(open('fading-stage1/month-length/%s-calendar-lt%d.json' % (tool, lt)))
        R = OUT['A1inventoryEval']['%s lt%d' % (tool, lt)] = {}
        if tool == 'inventory-eval-scenarios': R['asIsByteIdenticalToSavedA1Output'] = json.load(open('inventory-eval-v4-%dd.json' % lt)) == A
        la, lc = dict(leaves(A)), dict(leaves(Cc)); ch = [k for k in la if la.get(k) != lc.get(k)]; R['fieldsCompared'] = len(la); R['fieldsChanged'] = len(ch)
        seg = R['bySegment'] = {}; flips = R['verdictChanges'] = []
        for sname, x in A['segments'].items():
            y = Cc['segments'][sname]; row = seg[sname] = {}
            for k in ('availabilityAt95', 'stockAt95Target', 'stockRatioAtEqualAvailability', 'ci95', 'stockoutsPerProductYear', 'verdict', 'perProductBracketed95'):
                if k in x: row[k] = {'asIs': x[k], 'calendar': y.get(k)}
            if 'at95Target' in x:
                for m in ('approved', 'shadow'): row['at95Target ' + m + ' hindsightExcessGBP'] = {'asIs': x['at95Target'][m]['hindsightExcessGBP'], 'calendar': y['at95Target'][m]['hindsightExcessGBP']}
            if x.get('verdict') != y.get('verdict'): flips.append({'segment': sname, 'asIs': x.get('verdict'), 'calendar': y.get('verdict'), 'ci95': {'asIs': x.get('ci95'), 'calendar': y.get('ci95')}})
print(json.dumps(OUT, indent=1, default=str))
