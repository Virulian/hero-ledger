# Usage: python tools/build_spells.py <spell download folder> data/spells.js tools/spell_summaries.tsv [--dump folder]
# Builds the spell list from the pages tools/fetch_spells.py saved: spells from the Core Rulebook, Advanced Player's Guide,
# Advanced Class Guide, Advanced Race Guide and the Ultimate books. Summaries come from our own tab-separated file (name<TAB>summary).
import sys, os, re, html, json
src_dir, outp, sump = sys.argv[1:4]
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s): return re.sub(r'(?<=\w)�(?=\w)', '’', s).replace('�', '—')
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        if '\t' in line: k, v = line.rstrip('\n').split('\t', 1); sums[k] = v
LONG = {'PRPG Core Rulebook': 'Core', "Advanced Player's Guide": 'APG', 'Advanced Class Guide': 'ACG', 'Ultimate Combat': 'UC',
        'Ultimate Magic': 'UM', 'Ultimate Equipment': 'UE', 'Ultimate Campaign': 'UCa', 'Ultimate Intrigue': 'UI', 'Ultimate Wilderness': 'UW', 'Advanced Race Guide': 'ARG'}
LABELS = ['School', 'Level', 'Casting Time', 'Components', 'Range', 'Area', 'Target', 'Targets', 'Effect', 'Target or Area', 'Area or Target',
          'Duration', 'Saving Throw', 'Spell Resistance', 'Description']
out, dump, seen, dice_dump = [], [], set(), []
# Damage and healing dice for the roller (0.50): name<TAB>JSON, written from the rule text (see tools/spell_rolls.md).
rolls = {}
rp = os.path.join(os.path.dirname(sump), 'spell_rolls.tsv')
if os.path.exists(rp):
    for line in open(rp, encoding='utf-8'):
        if '\t' in line and not line.startswith('#'): k, v = line.rstrip('\n').split('\t', 1); rolls[k] = json.loads(v)
for f in sorted(os.listdir(src_dir)):
    if not f.endswith('.html'): continue
    t = open(os.path.join(src_dir, f), encoding='utf-8').read()
    heads = [m.start() for m in re.finditer('<h1 class="title">', t)]
    if not heads: continue
    # Every spell on the page: variants share a page with their base spell (Summon Monster 1-9, the Mass/Greater/Lesser/
    # Communal versions, Beast Shape I-IV...). Each <h1> starts a block with its own source and stat lines.
    ends = heads[1:] + [t.find('Site Owner', heads[-1])]
    for i, j in zip(heads, ends):
        body = t[i:j]
        name = fix(text(re.search(r'<h1 class="title">(.*?)</h1>', body).group(1)))
        if name.lower() in seen: continue
        # Field values sit between bold labels.
        parts = re.split(r'<b>([^<]+)</b>', body)
        fields = {}
        for k, v in zip(parts[1::2], parts[2::2]):
            fields.setdefault(k.strip(), fix(text(v.split('<h3')[0])).strip(' ;'))
        desc = re.search(r'<h3 class="framing">Description</h3>(.*)', body, re.S)
        desc = fix(text(desc.group(1))) if desc else ''
        src = []
        for book, pg in re.findall(r'(PRPG Core Rulebook|Advanced Player\'s Guide|Advanced Class Guide|Advanced Race Guide|Ultimate \w+) pg\. (\d+)', html.unescape(fields.get('Source', ''))):
            if book in LONG: src.append(f'{LONG[book]} {pg}')
        if not src: continue
        lv = {}
        for cls, n in re.findall(r'([a-z][a-z /()-]*?) (\d)\b', fields.get('Level', '').lower()):
            for c in cls.split('/'):
                lv.setdefault(c.strip(), int(n))
        if not lv: continue
        seen.add(name.lower())
        comp = re.sub(r'\s*\([^)]*\)', '', fields.get('Components', '')).strip()
        area = next((f'{k.lower()}: {fields[k]}' for k in ('Area', 'Target', 'Targets', 'Effect', 'Target or Area', 'Area or Target') if fields.get(k)), '')
        sch = re.sub(r'([\[(]) | ([\])])', r'\1\2', fields.get('School', '')).replace(' ,', ',')
        e = {'n': name, 'lv': lv, 'sch': sch, 'ct': fields.get('Casting Time', ''), 'comp': comp, 'rng': fields.get('Range', ''),
             'area': area, 'dur': fields.get('Duration', ''), 'sv': fields.get('Saving Throw', ''), 'sr': fields.get('Spell Resistance', ''),
             'src': src, 'u': 'SpellDisplay.aspx?ItemName=' + name}
        if sums.get(name): e['s'] = sums[name]
        if rolls.get(name): e['r'] = rolls[name]
        out.append(e)
        if re.search(r'\d+d\d+', desc): dice_dump.append({'n': name, 'sv': e['sv'], 'rng': e['rng'], 'area': area, 'lv': min(lv.values()), 'desc': desc[:2500]})
        dump.append(f'{name} | {e["sch"]} | {desc[:420]}')
out.sort(key=lambda e: e['n'].lower())
with open(outp, 'w', encoding='utf-8') as f:
    f.write("// Spells from the Pathfinder RPG Core Rulebook, Advanced Player's Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books.\n")
    f.write('// Open Game Content; see OGL.txt. Rule text from the Archives of Nethys pages; s is our own summary.\n')
    f.write('// n name, lv class levels, sch school, ct casting time, comp components, rng range, area area/target/effect, dur duration,\n')
    f.write('// sv saving throw, sr spell resistance, src books, u page, r damage/healing dice for the roller (see tools/spell_rolls.md).\n')
    f.write('export default [\n' + ',\n'.join(json.dumps({k: v for k, v in x.items() if v not in ('', None, [], {})}, ensure_ascii=False) for x in out) + '\n];\n')
from collections import Counter
classes = Counter(c for e in out for c in e['lv'])
print('spells', len(out), 'without summary', sum(1 for e in out if 'n' in e and not e.get('s')))
print('classes', dict(classes.most_common()))
print('with dice in the text', len(dice_dump), 'with roll data', sum(1 for e in out if 'r' in e))
if '--dumpdice' in sys.argv:
    k = sys.argv[sys.argv.index('--dumpdice') + 1]
    os.makedirs(k, exist_ok=True)
    for i in range(0, len(dice_dump), 60):
        with open(os.path.join(k, f'dice_{i // 60:02d}.jsonl'), 'w', encoding='utf-8') as f:
            for d in dice_dump[i:i + 60]: f.write(json.dumps(d, ensure_ascii=False) + '\n')
if '--dump' in sys.argv:
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [d for d in dump if d.split(' | ')[0] not in sums]
    for i in range(0, len(todo), 200):
        open(os.path.join(k, f'chunk_{i // 200:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(todo[i:i + 200]) + '\n')
