# Usage: python tools/fetch_feats.py <download folder>   (then tools/build_feats.py <same folder> data/feats.js)
# Fetches the Archives of Nethys feat list, the feat category lists and the nine books' source pages, politely.
import sys, os, re, time, html, urllib.request, urllib.parse
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
def get(path, name):
    f = os.path.join(out, name)
    if os.path.exists(f): return open(f, encoding='utf-8').read()
    url = 'https://aonprd.com/' + urllib.parse.quote(path, safe='/?=&.')
    for _ in range(3):
        try:
            t = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read().decode('utf-8', 'replace')
            open(f, 'w', encoding='utf-8').write(t); time.sleep(0.8); return t
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(4)
    return ''
BOOKS = ['PRPG Core Rulebook', "Advanced Player's Guide", 'Advanced Class Guide', 'Ultimate Combat', 'Ultimate Magic',
         'Ultimate Equipment', 'Ultimate Campaign', 'Ultimate Intrigue', 'Ultimate Wilderness', 'Advanced Race Guide']
t = get('Feats.aspx', 'feats_all.html')
cats = sorted(set(html.unescape(m) for m in re.findall(r'href="Feats\.aspx\?Category=([^"]+)"', t)))
print('categories', len(cats), flush=True)
for c in cats: get('Feats.aspx?Category=' + c, 'cat_' + re.sub(r'\W+', '_', c) + '.html')
for b in BOOKS: get('SourceDisplay.aspx?FixedSource=' + b, 'src_' + re.sub(r'\W+', '_', b) + '.html')
print('done', flush=True)
