# Usage: python -I tools/build_ally_fx.py
# Writes data/ally_fx.js from tools/ally_fx.tsv (format in its header): what class features and class choices give allies,
# for the "For your allies" card. Each key is checked against data/classes.js and data/choices.js.
# Output: { key: { w: 'always'|'use'|'sw:Name', r: range, t: text, lv?: level a power comes at } }; r and t are a string,
# or 20 strings (one per class level) when they change with it; '' at a level means no row there.
import os, re, json, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
bad = []

def rows(p):
    for line in open(os.path.join(root, p), encoding='utf-8'):
        line = line.rstrip().rstrip(',')
        if line.startswith('{'):
            try: yield json.loads(line)
            except ValueError: pass

FEATS, CHOICES, POWERS = set(), set(), {}
for e in rows('data/classes.js'):
    for f in e.get('features', []): FEATS.add(f"{e['n']}|{f['n']}")
for e in rows('data/choices.js'):
    CHOICES.add(f"{e['k']}|{e['n']}")
    for pw in e.get('powers', []) or []: POWERS[f"{e['k']}|{e['n']}|{pw['n']}"] = pw.get('lv') or 1

ENV = {'__builtins__': {}, 'floor': lambda x: int(x // 1), 'min': min, 'max': max}
def at(text, L, key):
    def one(m):
        try: v = eval(m.group(1), ENV, {'L': L})
        except Exception as ex: bad.append(f'{key}: {{{m.group(1)}}} {ex}'); return '?'
        return str(int(v)) if isinstance(v, (bool, int, float)) else str(v)
    parts = []
    for part in text.split(' · '):
        m = re.match(r'@(\d+) (.*)', part)
        if m and L < int(m.group(1)): continue
        parts.append(re.sub(r'\{([^}]*)\}', one, m.group(2) if m else part))
    return ' · '.join(parts)
def per_level(text, key):
    vals = [at(text, L, key) for L in range(1, 21)]
    return vals[0] if len(set(vals)) == 1 else vals

out = {}
for n, line in enumerate(open(os.path.join(root, 'tools', 'ally_fx.tsv'), encoding='utf-8'), 1):
    line = line.rstrip('\n')
    if not line.strip() or line.startswith('#'): continue
    cols = line.split('\t')
    if len(cols) != 4: bad.append(f'line {n}: {len(cols)} columns'); continue
    key, w, r, t = cols
    if not (w in ('always', 'use') or w.startswith('sw:')): bad.append(f'{key}: when {w}')
    p = key.split('|')
    if len(p) == 3 and key in POWERS: lv = POWERS[key]
    elif key in FEATS or (len(p) == 2 and key in CHOICES): lv = None
    else: bad.append(f'{key}: no such class feature, choice or power'); continue
    if key in out: bad.append(f'{key}: twice')
    out[key] = {'w': w, 'r': per_level(r, key), 't': per_level(t, key), **({'lv': lv} if lv and lv > 1 else {})}

with open(os.path.join(root, 'data', 'ally_fx.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('// What class features and class choices give allies, from tools/ally_fx.tsv (our own words; see tools/build_ally_fx.py).\n')
    f.write('export default {\n' + ',\n'.join(f'{json.dumps(k, ensure_ascii=False)}: {json.dumps(v, ensure_ascii=False)}' for k, v in sorted(out.items())) + '\n};\n')
if bad: print('problems:', len(bad)); [print('  ' + b) for b in bad]; sys.exit(1)
print('ally rows', len(out))
