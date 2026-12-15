# Usage: python tools/build_classes.py <class download folder> data/classes.js tools/class_summaries.tsv [tools/favored_summaries.tsv]
#          [--prestige <prestige download folder> tools/prestige_requirements.tsv] [--dump folder] [--check]
# Builds the class list from the pages tools/fetch_classes.py saved: every class from our books, with hit die, BAB,
# saves, skills, proficiencies, the level table (special, spells per day, spells known, extra columns) and features.
# Summaries and what the app does for each feature come from our own tab-separated file:
#   class|feature name <TAB> summary <TAB> effect code (may be empty; see the comment at the top of the output)
import sys, os, re, html, json, difflib
src_dir, outp, sump = sys.argv[1:4]
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s): return re.sub(r'(?<=\w)�(?=\w)', '’', s).replace('�', '—')
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) >= 2: sums[p[0]] = (p[1], p[2] if len(p) > 2 else '')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore  # tools/books.json: the one book list; textstore: the rules-text store
BOOKS = books.LONG
def books(s): return [f'{BOOKS[b]} {pg}' for b, pg in re.findall(r'<i>\s*([^<]*?) pg\. (\d+)\s*</i>', s) if b in BOOKS]
SKILL = {'acrobatics': 'acrobatics', 'appraise': 'appraise', 'bluff': 'bluff', 'climb': 'climb', 'craft': 'craft', 'diplomacy': 'diplomacy',
         'disable device': 'disable', 'disguise': 'disguise', 'escape artist': 'escape', 'fly': 'fly', 'handle animal': 'handle', 'heal': 'heal',
         'intimidate': 'intimidate', 'linguistics': 'linguistics', 'perception': 'perception', 'perform': 'perform', 'profession': 'profession',
         'ride': 'ride', 'sense motive': 'sense', 'sleight of hand': 'sleight', 'spellcraft': 'spellcraft', 'stealth': 'stealth',
         'survival': 'survival', 'swim': 'swim', 'use magic device': 'umd'}
KNOW = ['arcana', 'dungeoneering', 'engineering', 'geography', 'history', 'local', 'nature', 'nobility', 'planes', 'religion']
ABS = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
SKILLS = list(SKILL.values()) + ['k_' + k for k in KNOW]
TARGETS = set('str dex con int wis cha ac attack attack.melee attack.ranged damage damage.melee damage.ranged save save.fort save.ref save.will init cmb cmd hp speed skill concentration channel confirm'.split()) | {'skill.' + k for k in SKILLS}
TYPES = set('racial dodge natural untyped luck morale competence insight sacred profane deflection enhancement armor shield alchemical circumstance cover size resistance naturalEnh'.split())
bad = []

def skills_of(t):
    m = re.search(r"class skills are (.*?)\.(?:<|\s*$)", t, re.S)
    if not m: return []
    out = []
    flat = re.sub(r'\(([^()]*)\)', lambda g: '(' + g.group(1).replace(',', ';').replace(' and ', '; ') + ')', text(m.group(1)))
    for part in re.split(r',\s*(?:and\s+)?|\s+and\s+', flat):
        part = part.replace(';', ',')
        p = re.sub(r'\s*\((str|dex|con|int|wis|cha)\)\s*$', '', part.strip(), flags=re.I).strip().lower()
        if p.startswith('knowledge'):
            sub = re.findall(r'\(([^)]*)\)', p)
            subs = sub[0] if sub else 'all'
            if 'all' in subs: out += ['k_' + k for k in KNOW]
            else: out += ['k_' + k.strip() for k in re.split(r',\s*|\s+and\s+', subs) if k.strip() in KNOW]
        else:
            base = re.sub(r'\s*\(.*', '', p).strip()
            if base in SKILL: out.append(SKILL[base])
            elif base: bad.append(f'skill? {part}')
    return list(dict.fromkeys(out))

def table_rows(tbl):
    rows = []
    for tr in re.findall(r'<tr[^>]*>(.*?)(?=<tr|</table>)', tbl, re.S):
        rows.append([fix(text(c)) for c in re.findall(r'<t[dh][^>]*>(.*?)(?=<t[dh]|</tr>|$)', tr, re.S)])
    return [r for r in rows if any(r)]

def num_or(s):
    s = s.strip().replace('—', '-').replace('–', '-')
    if re.fullmatch(r'\d+\s*\+\s*\d+', s): return sum(int(x) for x in s.split('+'))  # cleric "3+1": the +1 is the domain slot
    return int(s) if re.fullmatch(r'[+-]?\d+', s) else ''

def split_special(s):
    # "Bardic knowledge, cantrips, inspired rage +1 (+2 Str/Con), raging song" -> names, keeping commas inside ()
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch == '(': depth += 1
        if ch == ')': depth -= 1
        if ch == ',' and depth == 0: out.append(cur.strip()); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return [x for x in out if x and x != '—' and x != '-']

def fkey(n):
    n = re.sub(r'^[+−-]?\d+\s+', '', n.lower())           # "+1 save bonus against poison"
    n = re.sub(r'\((ex|su|sp)\)', '', n)
    n = re.sub(r'\s*\([^)]*\)', '', n)                      # (+2 Str/Con), (1/day)
    n = re.sub(r'\s*[+−-]?\d+(d\d+)?(/day|/-|/—)?(\s*ft\.?)?\b.*$', '', n)  # +1, 1/day, 2d6, DR 1/-
    n = re.sub(r'\s*\d+(st|nd|rd|th)\b.*$', '', n)
    n = re.sub(r'\b(greater|improved)$', '', n)
    return re.sub(r'[^a-z\' ]+', ' ', n).replace('’', "'").strip()

def expand_level(expr, L):
    return int(eval(expr, {'__builtins__': {}}, {'L': L, 'floor': lambda x: int(x // 1), 'min': min, 'max': max}))

def value(v, key):
    # "+2", "+floor(L/2)", "-1" -> number, or a list of 20 values when it depends on the class level
    v = v.replace('−', '-').strip()
    if re.fullmatch(r'[+-]\d+', v): return int(v)
    try:
        vals = [expand_level(v, L) for L in range(1, 21)]
    except Exception:
        bad.append(f'{key}: value {v}'); return None
    return vals[0] if len(set(vals)) == 1 else vals

def bonus(x, key):
    m = re.fullmatch(r'([\w.*]+) (\S+) (\w+)', x.strip())
    if not m or m.group(3) not in TYPES: bad.append(f'{key}: {x}'); return []
    raw = m.group(2); ab = ''
    am = re.fullmatch(r'(.*)\+(str|dex|con|int|wis|cha)', raw)
    if am: raw, ab = am.group(1), am.group(2)   # "+floor(L/4)+wis": the ability's bonus (if any) is added by the app
    tgt, v = m.group(1), value(raw, key)
    if v is None: return []
    tg = ['skill.k_' + k for k in KNOW] if tgt == 'skill.knowledge' else [tgt]
    if any(t not in TARGETS for t in tg): bad.append(f'{key}: target {tgt}'); return []
    return [[t, v, m.group(3)] + ([ab] if ab else []) for t in tg]

def effects(code, key):
    out = {}
    for it in [i.strip() for i in code.split(' ; ') if i.strip()]:
        if it.startswith('sw('):
            m = re.fullmatch(r'sw\((.+?)\) (.+)', it)
            fx = [b for part in m.group(2).split('&') for b in bonus(part, key)] if m else []
            if fx: out.setdefault('sw', []).append({'n': m.group(1), 'fx': fx})
            else: bad.append(f'{key}: {it}')
        elif it.startswith('uses '):
            m = re.fullmatch(r'uses (\d+)(?: \+ (\d+(?:\.\d+)?)/level)?(?: \+ (str|dex|con|int|wis|cha))?( rounds)?', it)
            if not m: bad.append(f'{key}: {it}'); continue
            out['uses'] = {'base': int(m.group(1)), 'perLevel': float(m.group(2) or 0), 'ability': m.group(3) or '', 'rounds': bool(m.group(4))}
        elif re.fullmatch(r'feat \d+', it): out['feat'] = int(it.split()[1])
        elif re.fullmatch(r'from \d+', it): out['from'] = int(it.split()[1])
        elif it.startswith('prof '): out['prof'] = [w.strip() for w in it[5:].split(',') if w.strip()]
        elif it == 'opt': out['opt'] = 1     # one of several options the class chooses from (shown as a list, not as a feature)
        elif it.startswith('stack '):   # prestige levels count as levels of class:feature (* = any class)
            ks = [w.strip() for w in it[6:].split(',') if w.strip()]
            if all(re.fullmatch(r"[a-z*]+:[a-z' ]+", w) for w in ks): out['stack'] = ks
            else: bad.append(f'{key}: {it}')
        else:
            b = bonus(it, key)
            if b: out.setdefault('fx', []).extend(b)
    return out

def weapons_of(t):
    t = t.lower()
    groups = []
    if re.search(r'all simple and martial weapons', t): groups = ['simple', 'martial']
    elif re.search(r'all simple weapons', t): groups = ['simple']
    if 'firearm' in t and 'proficient with all firearms' in t: groups.append('firearm')
    names = []
    m = re.search(r'(?:simple weapons|simple and martial weapons),? (?:plus|as well as|and) (?:the )?(.*?)(?:\.|;| and (?:all|light|with))', t)
    if m and 'armor' not in m.group(1) and 'shield' not in m.group(1): names.append(m.group(1))
    m = re.search(r'proficient with (?:the following weapons: )?((?:club|dagger|[a-z ]+, ){2,}[^.]*?)\.', t)
    if m and not groups: names.append(m.group(1))
    return {'groups': groups, 'names': re.sub(r'\s+and\s+', ', ', ', '.join(names)).replace(', ,', ',').strip(' ,')}

# Prestige classes (tools/fetch_prestige.py pages) go in the same list, marked pr. Their requirement checks are ours:
#   Prestige|Requirement label <TAB> checks, separated by " ; ":  bab N | ranks Skill name N | ranks2 knowledge N (any two) |
#   feat Name [or Name] | cast arcane|divine|alchemist|any N (spell level) | prof martial | feature name | lang Name | race a, b
#   (none = shown, not checked)
# File names drop the brackets: class_Monk_Unchained_.html is Monk (Unchained). (the unchained summoner since 0.86).
LATER = set()
pages = [(os.path.join(src_dir, f), re.sub(r' Unchained $', ' (Unchained)', f[6:-5].replace('_', ' ')), False) for f in sorted(os.listdir(src_dir)) if f.startswith('class_')]
pages = [p_ for p_ in pages if p_[1] not in LATER]
reqs = {}
if '--prestige' in sys.argv:
    pdir, rqp = sys.argv[sys.argv.index('--prestige') + 1:sys.argv.index('--prestige') + 3]
    pages += [(os.path.join(pdir, f), f[2:-5].replace('_', ' '), True) for f in sorted(os.listdir(pdir)) if f.startswith('p_')]
    if os.path.exists(rqp):
        for line in open(rqp, encoding='utf-8'):
            p_ = line.rstrip('\n').split('\t')
            if len(p_) >= 2: reqs[p_[0]] = p_[1]
REQ_FORMS = [r'bab \d+', r'ranks .+ \d+', r'ranks2 knowledge \d+', r'feat .+', r'cast (arcane|divine|alchemist|any) \d', r'prof martial', r'feature .+', r'lang .+', r'race .+']
def req_checks(code, key):
    out = []
    for it in [x.strip() for x in code.split(' ; ') if x.strip() and x.strip() != 'none']:
        if any(re.fullmatch(f, it) for f in REQ_FORMS): out.append(it)
        else: bad.append(f'{key}: requirement {it}')
    return out
out, dump = [], []
# Bonus feats (tools/feat_grants.jsonl, see tools/featgrants.py) and combat styles (tools/combat_styles.json: class ->
# style -> { src, fl: { level: [feats] } }, the styles from our books).
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import featgrants
FG, FG_used = featgrants.load(), set()
CG, CG_used = featgrants.load_choices(), set()
STYLES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'combat_styles.json'), encoding='utf-8'))
for path, name, pr in pages:
    t = open(path, encoding='utf-8').read()
    i = t.find('<h1 class="title"')
    head_end = t.find('<h2 class="title">Class Features', i)
    src = books(t[i:head_end])
    if not src: continue
    key = name.lower()
    e = {'k': key, 'n': name, 'src': src, 'u': ('PrestigeClassesDisplay' if pr else 'ClassDisplay') + '.aspx?ItemName=' + name}
    if pr:
        e['pr'] = 1
        rq = t[t.find('<h2 class="title">Requirements</h2>'):t.find('<h2 class="title">Class Skills</h2>')]
        e['req'] = []
        for lab, body in re.findall(r'<b>(.*?)</b>\s*:?\s*(.*?)(?=<br|<h2|$)', rq, re.S):
            lab = fix(text(lab)).strip(' :'); body = fix(text(body)).lstrip(': ')
            rk = f'{name}|{lab}'
            e['req'].append({'n': lab, 't': body, **({'chk': req_checks(reqs[rk], rk)} if rk in reqs else {})})
            dump.append(f'{rk} | requirement | {body}')
    m = re.search(r'<b>Hit Die</b>:\s*d(\d+)', t); e['hd'] = int(m.group(1)) if m else 8
    m = re.search(r'Skill (?:Points|Ranks) at each Level</b>:\s*(\d+)', t); e['ranks'] = int(m.group(1)) if m else 2
    e['skills'] = skills_of(t[i:head_end])
    # Main table: the first table after "Class Features"
    j = t.find('<table', head_end); k = t.find('</table>', j)
    rows = table_rows(t[j:k + 8])
    hdr_i = next(n for n, r in enumerate(rows) if r and r[0].lower() == 'level')
    hdr = rows[hdr_i]
    data = [r for r in rows[hdr_i + 1:] if r and re.match(r'^\d+(st|nd|rd|th)$', r[0])][:20]
    col = {h.lower(): n for n, h in enumerate(hdr)}
    def colv(name): return [r[col[name]] if col.get(name) is not None and col[name] < len(r) else '' for r in data]
    babs = colv('base attack bonus')
    b20 = num_or(babs[-1].split('/')[0])
    if pr: e['bab'] = {1: 'full', 0.7: '3/4', 0.5: '1/2'}.get(round(b20 / len(data), 1), '3/4')
    else: e['bab'] = {20: 'full', 15: '3/4', 10: '1/2'}.get(b20, '3/4')
    for s_, c_ in (('fort', 'fort save'), ('ref', 'ref save'), ('will', 'will save')):
        e[s_] = 'good' if num_or(colv(c_)[0]) == (1 if pr else 2) else 'poor'
    if pr:   # "+1 level of existing arcane spellcasting class" -> the levels it adds a caster level, by kind
        sp = colv('spells per day')
        kinds = []
        for L, v in enumerate(sp, 1):
            for kd in re.findall(r'\+1 level of (?:an )?(?:existing )?(?:(arcane|divine|alchemist)\b ?)?(?:spellcasting )?(?:class)?', v.lower()):
                kd = kd or 'any'
                if kd not in [x['kind'] for x in kinds]: kinds.append({'kind': kd, 'lv': []})
                next(x for x in kinds if x['kind'] == kd)['lv'].append(L)
        if kinds: e['adv'] = kinds
    special = colv('special')
    spell_cols = [h for h in hdr if re.fullmatch(r'0|\d+(st|nd|rd|th)', h.strip().lower())]
    known_cols = []
    if spell_cols:
        e['spd'] = [[num_or(r[col[h.lower()]]) if col[h.lower()] < len(r) else '' for h in spell_cols] for r in data]
        e['spdFrom'] = 0 if spell_cols[0] == '0' else 1
    extra = [h for h in hdr if h.lower() not in ('level', 'base attack bonus', 'fort save', 'ref save', 'will save', 'special', 'spells per day') and h not in spell_cols]
    if extra: e['extra'] = {h: colv(h.lower()) for h in extra}
    # A second table of damage by size (monk, brawler: "Damage (Small Monk)" / "(Large Monk)"), level ranges → every level.
    for tb in re.findall(r'<table.*?</table>', t, re.S):
        rows = [[fix(text(c)) for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', r_, re.S)] for r_ in re.findall(r'<tr.*?</tr>', tb, re.S)]
        if rows and len(rows[0]) == 3 and rows[0][1].startswith('Damage (Small'):
            sized = {'S': [''] * 20, 'L': [''] * 20}
            for r_ in rows[1:]:
                a_ = [int(x) for x in re.findall(r'\d+', r_[0])]
                for L in range(a_[0], (a_[1] if len(a_) > 1 else 20) + 1): sized['S'][L - 1], sized['L'][L - 1] = r_[1], r_[2]
            e['sized'] = sized
    # Spells known table
    m = re.search(r'<h2>Spells (?:Known|Prepared)</h2>\s*(<table.*?</table>)', t[k:k + 20000], re.S)
    if m:
        kr = table_rows(m.group(1)); kh = kr[0]
        kc = [n for n, h in enumerate(kh) if re.fullmatch(r'0|\d+(st|nd|rd|th)', h.strip().lower())]
        e['known'] = [[num_or(r[c]) if c < len(r) else '' for c in kc] for r in kr[1:21]]
        e['knownFrom'] = 0 if kh[kc[0]].strip() == '0' else 1
    # Features: bold "Name: text" paragraphs from the proficiency paragraph to the next h2
    fs = t.find('<b>Weapon and Armor Proficienc', k)
    if pr and (fs < 0 or fs > t.find('<h2 class="title">', k + 8) > 0): fs = t.find('<b>', k)
    fe_c = [x for x in (t.find('<h2 class="title">', fs), t.find('<h1 class="title">', fs + 10)) if x > 0]
    fe = min(fe_c) if fe_c else len(t)
    block = t[fs:fe]
    # Feature names are bold; sub-features (bard performances, skald songs) are italic at the start of a paragraph.
    block = re.sub(r'<table.*?</table>', ' ', block, flags=re.S)
    parts = re.split(r'<b>((?:[^<]|</?i>){2,80}?)</b>\s*:?|(?:<br\s*/?>\s*){2}\s*<i>([^<]{2,60}?)</i>\s*:', block)
    parts = [parts[0]] + [x for n_, x in enumerate(parts[1:]) if not (n_ % 3 == 1 and x is None) and not (n_ % 3 == 0 and x is None)]
    parts = [p_ if p_ is not None else '' for p_ in parts]
    feats = {}
    for nm, body in zip(parts[1::2], parts[2::2]):
        nm = fix(text(nm)).strip(' :'); v = fix(text(body)).lstrip(': ')
        if not v or nm.lower() in ('source', 'here', 'note from nethys', 'swashbuckler deeds', 'example',
                                   'druidic herbalism'): continue   # a nature bond option: an entry of data/choices.js
        if nm not in feats: feats[nm] = v
        else: feats[nm] += ' ' + v
    prof = feats.pop('Weapon and Armor Proficiency', '') or feats.pop('Weapon and Armor Proficiencies', '')
    e['prof'] = prof[:600]
    e['wp'] = weapons_of(prof)
    # Spellcasting
    st = next((v for n_, v in feats.items() if re.match(r'(spells|spellcasting|alchemy|extracts|formulae|arcane spells|divine spells)$', n_.lower())), '')
    if st:
        m = re.search(r'must have an? (\w+) score equal to at least 10', st)
        ab = ABS.get(m.group(1).lower()) if m else ''
        style = 'spontaneous' if re.search(r'without preparing|need not prepare|not prepare|spontaneous', st) else 'prepared'
        m = re.search(r'Spells\.aspx\?Class=([\w ()]+?)"', t[fs:fe])
        e['cast'] = {'ab': ab or '', 'style': style, 'list': (m.group(1).lower() if m else key)}
    # Levels each feature shows up at, from the Special column
    lv_of = {}
    for L, sp in enumerate(special, 1):
        for x in split_special(sp):
            lv_of.setdefault(fkey(x), []).append(L)
    flist = []
    seen = set()
    for nm, v in feats.items():
        fk = fkey(nm)
        lv = lv_of.get(fk) or next((ls for k2, ls in lv_of.items() if k2 and (k2.startswith(fk) or fk.startswith(k2))), []) \
            or next((ls for k2, ls in lv_of.items() if k2 and len(fk.split()) > 1 and set(fk.split()) <= set(k2.split())), []) \
            or next((lv_of[k2] for k2 in difflib.get_close_matches(fk, list(lv_of), 1, 0.85)), [])
        if pr and not lv and re.match(r'(spells|extracts) per day', nm.lower()): lv = sorted({L for x in e.get('adv', []) for L in x['lv']})
        sk = f'{name}|{nm}'
        fe_ = {'n': nm, 'lv': sorted(set(lv))}
        if sk in sums:
            fe_['s'] = sums[sk][0]; fe_.update(effects(sums[sk][1], sk))
            if 'from' in fe_:
                if not fe_['lv']: fe_['lv'] = [fe_['from']]
                del fe_['from']
        flist.append(fe_)
        seen.add(fk)
        dump.append(f'{sk} | levels {",".join(map(str, fe_["lv"])) or "?"} | {v[:4000]}')
        textstore.add('class_features', sk, nm, v, cls=name, lv=fe_['lv'])
    featgrants.apply(flist, f'{name}|', FG, FG_used)
    featgrants.apply_choices(flist, f'{name}|', CG, CG_used)
    if name in STYLES: e['styles'] = STYLES[name]
    e['features'] = flist
    e['unmatched'] = sorted(k2 for k2 in lv_of if k2 and not any(k2 == fkey(x['n']) or fkey(x['n']).startswith(k2) or k2.startswith(fkey(x['n'])) for x in flist))
    out.append(e)

# Favored class options by race (from the race pages; our own summaries): Race|Class[ #n] <TAB> summary <TAB> code.
# Code: "TARGET +a/N TYPE" (a for every N times taken) or "uses +a/N" (more uses of the class's counter named in the summary).
fcp = sys.argv[4] if len(sys.argv) > 4 and not sys.argv[4].startswith('--') else ''
if fcp:
    byk = {e['k']: e for e in out}
    for line in open(fcp, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) < 2: continue
        race, cls = p[0].split('|'); cls = re.sub(r'\s*#\d+$', '', cls).lower()
        e = byk.get(cls)
        if not e: bad.append(f'favored: no class {p[0]}'); continue
        o = {'s': p[1]}
        code = p[2].strip() if len(p) > 2 else ''
        m = re.fullmatch(r'uses \+(\d+)/(\d+)', code)
        if m:
            users = [f for f in e['features'] if f.get('uses')]
            hit = [f for f in users if fkey(f['n']).rstrip('s') in p[1].lower()]
            if len(hit) == 1: o.update(f=hit[0]['n'], a=int(m.group(1)), d=int(m.group(2)))
        elif code:
            m = re.fullmatch(r'([\w.]+) \+(\d+)/(\d+) (\w+)', code)
            if m and m.group(4) in TYPES and m.group(1) in TARGETS: o.update(t=m.group(1), a=int(m.group(2)), d=int(m.group(3)), y=m.group(4))
            else: bad.append(f'favored: {p[0]} {code}')
        e.setdefault('fco', {}).setdefault(race, []).append(o)
out.sort(key=lambda e: e['n'])
clean = lambda x: {k: v for k, v in x.items() if v not in ('', None, [], {})}
with open(outp, 'w', encoding='utf-8') as fo:
    fo.write("// Classes from the Pathfinder RPG Core Rulebook, Advanced Player's Guide, Advanced Class Guide and the Ultimate books.\n")
    fo.write('// Open Game Content; see OGL.txt. Numbers from the Archives of Nethys pages; feature summaries (s) are our own.\n')
    fo.write('// k key, n name, hd hit die, bab full|3/4|1/2, fort/ref/will good|poor, ranks per level, skills class skills,\n')
    fo.write('// wp weapon proficiency { groups, names }, prof proficiency text, spd spells per day by level (from spdFrom),\n')
    fo.write('// known spells known by level (from knownFrom), cast { ab, style, list }, extra other table columns, sized { S, L } damage by level for Small/Large,\n')
    fo.write('// features [{ n, lv levels it appears or improves at, s, fx [[target, value or 20 values by level, type, ability whose bonus is added]],\n')
    fo.write('//   sw switches [{ n, fx }], uses { base, perLevel, ability, rounds }, feat, prof }], src books, u page,\n')
    fo.write('// fco favored class options by race [{ s, t target, a per d times taken, y type | f counter feature for a more uses per d }].\n')
    fo.write('export default [\n' + ',\n'.join(json.dumps({**clean({k: v for k, v in x.items() if k != 'unmatched'}),
             'features': [clean(y) for y in x['features']]}, ensure_ascii=False) for x in out) + '\n];\n')
print('classes', len(out), 'features', sum(len(x['features']) for x in out), 'without summary', sum(1 for x in out for y in x['features'] if 's' not in y))
print('bad', len(bad)); [print('  ', b) for b in bad[:40]]
if '--check' in sys.argv:
    for x in out:
        print(f"{x['n']:13} d{x['hd']} {x['bab']:4} {x['fort'][0]}{x['ref'][0]}{x['will'][0]} r{x['ranks']} sk{len(x['skills'])} wp={x['wp']} cast={x.get('cast')} "
              f"spd={'y' if x.get('spd') else '-'}{x.get('spdFrom', '')} known={'y' if x.get('known') else '-'} extra={list(x.get('extra', {}))} feats={len(x['features'])} unmatched={x['unmatched']}")
if '--dumpall' in sys.argv:   # every feature with its rules text, for curating (feat lists and the like)
    k = sys.argv[sys.argv.index('--dumpall') + 1]
    os.makedirs(k, exist_ok=True)
    open(os.path.join(k, 'all.txt'), 'w', encoding='utf-8').write('\n'.join(dump) + '\n')
if '--dump' in sys.argv:
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [d for d in dump if d.split(' | ')[0] not in sums]
    for i in range(0, len(todo), 150):
        open(os.path.join(k, f'chunk_{i // 150:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(todo[i:i + 150]) + '\n')
CG_left = sorted(k for k in CG if k.count('|') == 1 and k not in CG_used)
if CG_left: print('choice_grants lines matching no class feature:', CG_left)
