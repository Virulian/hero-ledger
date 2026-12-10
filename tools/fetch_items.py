# Usage: python tools/fetch_items.py <feat download folder (has the book pages)> <item download folder>
# Fetches armor and gear list pages, and the page of every wondrous item, ring, rod, staff and magic weapon or armor the nine books link.
import sys, os, re, time, html, urllib.request, urllib.parse
books, out = sys.argv[1], sys.argv[2]
os.makedirs(os.path.join(out, 'magic'), exist_ok=True)
# Some pages mix in Windows-1252 bytes (curly quotes, dashes); decode those instead of losing them.
import codecs
codecs.register_error('cp1252', lambda e: (e.object[e.start:e.end].decode('cp1252', 'replace'), e.end))
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
def get(path, name):
    f = os.path.join(out, name)
    if os.path.exists(f): return open(f, encoding='utf-8').read()
    url = 'https://aonprd.com/' + urllib.parse.quote(path, safe='/?=&.')
    for _ in range(3):
        try:
            t = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode('utf-8', 'cp1252')
            open(f, 'w', encoding='utf-8').write(t); time.sleep(0.6); return t
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(5)
    print('FAILED', url, flush=True); return ''
safe = lambda s: re.sub(r'[^\w+-]+', '_', s)[:120]
for c in ['Light', 'Medium', 'Heavy', 'Shield', 'Extra']: get('EquipmentArmor.aspx?Category=' + c, 'armor_' + c + '.html')
t = get('EquipmentMisc.aspx', 'misc_index.html')
for c in sorted(set(re.findall(r'EquipmentMisc\.aspx\?Category=(\w+)', t))): get('EquipmentMisc.aspx?Category=' + c, 'misc_' + c + '.html')
# Gear from Ultimate Wilderness that the site's gear lists leave out: their own pages (tools/build_items.py EXTRA_MISC).
for n in ["Noble's excursion kit", "Shifter's kit", 'Snakebite kit', "Tanner's kit", 'Waist pouch']:
    get('EquipmentMiscDisplay.aspx?ItemName=' + n, 'miscitem_' + safe(n) + '.html')
links = []
for f in sorted(os.listdir(books)):
    if not f.startswith('src_'): continue
    for page, key in re.findall(r'href="(Magic(Wondrous|Rings|Rods|Staves|Weapons|Armor)Display\.aspx\?(?:FinalName|ItemName)=[^"]+)"', open(os.path.join(books, f), encoding='utf-8').read()):
        links.append((html.unescape(page), key))
seen, todo = set(), []
for page, key in links:
    if page not in seen: seen.add(page); todo.append((page, key))
print('magic pages', len(todo), flush=True)
for i, (page, key) in enumerate(todo):
    get(page, os.path.join('magic', key + '_' + safe(page.split('=', 1)[1]) + '.html'))
    if i % 100 == 0: print(i, flush=True)
print('done', flush=True)
