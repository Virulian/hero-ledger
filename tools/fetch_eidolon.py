# Usage: python -I tools/fetch_eidolon.py <download folder>
# Saves the Archives of Nethys pages for the summoner's eidolon: the progression table, the base forms and the evolutions.
# tools/build_eidolon.py reads them.
import sys, os, time, urllib.request
out = sys.argv[1]
os.makedirs(out, exist_ok=True)
for url, name in [('ClassDisplay.aspx?ItemName=Eidolon', 'eidolon.html'), ('EidolonBaseForms.aspx', 'forms.html'),
                  ('SummonerEvolutions.aspx', 'evo.html'),
                  # The unchained eidolon (0.86): its table, base forms, evolutions and subtypes.
                  ('ClassDisplay.aspx?ItemName=Eidolon%20(Unchained)', 'uc_table.html'), ('EidolonUCBaseForms.aspx', 'uc_forms.html'),
                  ('SummonerUCEvolutions.aspx', 'uc_evo.html'), ('EidolonUCSubtypes.aspx', 'uc_subtypes.html')]:
    path = os.path.join(out, name)
    if os.path.exists(path): continue
    req = urllib.request.Request('https://aonprd.com/' + url, headers={'User-Agent': 'Mozilla/5.0'})
    with urllib.request.urlopen(req, timeout=60) as r: open(path, 'wb').write(r.read())
    time.sleep(0.6)
print('ok')
