# Usage: python tools/build_feats.py <download folder> data/feats.js tools/feat_summaries.tsv
# Builds the feat list for the ten books: name, types, prerequisites (text and the parts the app can check), books.
# Summaries come from our own tab-separated file (name<TAB>summary[<TAB>bonus code]), written in our words, not copied from the site.
# The bonus code (tools/fxcode.py) says what the sheet counts; those also go to data/feat_fx.js, which rules.js loads up front.
import sys, os, re, html, json
d, outp = sys.argv[1], sys.argv[2]
sums, codes = {}, {}
if len(sys.argv) > 3 and os.path.exists(sys.argv[3]):
    for line in open(sys.argv[3], encoding='utf-8'):
        if '\t' in line:
            p = line.rstrip('\n').split('\t'); sums[p[0].strip()] = p[1].strip(); codes[p[0].strip()] = p[2].strip() if len(p) > 2 else ''
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore, fxcode  # tools/books.json: the one book list; textstore: the rules-text store
BOOKS = [(books.stem(b['aon']), b['short']) for b in books.BOOKS]
# Pathfinder Unchained (0.87): its book page also links 467 feats from other books that have stamina combat tricks,
# and most of its own 22 feats belong to optional systems we leave out (alignment affirmations, stamina, esoteric
# components). Only the feats named here count as from it.
ONLY = {'PU': {'Signature Skill'}}
src = {}
for f, short in BOOKS:
    t = open(os.path.join(d, f'src_{f}.html'), encoding='utf-8').read()
    for m in re.findall(r'FeatDisplay\.aspx\?ItemName=([^"]+)"', t):
        if short in ONLY and html.unescape(m) not in ONLY[short]: continue
        src.setdefault(html.unescape(m), []).append(short)
types = {}
for f in os.listdir(d):
    if not f.startswith('cat_'): continue
    t = open(os.path.join(d, f), encoding='utf-8').read()
    cat = f[4:-5].replace('_', ' ')
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S):
        td = re.search(r'<td[^>]*>(.*?)</td>', tr, re.S)
        m = td and re.search(r'FeatDisplay\.aspx\?ItemName=([^"]+)"', td.group(1))
        if m: types.setdefault(html.unescape(m.group(1)), set()).add(cat)
rows = {}
t = open(os.path.join(d, 'feats_all.html'), encoding='utf-8').read()
for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S):
    tds = re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)
    if len(tds) < 3: continue
    m = re.search(r'ItemName=([^"]+)"', tds[0])
    if m: rows.setdefault(html.unescape(m.group(1)), (text(tds[1]), text(tds[2])))
ABIL = {'str': 'str', 'dex': 'dex', 'con': 'con', 'int': 'int', 'wis': 'wis', 'cha': 'cha'}
names = set(src)
_r = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'races.js'), encoding='utf-8').read()
RACES = {r['n'].lower() for r in json.loads(_r[_r.index('export default ') + 15:].rstrip().rstrip(';'))}
def parse_pre(p):
    # The parts the app can check; anything else stays as text for the player.
    # A part with "or" in it (Str 13 or Dex 13) has choices, so the app leaves it to the player.
    q = {}
    # Race parts ("elf", "half-orc or orc"): every choice in the part is a race name.
    for x in re.split(r',|;', p):
        opts = [o.strip().lower() for o in re.split(r'\s+or\s+', x.strip())]
        if opts and all(o in RACES for o in opts): q['race'] = opts
    p = ', '.join(x for x in re.split(r',|;', p) if not re.search(r'\bor\b', x))
    for a, v in re.findall(r'\b(Str|Dex|Con|Int|Wis|Cha)\s+(\d+)', p): q.setdefault('ab', {})[a.lower()] = int(v)
    m = re.search(r'base attack bonus \+(\d+)', p, re.I)
    if m: q['bab'] = int(m.group(1))
    m = re.search(r'character level (\d+)', p, re.I)
    if m: q['lvl'] = int(m.group(1))
    m = re.search(r'caster level (\d+)', p, re.I)
    if m: q['cl'] = int(m.group(1))
    for sk, r in re.findall(r'([A-Z][A-Za-z ()]+?) (\d+) ranks?', p): q.setdefault('ranks', {})[sk.strip()] = int(r)
    feats = [x.strip() for x in re.split(r',|;', p)]
    fs = [x for x in feats if x in names]
    if fs: q['feats'] = fs
    return q
# A few feats from outside the ten books, added on request because the sheet does their math (book key, types, prerequisites).
EXTRA = {'Accomplished Sneak Attacker': ('DTT', ['General'], 'Sneak attack class feature')}
for n, (b, t, pre) in EXTRA.items():
    src.setdefault(n, [b]); types.setdefault(n, set(t)); rows.setdefault(n, (pre, ''))
out, missing = [], []
for n in sorted(src, key=str.lower):
    pre, desc = rows.get(n, ('', ''))
    e = {'n': n, 't': sorted(types.get(n, [])) or ['General'], 'pre': '' if pre in ('—', '-') else pre, 'src': src[n]}
    q = parse_pre(e['pre'])
    if q: e['q'] = q
    s = sums.get(n)
    if s: e['s'] = s
    else: missing.append(n)
    e.update(fxcode.effects(codes.get(n, ''), n))
    out.append({k: v for k, v in e.items() if v not in ('', None)})
    textstore.add('feats', n, n, textstore.detail('feat', n), t=e['t'], pre=e['pre'])
with open(outp, 'w', encoding='utf-8') as f:
    f.write('// Feats from the Pathfinder RPG Core Rulebook, Advanced Player\'s Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books.\n')
    f.write('// Open Game Content; see OGL.txt. Names, types, prerequisites and books from the Archives of Nethys lists; s is our own summary.\n')
    f.write('// n name, t types, pre prerequisites, q the checkable parts, src books, s summary.\n')
    f.write('export default [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n];\n')
fxp = os.path.join(os.path.dirname(outp), 'feat_fx.js')
with open(fxp, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Built by tools/build_feats.py from the bonus codes in tools/feat_summaries.tsv (tools/fxcode.py): what the sheet counts for each\n')
    f.write('// feat, by lower-case name. fx always-on [target, value, type, scale?], sw switches {n, fx}, ch a pick {k: skill|opt, …}.\n')
    f.write('export default ' + json.dumps({x['n'].lower(): {k: x[k] for k in ('fx', 'sw', 'ch') if k in x} for x in out if any(k in x for k in ('fx', 'sw', 'ch'))},
                                         ensure_ascii=False, separators=(',', ':')) + ';\n')
if fxcode.bad: sys.exit('bad bonus codes:\n' + '\n'.join(fxcode.bad))
print('feats', len(out), 'without a summary yet', len(missing), 'with bonuses', sum(1 for x in out if any(k in x for k in ('fx', 'sw', 'ch'))))
if '--dump' in sys.argv:
    # For writing summaries: name, prerequisites and the site's one-line description, in chunks.
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [n for n in sorted(src, key=str.lower) if n not in sums]
    for i in range(0, len(todo), 120):
        with open(os.path.join(k, f'chunk_{i // 120:02d}.txt'), 'w', encoding='utf-8') as f:
            for n in todo[i:i + 120]: f.write(f'{n} | {rows.get(n, ("", ""))[1]}\n')
