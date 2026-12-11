# Usage: python tools/build_weapons.py <download folder> data/weapons.js
# Build data/weapons.js from the downloaded Archives of Nethys pages. Only rule numbers and short game terms are kept.
import sys, os, re, html, json
raw, outp = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore  # tools/books.json: the one book list; textstore: the rules-text store
BOOKS = [(b['aon'].replace('PRPG ', ''), b['short']) for b in books.BOOKS]   # the weapon tables print 'Core Rulebook'
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
rows = {}
for prof in ['Simple', 'Martial', 'Exotic', 'Ammo', 'Firearm', 'Special', 'Mod']:
    t = open(os.path.join(raw, f'list_{prof}.html'), encoding='utf-8').read()
    parts = re.split(r'<h1 class="title">([^<]+)</h1>', t)
    for i in range(1, len(parts), 2):
        cat = parts[i].strip()
        heads = [text(h).lower() for h in re.findall(r'<th[^>]*>(.*?)</th>', parts[i + 1], re.S)]
        for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', parts[i + 1], re.S):
            tds = re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)
            m = re.search(r'ItemName=([^"]+)"', tds[0]) if tds else None
            if not m or len(tds) != len(heads): continue
            name = html.unescape(m.group(1))
            cells = dict(zip(heads, (text(x) for x in tds)))
            if len(tds) < 9:
                # Short tables (name, cost, weight): keep only firearm bullets, pellets and cartridges, stored like arrows.
                # Siege ammunition, black powder and gunsmith gear stay out (gear is in items.js).
                if cat == 'Firearm Ammunition / Gear' and re.search(r'bullet|pellet|cartridge', name, re.I):
                    rows.setdefault(name, {'prof': 'ammo', 'cat': 'Ammunition', 'cells': cells})
                continue
            rows.setdefault(name, {'prof': prof.lower(), 'cat': cat, 'cells': cells})
# Weapons in a book's table but in none of the site's lists: read the numbers from the weapon's own page.
EXTRA = {'Unarmed strike': ('simple', 'Light Weapons')}
for name, (prof, cat) in EXTRA.items():
    path = os.path.join(raw, 'w_' + re.sub(r'[^A-Za-z0-9]+', '_', name) + '.html')
    if name in rows or not os.path.exists(path): continue
    st = text(open(path, encoding='utf-8').read().split('<h3 class="framing">Statistics</h3>', 1)[-1].split('<h3', 1)[0])
    f = lambda k: (re.search(k + r'\s+(.*?)(?:;|\s(?:Weight|Damage|Critical|Range|Type|Special|Category)\b|$)', st) or [None, ''])[1].strip()
    dmg = re.search(r'(\S+) \(small\), (\S+) \(medium\)', st)
    rows[name] = {'prof': prof, 'cat': cat, 'cells': {'cost': f('Cost'), 'dmg (s)': dmg.group(1) if dmg else '', 'dmg (m)': dmg.group(2) if dmg else '',
                  'critical': f('Critical'), 'range': f('Range'), 'weight': f('Weight'), 'type': f('Type'), 'special': f('Special')}}
out = []
skipped = 0
for name, r in sorted(rows.items(), key=lambda x: x[0].lower()):
    safe = re.sub(r'[^A-Za-z0-9]+', '_', name)
    path = os.path.join(raw, f'w_{safe}.html')
    if not os.path.exists(path): skipped += 1; continue
    t = open(path, encoding='utf-8').read()
    i = t.find('<b>Source</b>'); j = t.find('Description', i)
    block = t[i:j if j > 0 else i + 4000]
    srcs = []
    for b in re.findall(r'<i>([^<]+)</i>', block[:block.find('Statistics') if 'Statistics' in block else 2000]):
        b = html.unescape(b).strip()
        for full, short in BOOKS:
            m = re.match(re.escape('Pathfinder RPG ' + full) + r'\s*pg\.\s*(\d+)', b) or re.match(re.escape(full) + r'\s*pg\.\s*(\d+)', b) \
                or re.match(r'PRPG ' + re.escape(full) + r'\s*pg\.\s*(\d+)', b)
            if m: srcs.append(f'{short} {m.group(1)}')
    if not srcs: skipped += 1; continue
    order = [b for _, b in BOOKS]
    srcs = sorted(dict.fromkeys(srcs), key=lambda x: order.index(x.split()[0]))
    plain = text(block)
    groups = re.search(r'Weapon Groups\s+(.+?)(?:$| Description)', plain)
    c = r['cells']
    cat = {'Light Weapons': 'light', 'One-Handed Weapons': 'one', 'Two-Handed Weapons': 'two', 'Ranged Weapons': 'ranged'}.get(r['cat'], r['cat'].lower())
    if 'firearm' in cat: cat = 'ranged'
    dash = lambda v: '' if v in ('—', '-', '') else v
    g = lambda *keys: next((dash(c[k]) for k in keys if k in c), '')
    e = {'n': name, 'p': r['prof'], 'c': cat, 'cost': g('cost'), 'dS': g('dmg (s)'), 'dM': g('dmg (m)'),
         'crit': g('critical').replace('x', '×').replace('\ufffd', '×'), 'range': g('range').replace(' ft.', ''),
         'wt': g('weight').replace(' lbs.', '').replace(' lb.', '').replace('special', ''), 'type': g('type'), 'sp': g('special'), 'src': srcs}
    misfire, cap = g('misfire'), g('capacity')
    if misfire: e['sp'] = ', '.join(x for x in [f'misfire {misfire}', f'capacity {cap}' if cap else '', e['sp']] if x)
    if groups: e['g'] = ', '.join(x.strip() for x in groups.group(1).strip().rstrip(';').split(';') if x.strip())
    out.append({k: v for k, v in e.items() if v not in ('', None)})
    if j > 0:
        end = t.find('<div class="footer"', j)
        textstore.add('weapons', name, name, textstore.clean(re.sub(r'^Description\s*(</[^>]+>)?', '', t[j:end if end > 0 else None])), p=r['prof'])
os.makedirs(os.path.dirname(outp), exist_ok=True)
import os as _os; sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from titlecase import title_case
for x in out: x['n'] = title_case(x['n'])
with open(outp, 'w', encoding='utf-8') as f:
    f.write('// Weapons from the Pathfinder RPG Core Rulebook, Advanced Player\'s Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books.\n')
    f.write('// Open Game Content; see OGL.txt. Built by tools/ from the Archives of Nethys tables (rule numbers and game terms only).\n')
    f.write('// n name, p proficiency, c light/one/two/ranged/ammunition/firearms category, dS/dM damage small/medium, wt lb, sp special, g groups, src book page.\n')
    f.write('export default [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n];\n')
print('kept', len(out), 'skipped (other books or missing)', skipped)
from collections import Counter
print(Counter(x['src'][0].split()[0] for x in out)); print(Counter(x['c'] for x in out))
