# The bonus code shared by summary files (feats so far): what the sheet counts for an entry, in a short line.
#   target +N [type] [r10:+M | l10:+M]     always on; type defaults to untyped; r10:+M = +M once you have 10 ranks
#                                           in that skill, l10:+M = +M from character level 10
#   sw(Label) bonus & bonus …               a switch on the Combat tab for a bonus that only counts sometimes
#   pick skill [+N type] / pick skill.a, skill.b +N …   a bonus on one skill the player picks (any skill, or one of these)
#   choose (Option) bonus + bonus / (Option) …          the player picks one option; each may carry bonuses
# Items are separated by " ; ". Returns {fx, sw, ch}; problems go to the bad list the caller prints.
import re
SKILLS = ('acrobatics appraise bluff climb craft diplomacy disable disguise escape fly handle heal intimidate k_arcana k_dungeoneering '
          'k_engineering k_geography k_history k_local k_nature k_nobility k_planes k_religion linguistics perception perform profession '
          'ride sense sleight spellcraft stealth survival swim umd').split()
TARGETS = set('str dex con int wis cha ac attack attack.melee attack.ranged damage damage.melee damage.ranged save save.fort save.ref '
              'save.will init cmb cmd hp speed skill concentration channel confirm'.split()) | {'skill.' + k for k in SKILLS}
TYPES = set('trait racial dodge natural untyped luck morale competence insight sacred profane deflection enhancement circumstance '
            'cover shield size'.split())
bad = []

def bonus(x, key):
    m = re.fullmatch(r'([\w.]+) ([+−-]\d+)(?: ([a-z]+))?(?: ([rl])10:\+(\d+))?', x.strip())
    if not m or m.group(1) not in TARGETS or (m.group(3) or 'untyped') not in TYPES or (m.group(4) == 'r' and not m.group(1).startswith('skill.')):
        bad.append(f'{key}: {x}'); return None
    b = [m.group(1), int(m.group(2).replace('−', '-')), m.group(3) or 'untyped']
    if m.group(4): b.append(f'{m.group(4)}10:{m.group(5)}')
    return b

def effects(code, key):
    out = {}
    for it in [i.strip() for i in code.split(' ; ') if i.strip()]:
        if it.startswith('sw('):
            m = re.fullmatch(r'sw\((.+?)\) ([\w.]+ [+−-]\d.*)', it)   # a label may hold brackets: Craft (alchemy)
            fx = [bonus(b, key) for b in m.group(2).split('&')] if m else [None]
            if None not in fx: out.setdefault('sw', []).append({'n': m.group(1), 'fx': fx})
            elif not m: bad.append(f'{key}: {it}')
        elif it.startswith('pick '):
            m = re.fullmatch(r'pick (skill(?:\.\w+(?:, skill\.\w+)*)?) ([+−-]\d+)(?: ([a-z]+))?(?: r10:\+(\d+))?', it)
            opts = None if m and m.group(1) == 'skill' else [x.strip()[6:] for x in m.group(1).split(',')] if m else None
            if not m or (opts and not all(o in SKILLS for o in opts)) or (m.group(3) or 'untyped') not in TYPES: bad.append(f'{key}: {it}'); continue
            ch = {'k': 'skill', 'v': int(m.group(2).replace('−', '-')), 'y': m.group(3) or 'untyped'}
            if opts: ch['opts'] = opts
            if m.group(4): ch['r10'] = int(m.group(4))
            out['ch'] = ch
        elif it.startswith('choose '):
            opts = []
            for o in it[7:].split(' / '):
                mm = re.fullmatch(r'\((.+?)\)(?: (.+))?', o.strip())
                if not mm: bad.append(f'{key}: {o}'); break
                opts.append({'n': mm.group(1), **effects((mm.group(2) or '').replace(' + ', ' ; '), key)})
            else: out['ch'] = {'k': 'opt', 'opts': opts}
        else:
            b = bonus(it, key)
            if b: out.setdefault('fx', []).append(b)
    return out
