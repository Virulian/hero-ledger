# Usage: python -I tools/build_companions.py <download folder> data/companions.js
# Reads the pages tools/fetch_companions.py saved and writes the animal companion and familiar lists, and next to them
# data/pet_tables.js: the two progression tables, small enough for rules.js to load up front.
import sys, os, re, html, json, glob
src_dir, out_path = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore  # tools/books.json: the one book list; textstore: the rules-text store
BOOKS = books.LONG
SKILLS = {'acrobatics': 'acrobatics', 'appraise': 'appraise', 'bluff': 'bluff', 'climb': 'climb', 'diplomacy': 'diplomacy',
          'disable device': 'disable', 'disguise': 'disguise', 'escape artist': 'escape', 'fly': 'fly', 'handle animal': 'handle',
          'heal': 'heal', 'intimidate': 'intimidate', 'linguistics': 'linguistics', 'perception': 'perception', 'ride': 'ride',
          'sense motive': 'sense', 'sleight of hand': 'sleight', 'spellcraft': 'spellcraft', 'stealth': 'stealth',
          'survival': 'survival', 'swim': 'swim', 'use magic device': 'umd', 'knowledge (arcana)': 'k_arcana',
          'knowledge (nature)': 'k_nature', 'knowledge (planes)': 'k_planes', 'knowledge (dungeoneering)': 'k_dungeoneering',
          'knowledge (local)': 'k_local', 'perform': 'perform', 'knowledge (religion)': 'k_religion', 'knowledge (geography)': 'k_geography'}
SIZES = {'Fine': 'F', 'Diminutive': 'D', 'Tiny': 'T', 'Small': 'S', 'Medium': 'M', 'Large': 'L', 'Huge': 'H', 'Gargantuan': 'G', 'Colossal': 'C'}
AB = ['str', 'dex', 'con', 'int', 'wis', 'cha']
text = lambda s: html.unescape(re.sub(r'<[^>]+>', '', s)).replace('–', '-').replace('—', '—').strip()
read = lambda p: open(p, encoding='utf-8', errors='replace').read()
safe = lambda s: ''.join(ch if ch.isalnum() else '_' for ch in s)

def books(b):
    return [f'{BOOKS[x]} {pg}' for x, pg in re.findall(r'<i>\s*([^<]*?) pg\. (\d+)\s*</i>', b) if x in BOOKS]

def split_top(s):  # split on commas outside parentheses
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch in '([': depth += 1
        if ch in ')]': depth -= 1
        if ch == ',' and depth == 0: out.append(cur.strip()); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

STAR_SEC = [True]  # whether this page's * footnote marks a secondary attack
def attacks(s):  # "bite (1d6 plus trip), 2 claws (1d4)" -> [{n, count, dice, extra}]
    out = []
    for part in split_top(s):
        m = re.match(r'(?:(\d+)\s+)?(.+?)\s*\(([^)]*)\)\s*$', part)
        if not m: continue
        dmg = m.group(3)
        d = re.match(r'(\d+d\d+|\d+)\s*(?:plus\s+(.*))?$', dmg.strip())
        name = m.group(2).strip()
        sec = name.endswith('*'); name = name.rstrip('*').strip()   # a footnote marks a secondary attack
        cnt = int(m.group(1) or 1)
        if cnt > 1 and name.endswith('s') and not name.endswith('ss'): name = name[:-1]
        if cnt > 1 and name == 'hoove': name = 'hoof'
        a = {'n': name, 'count': cnt, 'dice': d.group(1) if d else '', 'extra': (d.group(2) or '') if d else dmg}
        if sec and STAR_SEC[0]: a['sec'] = True
        out.append(a)
    return out

def ab_scores(s, deltas=False):
    out = {}
    for a, v in re.findall(r'\b(Str|Dex|Con|Int|Wis|Cha),?\s*([+-]?\d+|—|-)', s, re.I):
        out[a.lower()] = None if v in ('—', '-') else int(v)
    return out

def speed(s):
    land = re.match(r'\s*(\d+)\s*ft', s)
    return (int(land.group(1)) if land else 0), s.strip().rstrip('.')

def fields(seg):  # "<b>Size</b> Medium; <b>Speed</b> 50 ft.; ..." -> {key: text}
    out = {}
    for k, v in re.findall(r'<b>([^<]+)</b>\s*:?\s*(.*?)(?=<b>|$)', seg, re.S):
        out[k.strip().rstrip(':')] = text(v).strip().rstrip(';').strip()
    return out

def stat_block(f, adv=False):
    o = {}
    if 'Size' in f: o['size'] = SIZES.get(f['Size'].split()[0], 'M')
    if 'Speed' in f: o['spd'], o['speed'] = speed(f['Speed'])
    if 'AC' in f:
        m = re.search(r'([+-]\d+)\s*natural', f['AC']); o['nat'] = int(m.group(1)) if m else 0
    if 'Attack' in f: o['atk'] = attacks(f['Attack'])
    if 'Ability Scores' in f: o['ab'] = ab_scores(f['Ability Scores'])
    for k, key in [('Special Qualities', 'sq'), ('Special Attacks', 'sa'), ('CMD', 'cmd'), ('Bonus Feat(s)', 'feat'), ('Racial Skill Modifiers', 'racial')]:
        if k in f: o[key] = re.sub(r'\.?\s*\*.*$', '', f[k]).rstrip('.')
    return o

# ---------- Animal companions ----------
animals = []
for p in sorted(glob.glob(os.path.join(src_dir, 'c_*.html'))):
    t = read(p)
    i = t.find('<h1 class="title">'); t = t[i:t.find('<div class="footer"', i)]
    name = text(re.search(r'<h1 class="title">(.*?)</h1>', t, re.S).group(1))
    src = books(t)
    if not src: continue
    ctype = re.search(r'<b>Companion Type</b>\s*([A-Za-z]+)', t)
    parts = re.split(r'<b>(Starting Statistics|\d+(?:st|nd|rd|th)-Level Advancement)</b>\s*:?', t)
    e = {'n': name, 'src': src, 'type': (ctype.group(1).lower() if ctype else 'animal')}
    STAR_SEC[0] = not re.search(r'\*\s*This is a primary', text(t))
    for k in range(1, len(parts) - 1, 2):
        label, seg = parts[k], parts[k + 1].split('<br /><br />')[0]
        f = fields(seg)
        if label == 'Starting Statistics': e.update(stat_block(f))
        else:
            a = stat_block(f, True); a['lv'] = int(re.match(r'\d+', label).group(0)); e['adv'] = a
    if 'ab' not in e or 'atk' not in e: print('skip (no stats):', name); continue
    for r in re.findall(r'([+-]\d+)\s+([A-Za-z ]+?)(?:,|$)', e.get('racial', '')):
        e.setdefault('skillMods', {})[SKILLS.get(r[1].strip().lower(), r[1].strip().lower())] = int(r[0])
    textstore.add('companions', name, name, text(t), type=e['type'])
    animals.append(e)

# ---------- Familiars ----------
def master_fx(s):  # "Master gains a +3 bonus on Fly checks" -> [[target, value, type]]
    s0 = s
    s = re.sub(r'\s*\(.*?\)', '', s).strip().rstrip('.')
    m = re.fullmatch(r'Master gains a \+(\d+) (?:(\w+)(?: armor)? )?bonus (?:on|to) (.+?)', s, re.I)
    if not m: return None
    v, typ, what = int(m.group(1)), (m.group(2) or 'untyped').lower(), m.group(3).strip().lower()
    if typ not in ('natural', 'untyped', 'dodge', 'insight', 'competence', 'luck', 'morale', 'racial'): typ = 'untyped'
    tgt = []
    what = re.sub(r'\b(checks?|saves?|saving throws?)\b', '', what).strip()
    for w in re.split(r'\s*(?:,|\band\b)\s*', what):
        w = w.strip()
        if not w: continue
        if w in ('reflex',): tgt.append('save.ref')
        elif w in ('fortitude',): tgt.append('save.fort')
        elif w in ('will',): tgt.append('save.will')
        elif w in ('initiative',): tgt.append('init')
        elif w in ('ac',): tgt.append('ac')
        elif w in ('cmd',): tgt.append('cmd')
        elif w in SKILLS: tgt.append('skill.' + SKILLS[w])
        else: return None
    if 'hit points' in s.lower(): return None
    return [[x, v, typ] for x in tgt] if tgt else None

def master_fx_hp(s):
    m = re.fullmatch(r'Master gains (?:a \+)?(\d+) hit points', s.strip().rstrip('.'), re.I)
    return [['hp', int(m.group(1)), 'untyped']] if m else None

def monster(mon):
    p = os.path.join(src_dir, 'm_' + safe(mon) + '.html')
    if not os.path.exists(p): return None
    t = read(p)
    i = t.find('<h1 class="title">'); t = t[i:]
    j = t.find('<h1 class="title">Creatures in'); t = t[:j] if j > 0 else t
    # Some pages hold several creatures; take the block whose title names this one.
    blocks = re.split(r'(?=<h2 class="title">)', t)
    blk = next((b for b in blocks if re.search(r'<h2 class="title">\s*' + re.escape(mon) + r'\s+CR', b, re.I)), None)
    blk = blk or next((b for b in blocks if '<b>Str</b>' in b), None)
    if not blk: return None
    tx = text(re.sub(r'<br\s*/?>|<h3[^>]*>|</h3>', '\n', blk))
    o = {}
    m = re.search(r'\b(Fine|Diminutive|Tiny|Small|Medium|Large)\s+(animal|vermin|magical beast|plant|ooze|construct|outsider|fey|dragon)', tx)
    o['size'] = SIZES[m.group(1)] if m else 'T'
    o['ctype'] = m.group(2) if m else 'animal'
    m = re.search(r'hp\s+\d+\s*\((\d+)d\d+', tx); o['hd'] = int(m.group(1)) if m else 1
    m = re.search(r'AC\s+\d+.*?\(([^)]*)\)', tx); acp = m.group(1) if m else ''
    m = re.search(r'([+-]\d+)\s*natural', acp); o['nat'] = int(m.group(1)) if m else 0
    m = re.search(r'Speed\s+([^\n]+)', tx)
    if m: o['spd'], o['speed'] = speed(m.group(1).split('Melee')[0])
    m = re.search(r'Melee\s+([^\n]+)', tx)
    if m:
        atk = []
        for part in split_top(m.group(1)):
            a = re.match(r'(?:(\d+)\s+)?(.+?)\s+([+-]\d+)(?:/[+-]\d+)*\s*(?:melee\s*)?\(([^)]*)\)', part.strip())
            if not a: continue
            d = re.match(r'(\d+d\d+|\d+)\s*([+-]\s*\d+)?\s*(?:plus\s+(.*))?', a.group(4).strip())
            name = a.group(2).strip(); cnt = int(a.group(1) or 1)
            if cnt > 1 and name.endswith('s') and not name.endswith('ss'): name = name[:-1]
            atk.append({'n': name, 'count': cnt, 'dice': d.group(1) if d else '', 'hit': int(a.group(3)), 'extra': (d.group(3) or '') if d else ''})
        if atk:
            top = max(x['hit'] for x in atk)
            for x in atk:
                if top - x['hit'] >= 5: x['sec'] = True
                del x['hit']
            o['atk'] = atk
    o['ab'] = {a.lower(): (None if v in ('—', '-') else int(v)) for a, v in re.findall(r'\b(Str|Dex|Con|Int|Wis|Cha)\s+(\d+|—|-)', tx.split('Base Atk')[0][-120:])}
    m = re.search(r'Feats\s+([^\n]+)', tx); o['feats'] = [x.strip() for x in split_top(m.group(1))] if m else []
    m = re.search(r'Skills\s+([^\n;]+)', tx)
    sk = {}
    if m:
        for name, v in re.findall(r'([A-Za-z][A-Za-z ()]*?)\s+([+-]\d+)', m.group(1)):
            k = SKILLS.get(name.strip().lower())
            if k: sk[k] = int(v)
    o['skills'] = sk
    m = re.search(r'Racial Modifiers\s+([^\n]+)', tx)
    rm = {}
    if m:
        for v, name in re.findall(r'([+-]\d+)\s+([A-Za-z][A-Za-z ()]*?)(?=,|$|\s*\(|;)', m.group(1)):
            k = SKILLS.get(name.strip().lower())
            if k: rm[k] = rm.get(k, 0) + int(v)
    o['racial'] = rm
    m = re.search(r'Senses\s+([^;\n]+)', tx); o['senses'] = m.group(1).strip() if m else ''
    m = re.search(r'\bSQ\s+([^\n]+)', tx); o['sq'] = m.group(1).strip() if m else ''
    return o

familiars, miss = [], []
t = read(os.path.join(src_dir, 'familiars.html'))
imp_at = t.find('<h1 class="title">Improved Familiars')
# Two tables: familiars (creature, what the master gains, source), then improved familiars (creature, alignment,
# arcane caster level, source), the ones the Improved Familiar feat opens up. The source is always the last cell.
for row in re.finditer(r'<tr[^>]*>(.*?)</tr>', t, re.S):
    cells = re.findall(r'<td>(.*?)</td>', row.group(1), re.S)
    m = re.match(r'\s*<a href="MonsterDisplay.aspx\?ItemName=([^"]+)">(.*?)</a>', cells[0]) if len(cells) >= 3 else None
    if not m: continue
    src = books(cells[-1])
    if not src: continue
    improved = 0 < imp_at < row.start()
    mon, name = html.unescape(m.group(1)), text(re.sub(r'<sup>.*?</sup>', '', m.group(2)))
    st = monster(mon)
    if not st or not st.get('ab'): miss.append(name); continue
    name = name.rstrip('*').strip()
    if improved:
        align, cl = text(cells[1]), int(re.match(r'\d+', text(cells[2])).group(0))
        ab = f"No special bonus for the master; needs the Improved Familiar feat and arcane caster level {cl}"
        e = {'n': name[:1].upper() + name[1:], 'src': src, 'mon': mon, 'bonus': ab, 'improved': True, 'cl': cl, 'align': align or 'Any', **st}
    else:
        ab = text(cells[1])
        fx = master_fx(ab) or master_fx_hp(ab)
        e = {'n': name[:1].upper() + name[1:], 'src': src, 'mon': mon, 'bonus': ab, **st}
        if fx: e['fx'] = fx
    familiars.append(e)
print('animals', len(animals), 'familiars', len(familiars), 'missing stat blocks', miss)
print('familiar bonuses not counted:', [f"{e['n']}: {e['bonus']}" for e in familiars if 'fx' not in e])

head = ("// Animal companions and familiars from the Pathfinder RPG books we use. Open Game Content; see OGL.txt.\n"
        "// Numbers from the Archives of Nethys pages (tools/build_companions.py).\n"
        "// animals: n, src, type, size, spd (land ft), speed (text), nat (natural armor), atk [{n, count, dice, extra}], ab, sq, sa,\n"
        "//   cmd, feat, skillMods, adv { lv (4 or 7), size, nat, atk, ab (changes), sq, sa }.\n"
        "// familiars: n, src, mon (creature), bonus (what the master gains), fx [[target, value, type]] when counted, size, ctype,\n"
        "//   hd, nat, spd, speed, atk [{n, count, dice, extra, sec}], ab, feats, skills (totals), racial, senses, sq;\n"
        "//   improved familiars (Improved Familiar feat) also have improved: true, cl (arcane caster level needed), align.\n")
# ---------- Progression tables (companion_rules.html, familiar_rules.html) ----------
def table_rows(name):
    t = read(os.path.join(src_dir, name))
    rows = []
    for r in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S):
        cells = [re.sub(r'\s+', ' ', text(c)) for c in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)]
        if cells and re.match(r'\d+(st|nd|rd|th)', cells[0]): rows.append(cells)
    return rows
specials = lambda s: [] if s in ('—', '-', '') else [x.strip()[0].upper() + x.strip()[1:] for x in s.split(',')]
val = lambda s: int(s.replace('+', ''))
# Animal Companion Base Statistics: [level, HD, BAB, Fort, Ref, Will, skill ranks, feats, natural armor, Str/Dex bonus, bonus tricks, special]
comp_tab = [[val(re.match(r'\d+', c[0]).group()), *[val(x) for x in c[1:11]], specials(c[11])] for c in table_rows('companion_rules.html')]
# Familiar abilities: [first master level, last master level, natural armor adjustment, Int, special]
fam_tab = [[*[int(x) for x in re.findall(r'\d+', c[0])], val(c[1]), val(c[2]), specials(c[3])] for c in table_rows('familiar_rules.html')]
assert [r[0] for r in comp_tab] == list(range(1, 21)), comp_tab
assert [r[0] for r in fam_tab] == list(range(1, 20, 2)) and fam_tab[-1][1] == 20, fam_tab
tab_path = os.path.join(os.path.dirname(out_path), 'pet_tables.js')
open(tab_path, 'w', encoding='utf-8').write(
    "// Built by tools/build_companions.py from the Archives of Nethys Companion and Familiar pages (Open Game Content; see OGL.txt).\n"
    "// companion: Animal Companion Base Statistics by effective druid level [level, HD, BAB, Fort, Ref, Will, skill ranks, feats,\n"
    "//   natural armor bonus, Str/Dex bonus, bonus tricks, special abilities gained].\n"
    "// familiar: by master class level [first level, last level, natural armor adjustment, Int, special abilities gained].\n"
    'export default ' + json.dumps({'companion': comp_tab, 'familiar': fam_tab}, ensure_ascii=False) + ';\n')
print('tables: companion', len(comp_tab), 'familiar', len(fam_tab))
open(out_path, 'w', encoding='utf-8').write(head + 'export default ' + json.dumps({'animals': animals, 'familiars': familiars}, ensure_ascii=False, indent=0).replace('\n', '') + ';\n')
