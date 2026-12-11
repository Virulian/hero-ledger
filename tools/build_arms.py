# Usage: python tools/build_arms.py <item download folder> data/arms.js tools/arms_summaries.tsv [--dump folder]
# Builds magic weapon and armor special abilities, and specific magic weapons, armor and shields, from the pages
# tools/fetch_items.py saved. Base weapon and armor numbers come from data/weapons.js and data/items.js.
# Summaries (and where an ability can go) come from our own tab-separated file: key<TAB>summary[<TAB>where].
import sys, os, re, html, json
items, outp, sump = sys.argv[1:4]
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s): return re.sub(r'(?<=\w)�(?=\w)', '’', s).replace('�', '—')
def rows(name): return [json.loads(l.strip().rstrip(',')) for l in open(os.path.join(here, name), encoding='utf-8') if l.startswith('{')]
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        if '\t' in line: k, *v = line.rstrip('\n').split('\t'); sums[k] = v
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore  # tools/books.json: the one book list; textstore: the rules-text store
LONG = books.LONG
num = lambda s: int(re.sub(r'[^\d]', '', s) or 0)

# ---------- Read the pages ----------
pages = {}
for f in sorted(os.listdir(os.path.join(items, 'magic'))):
    kind = f.split('_', 1)[0]
    if kind not in ('Weapons', 'Armor'): continue
    t = open(os.path.join(items, 'magic', f), encoding='utf-8').read()
    i = t.find('<h1 class="title">')
    if i < 0: continue
    body = t[i:t.find('Site Owner', i) if t.find('Site Owner', i) > 0 else i + 20000]
    title = fix(text(re.search(r'<h1 class="title">(.*?)</h1>', body).group(1)))
    src = [f'{LONG[html.unescape(b)]} {pg}' for b, pg in re.findall(r'<i>([^<]+?) pg\. (\d+)</i>', body) if html.unescape(b) in LONG]
    if not src or (kind, title) in pages: continue
    flat = fix(text(body))
    slot = (re.search(r'\bSlot (.*?);', flat) or [None, ''])[1].strip().lower()
    price = (re.search(r'\bPrice (.*?);? Weight', flat) or re.search(r'\bPrice (.*?) Description', flat) or [None, ''])[1].strip()
    wt = (re.search(r'\bWeight (\S+)', flat) or [None, ''])[1]
    desc = (re.search(r'Description (.*?)(?: Construction Requirements|$)', flat) or [None, ''])[1].strip()
    cl = (re.search(r'\bCL (\d+)', flat) or [None, ''])[1]
    page = re.search(r'ItemName=([^"&]+)', open(os.path.join(items, 'magic', f), encoding='utf-8').read())
    pages[(kind, title)] = dict(slot=slot, price=price, wt=wt, desc=desc, src=src, cl=int(cl) if cl else '',
                                u=f'Magic{kind}Display.aspx?ItemName=' + title)

# ---------- Special abilities ----------
# Extra damage on a hit, and keen; armor abilities with a plain bonus while worn.
DMG = {'flaming': '1d6 fire', 'frost': '1d6 cold', 'shock': '1d6 electricity', 'corrosive': '1d6 acid',
       'flaming burst': '1d6 fire', 'icy burst': '1d6 cold', 'shocking burst': '1d6 electricity', 'corrosive burst': '1d6 acid',
       'holy': '2d6 vs evil', 'unholy': '2d6 vs good', 'axiomatic': '2d6 vs chaotic', 'anarchic': '2d6 vs lawful',
       'merciful': '1d6 nonlethal', 'bane': '2d6 +2 vs its foe'}
FX = {'shadow': ('skill.stealth', 5), 'shadow, improved': ('skill.stealth', 10), 'shadow, greater': ('skill.stealth', 15),
      'slick': ('skill.escape', 5), 'slick, improved': ('skill.escape', 10), 'slick, greater': ('skill.escape', 15)}
props, dump = {}, []
# An ability is priced as a bonus (+1) or as gold on top (+4,000 gp); its slot reads "weapon quality" or "none".
is_prop = lambda p: 'quality' in p['slot'] or p['price'].startswith('+')
for (kind, title), p in pages.items():
    if not is_prop(p): continue
    key = ('w:' if kind == 'Weapons' else 'a:') + title
    # Graded abilities ("light (+1 bonus), moderate (+3 bonus), heavy (+5 bonus)"; spell resistance "13 (+2 bonus), 15 (+3 bonus)...")
    # become one entry per grade: "Fortification (light)", "Spell Resistance (13)".
    grades = re.findall(r'(?:^|,)\s*([\w -]+?) \(\+(\d+) bonus\)', p['price'])
    for label, b in (grades if len(grades) > 1 else [(None, None)]):
      name = f'{title} ({label[:1].upper() + label[1:]})' if label else title
      m = re.match(r'\+(\d+) bonus', p['price'])
      e = {'n': name, 'k': 'wprop' if kind == 'Weapons' else 'aprop', 'b': int(b) if b else int(m.group(1)) if m else 0,
           'gp': 0 if (m or b) else num(p['price'].split('(')[0].split(';')[0]), 'cl': p['cl'], 'src': p['src'], 'u': p['u']}
      low = name.lower()
      if kind == 'Weapons' and low in DMG: e['dmg'] = DMG[low]
      if kind == 'Weapons' and low == 'keen': e['keen'] = True
      if kind == 'Armor' and low in FX: e['fx'] = [{'target': FX[low][0], 'type': 'competence', 'value': FX[low][1]}]
      if sums.get(key):
          e['s'] = sums[key][0]
          if len(sums[key]) > 1 and sums[key][1]: e['on'] = sums[key][1]
      e['key'] = key
      props[(kind, low)] = e
    dump.append(f'{key} | {p["slot"]} | {p["desc"][:450]}')
    textstore.add('arms', key, name, p['desc'])

# ---------- Specific weapons, armor and shields ----------
weapons = {re.sub(r'\s*\(\d+\)$', '', w['n']).lower(): w for w in rows('weapons.js') if w.get('p') != 'ammo'}
armors = {}
for a in rows('items.js'):
    if a['k'] in ('armor', 'shield') and not a.get('magic'):
        armors[a['n'].lower()] = a
        if a['k'] == 'shield': armors[a['n'].lower() + ' shield'] = a
# Other ways the descriptions name things.
ALIAS = {'chain mail': 'chainmail', 'full-plate': 'full plate', 'half plate': 'half-plate', 'chain-mail': 'chainmail', 'tower shield': 'tower',
         'heavy shield': 'heavy steel', 'light shield': 'light steel', 'bastard sword': 'bastard sword', 'scimitars': 'scimitar', 'shortsword': 'short sword'}
MATS = [('alchemical silver', 'silver'), ('silvered', 'silver'), ('silver', 'silver'), ('cold iron', 'coldIron'), ('mithral', 'mithral'),
        ('adamantine', 'adamantine'), ('darkwood', 'darkwood'), ('dragonhide', 'dragonhide')]
def prop_names(kind):
    names = {}
    for (k, low), e in props.items():
        if k != kind: continue
        names[low] = e
        m = re.fullmatch(r'(.+?), (lesser|improved|greater)', low) or re.fullmatch(r'(.+?) \((light|moderate|heavy|lesser|greater|improved)\)', low)
        if m: names[f'{m.group(2)} {m.group(1)}'] = e
    return names
def parse(kind, title, desc):
    base_names = weapons if kind == 'Weapons' else armors
    names = {**{k: k for k in base_names}, **{a: b for a, b in ALIAS.items() if b in base_names}}
    alt = '|'.join(re.escape(n) for n in sorted(names, key=len, reverse=True))
    pn = prop_names(kind)
    low = desc.lower().replace('’', "'")
    for m in re.finditer(r'\+(\d) ((?:[a-z\'-]+,? ){0,7}?)(' + alt + r')s?\b', low):
        middle, enh, mat, ps = m.group(2).strip(' ,'), int(m.group(1)), '', []
        for word, key in MATS:
            if re.search(r'\b' + word + r'\b', middle): mat = mat or key; middle = re.sub(r'\b' + word + r'\b', ' ', middle)
        middle = re.sub(r'\b(and|masterwork)\b', ' ', middle).replace(',', ' ')
        middle = re.sub(r'\s+', ' ', middle).strip()
        while middle:
            hit = next((n for n in sorted(pn, key=len, reverse=True) if middle == n or middle.startswith(n + ' ')), None)
            if not hit: break
            ps.append(pn[hit]); middle = middle[len(hit):].strip()
        if middle: continue
        return base_names[names[m.group(3)]], enh, ps, mat
    # No "+N ..." phrase: an unenchanted special item made of something (a mithral shirt, darkwood shield...).
    m = re.search(r'\b(' + alt + r')s?\b', title.lower()) or re.search(r'\b(' + alt + r')s?\b', low)
    if m:
        mat = next((key for word, key in MATS if re.search(r'\b' + word + r'\b', low)), '')
        return base_names[names[m.group(1)]], 0, [], mat
    return None
def snap(e):  # what a weapon or armor keeps of an ability
    return {k: e[k] for k in ('n', 'b', 'gp', 'dmg', 'keen', 'fx', 's', 'u') if e.get(k) not in (None, '', 0, [])}
out, miss = [], []
for (kind, title), p in sorted(pages.items(), key=lambda x: x[0][1].lower()):
    if is_prop(p): continue
    key = ('mw:' if kind == 'Weapons' else 'ma:') + title
    dump.append(f'{key} | {p["slot"]} | {p["price"]} | {p["desc"][:450]}')
    textstore.add('arms', key, title, p['desc'])
    if kind == 'Weapons' and re.search(r'\b(arrows?|bolts?|bullets?|ammunition)\b', title, re.I):
        e = {'n': title, 'k': 'ammo', 'cat': 'Magic ammunition', 'cost': p['price'].split(';')[0].strip(), 'qty': 1, 'magic': True,
             'wt': round(sum(eval(x) for x in re.findall(r'[\d/]+', p['wt'].split()[0])) if re.match(r'[\d/]', p['wt']) else 0, 3),
             'src': p['src'], 'u': p['u']}
        if sums.get(key): e['s'] = sums[key][0]
        out.append(e); continue
    got = parse(kind, title, p['desc'])
    if not got: miss.append(title); continue
    base, enh, ps, mat = got
    if kind == 'Weapons':
        e = {k: base[k] for k in ('c', 'p', 'dM', 'dS', 'crit', 'range', 'type', 'sp', 'g') if base.get(k)}
        e.update({'n': title, 'base': base['n'], 'k': 'magic'})
    else:
        e = {k: base[k] for k in ('k', 'cat', 'ac', 'maxDex', 'acp', 'asf', 'wt') if k in base}
        e.update({'n': title, 'base': base['n'], 'magic': True})
        # Armor that states its own numbers ("a maximum Dexterity bonus of +8, an armor check penalty of –2...").
        # Those are final, so store what the app turns into them: it adds the material's changes and masterwork on top.
        d = p['desc'].replace('–', '-').replace('−', '-').replace('—', '-')
        M = {'mithral': (2, 3, 10), 'darkwood': (0, 2, 0)}.get(mat, (0, 1, 0))
        m = re.search(r'maximum Dexterity bonus (?:is |of )?\+(\d+)', d)
        if m: e['maxDex'] = int(m.group(1)) - M[0]
        m = re.search(r'armor check penalty (?:is |of )?-?(\d+)', d)
        if m: e['acp'] = int(m.group(1)) + M[1]
        m = re.search(r'(?:arcane )?spell failure (?:chance )?(?:is |of )?(\d+)%', d)
        if m: e['asf'] = int(m.group(1)) + M[2]
        m = re.search(r'(?:treated|counts?|considered)[^.]*? as (light|medium) armor|is considered (light|medium) armor', d)
        if m and mat != 'mithral': e['cat'] = m.group(1) or m.group(2)
    e.update({'enh': enh, 'mw': True, 'props': [snap(x) for x in ps], 'mat': mat, 'cost': p['price'].split(';')[0], 'src': p['src'], 'u': p['u']})
    if p['wt'] and kind == 'Weapons':
        e['wt'] = p['wt'].replace('lbs.', '').replace('lb.', '').strip()
    if sums.get(key): e['s'] = sums[key][0]
    out.append(e)
# Weapon, armor and shield artifacts (0.72): base, enhancement and abilities from our summaries file, the rest from the page.
import artifacts
for low, own in sorted(artifacts.summaries().items()):
    if not own['arms']: continue
    base_n, enh, ps, dmg = (own['arms'] + [''] * 4)[:4]
    p = artifacts.page(own['n'], LONG)
    if not p: print('no artifact page', own['n']); continue
    if base_n.lower() in weapons:
        kind, base = 'Weapons', weapons[base_n.lower()]
        e = {k: base[k] for k in ('c', 'p', 'dM', 'dS', 'crit', 'range', 'type', 'sp', 'g') if base.get(k)}
        e.update({'n': p['title'], 'base': base['n'], 'k': 'magic'})
        if dmg: e['dM'] = e['dS'] = dmg   # a Large weapon (the hammer of thunderbolts)
        if p['wt']: e['wt'] = ('%g' % p['wt'])
    else:
        kind, base = 'Armor', armors[base_n.lower()]
        e = {k: base[k] for k in ('k', 'cat', 'ac', 'maxDex', 'acp', 'asf', 'wt') if k in base}
        e.update({'n': p['title'], 'base': base['n'], 'magic': True})
        if p['wt']: e['wt'] = p['wt']
    pn = prop_names(kind)
    e.update({'enh': int(enh), 'mw': True, 'props': [snap(pn[x.strip().lower()]) for x in ps.split(',') if x.strip()],
              'src': p['src'], 'u': 'MagicArtifactsDisplay.aspx?ItemName=' + own['n'], 'art': p['art'], 's': own['s'], 'kill': own['kill']})
    out.append(e)
    textstore.add('arms', ('mw:' if kind == 'Weapons' else 'ma:') + p['title'], p['title'], text(p['rest']))
plist = sorted(props.values(), key=lambda e: (e['k'], e['n'].lower()))
import os as _os; sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from titlecase import title_case
for x in out + (plist if 'plist' in dir() else []): x['n'] = title_case(x['n'])
with open(outp, 'w', encoding='utf-8') as f:
    f.write('// Magic weapon and armor special abilities, and specific magic weapons, armor and shields, from the Pathfinder RPG Core Rulebook,\n')
    f.write("// Advanced Player's Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books. Open Game Content; see OGL.txt. s is our own summary.\n")
    f.write('// Abilities (k wprop/aprop): b bonus it costs, gp flat price, dmg extra damage, keen, fx bonuses while worn, on where it goes.\n')
    f.write('// Specific items: base weapon or armor numbers, enh, props (abilities as copied onto the item), mat material.\n')
    f.write('export default [\n' + ',\n'.join(json.dumps({k: v for k, v in x.items() if v not in ('', None, [], 0) or k in ('b', 'ac', 'maxDex')}, ensure_ascii=False)
                                         for x in [{k: v for k, v in e.items() if k != 'key'} for e in plist] + out) + '\n];\n')
from collections import Counter
print('abilities', Counter(e['k'] for e in plist), 'specific', Counter(e.get('k') for e in out), 'not matched', len(miss),
      'without summary', sum(1 for d in dump if d.split(' | ')[0] not in sums))
if miss: print('  not matched:', '; '.join(miss[:60]))
if '--dump' in sys.argv:
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [d for d in dump if d.split(' | ')[0] not in sums]
    for i in range(0, len(todo), 110):
        open(os.path.join(k, f'chunk_{i // 110:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(todo[i:i + 110]) + '\n')
