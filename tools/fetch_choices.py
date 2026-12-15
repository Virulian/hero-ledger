# Usage: python -I tools/fetch_choices.py <download folder>
# Saves the Archives of Nethys pages for class choices (rage powers, talents, hexes, bloodlines, domains, mysteries ...):
# the list pages as <Page>.html, the pages they link to as <Page>/<quoted name>.html, three class pages as class_<Class>.html
# and the ten books' source pages as src_<Book>.html.
# Pages already saved are skipped. tools/build_choices.py reads them and keeps only our ten books.
import sys, os, re, time, html, urllib.parse, urllib.request
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0'}
LISTS = ['AlchemistDiscoveries', 'ArcanistExploits', 'BarbarianRagePowers', 'BardMasterpieces', 'BloodlineMutations', 'BloodragerBloodlines',
         'CavalierBanners', 'CavalierOrders', 'ClericDomains', 'ClericVariantChanneling', 'DruidDomains', 'DruidHerbalism', 'FighterWeapons', 'GunslingerDares',
         'HunterAnimalFocus', 'Inquisitions', 'InvestigatorTalents', 'MagusArcana', 'MonkVows', 'NinjaTricks', 'OracleCurses', 'OracleMysteries',
         'PaladinMercies', 'PaladinOaths', 'RangerTraps', 'RogueTalents', 'ShamanHexes', 'ShamanSpirits', 'ShifterAspects', 'SkaldSagas',
         'SlayerTalents', 'SorcererBloodlines', 'UniquePatrons', 'VigilanteTalents', 'WarpriestBlessings', 'Wildblooded', 'WitchHexes',
         'WitchPatrons', 'WizardArcaneDiscoveries', 'WizardSchools',
         # Pathfinder Unchained: the unchained barbarian, monk and rogue have lists of their own; rogue's edge uses skill unlocks.
         'BarbarianUnchainedRagePowers', 'MonkUCKiPowers', 'MonkUCStyleStrikes', 'RogueUnchainedTalents', 'SkillUnlocks']
# Antipaladin cruelties have no page of their own (AntipaladinCruelties.aspx is missing): they are in the class text.
# Ranger: favored enemy and terrain tables. Bard: versatile performance.
CLASSES = ['Antipaladin', 'Ranger', 'Bard']
# Each book's source page lists everything printed in it by category: the builder checks books against them,
# takes the shifter aspect names from them (ShifterAspects.aspx?ItemName=All shows none) and the weapon group books.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books  # tools/books.json: the one book list
BOOKS = books.NAMES
# Linked pages we need: one page per bloodline, domain, mystery, order ...; followed from list pages and from those pages.
FOLLOW = re.compile(r'^(BarbarianRagePowers\.aspx\?Type|BarbarianUnchainedRagePowers\.aspx\?Type|ShifterAspects\.aspx\?ItemName|CavalierOrders\.aspx\?ItemName|DomainDisplay\.aspx\?ItemName|'
                    r'MysteryDisplay\.aspx\?ItemName|OathDisplay\.aspx\?FixedName|ShamanSpiritDisplay\.aspx\?ItemName|BloodlineDisplay\.aspx\?ItemName|'
                    r'BloodragerBloodlineDisplay\.aspx\?ItemName|WildbloodedDisplay\.aspx\?FixedName|WarpriestBlessingDisplay\.aspx\?ItemName|'
                    r'SchoolDisplay\.aspx\?ItemName|UniquePatronDisplay\.aspx\?ItemName)=([^&]+)$')
def get(url):
    for _ in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r: return r.read()
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(3)
    print('FAILED', url, flush=True)
def save(path, url):
    if os.path.exists(path): return True
    b = get(url)
    time.sleep(0.6)
    if b is None: return False
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(b)
    print('saved', url, flush=True)
    return True
def main_part(path):
    t = open(path, encoding='utf-8', errors='replace').read()
    i, j = t.find('<h1 class="title"'), t.find('<div class="footer"')
    return t[i if i >= 0 else 0:j if j >= 0 else len(t)]
seen = set()
def follow(hrefs):
    found = []
    for href in hrefs:
        m = FOLLOW.match(html.unescape(href).strip())
        if not m: continue
        page, name = m.group(1).split('.aspx')[0], m.group(2)
        if (page, name.lower()) in seen: continue
        seen.add((page, name.lower()))
        path = os.path.join(out, page, urllib.parse.quote(name, safe='') + '.html')
        if save(path, f'https://aonprd.com/{m.group(1)}={urllib.parse.quote(name)}'): found.append(path)
    return found
todo = []
for p in LISTS:
    f = os.path.join(out, p + '.html')
    if save(f, f'https://aonprd.com/{p}.aspx'): todo.append(f)
for c in CLASSES:
    save(os.path.join(out, f'class_{c}.html'), 'https://aonprd.com/ClassDisplay.aspx?ItemName=' + c)
for b in BOOKS:
    f = os.path.join(out, 'src_' + re.sub(r'\W+', '_', b) + '.html')
    if save(f, 'https://aonprd.com/SourceDisplay.aspx?FixedSource=' + urllib.parse.quote(b)): todo.append(f)
while todo:
    todo += follow(re.findall(r'href="([^"]+)"', main_part(todo.pop(0))))
print('done', len(seen), 'linked pages', flush=True)
