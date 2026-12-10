# Usage: python tools/fetch_weapons.py <download folder>   (then tools/build_weapons.py <same folder> data/weapons.js)
# Fetch Archives of Nethys weapon tables and each weapon's page, politely (one request at a time, with a pause).
import sys, os, time, re, html, json, urllib.request, urllib.parse
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
UA = {'User-Agent': 'Mozilla/5.0 (character-sheet data build; personal use)'}
def get(url, name):
    path = os.path.join(out, name)
    if os.path.exists(path):
        return open(path, encoding='utf-8').read()
    for tries in range(3):
        try:
            req = urllib.request.Request(url, headers=UA)
            t = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
            open(path, 'w', encoding='utf-8').write(t)
            time.sleep(0.6)
            return t
        except Exception as e:
            print('retry', url, e, flush=True); time.sleep(3)
    return ''
base = 'https://aonprd.com/'
names = {}
for prof in ['Simple', 'Martial', 'Exotic', 'Ammo', 'Firearm', 'Special', 'Mod']:
    t = get(base + 'EquipmentWeapons.aspx?Proficiency=' + prof, 'list_' + prof + '.html')
    for m in re.finditer(r'href="EquipmentWeaponsDisplay\.aspx\?ItemName=([^"]+)"', t):
        names.setdefault(html.unescape(m.group(1)), prof)
names.setdefault('Unarmed strike', 'Simple')  # in the Core Rulebook's table, but in none of the site's lists
print('weapons listed', len(names), flush=True)
for i, (n, prof) in enumerate(sorted(names.items())):
    safe = re.sub(r'[^A-Za-z0-9]+', '_', n)
    get(base + 'EquipmentWeaponsDisplay.aspx?ItemName=' + urllib.parse.quote(n), 'w_' + safe + '.html')
    if i % 50 == 0: print(i, n, flush=True)
json.dump(names, open(os.path.join(out, 'index.json'), 'w', encoding='utf-8'))
print('done', len(names), flush=True)
