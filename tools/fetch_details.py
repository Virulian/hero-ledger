# Usage: python -I tools/fetch_details.py <feat download folder (has the book pages)> <details download folder>
# The pages with the full rules text of feats and mundane weapons, armor and gear, for the rules-text store: every
# FeatDisplay / EquipmentWeaponsDisplay / EquipmentArmorDisplay / EquipmentMiscDisplay / PoisonDisplay (0.69) / MagicArtifactsDisplay (0.72) page our books' source pages link to.
# Saved as <folder>/<kind>/<name>.html; pages already there are not downloaded again. Polite: one request every 0.8 s.
import sys, os, re, time, html, urllib.request, urllib.parse
books_dir, out = sys.argv[1], sys.argv[2]
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
KINDS = {'FeatDisplay': 'feat', 'EquipmentWeaponsDisplay': 'weapon', 'EquipmentArmorDisplay': 'armor', 'EquipmentMiscDisplay': 'gear', 'PoisonDisplay': 'poison', 'DeityDisplay': 'deity', 'MagicCursedDisplay': 'cursed', 'MagicArtifactsDisplay': 'artifact'}
def safe(s): return ''.join(ch if ch.isalnum() else '_' for ch in s)
want = {}
for b in books.NAMES:
    p = os.path.join(books_dir, 'src_' + re.sub(r'\W+', '_', b) + '.html')
    if not os.path.exists(p): print('no book page', p); continue
    for page, q in re.findall(r'href="((FeatDisplay|EquipmentWeaponsDisplay|EquipmentArmorDisplay|EquipmentMiscDisplay|PoisonDisplay|DeityDisplay|MagicCursedDisplay|MagicArtifactsDisplay)\.aspx\?ItemName=[^"]+)"',
                              open(p, encoding='utf-8').read()):
        page = html.unescape(page)
        name = page.split('ItemName=', 1)[1]
        want[(KINDS[q], name)] = page
print('pages linked', len(want), flush=True)
got = 0
for (kind, name), page in sorted(want.items()):
    f = os.path.join(out, kind, safe(name) + '.html')
    if os.path.exists(f): continue
    os.makedirs(os.path.dirname(f), exist_ok=True)
    url = 'https://aonprd.com/' + urllib.parse.quote(page, safe='/?=&.')
    for _ in range(3):
        try:
            t = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode('utf-8', 'replace')
            open(f, 'w', encoding='utf-8').write(t); got += 1; time.sleep(0.8); break
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(4)
    if got and got % 200 == 0: print('downloaded', got, flush=True)
print('done', got, 'new', flush=True)
