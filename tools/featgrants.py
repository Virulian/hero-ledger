# Bonus feats from class and archetype features, curated by hand from the rules text: tools/feat_grants.jsonl.
# One JSON object a line: {"key": "Class|Feature" or "classkey|Archetype|Feature", "grants": [...], "modifies": [...],
# "note": "...", "new": {"s": "summary"} (a feature the page has no paragraph for, such as the sorcerer's bloodline feats)}.
# A grant: {"lv": [class levels], and one of "named": feat, "choose": {"level": [feats]}, "types": [types] (+ "plus": [feats]),
# "any": true, "style": true (the class's chosen combat style), "bloodline": true; "noPrereq": true when prerequisites are waived}.
# A modify (an archetype changing the class's own bonus feats): {"feature": name, "add"|"set": {"level": [feats]}, "addTypes": [types]}.
# The app reads them as feature.fg (grants) and feature.fm (modifies); feature.feat is dropped wherever a line exists.
# Class choices (rage powers, talents, hexes, bloodlines, domains …) come from tools/choice_grants.json:
# {"Class|Feature" or "classkey|Archetype|Feature": [{"k": [kinds from data/choices.js], "lv": [class levels], "opt": 1 for
# optional picks with no slots (masterpieces, vows), "label": heading of its box when the first kind's name won't do, "note": "..."}]}. The app reads them as feature.ch.
import json, os
HERE = os.path.dirname(os.path.abspath(__file__))
def load_choices():
    p = os.path.join(HERE, 'choice_grants.json')
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else {}
def apply_choices(features, prefix, data, used):
    for f in features:
        g = data.get(prefix + f['n'])
        if g: used.add(prefix + f['n']); f['ch'] = g
def load():
    out = {}
    for name in ('feat_grants.jsonl',):
        p = os.path.join(HERE, name)
        if not os.path.exists(p): continue
        for line in open(p, encoding='utf-8'):
            if line.strip(): o = json.loads(line); out[o['key']] = o
    return out
def grant(g):
    o = {'lv': g['lv']}
    for k in ('named', 'choose', 'types', 'plus', 'style', 'bloodline'):
        if g.get(k): o[k] = g[k]
    if g.get('noPrereq'): o['np'] = 1
    return o
def modify(m):
    o = {'f': m['feature']}
    for k in ('add', 'set', 'addTypes'):
        if m.get(k): o[k] = m[k]
    if m.get('noPrereq'): o['np'] = 1
    return o
def apply(features, prefix, data, used):
    """features: the list to change in place; prefix: 'Class|' or 'classkey|Archetype|'."""
    have = {f['n'] for f in features}
    for k, o in data.items():
        if k.startswith(prefix) and o.get('new') and k[len(prefix):] not in have:
            lv = sorted({x for g in o.get('grants', []) for x in g['lv']})
            features.append({'n': k[len(prefix):], 'lv': lv, 's': o['new']['s']})
    for f in features:
        o = data.get(prefix + f['n'])
        if not o: continue
        used.add(prefix + f['n'])
        f.pop('feat', None)
        if o.get('grants'): f['fg'] = [grant(g) for g in o['grants']]
        if o.get('modifies'): f['fm'] = [modify(m) for m in o['modifies']]
