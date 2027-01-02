# after a new capture: point each advert crop at the newly numbered file of the same shot, and add the Investigations crop
import json, sys, re, shutil, os
man = json.load(open(sys.argv[1])); src = os.path.dirname(sys.argv[1]) + ('/shots' if os.path.isdir(os.path.dirname(sys.argv[1]) + '/shots') else '')
byname = {s['name']: s for s in man['shots']}
c = json.load(open('crops.json'))
for k, v in c.items():
    if isinstance(v, dict):
        name = re.sub(r'-\d\d-', '-', v['img'][:-4])  # v3s-06-stock-search -> v3s-stock-search
        v['img'] = byname[name]['file']
w = byname['v3s-why']; r = w['rects'].get('card1')  # [x, y, w, h] in page pixels
if 'why' not in c: c['why'] = {'img': w['file'], 'r0': [r[0] - 10, r[1] - 10, r[2] + 20, min(r[3] + 20, 760)], 'r1': [r[0], r[1] + 20, r[2] * .8, min(r[3], 640)]}
else: c['why']['img'] = w['file']
for v in c.values():
    if isinstance(v, dict): shutil.copy(f"{src}/{v['img']}", 'shots/' + v['img'])
json.dump(c, open('crops.json', 'w')); print(json.dumps(c))
