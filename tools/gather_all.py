# Usage: python -I -X utf8 tools/gather_all.py <step> [--kinds a,b] [--src folder]
# Gathers everything the Archives of Nethys (aonprd.com) has for Pathfinder 1e, every book, into a local folder and
# then into ledger.sqlite, so we can decide later what the app uses. Local only: the pages and the database are never
# committed (they sit in ../hero-ledger-sources next to this project).
# Steps:
#   sources  the six product-line lists and every book's page (SourceDisplay), which links each entry in that book
#   seed     copies in the entry pages the app's fetchers already have (../aon), so they aren't downloaded twice
#   count    how many entries of each kind the book pages link, per product line (prints; downloads nothing)
#   pages    every entry page the book pages link, of the kinds asked for (--kinds; default: the character kinds)
#   load     the gathered pages into ledger.sqlite tables aon_sources, aon_entries, aon_entry_sources (see load())
# Pages already downloaded are never fetched again, so a step can be stopped and rerun. Polite: one request every 0.8 s.
import sys, os, re, time, html, json, urllib.request, urllib.parse, collections
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
args = sys.argv[1:]
def opt(name, default=None): return args[args.index(name) + 1] if name in args else default
BASE = os.path.abspath(opt('--src', os.path.join(ROOT, '..', 'hero-ledger-sources')))
OUT = os.path.join(BASE, 'aon_all')
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
LINES = ['RPG', 'CampaignSetting', 'PlayerCompanion', 'AdventurePath', 'Module', 'Misc']
# The entry pages a character sheet can use: every kind but monsters and NPCs (MonsterDisplay, MythicMonsterDisplay,
# NPCDisplay), which are left out unless asked for (--kinds all, or --kinds Monster,NPC).
NOT_CHARACTER = ('Monster', 'MythicMonster', 'NPC')

def norm(s): return re.sub(r'[^a-z0-9]+', ' ', html.unescape(s).lower().replace('’', "'")).strip()
def safe(s): return ''.join(ch if ch.isalnum() else '_' for ch in s)[:150]
def get(path, f):
    if os.path.exists(f): return open(f, encoding='utf-8', errors='replace').read()
    os.makedirs(os.path.dirname(f), exist_ok=True)
    url = 'https://aonprd.com/' + urllib.parse.quote(path, safe='/?=&.%')
    for i in range(3):
        try:
            t = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode('utf-8', 'replace')
            open(f, 'w', encoding='utf-8').write(t); time.sleep(0.8); return t
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(5 * (i + 1))
    return ''

def books():
    """[(product line, book name)] from the six lists."""
    out = []
    for pl in LINES:
        t = get('Sources.aspx?ProductLine=' + pl, os.path.join(OUT, 'lines', pl + '.html'))
        for b in sorted(set(html.unescape(x) for x in re.findall(r'href="SourceDisplay\.aspx\?FixedSource=([^"]+)"', t))): out.append((pl, b))
    return out
def book_page(b): return os.path.join(OUT, 'books', safe(b) + '.html')
def links(b):
    """Every entry page a book page links: [(page kind, full link)]. Kind = the page name before Display.aspx."""
    p = book_page(b)
    if not os.path.exists(p): return []
    t = open(p, encoding='utf-8', errors='replace').read()
    i = t.find('id="main"'); t = t[i:] if i > 0 else t
    return sorted(set((m.group(1), html.unescape(m.group(0)[6:-1])) for m in re.finditer(r'href="(\w+)Display\.aspx\?[^"]+"', t)))
def entry_file(kind, link): return os.path.join(OUT, 'pages', kind, safe(link.split('?', 1)[1]) + '.html')
def wanted(kind, kinds):
    if kinds == 'all': return True
    if kinds is None: return kind not in NOT_CHARACTER
    return kind in kinds

step = args[0] if args else ''
if step == 'sources':
    bs = books(); print('books', len(bs), flush=True)
    for n, (pl, b) in enumerate(bs, 1):
        get('SourceDisplay.aspx?FixedSource=' + b.replace('&', '%26'), book_page(b))  # '&' in a title (Gods & Magic) must be escaped
        if n % 50 == 0: print('book pages', n, flush=True)
    print('done', flush=True)
elif step == 'count':
    per = collections.defaultdict(collections.Counter); uniq = collections.defaultdict(set)
    for pl, b in books():
        for kind, l in links(b): per[pl][kind] += 1; uniq[kind].add(l)
    kinds = sorted(uniq, key=lambda k: -len(uniq[k]))
    print('kind'.ljust(28) + 'pages  ' + '  '.join(pl[:10].rjust(10) for pl in LINES))
    for k in kinds: print(k.ljust(28) + str(len(uniq[k])).rjust(5) + '  ' + '  '.join(str(per[pl][k]).rjust(10) for pl in LINES))
    print('all kinds', sum(len(v) for v in uniq.values()), '| character kinds', sum(len(v) for k, v in uniq.items() if wanted(k, None)))
elif step == 'seed':
    # Pages the app's own fetchers already downloaded (../aon), copied in so they aren't fetched again.
    import shutil
    old = os.path.join(BASE, 'aon')
    SEED = {'Spell': 'spells', 'Feat': 'details/feat', 'EquipmentWeapons': 'details/weapon', 'EquipmentArmor': 'details/armor',
            'EquipmentMisc': 'details/gear', 'Poison': 'details/poison', 'Deity': 'details/deity', 'MagicCursed': 'details/cursed',
            'MagicArtifacts': 'details/artifact'}
    n = 0
    for _, b in books():
        for k, l in links(b):
            if k not in SEED or '?ItemName=' not in l: continue
            src = os.path.join(old, SEED[k], ''.join(ch if ch.isalnum() else '_' for ch in l.split('?ItemName=', 1)[1]) + '.html')
            dst = entry_file(k, l)
            if os.path.exists(src) and not os.path.exists(dst):
                os.makedirs(os.path.dirname(dst), exist_ok=True); shutil.copyfile(src, dst); n += 1
    print('copied', n)
elif step == 'pages':
    kinds = opt('--kinds'); kinds = 'all' if kinds == 'all' else (kinds.split(',') if kinds else None)
    todo = sorted({(k, l) for _, b in books() for k, l in links(b) if wanted(k, kinds)})
    left = [(k, l) for k, l in todo if not os.path.exists(entry_file(k, l))]
    print('pages', len(todo), 'to download', len(left), flush=True)
    for n, (k, l) in enumerate(left, 1):
        get(l, entry_file(k, l))
        if n % 250 == 0: print('downloaded', n, 'of', len(left), flush=True)
    print('done', flush=True)
elif step == 'load':
    import sqlite3
    sys.path.insert(0, HERE); import textstore
    db = sqlite3.connect(os.path.join(BASE, 'ledger.sqlite'))
    for t in ('aon_sources', 'aon_entries', 'aon_entry_sources'): db.execute(f'drop table if exists {t}')
    db.execute('create table aon_sources (book, line, entries)')
    db.execute('create table aon_entries (kind, name, link, fields, text)')
    db.execute('create table aon_entry_sources (kind, link, book, page)')
    seen = set()
    for pl, b in books():
        ls = links(b)
        db.execute('insert into aon_sources values (?,?,?)', (b, pl, len(ls)))
        for kind, l in ls:
            f = entry_file(kind, l)
            if (kind, l) in seen or not os.path.exists(f): continue
            seen.add((kind, l))
            t = open(f, encoding='utf-8', errors='replace').read()
            i = t.find('id="main"'); j = t.find('<div class="footer"', i)
            body = t[i:j if j > 0 else None]
            # A page can hold several entries, each under its own h1 (Controlled Fireball's page shows Fireball first):
            # keep the one whose title is the linked name, else the first.
            want = norm(urllib.parse.unquote(l.split('=', 1)[-1]))
            secs = [s for s in re.split(r'(?=<h1 class="title")', body) if s.startswith('<h1 class="title"')] or [body]
            title = lambda s: html.unescape(re.sub(r'<[^>]+>', '', (re.match(r'<h1 class="title">(.*?)</h1>', s, re.S) or [None, ''])[1])).strip()
            sec = next((s for s in secs if norm(title(s)) == want), secs[0])
            name = title(sec) or urllib.parse.unquote(l.split('=', 1)[-1])
            sec = re.sub(r'^<h1 class="title">.*?</h1>', '', sec, count=1, flags=re.S)
            sec = re.sub(r'(?s)<script.*?</script>|<style.*?</style>', '', sec)
            # Every book and page the entry names (an entry can be printed in several books).
            for bk, pg in re.findall(r'<i>([^<]+?) pg\. (\d+)</i>', sec[:3000]):
                db.execute('insert into aon_entry_sources values (?,?,?,?)', (kind, l, html.unescape(bk).strip(), int(pg)))
            # Bold-labelled fields (Prerequisites, School, Casting Time, Aura, Slot ...), up to the Description heading.
            head = re.split(r'(?i)<h[23][^>]*>\s*Description\s*</h[23]>', sec, 1)[0]
            fields = {}
            for k2, v in re.findall(r'<b>([^<]{2,40})</b>:?\s*(.*?)(?=<b>|<br|<h\d|$)', head, re.S):
                k2 = html.unescape(k2).strip().rstrip(':'); v = html.unescape(re.sub(r'<[^>]+>', '', v)).strip(' ;:\n\t')
                if k2 and v and k2 not in fields and k2 != 'Source': fields[k2] = v[:500]
            db.execute('insert into aon_entries values (?,?,?,?,?)', (kind, name, l, json.dumps(fields, ensure_ascii=False), textstore.clean(sec)))
    # Class choices (rage powers, hexes, talents, domains ...) have no page of their own; they are on the class list pages the
    # app's builder reads. Its --allbooks mode writes them from every book to aon_all/class_choices.jsonl:
    #   python -I tools/build_choices.py ../hero-ledger-sources/aon/choices data/_unused.js tools/choice_summaries.tsv --allbooks <that file>
    import books as _b
    listed = {b for _, b in books()}
    LONG_OF = {}
    for k, v in _b.LONG.items():
        if k in listed or v not in LONG_OF: LONG_OF[v] = k  # prefer the spelling on AoN's book lists
    cp = os.path.join(OUT, 'class_choices.jsonl')
    if os.path.exists(cp):
        for line in open(cp, encoding='utf-8'):
            e = json.loads(line); l = f"choice:{e['k']}|{e['n']}"
            fields = {'Choice': e['k'], 'Type': e['ty'], 'Level': e['lv'], 'Prerequisites': e['pre'], 'Group': e['g'], 'Belongs to': ', '.join(e['parent']), 'Page': e['u']}
            db.execute('insert into aon_entries values (?,?,?,?,?)', ('ClassChoice', e['n'], l, json.dumps({k: v for k, v in fields.items() if v}, ensure_ascii=False), e['text']))
            for s in e['src']:
                if '|' in s: bk, pg = s.split('|')
                else: code, _, pg = s.partition(' '); bk = LONG_OF[code]  # entries the builder took from data/classes.js: 'APG 267'
                db.execute('insert into aon_entry_sources values (?,?,?,?)', ('ClassChoice', l, bk, int(pg) if pg else None))
    else: print('no', cp, '(class choices not loaded)')
    # The site's book lists drop '#' and ':' (Pathfinder  34  Blood for Blood); use the spelling the entries cite.
    cited = {norm(bk): bk for (bk,) in db.execute('select distinct book from aon_entry_sources')}
    for (bk,) in db.execute('select book from aon_sources').fetchall():
        if norm(bk) in cited and cited[norm(bk)] != bk: db.execute('update aon_sources set book = ? where book = ?', (cited[norm(bk)], bk))
    db.commit()
    for (k, n) in db.execute('select kind, count(*) from aon_entries group by kind order by 2 desc'): print(f'{k:28} {n}')
    print('entries', len(seen))
else:
    sys.exit(__doc__ if False else 'step: sources | count | pages | load')
