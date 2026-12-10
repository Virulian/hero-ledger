# Usage: python tools/fetch_races.py <race download folder>
# Fetches the two race list pages and every race page they link.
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
names = []
for cat in ('Core', 'NonCore'):
    t = get('https://aonprd.com/Races.aspx?Category=' + cat) or ''
    open(os.path.join(out, f'list_{cat}.html'), 'w', encoding='utf-8').write(t)
    names += [html.unescape(n) for n in re.findall(r'RacesDisplay\.aspx\?ItemName=([^"&]+)"', t)]
names = list(dict.fromkeys(names))
print('races', len(names), flush=True)
for n in names:
    f = os.path.join(out, 'race_' + re.sub(r'[^\w+-]+', '_', n) + '.html')
    if os.path.exists(f): continue
    t = get('https://aonprd.com/RacesDisplay.aspx?ItemName=' + urllib.parse.quote(n))
    if t: open(f, 'w', encoding='utf-8').write(t)
    time.sleep(0.6)
print('done', flush=True)
