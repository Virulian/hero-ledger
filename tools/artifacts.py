# Artifacts (0.72): our own summaries (tools/artifact_summaries.tsv) and the numbers read from each artifact's page
# in <HL_DETAILS_DIR>/artifact. build_items.py makes the item-list entries; build_arms.py makes the weapon, armor
# and shield artifacts, which join the specific magic arms.
import os, re, html
HERE = os.path.dirname(os.path.abspath(__file__))
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s): return re.sub(r'(?<=\w)�(?=\w)', '’', s).replace('�', '—')
def summaries():
    out = {}
    for line in open(os.path.join(HERE, 'artifact_summaries.tsv'), encoding='utf-8'):
        if line.startswith('#') or not line.strip(): continue
        n, s, kill, fx, arms = (line.rstrip('\n').split('\t') + [''] * 4)[:5]
        out[n.lower()] = {'n': n, 's': s, 'kill': kill, 'arms': arms.split('|') if arms else None,
                          'fx': [{'target': m.group(1), 'type': m.group(2) or 'untyped', 'value': int(m.group(3).replace('−', '-'))}
                                 for m in re.finditer(r'([a-z.]+)(?::([A-Za-z]+))?\s*([+−-]\d+)', fx)]}
    return out
def page(name, long_names):
    """The numbers on an artifact's page: title, books and pages, slot, CL, weight in lb., and minor or major."""
    f = os.path.join(os.environ.get('HL_DETAILS_DIR', ''), 'artifact', ''.join(ch if ch.isalnum() else '_' for ch in name) + '.html')
    if not os.path.exists(f): return None
    t = fix(open(f, encoding='utf-8').read())
    i = t.find('<h1 class="title">'); body = t[i:t.find('<div class="footer"', i)]
    title = text(re.search(r'<h1 class="title">(.*?)</h1>', body, re.S).group(1))
    src = [f'{long_names[b]} {pg}' for b, pg in re.findall(r'<i>([^<]+?) pg\. (\d+)</i>', body) if b in long_names]
    flat = text(body)
    slot = (re.search(r'\bSlot ([^;]*);', flat) or [None, ''])[1].strip().lower()
    cl = re.search(r'\bCL (\d+)', flat)
    w = re.search(r'\bWeight ([\d,./]+) (lbs?|tons?)', flat)
    wt = (float(eval(w.group(1).replace(',', ''))) * (2000 if w.group(2).startswith('ton') else 1)) if w else 0
    # Ultimate Equipment lists the minor artifacts on pages 328-334 and the major ones from page 335.
    ue = re.search(r'Ultimate Equipment pg\. (\d+)', flat)
    grade = 'minor' if ue and int(ue.group(1)) <= 334 else 'major'
    rest = re.sub(r'^\s*<b>Source</b>.*?<br\s*/?>', '', body.split('</h1>', 1)[1], flags=re.S)
    return {'title': title, 'src': src, 'slot': '' if slot == 'none' else slot, 'cl': int(cl.group(1)) if cl else '', 'wt': wt, 'art': grade, 'rest': rest}
