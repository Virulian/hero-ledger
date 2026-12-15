# Usage: python tools/build_archetypes.py <archetype download folder> data/classes.js data/archetypes.js tools/archetype_summaries.tsv [--dump folder]
# Builds the archetype list from the pages tools/fetch_archetypes.py saved: archetypes from our books for the classes in
# data/classes.js, with what each replaces or alters and its features. Summaries and what the app does come from our own
# tab-separated file:  class|archetype|feature <TAB> summary <TAB> effect code   (feature "" = the archetype as a whole)
# Effect codes are the class grammar (see build_classes.py) plus:
#   cs +skill -skill      class skills added or removed       wp simple martial     weapon groups (replaces the class's)
#   prof a, b             weapons added                       spd -1                one fewer spell per day of each level
#   unprof a, b           class weapons lost
#   ranks N               skill ranks per level               from N                the level it arrives at, when the page says no level or a later one
import sys, os, re, html, json, difflib
sys.path.insert(0, os.path.dirname(__file__))
src_dir, classes_js, outp, sump = sys.argv[1:5]
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s): return re.sub(r'(?<=\w)[�?](?=[a-z]\b|s\b|t\b|ll\b|re\b|ve\b|d\b)', '’', s).replace('�', '—')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore  # tools/books.json: the one book list; textstore: the rules-text store
BOOKS = books.LONG
KNOW = ['arcana', 'dungeoneering', 'engineering', 'geography', 'history', 'local', 'nature', 'nobility', 'planes', 'religion']
ALT_FIX = {'rogue|Knife Master': ['Sneak Attack'],   # Sneak Stab supplements sneak attack
           'oracle|Pei Zin Practitioner': ['Mystery']}   # only the mystery's class skills go, not the mystery
SKILLS = 'acrobatics appraise bluff climb craft diplomacy disable disguise escape fly handle heal intimidate linguistics perception perform profession ride sense sleight spellcraft stealth survival swim umd'.split() + ['k_' + k for k in KNOW]
TARGETS = set('str dex con int wis cha ac attack attack.melee attack.ranged damage damage.melee damage.ranged save save.fort save.ref save.will init cmb cmd hp speed skill concentration channel confirm'.split()) | {'skill.' + k for k in SKILLS}
TYPES = set('racial dodge natural untyped luck morale competence insight sacred profane deflection enhancement armor shield alchemical circumstance cover size resistance naturalEnh'.split())
# A racial archetype sits in its race's chapter of the Advanced Race Guide (or Ultimate Wilderness): the race whose chapter
# starts last at or before the archetype's page. Past the last race (ARG 212 on: the race builder) nothing is racial.
_r = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'races.js'), encoding='utf-8').read()
RACE_PAGES = {}
for _x in json.loads(_r[_r.index('export default ') + 15:].rstrip().rstrip(';')):
    for _s in _x['src']:
        _b, _, _pg = _s.rpartition(' ')
        if _b in ('ARG', 'UW'): RACE_PAGES.setdefault(_b, []).append((int(_pg), _x['n'].lower()))
RACE_END = {'ARG': 212, 'UW': 26}
def race_of(src):
    for s in src:
        b, _, pg = s.rpartition(' ')
        if b in RACE_PAGES and pg.isdigit() and int(pg) < RACE_END[b]:
            hits = [r for p0, r in sorted(RACE_PAGES[b]) if p0 <= int(pg)]
            if hits: return hits[-1]
    return None
CLS = {e['k']: e for e in (json.loads(l.rstrip().rstrip(',')) for l in open(classes_js, encoding='utf-8') if l.startswith('{'))}
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) >= 2: sums[p[0]] = (p[1], p[2] if len(p) > 2 else '')
bad = []

def fkey(n):
    n = n.lower().replace('’', "'")
    n = re.sub(r'\((ex|su|sp)\)', '', n)
    n = re.sub(r'\s*\([^)]*\)', '', n)
    n = re.sub(r'^(the|a|an) ', '', n.strip())
    return re.sub(r'[^a-z\' ]+', ' ', n).strip()

def value(v, key):
    v = v.replace('−', '-').strip()
    if v == '': return 0
    if re.fullmatch(r'[+-]\d+', v): return int(v)
    try:
        vals = [int(eval(v, {'__builtins__': {}}, {'L': L, 'floor': lambda x: int(x // 1), 'min': min, 'max': max})) for L in range(1, 21)]
    except Exception:
        bad.append(f'{key}: value {v}'); return None
    return vals[0] if len(set(vals)) == 1 else vals

def bonus(x, key):
    m = re.fullmatch(r'([\w.*]+) (\S+) (\w+)', x.strip())
    if not m or m.group(3) not in TYPES: bad.append(f'{key}: {x}'); return []
    raw, ab = m.group(2), ''
    am = re.fullmatch(r'(.*)\+(str|dex|con|int|wis|cha)', raw)
    if am: raw, ab = am.group(1), am.group(2)
    v = value(raw, key)
    if v is None: return []
    tg = ['skill.k_' + k for k in KNOW] if m.group(1) == 'skill.knowledge' else [m.group(1)]
    if any(t not in TARGETS for t in tg): bad.append(f'{key}: target {m.group(1)}'); return []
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
        elif re.fullmatch(r'ranks \d+', it): out['ranks'] = int(it.split()[1])
        elif re.fullmatch(r'spd -\d', it): out['spd'] = int(it.split()[1])
        elif it.startswith('cs '):
            add, rem = [], []
            for w in it[3:].split():
                k = w[1:]
                ks = ['k_' + x for x in KNOW] if k == 'knowledge' else [k]
                if w[0] not in '+-' or any(x not in SKILLS for x in ks): bad.append(f'{key}: {it}'); continue
                (add if w[0] == '+' else rem).extend(ks)
            if add: out['csAdd'] = add
            if rem: out['csRem'] = rem
        elif it.startswith('wp '):
            g = it[3:].split()
            if all(x in ('simple', 'martial', 'firearm', 'none') for x in g): out['wp'] = [x for x in g if x != 'none']
            else: bad.append(f'{key}: {it}')
        elif it.startswith('prof '): out['prof'] = [w.strip() for w in it[5:].split(',') if w.strip()]
        elif it.startswith('unprof '): out['unprof'] = [w.strip() for w in it[7:].split(',') if w.strip()]
        else:
            b = bonus(it, key)
            if b: out.setdefault('fx', []).extend(b)
    return out

def ordinal_levels(s):
    return sorted({int(x) for x in re.findall(r'(\d+)(?:st|nd|rd|th)', s)})

# Which classes list each archetype, and what the list says it replaces.
lists = {}
for f in sorted(os.listdir(src_dir)):
    if not f.startswith('list_'): continue
    cls = re.sub(r' unchained $', ' (unchained)', f[5:-5].replace('_', ' ').lower())   # list_Monk_Unchained_.html: monk (unchained)
    if cls not in CLS: continue
    t = open(os.path.join(src_dir, f), encoding='utf-8').read()
    for fixed, shown, rep in re.findall(r'FixedName=([^"&]+)">(?:<img[^>]*>)?\s*([^<]*)</a></td><td>(.*?)</td>', t):
        lists.setdefault(html.unescape(fixed), []).append((cls, fix(text(shown)), fix(text(rep))))

def match_feature(name, cls):
    # A replaced name from the page -> the class feature it means (its name in data/classes.js), plus any levels named.
    feats = CLS[cls]['features']
    at = ordinal_levels(name)
    k = fkey(re.sub(r'\b(\d+)(st|nd|rd|th)\b,?|\band\b|-level|\blevels?\b', ' ', name))
    k = re.sub(r'\s+', ' ', k).strip()
    k = re.sub(r'^(uses? of|use|the) ', '', k)
    k = re.sub(r'^' + re.escape(cls) + r"'?s? ", '', k)
    if not k: return None
    for f in feats:
        fk = fkey(f['n'])
        if fk == k or fk.rstrip('s') == k.rstrip('s'): return f['n'], at
    for f in feats:
        fk = fkey(f['n'])
        if len(k) > 3 and (fk.startswith(k) or k.startswith(fk) or k in fk): return f['n'], at
    # Typos on the pages ("Cruetly") and near-names ("Bonus Feats" for "Bonus Combat Feats")
    keys = {fkey(f['n']): f['n'] for f in feats}
    k = ALIAS.get(k, k)
    if k in keys: return keys[k], at
    close = difflib.get_close_matches(k, list(keys), n=1, cutoff=0.8)
    if close: return keys[close[0]], at
    words = [fk for fk in keys if set(k.split()) <= set(fk.split())]
    return (keys[words[0]], at) if len(words) == 1 else None
ALIAS = {'poison immunity': 'poison resistance'}

def named_replaced(v, cls):
    # Class features a feature's own text says it replaces by exact name ("This ability replaces trap sense."). The list page
    # sometimes leaves one out or names another twice (Pirate: "Trapfinding; ...; Trapfinding"), so these are added to rep.
    # A part naming a level ("the rage power gained at 6th level") is one use of a feature, which the list page gives with
    # its levels; those, and anything that only nearly matches a name, are left alone.
    keys = {fkey(f['n']): f['n'] for f in CLS[cls]['features']}
    out = []
    for rest in re.findall(r'(?:This|It|These)(?: ability| class feature| abilities| performance)? replaces ([^.]*)', v):
        rest = re.split(r'\b(?:alters|modifies|changes)\b', rest)[0]
        for part in re.split(r'[,;()]|\band\b', rest):
            if re.search(r'\d+(?:st|nd|rd|th)\b|\blevels?\b', part): continue
            k = re.sub(r"^(?:the |her |his |its )", '', part.strip().lower().replace('’', "'"))
            k = re.sub(r"^(?:" + re.escape(cls) + r"|class)'s? ", '', k)
            k = fkey(re.sub(r' class features?$| ability$', '', k))
            name = keys.get(k) or keys.get(k.rstrip('s')) or next((n for fk2, n in keys.items() if fk2.rstrip('s') == k.rstrip('s')), None)
            if k and name: out.append(name)
    return out

out, dump, added = [], [], []
import featgrants
FG, FG_used = featgrants.load(), set()
CG, CG_used = featgrants.load_choices(), set()
for fixed, where in sorted(lists.items()):
    f = os.path.join(src_dir, 'a_' + re.sub(r'[^\w+-]+', '_', fixed) + '.html')
    if not os.path.exists(f): continue
    t = open(f, encoding='utf-8').read()
    i = t.find('<h1 class="title"')
    if i < 0: continue
    j = t.find('<h1 class="title"', i + 10)
    page = t[i:j if j > 0 else len(t)]
    page = page[:min([x for x in (page.find('<h3 class="framing"'), page.find('<div class="footer"')) if x > 0] or [len(page)])]
    src = [f'{BOOKS[b]} {pg}' for b, pg in re.findall(r'<i>\s*([^<]*?) pg\. (\d+)\s*</i>', page[:1500]) if b in BOOKS]
    if not src: continue
    parts = re.split(r'<b>((?:[^<]|</?i>){2,80}?)</b>\s*:?', page)
    intro = fix(text(parts[2] if len(parts) > 2 else ''))
    feats = []
    for nm, body in zip(parts[3::2], parts[4::2]):
        nm = fix(text(nm)).strip(' :'); v = fix(text(body)).lstrip(': ')
        if not v or nm.lower() in ('source', 'errata', 'here', 'note from nethys'): continue
        if any(nm == x for x, _ in feats): continue  # repeated stat-block headings (e.g. one per eidolon base form)
        feats.append((nm, v))
    for cls, shown, rep in where:
        key = f'{cls}|{shown}'
        e = {'k': key, 'n': shown, 'c': cls, 'src': src, 'u': 'ArchetypeDisplay.aspx?FixedName=' + fixed}
        if race_of(src): e['race'] = race_of(src)
        reps, unknown = [], []
        for r in [x.strip() for x in re.split(r';', rep) if x.strip()]:
            m = match_feature(r, cls)
            if m: reps.append({'n': m[0], **({'at': m[1]} if m[1] else {})})
            else: unknown.append(r)
        e['rep'] = reps
        if unknown: e['repText'] = unknown
        sk = f'{cls}|{shown}|'
        if sk in sums: e['s'] = sums[sk][0]; e.update(effects(sums[sk][1], sk))
        dump.append(f'{sk} | {CLS[cls]["n"]} archetype; replaces: {rep} | {intro[:300]}')
        textstore.add('archetypes', sk, shown, intro, cls=CLS[cls]['n'], rep=rep)
        fl, replaced, altered, named = [], set(), set(), []
        for nm, v in feats:
            named += named_replaced(v, cls)
            # The level it arrives at is named in its first two sentences; a later "At 20th level" is an upgrade.
            lv = re.search(r'\b(?:At|Starting at|Beginning at|By) (\d+)(?:st|nd|rd|th) level', ' '.join(re.split(r'(?<=[a-z)])\. ', v)[:2]))
            fe = {'n': nm, 'lv': [int(lv.group(1))] if lv else []}
            m = re.findall(r'(?:This|It|These)(?: ability| class feature| abilities)? (replaces|alters|modifies|changes) ([^.]*)', v)
            if m:
                fe['how'] = 'alters' if all(x[0] != 'replaces' for x in m) else 'replaces'
                names = []
                for verb, rest in m:
                    for part in re.split(r',\s*(?:and\s+)?|\s+and\s+|;', rest):
                        hit = match_feature(part.strip(), cls) if part.strip() else None
                        if hit:
                            names.append(hit[0]); (replaced if verb == 'replaces' else altered).add(hit[0])
                if names: fe['rep'] = list(dict.fromkeys(names))
            fk = f'{cls}|{shown}|{nm}'
            if fk in sums:
                fe['s'] = sums[fk][0]; fe.update(effects(sums[fk][1], fk))
                if 'from' in fe:
                    fe['lv'] = [fe['from']]
                    del fe['from']
            if not fe['lv']:   # no level named: the class feature it shares a name with, else what it replaces, else 1st
                same = match_feature(nm, cls)
                rl = [same[0]] if same else fe.get('rep') or [x['n'] for x in reps if x['n'].lower().split(' (')[0] in v.lower()]
                lvls = [g['lv'][0] for g in CLS[cls]['features'] if g['n'] in rl and g.get('lv')]
                fe['lv'] = [min(lvls)] if lvls else [1]
            fl.append(fe)
            dump.append(f'{fk} | level {fe["lv"][0]} | {v[:4000]}')
            textstore.add('archetype_features', fk, nm, v, cls=CLS[cls]['n'], arch=shown, lv=fe['lv'])
        have = {r['n'] for r in e['rep']}
        for n in dict.fromkeys(named):
            if n not in have: e['rep'].append({'n': n}); have.add(n); added.append(f'{key}: {n}')
        e['rep'] = [r for i, r in enumerate(e['rep']) if r not in e['rep'][:i]]   # the list page naming one twice
        featgrants.apply(fl, f'{cls}|{shown}|', FG, FG_used)
        featgrants.apply_choices(fl, f'{cls}|{shown}|', CG, CG_used)
        e['features'] = fl
        # Features the archetype only changes stay on the sheet (alt); the rest are gone. Some pages say it another way
        # ("supplements that ability"), so those are named here.
        altered |= set(ALT_FIX.get(f'{cls}|{shown}', []))
        for r in e['rep']:
            if r['n'] in altered and r['n'] not in replaced: r['alt'] = True
        out.append(e)

out.sort(key=lambda e: (e['c'], e['n']))
FG_left = sorted(k for k in FG if k.count('|') == 2 and k not in FG_used and not FG[k].get('new'))
if FG_left: print('feat_grants lines matching no archetype feature:', len(FG_left), FG_left[:20])
clean = lambda x: {k: v for k, v in x.items() if v not in ('', None, [], {}) or k == 'wp'}   # wp [] = no weapon groups
with open(outp, 'w', encoding='utf-8') as fo:
    fo.write("// Archetypes from the Advanced Player's Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books.\n")
    fo.write('// Open Game Content; see OGL.txt. Names and what they replace from the Archives of Nethys pages; summaries (s) are our own.\n')
    fo.write('// k class|name, n name, c class, rep class features replaced [{ n, at levels (only those), alt only changed }], repText replaced things\n')
    fo.write('// that aren\'t class features, s summary, csAdd/csRem class skills, wp weapon groups, prof/unprof weapons gained/lost,\n')
    fo.write('// spd fewer spells per day, ranks skill ranks per level, features [{ n, lv, how replaces|alters, rep class features it takes the place of,\n')
    fo.write('//   s, fx, sw, uses, feat, fg bonus feat slots, fm changes to the class’s bonus feats }] as in classes.js.\n')
    fo.write('export default [\n' + ',\n'.join(json.dumps({**clean(x), 'features': [clean(y) for y in x['features']]}, ensure_ascii=False) for x in out) + '\n];\n')
nf = sum(len(x['features']) for x in out)
print('archetypes', len(out), 'features', nf, 'without summary', sum(1 for x in out for y in x['features'] if 's' not in y) + sum(1 for x in out if 's' not in x))
print('unmatched replaced names', sum(len(x.get('repText', [])) for x in out))
print('bad', len(bad)); [print('  ', b) for b in bad[:40]]
if '--dumpall' in sys.argv:   # every feature with its rules text, for curating (feat lists and the like)
    k = sys.argv[sys.argv.index('--dumpall') + 1]
    os.makedirs(k, exist_ok=True)
    open(os.path.join(k, 'all.txt'), 'w', encoding='utf-8').write('\n'.join(dump) + '\n')
if '--dump' in sys.argv:
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [d for d in dump if d.split(' | ')[0] not in sums]
    for i in range(0, len(todo), 300):
        open(os.path.join(k, f'chunk_{i // 300:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(todo[i:i + 300]) + '\n')
print('replaced features added from the feature texts', len(added)); [print('  ', a) for a in added]
