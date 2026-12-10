# Usage: python -I tools/fetch_traits.py <download folder>
# Saves the Archives of Nethys trait lists, one page per category (each page holds every trait's text and books),
# as type_<category>.html. tools/build_traits.py reads them.
import sys, os, time, urllib.parse, urllib.request
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
CATS = ['Basic (Combat)', 'Basic (Faith)', 'Basic (Magic)', 'Basic (Social)', 'Campaign', 'Drawback', 'Race', 'Region', 'Religion']
for c in CATS:
    path = os.path.join(out, 'type_' + ''.join(ch if ch.isalpha() else '_' for ch in c) + '.html')
    if os.path.exists(path): continue
    req = urllib.request.Request('https://aonprd.com/Traits.aspx?Type=' + urllib.parse.quote(c), headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r: open(path, 'wb').write(r.read())
    print('saved', c)
    time.sleep(0.6)
