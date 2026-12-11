# Usage: python -I -X utf8 tools/build_deities.py <details folder> <out data/deities.js>
# The core deities: name, title, alignment, areas of concern, domains, subdomains and favored weapon (short facts only).
# Pages come from tools/fetch_details.py (DeityDisplay links) into <details>/deity.
import os, re, sys, json, html
src, out = sys.argv[1], sys.argv[2]
def field(t, name):
    m = re.search(r'<b>' + name + r'</b>\s*(.*?)(?:<br\s*/?>|<h3)', t, re.S)
    return m.group(1) if m else ''
def plain(s): return html.unescape(re.sub(r'<[^>]+>', '', s)).strip()
def links(s):   # the linked names; a starred one needs a trait (Acolyte of Apocrypha), so it's left out
    return [plain(a) for a, star in re.findall(r'<a [^>]*>(.*?)</a>(\*?)', s) if not star]
gods = []
for f in sorted(os.listdir(os.path.join(src, 'deity'))):
    t = open(os.path.join(src, 'deity', f), encoding='utf-8').read()
    t = t[t.find('<h1 class="title"'):]
    name = plain(re.search(r'<h1[^>]*>(.*?)</h1>', t, re.S).group(1))
    title = plain((re.search(r'<h2>(.*?)</h2>', t, re.S) or [None, ''])[1])
    g = {'n': name, 'title': title, 'al': plain(field(t, 'Alignment')), 'areas': plain(field(t, 'Areas of Concern')),
         'dom': links(field(t, 'Domains')), 'sub': links(field(t, 'Subdomains')), 'fw': plain(field(t, 'Favored Weapon')).lower(), 'src': ['Core']}
    assert g['al'] and g['dom'] and g['fw'], (f, g)
    gods.append(g)
with open(out, 'w', encoding='utf-8', newline='\n') as w:
    w.write('// Built by tools/build_deities.py: the core deities of the Pathfinder setting, as short facts (alignment, domains, favored weapon).\n')
    w.write('export default ' + json.dumps(gods, ensure_ascii=False, separators=(',', ':')) + ';\n')
print(len(gods), 'deities')
