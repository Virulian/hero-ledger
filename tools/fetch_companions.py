# Usage: python -I tools/fetch_companions.py <download folder>
# Saves the Archives of Nethys animal companion and familiar rules and lists, then the page of each one from our books: the companion
# page (starting statistics and advancement) and, for familiars, the creature's stat block.
# tools/build_companions.py reads them.
import sys, os, re, time, html, urllib.parse, urllib.request
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books  # tools/books.json: the one book list
BOOKS = books.NAMES
safe = lambda s: ''.join(ch if ch.isalnum() else '_' for ch in s)

def get(url, path):
    if os.path.exists(path): return open(path, encoding='utf-8', errors='replace').read()
    req = urllib.request.Request('https://aonprd.com/' + url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r: data = r.read()
    open(path, 'wb').write(data)
    time.sleep(0.6)
    return data.decode('utf-8', 'replace')

ours = lambda b: any(f'<i>{x} pg.' in b for x in BOOKS)
# The rules pages: the companion and familiar progression tables (level, HD, bonuses, special abilities).
get('ClassDisplay.aspx?ItemName=Companion', os.path.join(out, 'companion_rules.html'))
get('ClassDisplay.aspx?ItemName=Familiar', os.path.join(out, 'familiar_rules.html'))
t = get('DruidCompanions.aspx?ItemName=All&Category=Animal', os.path.join(out, 'animals.html'))
n = 0
for name, b in re.findall(r'<h2 class="title"><a href="DruidCompanions.aspx\?ItemName=([^"]+)">.*?</h2>(.*?)(?=<h2 class="title">|<div class="footer")', t, re.S):
    if not ours(b): continue
    name = html.unescape(name)
    get('DruidCompanions.aspx?ItemName=' + urllib.parse.quote(name), os.path.join(out, 'c_' + safe(name) + '.html')); n += 1
print('companions', n)
t = get('WizardFamiliars.aspx', os.path.join(out, 'familiars.html'))
n, seen = 0, set()
# Rows of both tables: familiars (creature, master's bonus, source) and improved familiars (creature, alignment,
# arcane caster level, source). The last cell is always the source.
for row in re.findall(r'<tr[^>]*>(.*?)</tr>', t, re.S):
    cells = re.findall(r'<td>(.*?)</td>', row, re.S)
    m = re.match(r'\s*<a href="MonsterDisplay.aspx\?ItemName=([^"]+)">', cells[0]) if len(cells) >= 3 else None
    if not m or not ours(cells[-1]): continue
    mon = m.group(1)
    mon = html.unescape(mon)
    if mon in seen: continue
    seen.add(mon)
    get('MonsterDisplay.aspx?ItemName=' + urllib.parse.quote(mon), os.path.join(out, 'm_' + safe(mon) + '.html')); n += 1
print('familiar stat blocks', n)
