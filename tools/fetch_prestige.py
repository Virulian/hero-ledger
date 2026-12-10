# Usage: python tools/fetch_prestige.py <download folder>
# Fetches the prestige class list and every prestige class page (build_prestige.py keeps the ones from our books).
import sys, os, re, time, html, urllib.request, urllib.parse, codecs
out = sys.argv[1]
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
f = os.path.join(out, 'list.html')
if not os.path.exists(f): open(f, 'w', encoding='utf-8').write(get('https://aonprd.com/PrestigeClasses.aspx') or '')
names = list(dict.fromkeys(html.unescape(n) for n in re.findall(r'PrestigeClassesDisplay\.aspx\?ItemName=([^"&]+)"', open(f, encoding='utf-8').read())))
print('prestige classes', len(names), flush=True)
for i, n in enumerate(names):
    f = os.path.join(out, 'p_' + safe(n) + '.html')
    if os.path.exists(f): continue
    p = get('https://aonprd.com/PrestigeClassesDisplay.aspx?ItemName=' + urllib.parse.quote(n))
    if p: open(f, 'w', encoding='utf-8').write(p)
    if i % 20 == 0: print(i, flush=True)
    time.sleep(0.6)
print('done', flush=True)
