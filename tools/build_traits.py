# Usage: python -I tools/build_traits.py <download folder> data/traits.js tools/trait_summaries.tsv [--dump folder]
# Builds the character trait list (basic, race, region, religion, campaign traits and drawbacks) from the category pages
# tools/fetch_traits.py saved, keeping traits printed in our books. Summaries and what the app counts come from our own
# tab-separated file:  trait name <TAB> summary <TAB> effect code (may be empty)
# Effect codes are the racial trait codes (build_races.py) plus "cs skill.x" (always a class skill for you) and one choice:
#   pick skill.a, skill.b [+N TYPE] [cs] [ABILITY]   the player picks one of these skills (craft/perform/profession: any of
#                                                    theirs); it gets +N, becomes a class skill (cs), or uses ABILITY
#   choose (Label) item + item / (Label) / ...       the player picks one option; its items count
#   pick class cl +N                                 +N caster level for the class picked (never above Hit Dice)
#   pick text Label                                  a spell, school etc., only noted
#   pick race                                        Adopted: the race whose race trait you may take
import sys, os, re, html, json
args = sys.argv[1:]
dump = None
if '--dump' in args: i = args.index('--dump'); dump = args[i + 1]; del args[i:i + 2]
src_dir, outp, sump = args[:3]
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s): return re.sub(r'(?<=\w)�(?=\w)', '’', s).replace('�', '—')
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) >= 2 and not line.startswith('#'): sums[p[0]] = (p[1], p[2] if len(p) > 2 else '')
BOOKS = {'PRPG Core Rulebook': 'Core', "Advanced Player's Guide": 'APG', 'Advanced Class Guide': 'ACG', 'Ultimate Combat': 'UC',
         'Ultimate Magic': 'UM', 'Ultimate Equipment': 'UE', 'Ultimate Campaign': 'UCa', 'Ultimate Intrigue': 'UI',
         'Ultimate Wilderness': 'UW', 'Advanced Race Guide': 'ARG'}
CATS = {'Basic__Combat_': 'combat', 'Basic__Faith_': 'faith', 'Basic__Magic_': 'magic', 'Basic__Social_': 'social',
        'Campaign': 'campaign', 'Drawback': 'drawback', 'Race': 'race', 'Region': 'region', 'Religion': 'religion'}
SKILLS = 'acrobatics appraise bluff climb craft diplomacy disable disguise escape fly handle heal intimidate k_arcana k_dungeoneering k_engineering k_geography k_history k_local k_nature k_nobility k_planes k_religion linguistics perception perform profession ride sense sleight spellcraft stealth survival swim umd'.split()
TARGETS = set('str dex con int wis cha ac attack attack.melee attack.ranged damage damage.melee damage.ranged save save.fort save.ref save.will init cmb cmd hp speed skill'.split()) | {'skill.' + k for k in SKILLS}
TYPES = set('trait racial dodge natural untyped luck morale competence insight sacred profane deflection enhancement'.split())
bad = []
def bonus(x, key):
    m = re.fullmatch(r'([\w.]+) ([+−-]\d+) (\w+)', x.strip())
    if not m or m.group(1) not in TARGETS or m.group(3) not in TYPES: bad.append(f'{key}: {x}'); return None
    return [m.group(1), int(m.group(2).replace('−', '-')), m.group(3)]
ABL = 'str dex con int wis cha'.split()
def choice(it, key):
    if it == 'pick race': return {'k': 'race'}
    m = re.fullmatch(r'pick class cl \+(\d+)', it)
    if m: return {'k': 'class', 'cl': int(m.group(1))}
    m = re.fullmatch(r'pick text (.+)', it)
    if m: return {'k': 'text', 'n': m.group(1)}
    m = re.fullmatch(r'pick (skill\.\w+(?:, skill\.\w+)*)(?: ([+−-]\d+) (\w+))?( cs)?(?: (str|dex|con|int|wis|cha))?', it)
    if m:
        opts = [x.strip()[6:] for x in m.group(1).split(',')]
        if not all(o in SKILLS for o in opts) or (m.group(3) and m.group(3) not in TYPES): bad.append(f'{key}: {it}'); return None
        ch = {'k': 'skill', 'opts': opts}
        if m.group(2): ch['v'] = int(m.group(2).replace('−', '-')); ch['y'] = m.group(3)
        if m.group(4): ch['cs'] = True
        if m.group(5): ch['ab'] = m.group(5)
        return ch
    if it.startswith('choose '):
        opts = []
        for o in it[7:].split(' / '):
            mm = re.fullmatch(r'\((.+?)\)(?: (.+))?', o.strip())
            if not mm: bad.append(f'{key}: {o}'); return None
            opts.append({'n': mm.group(1), **effects((mm.group(2) or '').replace(' + ', ' ; '), key)})
        return {'k': 'opt', 'opts': opts}
    bad.append(f'{key}: {it}')
    return None
def effects(code, key):
    out = {}
    for it in [i.strip() for i in code.split(' ; ') if i.strip()]:
        if it.startswith('sw('):
            m = re.fullmatch(r'sw\((.+?)\) (.+)', it)
            fx = [bonus(b, key) for b in m.group(2).split('&')] if m else [None]
            if None not in fx: out.setdefault('sw', []).append({'n': m.group(1), 'fx': fx})
        elif re.fullmatch(r'uses \d+', it): out['uses'] = int(it.split()[1])
        elif re.fullmatch(r'feat \d+', it): out['feat'] = int(it.split()[1])
        elif it.startswith('prof '): out['prof'] = [w.strip() for w in it[5:].split(',') if w.strip()]
        elif it.startswith('pick ') or it.startswith('choose '):
            ch = choice(it, key)
            if ch: out['ch'] = ch
        elif it.startswith('cs '):
            sk = [w.strip() for w in it[3:].split(',') if w.strip()]
            if all(s.startswith('skill.') and s[6:] in SKILLS for s in sk): out.setdefault('cs', []).extend(s[6:] for s in sk)
            else: bad.append(f'{key}: {it}')
        else:
            b = bonus(it, key)
            if b: out.setdefault('fx', []).append(b)
    return out
out, rows, seen = [], [], {}
for f in sorted(os.listdir(src_dir)):
    m = re.fullmatch(r'type_(.+)\.html', f)
    if not m or m.group(1) not in CATS: continue
    cat = CATS[m.group(1)]
    t = open(os.path.join(src_dir, f), encoding='utf-8', errors='replace').read()
    # Each block on the page is one group (a heading such as "Any") and can hold several traits: read each <h2>.
    groups = [re.split(r'</span>|</td>|</table>|<div class="footer"', g)[0] for g in re.split(r'<span id="MainContent_DataListTypes_LabelType_\d+">', t)[1:]]
    for b in [x for g in groups for x in re.split(r'(?=<h2 class="title">)', g)]:
        nm = re.search(r'<h2 class="title">(.*?)\[<a href="TraitDisplay\.aspx\?ItemName=([^"]+)"', b)
        if not nm: continue
        name = fix(text(nm.group(1)))
        src = [f'{BOOKS[x]} {pg}' for x, pg in re.findall(r'<i>\s*([^<]*?) pg\. (\d+)\s*</i>', b) if x in BOOKS]
        if not src: continue
        rq = re.search(r'<b>Requirement\(s\)</b>(.*?)<br', b)
        body = b[rq.end() - 3:] if rq else b[b.find('<br', b.find('</h2>')):]
        e = {'n': name, 'c': cat, 'src': src, 'u': 'TraitDisplay.aspx?ItemName=' + html.unescape(nm.group(2))}
        if rq: e['req'] = fix(text(rq.group(1)))
        key = name
        if key in seen: bad.append(f'{key}: in both {seen[key]} and {cat}'); continue
        seen[key] = cat
        s, code = sums.get(key, ('', ''))
        if s: e['s'] = s
        e.update(effects(code, key))
        out.append(e)
        rows.append(f"{key} | {cat} | {e.get('req', '')} | {fix(text(body))[:1500]}")
out.sort(key=lambda e: e['n'].lower())
head = ("// Character traits and drawbacks from the Pathfinder RPG books we use (nearly all from Ultimate Campaign).\n"
        "// Open Game Content; see OGL.txt. Names, categories, requirements and books from the Archives of Nethys lists; s is our own summary.\n"
        "// n name, c category, req requirement (race, region or deity), src books, u rules page, s summary,\n"
        "// fx always-on bonuses [target, value, type], sw switches, uses a daily counter, cs class skills, prof, feat.\n")
open(outp, 'w', encoding='utf-8').write(head + 'export default [\n' + ',\n'.join(json.dumps(e, ensure_ascii=False) for e in out) + '\n];\n')
print('traits', len(out), 'without summary', sum(1 for e in out if 's' not in e), {c: sum(1 for e in out if e['c'] == c) for c in CATS.values()})
print('bad', len(bad)); [print('  ', x) for x in bad]
if dump:
    os.makedirs(dump, exist_ok=True)
    rows.sort()
    n = (len(rows) + 1) // 2
    for k in range(2): open(os.path.join(dump, f'part_{k:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(rows[k * n:(k + 1) * n]) + '\n')
