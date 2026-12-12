# Usage: python -I tools/build_choice_fx.py
# Writes data/choice_fx.js from tools/choice_fx.tsv: the bonuses class choices (rage powers, hexes, revelations, animal
# focuses ...) and the powers they grant (domain, bloodline, school powers) add, checked against data/choices.js.
# Output: { 'kind|name': { fx, sw }, 'kind|parent|power': { fx, sw, lv } }. fx: [[target, value, type]]; sw: [{ n, fx }];
# value: a number, or 20 numbers (one per class level) when it depends on the level. lv: the class level the power comes at.
import os, re, json, sys
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
SKILL = ['acrobatics', 'appraise', 'bluff', 'climb', 'craft', 'diplomacy', 'disable', 'disguise', 'escape', 'fly', 'handle', 'heal', 'intimidate',
         'linguistics', 'perception', 'perform', 'profession', 'ride', 'sense', 'sleight', 'spellcraft', 'stealth', 'survival', 'swim', 'umd']
KNOW = ['arcana', 'dungeoneering', 'engineering', 'geography', 'history', 'local', 'nature', 'nobility', 'planes', 'religion']
TARGETS = set('str dex con int wis cha ac attack attack.melee attack.ranged damage damage.melee damage.ranged save save.fort save.ref save.will init cmb cmd hp speed skill concentration channel confirm'.split()) \
    | {'skill.' + k for k in SKILL + ['k_' + k for k in KNOW]}
TYPES = set('racial dodge natural untyped luck morale competence insight sacred profane deflection enhancement armor shield alchemical circumstance cover size resistance naturalEnh inherent'.split())
bad = []

def value(v, key):
    v = v.replace('−', '-').strip()
    if re.fullmatch(r'[+-]\d+', v): return int(v)
    try: vals = [int(eval(v, {'__builtins__': {}}, {'L': L, 'floor': lambda x: int(x // 1), 'min': min, 'max': max})) for L in range(1, 21)]
    except Exception: bad.append(f'{key}: value {v}'); return None
    return vals[0] if len(set(vals)) == 1 else vals

def bonus(x, key):
    m = re.fullmatch(r'([\w.]+) (\S+) (\w+)', x.strip())
    if not m or m.group(3) not in TYPES: bad.append(f'{key}: {x}'); return []
    tg = ['skill.k_' + k for k in KNOW] if m.group(1) == 'skill.knowledge' else [m.group(1)]
    if any(t not in TARGETS for t in tg): bad.append(f'{key}: target {m.group(1)}'); return []
    v = value(m.group(2), key)
    return [] if v is None else [[t, v, m.group(3)] for t in tg]

def effects(code, key):
    out = {}
    for it in [i.strip() for i in code.split(' ; ') if i.strip()]:
        if it.startswith('sw('):
            m = re.fullmatch(r'sw\((.+?)\) (.+)', it)
            fx = [b for part in m.group(2).split('&') for b in bonus(part, key)] if m else []
            if fx: out.setdefault('sw', []).append({'n': m.group(1), 'fx': fx})
            else: bad.append(f'{key}: {it}')
        else: out.setdefault('fx', []).extend(bonus(it, key))
    return out

src = open(os.path.join(root, 'data', 'choices.js'), encoding='utf-8').read()
entries = [json.loads(l.rstrip(',')) for l in src.split('\n') if l.startswith('{"k"')]
known = {f"{e['k']}|{e['n']}": None for e in entries}
for e in entries:
    for p in e.get('powers', []): known[f"{e['k']}|{e['n']}|{p['n']}"] = p.get('lv', 1)
out = {}
for line in open(os.path.join(root, 'tools', 'choice_fx.tsv'), encoding='utf-8'):
    if line.startswith('#') or not line.strip(): continue
    key, code = line.rstrip('\n').split('\t')
    if key not in known: bad.append(f'{key}: not in data/choices.js'); continue
    if key in out: bad.append(f'{key}: twice'); continue
    e = effects(code, key)
    if known[key]: e['lv'] = known[key]
    out[key] = e
if bad: print('\n'.join(bad)); sys.exit(1)
with open(os.path.join(root, 'data', 'choice_fx.js'), 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Bonuses from class choices and the powers they grant, from tools/choice_fx.tsv (our own codes; see tools/build_choice_fx.py).\n')
    f.write('export default {\n' + ''.join(f'{json.dumps(k)}: {json.dumps(v, separators=(",", ":"))},\n' for k, v in sorted(out.items())) + '};\n')
print('choice bonuses', len(out))
