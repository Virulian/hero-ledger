# Usage: python tools/fetch_archetypes.py <class download folder> <archetype download folder>
# Fetches each class's archetype list and every archetype page (build_archetypes.py keeps the ones from our books).
import sys, os, re, time, html, urllib.request, urllib.parse, codecs
cls_dir, out = sys.argv[1:3]
os.makedirs(out, exist_ok=True)
codecs.register_error('cp1252', lambda e: (e.object[e.start:e.end].decode('cp1252', 'replace'), e.end))
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
def get(url):
    for _ in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode('utf-8', 'cp1252')
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(3)
    print('FAILED', url, flush=True)
safe = lambda n: re.sub(r'[^\w+-]+', '_', n)
# class_Monk_Unchained_.html is Monk (Unchained) (0.87: its archetypes were left out before).
classes = sorted(re.sub(r' Unchained $', ' (Unchained)', f[6:-5].replace('_', ' ')) for f in os.listdir(cls_dir) if f.startswith('class_'))
names = []
for c in classes:
    f = os.path.join(out, 'list_' + safe(c) + '.html')
    if not os.path.exists(f):
        t = get('https://aonprd.com/Archetypes.aspx?Class=' + urllib.parse.quote(c)) or ''
        open(f, 'w', encoding='utf-8').write(t); time.sleep(0.6)
    t = open(f, encoding='utf-8').read()
    names += list(dict.fromkeys(html.unescape(n) for n in re.findall(r'ArchetypeDisplay\.aspx\?FixedName=([^"&]+)"', t)))
names = list(dict.fromkeys(names))
print('archetypes', len(names), flush=True)
for i, n in enumerate(names):
    f = os.path.join(out, 'a_' + safe(n) + '.html')
    if os.path.exists(f): continue
    p = get('https://aonprd.com/ArchetypeDisplay.aspx?FixedName=' + urllib.parse.quote(n))
    if p: open(f, 'w', encoding='utf-8').write(p)
    if i % 100 == 0: print(i, flush=True)
    time.sleep(0.6)
print('done', flush=True)
