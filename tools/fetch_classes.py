# Usage: python tools/fetch_classes.py <class download folder>
# Fetches the class list and the page of each class from our books (build_classes.py checks the sources).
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
t = get('https://aonprd.com/Classes.aspx') or ''
open(os.path.join(out, 'list.html'), 'w', encoding='utf-8').write(t)
# NPC classes and companions are left out; the unchained versions (Pathfinder Unchained) come in as classes of their own.
SKIP = {'Adept', 'Aristocrat', 'Commoner', 'Expert', 'Warrior', 'Companion', 'Drake', 'Eidolon', 'Familiar', 'Phantom'}
names = [n for n in dict.fromkeys(html.unescape(n) for n in re.findall(r'ClassDisplay\.aspx\?ItemName=([^"&]+)"', t))
         if n not in SKIP and ('(' not in n or n.endswith(' (Unchained)')) and not n.startswith('Eidolon')]
print('classes', len(names), flush=True)
for n in names:
    f = os.path.join(out, 'class_' + re.sub(r'[^\w+-]+', '_', n) + '.html')
    if os.path.exists(f): continue
    p = get('https://aonprd.com/ClassDisplay.aspx?ItemName=' + urllib.parse.quote(n))
    if p: open(f, 'w', encoding='utf-8').write(p)
    time.sleep(0.6)
print('done', flush=True)
