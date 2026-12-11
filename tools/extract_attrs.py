# Usage: python -I -X utf8 tools/extract_attrs.py <text store folder>     (tools/build_all.py runs it after the builders)
# Reads the rules-text store (<folder>/<table>.jsonl from tools/textstore.py) and writes <folder>/../attrs/<table>.jsonl:
# {"key", "a"} with the standard attributes of tools/attributes.md found by patterns in each entry's text. Lines in
# tools/attr_fixes.jsonl ({"t": table, "key", "a": {...}}, from people or helpers) replace the fields they name;
# a field set to null removes it. Patterns are deliberately plain: they take the first clear statement in the text.
import os, sys, re, json, collections
HERE = os.path.dirname(os.path.abspath(__file__))
TXT = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(TXT)), 'attrs')   # beside the text store: generated, local
AB = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
ABS = {v: k[:3].title() for k, v in AB.items()}
NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'once': 1, 'twice': 2, 'thrice': 3}
def n_of(w): return NUM.get(w.lower()) if not w.isdigit() else int(w)
CONDS = ['blinded', 'confused', 'cowering', 'dazed', 'dazzled', 'deafened', 'entangled', 'exhausted', 'fascinated', 'fatigued', 'flat-footed',
         'frightened', 'grappled', 'helpless', 'nauseated', 'panicked', 'paralyzed', 'petrified', 'pinned', 'prone', 'shaken', 'sickened',
         'staggered', 'stunned', 'unconscious', 'blind', 'deaf', 'poisoned', 'diseased', 'cursed']
COND_KEY = {'blind': 'blinded', 'deaf': 'deafened', 'poisoned': 'poisoned', 'diseased': 'diseased', 'cursed': 'cursed'}
BTYPES = ['alchemical', 'armor', 'circumstance', 'competence', 'deflection', 'dodge', 'enhancement', 'insight', 'luck', 'morale',
          'natural armor', 'profane', 'racial', 'resistance', 'sacred', 'shield', 'size', 'trait', 'untyped']
SKIP_TABLES = {'archetypes'}   # archetype intros: no rules of their own
def sentences(t): return [s for s in re.split(r'(?<=[.!?])\s+|\n+', t) if s.strip()]

ACT_RX = re.compile(r'\b(standard|move|swift|immediate|free|full-round|full round) action\b', re.I)
def action(t):
    for s in sentences(t):
        if re.search(r'\b(provok|rather than|instead of a|in place of|as part of|reduce|reduces)\b', s, re.I) and not re.search(r'\b(as an?|is an?|takes an?|requires an?|using an?) (standard|move|swift|immediate|free|full-round) action', s, re.I):
            continue
        m = ACT_RX.search(s)
        if m and re.search(r'\b(as an?|is an?|takes? an?|requires? an?|using an?|(?:you|he|she|they|wielder) (?:can|may) use an?|spend an?|with an?)\s+' + re.escape(m.group(1)), s, re.I):
            a = m.group(1).lower()
            return 'full' if a.startswith('full') else a
    return None

def level_part(s):
    if re.search(r'(1/2|one-half|half)\s+(?:of\s+)?(?:his|her|your|their|the \w+\'s)\s+(?:\w+\s+){0,2}level', s, re.I): return 0.5
    m = re.search(r'(?:for )?every (two|three|four|five|six|2|3|4|5|6) (?:\w+ ){0,2}levels?', s, re.I)
    if m: return round(1 / n_of(m.group(1)), 3)
    if re.search(r'equal to (?:\d+ \+ |\w+ \+ )?(?:his|her|your|their) (?:\w+ ){0,2}level\b', s, re.I): return 1.0
    return 0
def ability_in(s):
    m = re.search(r'(strength|dexterity|constitution|intelligence|wisdom|charisma) (?:modifier|bonus)', s, re.I)
    return AB[m.group(1).lower()] if m else ''
def uses(t):
    for s in sentences(t):
        if not re.search(r'per day|/day\b|a day\b|each day', s, re.I): continue
        if re.search(r'more than once (?:per|a|each) day|once (?:per|a|each) day per (?:target|creature|person|ally)|(?:cannot|can\'t|can only|can be) (?:benefit|be (?:affected|healed|targeted))', s, re.I): continue
        rounds = bool(re.search(r'rounds? per day', s, re.I))
        base, per, ab = 0, level_part(s), ability_in(s)
        m = re.search(r'\b(once|twice|thrice|one|two|three|four|five|six|seven|eight|nine|ten|\d+) (?:times |time )?(?:per|a|each) day', s, re.I) or \
            re.search(r'\b(\d+)/day', s, re.I)
        if m: base = n_of(m.group(1))
        m2 = re.search(r'equal to (\d+|one|two|three|four|five) \+', s, re.I)
        if m2: base = n_of(m2.group(1))
        if not (base or per or ab): continue
        if m and per and re.search(r'additional|plus one|\+1|more', s, re.I) is None and not m2: per = 0   # "once per day for every four levels" keeps per
        short = []
        if base: short.append({1: 'once', 2: 'twice'}.get(base, f'{base}×') if not (per or ab) else str(base))
        if per: short.append({1.0: 'level', 0.5: '½ level'}.get(per, f'1 per {round(1 / per)} levels'))
        if ab: short.append(ABS[ab])
        tt = (' + '.join(short) if (per or ab) else short[0]) + (' rounds a day' if rounds else ' a day')
        u = {'base': base, 'perLevel': per, 'ability': ab, 'rounds': rounds, 't': tt}
        return {k: v for k, v in u.items() if v not in (0, '', False) or k in ('base',)}
    return None

def save(t):
    m = re.search(r'\b(Fortitude|Reflex|Will) (save|saving throw)', t)
    if not m: return None, None
    after = t[m.end():m.end() + 60].lower()
    before = t[max(0, m.start() - 40):m.start()].lower()
    e = 'half' if 'half' in after or 'halves' in after else 'negates' if 'negat' in after else 'partial' if 'partial' in after else ''
    sv = {'s': {'fortitude': 'fort', 'reflex': 'ref', 'will': 'will'}[m.group(1).lower()], 'e': e}
    dc = None
    d = re.search(r'DC[^.]{0,40}?10 \+ (?:1/2|one-half|half)[^.]{0,60}?(strength|dexterity|constitution|intelligence|wisdom|charisma) (?:modifier|bonus)', t, re.I)
    if d: dc = AB[d.group(1).lower()]
    else:
        d = re.search(r'\bDC (\d+)\b', t)
        if d and 'check' not in t[d.end():d.end() + 15].lower(): dc = int(d.group(1))
    return sv, dc

def misc(t):
    a = {}
    if re.search(r'ranged touch attack', t, re.I): a['atk'] = 'rt'
    elif re.search(r'melee touch attack', t, re.I): a['atk'] = 'mt'
    m = re.search(r'within (\d+) (?:feet|ft)', t, re.I) or re.search(r'range of (\d+) (?:feet|ft)', t, re.I)
    if m: a['rng'] = int(m.group(1))
    elif a.get('atk') == 'mt': a['rng'] = 'touch'
    m = re.search(r'(\d+)[- ](?:foot|ft\.?)[- ](cone|line|radius|burst|emanation|spread|aura|cube)', t, re.I)
    if m: a['area'] = f'{m.group(1)}-ft {m.group(2).lower()}'
    m = re.search(r'for a number of rounds equal to (?:his|her|your|their) (strength|dexterity|constitution|intelligence|wisdom|charisma) (?:modifier|bonus)', t, re.I)
    if m: a['dur'] = f'{ABS[AB[m.group(1).lower()]]} rounds'
    else:
        m = re.search(r'for (?:a number of rounds equal to (?:his|her|your|their) (?:\w+ )?level|1 round per (?:\w+ )?level)', t, re.I)
        if m: a['dur'] = '1 round/level'
        else:
            m = re.search(r'\bfor (\d+|one|1d4|1d6|2d4) (round|minute|hour|day)s?(?: per (?:\w+ ){0,2}level)?', t, re.I)
            if m:
                q = m.group(1).lower(); q = '1' if q == 'one' else q
                unit = {'minute': 'min', 'hour': 'hour', 'round': 'round', 'day': 'day'}[m.group(2).lower()]
                a['dur'] = f'{q} {unit}{"" if q == "1" or "/" in unit else "s"}' + ('/level' if 'level' in m.group(0).lower() else '')
                if a['dur'].endswith('/level'): a['dur'] = f'{q} {unit}/level'
    cond, ends = [], []
    for s in sentences(t):
        low = s.lower()
        hits = [c for c in CONDS if re.search(r'\b' + c + r'\b', low)]
        if not hits: continue
        if re.search(r'\b(remov|ends?\b|cures?|cured|suppress|no longer)', low):
            ends += [COND_KEY.get(c, c) for c in hits]
        elif re.search(r'\b(immun|not |cannot|can\'t|unless|negat|resist|against|instead of|while (?:you|she|he) (?:are|is))', low):
            continue
        elif re.search(r'\b(is|are|becomes?|be|knocked|left|falls?|knock)\b', low):
            cond += [COND_KEY.get(c, c) for c in hits if c not in ('flat-footed', 'helpless', 'poisoned', 'diseased', 'cursed')]
    if cond: a['cond'] = sorted(set(cond))
    if ends: a['ends'] = sorted(set(ends))
    bon = []
    for m in re.finditer(r'([+-]\d+)\s+((?:natural armor|[a-z]+)\s+)?bonus (?:on|to) (?:all |your |his |her |its |the )?([^.,;:]{3,40}?)(?=[.,;:]| and | for | against | while | when | if | as | until |$)', t):
        ty = (m.group(2) or '').strip().lower()
        if ty and ty not in BTYPES: ty = ''
        bon.append([int(m.group(1)), ty, m.group(3).strip()])
        if len(bon) == 4: break
    if bon: a['bon'] = bon
    return a

def feat_only(t):
    # Feat pages go on with the Mythic version and the Unchained combat trick (same cut as ship_rules.py): read only the feat.
    m = re.search(r'\nSource [^\n]*?pg\. \d+', t)
    if m:
        t = t[:m.start()]
        t = re.sub(r'\s*(?:Mythic [^.\n]*|[^.\n]*\(Mythic\)|Combat Trick \(from[^)]*\))\s*$', '', t)
    return t

def attrs(table, row):
    t = feat_only(row['text']) if table == 'feats' else row['text']
    a = {}
    if table != 'spells':
        act = action(t)
        if act: a['act'] = act
        u = uses(t)
        if u: a['use'] = u
        sv, dc = save(t)
        if sv: a['sv'] = sv
        if dc is not None: a['dc'] = dc
    m = misc(t)
    if table == 'spells': m = {k: v for k, v in m.items() if k in ('atk', 'cond', 'ends', 'bon')}
    a.update(m)
    return a

fixes = collections.defaultdict(dict)
fp = os.path.join(HERE, 'attr_fixes.jsonl')
if os.path.exists(fp):
    for line in open(fp, encoding='utf-8'):
        if line.strip() and not line.startswith('#'):
            f = json.loads(line); fixes[(f['t'], f['key'])].update(f['a'])
os.makedirs(OUT, exist_ok=True)
report = []
for fn in sorted(os.listdir(TXT)):
    table = fn[:-6]
    if not fn.endswith('.jsonl') or table in SKIP_TABLES: continue
    rows = [json.loads(l) for l in open(os.path.join(TXT, fn), encoding='utf-8')]
    out, cnt = [], collections.Counter()
    for r in rows:
        a = attrs(table, r)
        for k, v in fixes.get((table, r['key']), {}).items():
            if v is None: a.pop(k, None)
            else: a[k] = v
        if a:
            out.append({'key': r['key'], 'a': a})
            cnt.update(a.keys())
    with open(os.path.join(OUT, fn), 'w', encoding='utf-8', newline='\n') as f:
        for x in out: f.write(json.dumps(x, ensure_ascii=False, separators=(',', ':')) + '\n')
    report.append(f'{table} {len(out)}/{len(rows)} ' + ' '.join(f'{k}:{cnt[k]}' for k in ['act', 'use', 'sv', 'dc', 'atk', 'rng', 'area', 'dur', 'cond', 'ends', 'bon'] if cnt[k]))
print('\n'.join(report))
print('attrs: ' + '; '.join(r.split(' ')[0] + ' ' + r.split(' ')[1] for r in report))
