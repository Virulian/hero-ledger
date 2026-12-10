# Usage: python tools/fetch_spells.py <feat download folder (has the book pages)> <spell download folder>
# Fetches the page of every spell the nine books link.
import sys, os, re, time, html, urllib.request, urllib.parse
books, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
import codecs
codecs.register_error('cp1252', lambda e: (e.object[e.start:e.end].decode('cp1252', 'replace'), e.end))
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
safe = lambda x: re.sub(r'[^\w+-]+', '_', x)[:120]
names = set()
for f in sorted(os.listdir(books)):
    if f.startswith('src_'):
        for n in re.findall(r'href="SpellDisplay\.aspx\?ItemName=([^"]+)"', open(os.path.join(books, f), encoding='utf-8').read()):
            names.add(html.unescape(n))
print('spells', len(names), flush=True)
for i, n in enumerate(sorted(names)):
    f = os.path.join(out, safe(n) + '.html')
    if os.path.exists(f): continue
    url = 'https://aonprd.com/SpellDisplay.aspx?ItemName=' + urllib.parse.quote(n)
    for _ in range(3):
        try:
            t = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30).read().decode('utf-8', 'cp1252')
            open(f, 'w', encoding='utf-8').write(t); break
        except Exception as e:
            print('retry', n, e, flush=True); time.sleep(3)
    else:
        print('FAILED', n, flush=True)
    time.sleep(0.6)
    if i % 100 == 0: print(i, flush=True)
print('done', flush=True)
