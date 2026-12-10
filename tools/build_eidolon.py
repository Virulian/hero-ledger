# Usage: python -I -X utf8 tools/build_eidolon.py <download folder> data/eidolon.js
# Builds the eidolon base forms and evolutions (from our books) out of the pages tools/fetch_eidolon.py saved.
# Numbers, names and requirements come from the pages; each evolution's summary is our own (evolution_summaries.tsv).
import sys, os, re, html, json
src, dst = sys.argv[1], sys.argv[2]
BOOKS = {'PRPG Core Rulebook': 'Core', "Advanced Player's Guide": 'APG', 'Advanced Class Guide': 'ACG', 'Ultimate Combat': 'UC',
         'Ultimate Magic': 'UM', 'Ultimate Equipment': 'UE', 'Ultimate Campaign': 'UCa', 'Ultimate Intrigue': 'UI',
         'Ultimate Wilderness': 'UW', 'Advanced Race Guide': 'ARG'}
here = os.path.dirname(os.path.abspath(__file__))
SUM = dict(l.rstrip('\n').split('\t')[:2] for l in open(os.path.join(here, 'evolution_summaries.tsv'), encoding='utf-8') if '\t' in l)
read = lambda f: open(os.path.join(src, f), encoding='utf-8', errors='replace').read()
flat = lambda t: html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t))).strip()

# Base forms
ft = flat(re.sub(r'<script.*?</script>|<style.*?</style>|<input type="hidden"[^>]*>', '', read('forms.html'), flags=re.S))
SIZE = {'Small': 'S', 'Medium': 'M', 'Large': 'L'}
forms = []
for name, book, pg, body in re.findall(r'(\w+) Source ([^:]+?) pg\. (\d+) Starting Statistics : (.*?)(?= \w+ Source |Site Owner|$)', ft):
    if book not in BOOKS: continue
    g = lambda k: (re.search(k + r' ?: ?([^;]+)', body) or [None, ''])[1].strip()
    speed = g('Speed').rstrip('.').replace('ft.', 'ft')
    saves = {k: ('good' if re.search(k + r' \(good\)', body, re.I) else 'poor') for k in ['Fort', 'Ref', 'Will']}
    atk = []
    for cnt, n, dice in re.findall(r'(\d+ )?([a-z ]+?) \((\d+d\d+)\)', g('Attack')):
        cnt = int(cnt or 1); n = n.strip()
        atk.append({'n': re.sub(r's$', '', n) if cnt > 1 else n, 'count': cnt, 'dice': dice, **({'sec': True} if n == 'tail slap' else {})})
    ab = {k.lower(): int(v) for k, v in re.findall(r'(Str|Dex|Con|Int|Wis|Cha) (\d+)', g('Ability Scores'))}
    free = []
    for x in re.split(r',\s*', re.search(r'Free Evolutions : (.*)$', body).group(1).strip()):
        m = re.match(r'(.+?)(?: \((arms|legs|bite)\))?(?: \((\d)\))?$', x.strip())
        free += [{'n': m.group(1).strip().title(), **({'choice': m.group(2)} if m.group(2) else {})}] * int(m.group(3) or 1)
    forms.append({'n': name, 'src': [f'{BOOKS[book]} {pg}'], 'size': 'M', 'spd': int(re.match(r'\d+', speed).group(0)), 'speed': speed,
                  'nat': int(re.search(r'\+(\d+)', g('AC')).group(1)), 'saves': {k.lower(): v for k, v in saves.items()}, 'atk': atk, 'ab': ab, 'free': free})

forms.sort(key=lambda f: ['Biped', 'Quadruped', 'Serpentine', 'Aquatic'].index(f['n']) if f['n'] in ('Biped', 'Quadruped', 'Serpentine', 'Aquatic') else 9)

# Evolutions
e = read('evo.html')
heads = [(m.start(), int(m.group(1))) for m in re.finditer(r'(\d)-Point Evolutions', e)]
evos = []
for m in re.finditer(r'<span id="MainContent_\w+_LabelName_\d+"><i>(?:<img[^>]*>)?\s*([^<]+?)\s*</i>\s*\(<a[^>]*><i>([^<]+?) pg\. (\d+)</i></a>\):\s*(.*?)<hr />', e, re.S):
    cost = max([c for p, c in heads if p < m.start()], default=None)
    if cost is None or m.group(2) not in BOOKS: continue
    n = re.sub(r'\s*\((Ex|Su|Sp|Ex or Su)\)$', '', m.group(1)).strip()
    t = flat(m.group(4))
    lv = re.search(r'at least (\d+)\w\w level', t)
    forms_only = re.search(r'only available to eidolons of the ([^.]+?) base forms?', t)
    needs = re.findall(r'must (?:have|possess) the ([^.,]+?) evolutions?', t)
    needs = [x.strip().title() for part in needs for x in re.split(r' and ', part)]
    if n not in SUM: print('no summary:', n)
    evos.append({'n': n, 'cost': cost, 'src': [f'{BOOKS[m.group(2)]} {m.group(3)}'], 's': SUM.get(n, ''),
                 **({'lv': int(lv.group(1))} if lv else {}),
                 **({'forms': [x.strip().title() for x in re.split(r',\s*(?:and |or )?|\s+(?:and|or)\s+', forms_only.group(1)) if x.strip()]} if forms_only else {}),
                 **({'needs': needs} if needs else {}),
                 **({'rep': True} if 'can be selected more than once' in t or n == 'Improved Natural Armor' else {}),
                 'u': 'SummonerEvolutions.aspx'})
with open(dst, 'w', encoding='utf-8') as f:
    f.write('// Built by tools/build_eidolon.py: the summoner eidolon\'s base forms and evolutions from our books (Open Game Content).\n')
    f.write('export default ' + json.dumps({'forms': forms, 'evolutions': evos}, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(forms), 'forms,', len(evos), 'evolutions')
