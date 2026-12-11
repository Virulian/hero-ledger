# Usage: python tools/build_races.py <race download folder> data/races.js tools/race_summaries.tsv [--dump folder]
# Builds the race list from the pages tools/fetch_races.py saved: races from the Core Rulebook, Advanced Race Guide and
# Ultimate Wilderness, with their standard racial traits and the alternate racial traits from our books.
# Summaries and what the app does for each trait come from our own tab-separated file:
#   race|trait name <TAB> summary <TAB> effect code (may be empty; see RACE_FX in rules.js)
import sys, os, re, html, json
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
EXTRA = {'Nagaji'}  # in the Advanced Race Guide, though the rules site lists other books
ABS = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
SIZES = {'fine': 'F', 'diminutive': 'D', 'tiny': 'T', 'small': 'S', 'medium': 'M', 'large': 'L'}
def books(s):
    return [f'{BOOKS[b]} {pg}' for b, pg in re.findall(r'<i>\s*([^<]*?) pg\. (\d+)\s*</i>', s) if b in BOOKS]
def pairs(block):
    # "<b>Name</b>: text" pairs
    parts = re.split(r'<b>(.*?)</b>', block)
    return [(fix(text(k)).strip(' :'), fix(text(v)).lstrip(': ').strip()) for k, v in zip(parts[1::2], parts[2::2])]
SKILLS = 'acrobatics appraise bluff climb craft diplomacy disable disguise escape fly handle heal intimidate k_arcana k_dungeoneering k_engineering k_geography k_history k_local k_nature k_nobility k_planes k_religion linguistics perception perform profession ride sense sleight spellcraft stealth survival swim umd'.split()
TARGETS = set('str dex con int wis cha ac attack attack.melee attack.ranged damage damage.melee damage.ranged save save.fort save.ref save.will init cmb cmd hp speed skill'.split()) | {'skill.' + k for k in SKILLS}
TYPES = set('racial dodge natural untyped luck morale competence insight sacred profane deflection enhancement'.split())
bad = []
def bonus(x, key):
    m = re.fullmatch(r'([\w.]+) ([+−-]\d+) (\w+)', x.strip())
    if not m or m.group(1) not in TARGETS or m.group(3) not in TYPES: bad.append(f'{key}: {x}'); return None
    return [m.group(1), int(m.group(2).replace('−', '-')), m.group(3)]
def effects(code, key):
    out = {}
    for it in [i.strip() for i in code.split(' ; ') if i.strip()]:
        if it.startswith('sw('):
            m = re.fullmatch(r'sw\((.+?)\) (.+)', it)
            fx = [bonus(b, key) for b in m.group(2).split('&')] if m else [None]
            if None not in fx: out.setdefault('sw', []).append({'n': m.group(1), 'fx': fx})
        elif re.fullmatch(r'uses \d+', it): out['uses'] = int(it.split()[1])
        elif re.fullmatch(r'ranks \d+', it): out['ranks'] = int(it.split()[1])
        elif re.fullmatch(r'feat \d+', it): out['feat'] = int(it.split()[1])
        elif it.startswith('prof '): out['prof'] = [w.strip() for w in it[5:].split(',') if w.strip()]
        else:
            b = bonus(it, key)
            if b: out.setdefault('fx', []).append(b)
    return out
out, dump = [], []
for f in sorted(os.listdir(src_dir)):
    if not f.startswith('race_'): continue
    t = open(os.path.join(src_dir, f), encoding='utf-8').read()
    heads = [(m.start(), text(m.group(1))) for m in re.finditer(r'<h1 class="title">(.*?)(?=</h1>|<h2)', t)]
    if not heads: continue
    name = None
    i = t.find('<h1 class="title">')
    src = books(t[i:heads[1][0] if len(heads) > 1 else len(t)])
    raw = re.search(r'ItemName=([^"&]+)', t[t.find('<form'):] or t)
    name = f[5:-5].replace('_', ' ').replace('Half Elf', 'Half-Elf').replace('Half Orc', 'Half-Orc')
    if not src and name not in EXTRA: continue
    if not src: src = ['ARG']
    sect = lambda word: next(((p, heads[k + 1][0] if k + 1 < len(heads) else len(t)) for k, (p, h) in enumerate(heads) if h.endswith(word)), None)
    std = sect('Racial Traits')
    if not std: continue
    e = {'n': name, 'ab': {}, 'size': 'M', 'speed': 30, 'traits': [], 'alt': [], 'src': src, 'u': 'RacesDisplay.aspx?ItemName=' + name}
    for k, v in pairs(t[std[0]:std[1]]):
        low = k.lower()
        if re.match(r'^[+\-—–−]\s*\d+ (strength|dexterity|constitution|intelligence|wisdom|charisma)', low) or 'ability score' in low:
            if 'one ability score' in low: e['ab'] = 'any'
            else:
                for sign, n, ab in re.findall(r'([+\-—–−])\s*(\d+) (\w+)', k):
                    if ab.lower() in ABS: e['ab'][ABS[ab.lower()]] = int(n) * (1 if sign == '+' else -1)
            e['abText'] = k
            continue
        if low in SIZES: e['size'] = SIZES[low]; continue
        m = re.search(r'base speed of (\d+) feet', v)
        if m and ('speed' in low or 'steady' in low):
            e['speed'] = int(m.group(1))
            if 'never modified' in v: e['steady'] = True
            if not re.search(r'\b(fly|swim|climb|burrow)', v): continue
        if low == 'languages':
            m1 = re.search(r'(?:begin play speaking|speak) (.*?)\.', v); m2 = re.search(r'choose (?:from )?(?:the following|any)[^:.]*?:? (.*?)(?:\.|$)', v)
            e['lang'] = fix(m1.group(1)) if m1 else v
            if m2: e['langMore'] = re.sub(r'^(?:of the following )?languages:?\s*', '', m2.group(1))
            if re.match(r'(languages )?they want|any languages?\b', e.get('langMore', '')): e['langMore'] = 'any (except secret languages)'
            elif 'any languages' in v or 'any language' in v: e['langMore'] = 'any (except secret languages)'
            continue
        key = f'{name}|{k}'
        tr = {'n': k}
        if key in sums: tr['s'] = sums[key][0]; tr.update(effects(sums[key][1], key))
        e['traits'].append(tr)
        dump.append(f'{key} | standard | {v[:420]}')
        textstore.add('race_traits', key, k, v, race=name)
    alt = sect('Alternate Racial Trait') or sect('Alternate Racial Traits')
    if alt:
        block = t[alt[0]:alt[1]]
        for rep, body in zip(re.findall(r'<h2 class="title">(.*?)</h2>', block), re.split(r'<h2 class="title">.*?</h2>', block)[1:]):
            rep = text(rep)
            reps = [x.strip() for x in re.split(r'[,;]', re.sub(r'^(Replaces|Modifies)\s*', '', rep)) if x.strip()] if rep.startswith(('Replaces', 'Modifies')) else []
            bits = re.split(r'<b>((?:(?!</b>).)*?)</b>\s*(?:<br\s*/?>)?\s*<b>Source</b>', body, flags=re.S)
            for nm, rest in zip(bits[1::2], bits[2::2]):
                bs = books(rest)
                if not bs: continue
                k = fix(text(nm))
                v = fix(text(re.sub(r'^\s*(?:,?\s*(?:<a[^>]*>)?\s*<i>[^<]*</i>\s*(?:</a>)?\s*)+', '', rest)))
                if any(a['n'] == k for a in e['alt']): continue
                key = f'{name}|{k}'
                a = {'n': k, 'rep': reps, 'src': bs}
                if rep.startswith('Modifies'): a['mod'] = True
                if key in sums: a['s'] = sums[key][0]; a.update(effects(sums[key][1], key))
                e['alt'].append(a)
                dump.append(f'{key} | alternate, replaces {", ".join(reps) or "nothing"} | {v[:420]}')
                textstore.add('race_traits', key, k, v, race=name, alt=True, rep=reps)
    out.append(e)
out.sort(key=lambda e: e['n'])
clean = lambda x: {k: v for k, v in x.items() if v not in ('', None, [], {})}
with open(outp, 'w', encoding='utf-8') as fo:
    fo.write("// Races from the Pathfinder RPG Core Rulebook, Advanced Race Guide and Ultimate Wilderness, with alternate racial\n")
    fo.write("// traits from those books, the Advanced Player's Guide and the Ultimate books. Open Game Content; see OGL.txt.\n")
    fo.write('// n name, ab ability adjustments ("any": +2 to one of your choice), size, speed, steady (armor and load never slow it),\n')
    fo.write('// lang languages, langMore bonus languages, traits standard traits, alt alternate traits (rep: the traits each replaces),\n')
    fo.write('// s our own summary, fx what the app does (see RACE_FX in rules.js), src books, u page.\n')
    fo.write('export default [\n' + ',\n'.join(json.dumps({**clean(x), 'traits': [clean(y) for y in x['traits']], 'alt': [clean(y) for y in x['alt']]}, ensure_ascii=False) for x in out) + '\n];\n')
print('races', len(out), 'traits', sum(len(x['traits']) for x in out), 'alternates', sum(len(x['alt']) for x in out),
      'without summary', sum(1 for x in out for y in x['traits'] + x['alt'] if 's' not in y))
print('bad codes', len(bad)); [print('  ', b) for b in bad]
if '--list' in sys.argv:
  for x in out: print(' ', x['n'], x.get('abText'), x['ab'], x['size'], x['speed'], len(x['traits']), len(x['alt']), '|', x.get('lang', '?')[:50], '|', x.get('langMore', '')[:40])
if '--dump' in sys.argv:
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [d for d in dump if d.split(' | ')[0] not in sums]
    for i in range(0, len(todo), 150):
        open(os.path.join(k, f'chunk_{i // 150:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(todo[i:i + 150]) + '\n')
