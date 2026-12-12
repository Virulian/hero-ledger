# Usage: python -I -X utf8 tools/audit.py <download folder>      (tools/build_all.py runs it last)
# 1. Writes ledger.sqlite next to the download folder (local only, never committed; its aon_* tables from
#    tools/gather_all.py are left alone): every data/*.js table as an SQLite
#    table, child tables for the lists inside rows (class features, archetype features, powers, spell levels…), the book
#    and page of every row, and the rules-text store (text/<table>.jsonl). For checking the data with SQL; the app never reads it.
# 2. Runs the checks and writes audit.md next to it: links that point nowhere, per-book coverage against the rules
#    site's own book pages, entries whose text has dice but no roll data, and rows with no rules text.
import os, sys, json, re, sqlite3, html, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
SRC = os.path.abspath(sys.argv[1]); BASE = os.path.dirname(SRC)
sys.path.insert(0, HERE); import books
DBP, REP = os.path.join(BASE, 'ledger.sqlite'), os.path.join(BASE, 'audit.md')

def load(name):
    s = open(os.path.join(ROOT, 'data', name + '.js'), encoding='utf-8').read()
    return json.loads(s[s.index('export default') + 15:].strip().rstrip(';'))
def norm(n): return re.sub(r'[^a-z0-9]+', ' ', html.unescape(n).lower().replace('’', "'")).strip()

# Its own tables are rebuilt each time; the aon_* tables (tools/gather_all.py load: everything on the rules site, every
# book) are kept, since gathering them again takes hours.
db = sqlite3.connect(DBP)
for (t,) in db.execute("select name from sqlite_master where type = 'table' and name not like 'aon\\_%' escape '\\'").fetchall():
    db.execute(f'drop table "{t}"')
db.commit()
def table(name, rows, key=None):
    """rows → table `name`: one column per field (lists and objects as JSON text)."""
    cols = []
    for r in rows:
        for k in r:
            if k not in cols: cols.append(k)
    if key and 'key' not in cols: cols.insert(0, 'key')
    db.execute(f'CREATE TABLE "{name}" ({", ".join(f"[{c}]" for c in cols)})')
    val = lambda v: json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else v
    db.executemany(f'INSERT INTO "{name}" VALUES ({",".join("?" * len(cols))})',
                   [[val(key(r)) if c == 'key' and key and 'key' not in r else val(r.get(c)) for c in cols] for r in rows])

T = {n: load(n) for n in ['weapons', 'races', 'feats', 'spells', 'items', 'arms', 'traits', 'classes', 'archetypes', 'choices']}
comp, eid = load('companions'), load('eidolon')
T['animals'], T['familiars'], T['eidolon_forms'], T['evolutions'] = comp['animals'], comp['familiars'], eid['forms'], eid['evolutions']
KEYS = {'choices': lambda r: f"{r['k']}|{r['n']}", 'archetypes': lambda r: r['k'], 'classes': lambda r: r['k'],
        'items': lambda r: r['n'], 'arms': lambda r: r.get('key') or r['n']}
for n, rows in T.items(): table(n, rows, KEYS.get(n, lambda r: r['n']))

child = collections.defaultdict(list)
for c in T['classes']:
    for f in c.get('features', []): child['class_features'].append({'class': c['k'], 'n': f['n'], 'lv': f.get('lv'), 'first': (f.get('lv') or [None])[0], **{k: v for k, v in f.items() if k not in ('n', 'lv')}})
for a in T['archetypes']:
    for f in a.get('features', []): child['archetype_features'].append({'class': a['c'], 'arch': a['n'], 'n': f['n'], 'lv': f.get('lv'), **{k: v for k, v in f.items() if k not in ('n', 'lv')}})
    for r in a.get('rep', []): child['archetype_replaces'].append({'class': a['c'], 'arch': a['n'], 'feature': r['n'], 'at': r.get('at'), 'alt': r.get('alt')})
for r in T['races']:
    for t in r.get('traits', []): child['race_traits'].append({'race': r['n'], 'n': t['n'], 'alt': 0, **{k: v for k, v in t.items() if k != 'n'}})
    for t in r.get('alt', []): child['race_traits'].append({'race': r['n'], 'n': t['n'], 'alt': 1, **{k: v for k, v in t.items() if k != 'n'}})
for s in T['spells']:
    for cl, lv in s['lv'].items(): child['spell_levels'].append({'spell': s['n'], 'class': cl, 'level': lv})
for e in T['choices']:
    for lv, sp in (e.get('spells') or {}).items(): child['choice_spells'].append({'kind': e['k'], 'entry': e['n'], 'level': int(lv), 'spell': sp})
    for p in e.get('powers', []): child['choice_powers'].append({'kind': e['k'], 'entry': e['n'], 'n': p['n'], 'lv': p.get('lv'), 'r': p.get('r')})
    for f in e.get('feats', []): child['choice_feats'].append({'kind': e['k'], 'entry': e['n'], 'feat': f})
for n, rows in T.items():
    key = KEYS.get(n, lambda r: r['n'])
    for r in rows:
        for s in r.get('src', []) if isinstance(r.get('src'), list) else []:
            m = re.match(r'(\S+) (\S+)', s)
            if m: child['sources'].append({'tbl': n, 'key': key(r), 'n': r.get('n'), 'book': m.group(1), 'page': m.group(2)})
for n, rows in child.items(): table(n, rows)

TXT = os.path.join(BASE, 'text')
trows = []
for f in sorted(os.listdir(TXT)) if os.path.isdir(TXT) else []:
    for line in open(os.path.join(TXT, f), encoding='utf-8'):
        r = json.loads(line)
        trows.append({'tbl': f[:-6], 'key': r.pop('key'), 'n': r.pop('n'), 'text': r.pop('text'), 'extra': r})
table('text', trows)
db.execute('CREATE INDEX text_key ON text (tbl, key)')
db.commit()

# ---------- Checks ----------
out, summary = [], {}
def section(title, items, limit=60, note=''):
    out.append(f'\n## {title} ({len(items)})\n')
    if note: out.append(note + '\n')
    out.extend(f'- {x}' for x in items[:limit])
    if len(items) > limit: out.append(f'- … and {len(items) - limit} more')
    summary[title] = len(items)
q = lambda sql: db.execute(sql).fetchall()

# 1. Links that point nowhere.
spells = {norm(s['n']) for s in T['spells']}
feats = {norm(f['n']) for f in T['feats']}
section('Domain/bloodline/… spells not in the spell list', [f'{k} {e}: level {lv} {sp}' for k, e, lv, sp in q('SELECT kind, entry, level, spell FROM choice_spells') if norm(sp) not in spells])
section('Bonus feats named by class choices but not in the feat list', [f'{k} {e}: {f}' for k, e, f in q('SELECT kind, entry, feat FROM choice_feats') if norm(re.sub(r'\s*\(.*\)$', '', f)) not in feats])
names = {norm(e['n']) for e in T['choices']}
section('Class choices whose parent is not an entry', sorted({f'{e["k"]} {e["n"]}: {p}' for e in T['choices'] for p in e.get('parent', []) if norm(p) not in names}))
section('Archetype replacements we could not match to a class feature', [f'{a["c"]} {a["n"]}: {"; ".join(a["repText"])}' for a in T['archetypes'] if a.get('repText')])
trait_names = {(r['n'], norm(t['n'])) for r in T['races'] for t in r.get('traits', [])}
section('Alternate racial traits replacing a trait the race does not have', [f'{r["n"]} {t["n"]}: {x}' for r in T['races'] for t in r.get('alt', []) for x in t.get('rep', []) if (r['n'], norm(x)) not in trait_names])

# 2. Coverage: what each book's page lists against what our tables hold from that book.
KIND = {'SpellDisplay': 'spells', 'FeatDisplay': 'feats', 'EquipmentWeaponsDisplay': 'weapons', 'EquipmentArmorDisplay': 'items',
        'EquipmentMiscDisplay': 'items', 'MagicWondrousDisplay': 'items', 'MagicRingsDisplay': 'items', 'MagicRodsDisplay': 'items',
        'MagicStavesDisplay': 'items', 'MagicWeaponsDisplay': 'arms', 'MagicArmorDisplay': 'arms', 'ClassDisplay': 'classes',
        'PrestigeClassesDisplay': 'classes', 'ArchetypeDisplay': 'archetypes', 'TraitDisplay': 'traits', 'RacesDisplay': 'races',
        'DomainDisplay': 'choices', 'BloodlineDisplay': 'choices', 'SchoolDisplay': 'choices', 'MysteryDisplay': 'choices',
        'CavalierOrders': 'choices', 'ShamanSpiritDisplay': 'choices', 'OathDisplay': 'choices', 'Patrons': 'choices',
        'AnimalCompanionDisplay': 'animals', 'FamiliarDisplay': 'familiars', 'DruidCompanions': 'animals',
        'WarpriestBlessingDisplay': 'choices', 'BloodragerBloodlineDisplay': 'choices', 'WildbloodedDisplay': 'choices', 'ShifterAspects': 'choices'}
have = collections.defaultdict(set)
for n, rows in T.items():
    for r in rows:
        for s in r.get('src', []) if isinstance(r.get('src'), list) else []:
            nm = r.get('n', '')
            for v in {nm, re.sub(r'\s*\([^)]*\)$', '', nm), re.sub(r'\s*\+\d+$', '', nm), re.sub(r'^(Greater|Lesser|Mass|Communal|Improved) (.*)$', r'\2, \1', nm)}:
                have[(s.split()[0], n)].add(norm(v)); have[(s.split()[0], n)].add(norm(v).replace(' ', ''))
ROMAN = {'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'v': '5', 'vi': '6', 'vii': '7', 'viii': '8', 'ix': '9'}
def variants(n):
    v = {norm(n), norm(n).replace(' ', ''), norm(re.sub(r'^\(Unchained\) ', '', n))}
    m = re.match(r'^(.*) (i|ii|iii|iv|v|vi|vii|viii|ix)$', norm(n))
    if m: v.add(f'{m.group(1)} {ROMAN[m.group(2)]}')
    m = re.match(r'^(.*), (greater|lesser|mass|communal|improved)$', html.unescape(n).lower())
    if m: v.add(norm(f'{m.group(2)} {m.group(1)}'))
    return v
missing, other = [], collections.Counter()
for b in books.BOOKS:
    p = os.path.join(SRC, 'feats', 'src_' + re.sub(r'\W+', '_', b['aon']) + '.html')
    if not os.path.exists(p): continue
    links = set(re.findall(r'href="([A-Za-z]+)\.aspx\?(?:ItemName|FixedName|FinalName|Name)=([^"&]+)"', open(p, encoding='utf-8').read()))
    by = collections.defaultdict(list)
    for kind, n in links:
        n = html.unescape(n)
        if kind not in KIND: other[kind] += 1; continue
        tbl = KIND[kind]
        if kind == 'ArchetypeDisplay': n = n.split(' ', 1)[1] if ' ' in n else n
        if not variants(n) & have[(b['short'], tbl)] and not any(variants(n) & have[(bk, tbl)] for bk in books.ORDER): by[(tbl, kind)].append(n)
    for (tbl, kind), ns in sorted(by.items()): missing.append(f'{b["short"]} {kind} → {tbl}: {len(ns)}: {", ".join(sorted(ns)[:25])}{" …" if len(ns) > 25 else ""}')
section('Book entries no table has', missing, 200, 'Linked from the book page on the rules site but not found by name in the table it belongs to (any book).')
section('Kinds of book entries no table covers yet', [f'{k}: {v}' for k, v in other.most_common()], 80,
        'Link counts across our books; these are candidates for new tables (or are not character rules at all).')

# 3. Attributes: rules text with dice but no roll data.
rolled = {norm(s['n']) for s in T['spells'] if s.get('r')}
section('Spells whose text has dice but no roll data', [r[0] for r in q("SELECT n FROM text WHERE tbl='spells'") if norm(r[0]) not in rolled and re.search(r'\b\d+d\d+\b', db.execute("SELECT text FROM text WHERE tbl='spells' AND n=?", r).fetchone()[0])], 40,
        'Many are fine (dice of rounds, summoned creatures, random tables); the 0.56 attribute pass looks at them again.')

# 4. Rules text: rows with none.
TEXT_OF = {'spells': ('spells', lambda r: r['n']), 'feats': ('feats', lambda r: r['n']), 'traits': ('traits', lambda r: r['n']),
           'archetypes': ('archetypes', lambda r: f"{r['c']}|{r['n']}|"), 'choices': ('choices', lambda r: f"{r['k']}|{r['n']}"),
           'items': ('items', None), 'weapons': ('weapons', lambda r: r['n']), 'animals': ('companions', lambda r: r['n']), 'evolutions': ('evolutions', lambda r: r['n'])}
tkeys = collections.defaultdict(set); tnames = collections.defaultdict(set)
for r in trows: tkeys[r['tbl']].add(r['key']); tnames[r['tbl']].add(norm(r['n']))
nt = []
for n, (tt, kf) in TEXT_OF.items():
    rows = T[n]
    miss = [r['n'] for r in rows if not ((kf and kf(r) in tkeys[tt]) or norm(r['n']) in tnames[tt] or norm(re.sub(r'\s*[\(+].*$', '', r['n'])) in tnames[tt])]
    nt.append(f'{n}: {len(rows) - len(miss)} of {len(rows)} have text' + (f'; without: {", ".join(miss[:12])}{" …" if len(miss) > 12 else ""}' if miss else ''))
section('Rules text coverage', nt, 40)

open(REP, 'w', encoding='utf-8', newline='\n').write('# Data audit\n\nWritten by tools/audit.py. Query the data yourself: ledger.sqlite (same folder).\n' + '\n'.join(out) + '\n')
print('audit:', '; '.join(f'{k.split(" (")[0][:40]} {v}' for k, v in summary.items() if not k.startswith('Rules text')))
