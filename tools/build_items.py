# Usage: python tools/build_items.py <feat download folder> <item download folder> data/items.js tools/item_summaries.tsv [--dump folder]
# Builds the gear list: armor and shields, ordinary gear, and wondrous items, rings, rods and staves from the ten books.
# Magic item summaries come from our own tab-separated file (key<TAB>summary), written in our words.
import sys, os, re, html, json
books, items, outp, sump = sys.argv[1:5]
def text(s): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()
def fix(s):  # stray bytes the download lost: an apostrophe between letters, a dash elsewhere
    return re.sub(r'(?<=\w)\ufffd(?=\w)', '’', s).replace('\ufffd', '—')
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        if '\t' in line: k, s = line.rstrip('\n').split('\t', 1); sums[k] = s
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books as BK, textstore  # tools/books.json: the one book list; textstore: the rules-text store
BOOKS = [(BK.stem(b['aon']), b['short'], b['aon']) for b in BK.BOOKS]
LONG = {b[2]: b[1] for b in BOOKS}
in_book = {}  # (page type, name) -> [books]
for f, short, _ in BOOKS:
    t = open(os.path.join(books, f'src_{f}.html'), encoding='utf-8').read()
    for kind, name in re.findall(r'href="(Equipment(?:Armor|Misc)Display|PoisonDisplay|MagicCursedDisplay|MagicArtifactsDisplay)\.aspx\?ItemName=([^"]+)"', t):
        in_book.setdefault((kind, html.unescape(name)), [])
        if short not in in_book[(kind, html.unescape(name))]: in_book[(kind, html.unescape(name))].append(short)
def table(path):
    t = open(path, encoding='utf-8').read()
    out = []
    for tb in re.findall(r'<table[^>]*>(.*?)</table>', t, re.S):
        trs = re.findall(r'<tr[^>]*>(.*?)</tr>', tb, re.S)
        if not trs: continue
        head = [text(x) for x in re.findall(r'<th[^>]*>(.*?)</th>', trs[0], re.S)]
        if not head or head[0] != 'Name': continue
        for tr in trs[1:]:
            tds = re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)
            m = re.search(r'ItemName=([^"]+)"', tds[0]) if tds else None
            if m: out.append((html.unescape(m.group(1)), dict(zip(head, [text(x) for x in tds]))))
    return out
def lbs(w):
    w = (w or '').replace('lbs.', '').replace('lb.', '').replace(',', '').strip()
    m = re.fullmatch(r'(\d+)?\s*(\d+)/(\d+)', w)
    if m: return (int(m.group(1) or 0) + int(m.group(2)) / int(m.group(3)))
    try: return float(w)
    except ValueError: return 0
def numv(v):
    m = re.search(r'[+-−]?\d+', (v or '').replace('−', '-'))
    return int(m.group(0)) if m else ''
out = []
# Armor and shields
for cat in ['Light', 'Medium', 'Heavy', 'Shield']:
    for name, r in table(os.path.join(items, f'armor_{cat}.html')):
        src = in_book.get(('EquipmentArmorDisplay', name))
        if not src: continue
        md = r.get('Max Dex Bonus', '')
        out.append({'n': fix(name), 'k': 'shield' if cat == 'Shield' else 'armor', 'cat': '' if cat == 'Shield' else cat.lower(), 'cost': r.get('Cost', ''),
                    'wt': lbs(r.get('Weight')), 'ac': numv(r.get('Armor Bonus')), 'maxDex': numv(md) if numv(md) != '' else '',
                    'acp': abs(numv(r.get('Armor Check Penalty')) or 0), 'asf': numv(r.get('Arcane Spell Failure Chance')) or 0,
                    'src': src, 'u': 'EquipmentArmorDisplay.aspx?ItemName=' + name})
        textstore.add('items', 'armor:' + name, fix(name), textstore.detail('armor', name), kind='armor')
# Armor and shield add-ons (armor spikes, shield spikes, locked gauntlet): gear that rides on your armor or shield.
for name, r in table(os.path.join(items, 'armor_Extra.html')):
    src = in_book.get(('EquipmentArmorDisplay', name))
    if src: out.append({'n': fix(name), 'k': 'gear', 'cat': 'Armor extra', 'cost': r.get('Cost', ''), 'wt': lbs(r.get('Weight')),
                        'src': src, 'u': 'EquipmentArmorDisplay.aspx?ItemName=' + name})
    if src: textstore.add('items', 'armor:' + name, fix(name), textstore.detail('armor', name), kind='armor extra')
# Ordinary gear
SKIP = {'PFChronicle', 'DungeonGuides', 'Torture', 'Dragoncraft'}   # other books (the book check drops them anyway)
NAMES = {'AdventuringGear': 'Adventuring gear', 'AlchemicalRemedies': 'Alchemical remedy', 'AlchemicalTools': 'Alchemical tool',
         'AlchemicalWeapons': 'Alchemical weapon', 'AnimalGear': 'Animal gear', 'BlackMarket': 'Black market', 'ChannelFoci': 'Channel focus',
         'Clothing': 'Clothing', 'Concoction': 'Concoction', 'Entertainment': 'Entertainment', 'FoodDrink': 'Food and drink', 'Herbs': 'Herb',
         'Kit': 'Kit', 'Tincture': 'Tincture', 'Tools': 'Tools and skill kits', 'LodgingServices': 'Lodging and services',
         'MountsPets': 'Mounts and pets', 'TransportAir': 'Vehicle (air)', 'TransportLand': 'Vehicle (land)', 'TransportSea': 'Vehicle (sea)'}
USED_UP = {'AlchemicalRemedies', 'AlchemicalWeapons', 'Concoction', 'Herbs', 'Tincture', 'FoodDrink'}
seen = set()
for f in sorted(os.listdir(items)):
    m = re.fullmatch(r'misc_(\w+)\.html', f)
    if not m or m.group(1) in SKIP or m.group(1) == 'index': continue
    for name, r in table(os.path.join(items, f)):
        src = in_book.get(('EquipmentMiscDisplay', name))
        if not src or name in seen: continue
        seen.add(name)
        e = {'n': fix(name), 'k': 'consumable' if m.group(1) in USED_UP else 'gear', 'cat': NAMES.get(m.group(1), m.group(1)), 'cost': r.get('Cost', ''),
             'wt': lbs(r.get('Weight')), 'src': src, 'u': 'EquipmentMiscDisplay.aspx?ItemName=' + name}
        textstore.add('items', 'gear:' + name, e['n'], textstore.detail('gear', name), kind='gear', cat=e['cat'])
        if r.get('DMG'): e['s'] = ' · '.join(x for x in [r.get('DMG'), r.get('Range') and r['Range'] + ' range', r.get('Type'), r.get('Special')] if x and x != '—')
        out.append(e)
# Gear from Ultimate Wilderness that the site's gear lists leave out (tools/fetch_items.py saves their own pages).
EXTRA_MISC = {"Noble's excursion kit": 'Kit', "Shifter's kit": 'Kit', 'Snakebite kit': 'Tools', "Tanner's kit": 'Tools', 'Waist pouch': 'AdventuringGear'}
for name, cat in EXTRA_MISC.items():
    p = os.path.join(items, 'miscitem_' + re.sub(r'[^\w+-]+', '_', name)[:120] + '.html')
    src = in_book.get(('EquipmentMiscDisplay', name))
    if not src or name in seen or not os.path.exists(p): continue
    flat = text(open(p, encoding='utf-8').read().split('<h1 class="title">', 1)[-1].split('</span>', 1)[0])
    pr = re.search(r'\bPrice (.*?);', flat); wt = re.search(r'\bWeight (.*?)(?: Category| Description|$)', flat)
    seen.add(name)
    textstore.add('items', 'gear:' + name, fix(name), textstore.detail('gear', name) or textstore.clean(open(p, encoding='utf-8').read().split('<h1 class="title">', 1)[-1].split('<div class="footer"', 1)[0]), kind='gear')
    out.append({'n': fix(name), 'k': 'gear', 'cat': NAMES[cat], 'cost': pr.group(1).strip() if pr else '', 'wt': lbs(wt.group(1) if wt else ''),
                'src': src, 'u': 'EquipmentMiscDisplay.aspx?ItemName=' + name})
# Ammunition, from the weapon list: "Arrows (20)" weighing 3 lb becomes 20 arrows at 0.15 lb each.
here = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
for line in open(os.path.join(here, 'weapons.js'), encoding='utf-8'):
    if not line.startswith('{') or '"p": "ammo"' not in line: continue
    w = json.loads(line.strip().rstrip(','))
    m = re.search(r'\s*\((\d+)\)$', w['n'])
    qty = int(m.group(1)) if m else 1
    e = {'n': w['n'][:m.start()] if m else w['n'], 'k': 'ammo', 'cat': 'Ammunition', 'cost': w.get('cost', '') + (f' per {qty}' if qty > 1 else ''),
         'wt': round(lbs(w.get('wt')) / qty, 3), 'qty': qty, 'src': list(dict.fromkeys(x.split(' ')[0] for x in w['src'])), 'u': 'EquipmentWeaponsDisplay.aspx?ItemName=' + w['n']}
    # "Firearm bullet (1)" and "Firearm bullet (30)" are one item: keep the bigger pack (it has the weight).
    twin = next((i for i, x in enumerate(out) if x['k'] == 'ammo' and x['n'] == e['n']), None)
    if twin is None: out.append(e)
    elif qty > out[twin]['qty']: out[twin] = e
# Magic items
KIND = {'Wondrous': 'wondrous', 'Rings': 'ring', 'Rods': 'rod', 'Staves': 'staff'}
SLOT = {'belt': 'belt', 'belts': 'belt', 'body': 'body', 'chest': 'chest', 'eyes': 'eyes', 'feet': 'feet', 'hands': 'hands', 'head': 'head',
        'headband': 'headband', 'neck': 'neck', 'shoulders': 'shoulders', 'wrist': 'wrists', 'wrists': 'wrists', 'ring': 'ring', 'armor': 'armor', 'shield': 'held'}
pages, dump = {}, []
# Book pages the site gets wrong or leaves out. Bag of tricks and lens of detection are in the Core Rulebook, but the site now
# cites only a later book for the bag (and the lens is the same item as Ultimate Equipment's lenses of detection); golem
# manuals carry a "page 1". The Core pages are where each falls alphabetically among its neighbours.
SRC_ADD = {'Bag of Tricks': ['Core 501'], 'Lenses of Detection': ['Core 522']}
SRC_FIX = {'Golem Manuals': {'Core 1': 'Core 515'}}
SKIP_VARIANT = {'Bag of Tricks': {'Aquamarine'}}  # from Aquatic Adventures
# The saved file name -> the page address it came from (for the Full rules link).
safe = lambda x: re.sub(r'[^\w+-]+', '_', x)[:120]
addr = {}
for f, _, _ in BOOKS:
    for page, k in re.findall(r'href="(Magic(Wondrous|Rings|Rods|Staves)Display\.aspx\?(?:FinalName|ItemName)=[^"]+)"', open(os.path.join(books, f'src_{f}.html'), encoding='utf-8').read()):
        page = html.unescape(page)
        addr[k + '_' + safe(page.split('=', 1)[1])] = page
for f in sorted(os.listdir(os.path.join(items, 'magic'))):
    if f.split('_', 1)[0] not in KIND: continue  # magic weapons and armor: tools/build_arms.py
    kind = KIND[f.split('_', 1)[0]]
    t = open(os.path.join(items, 'magic', f), encoding='utf-8').read()
    i = t.find('<h1 class="title">')
    if i < 0: continue
    body = t[i:t.find('Site Owner', i) if t.find('Site Owner', i) > 0 else i + 20000]
    title = fix(text(re.search(r'<h1 class="title">(.*?)</h1>', body).group(1)))
    if (kind, title) in pages: continue
    flat = fix(text(body))
    src = []
    for book, pg in re.findall(r'<i>([^<]+?) pg\. (\d+)</i>', body):
        if html.unescape(book) in LONG: src.append(f'{LONG[html.unescape(book)]} {pg}')
    # A page holding several items (figurines, golem manuals) repeats a book once per item: keep each once.
    src = [SRC_FIX.get(title, {}).get(x, x) for x in dict.fromkeys(src + SRC_ADD.get(title, []))]
    if not src: continue
    field = lambda k: (re.search(rf'\b{k}\b\s+(.*?)(?:;|\s(?:Aura|CL|Slot|Price|Weight|Description)\b)', flat) or [None, ''])[1].strip()
    desc = re.search(r'Description (.*?)(?: Construction Requirements| Destruction|$)', flat)
    desc = desc.group(1).strip() if desc else ''
    slot = field('Slot').lower()
    price = (re.search(r'\bPrice (.*?); Weight', flat) or re.search(r'\bPrice (.*?)(?: Description|$)', flat) or [None, ''])[1]
    weight = field('Weight')
    q = re.search(r'Price .*?; Weight (\S+(?: lbs?\.)?)', flat)
    variants = re.findall(r'([\d,]+ gp) \(\s*([^)]+?)\s*\)', price)
    base = {'k': kind, 'slot': SLOT.get(slot, ''), 'cl': numv(field('CL')), 'aura': field('Aura'),
            'wt': lbs(q.group(1)) if q else 0, 'src': src, 'u': addr.get(re.sub(r'\.html$', '', f), '')}
    pages[(kind, title)] = (base, variants, price, desc)
for (kind, title), (base, variants, price, desc) in sorted(pages.items(), key=lambda x: x[0][1].lower()):
    key = f'{kind}:{title}'
    dump.append(f'{key} | {desc[:500]}')
    textstore.add('items', key, title, desc, kind=kind)
    variants = [v for v in variants if v[1] not in SKIP_VARIANT.get(title, ())]
    rows = [(f'{title} {lab}' if lab.startswith('+') else f'{title} ({lab})', cost, lab) for cost, lab in variants] if len(variants) > 1 else [(title, (variants[0][0] if variants else price.split(';')[0].strip()), '')]
    for name, cost, lab in rows:
        e = {'n': name, **base, 'cost': cost}
        if sums.get(key): e['s'] = sums[key]
        lv = re.fullmatch(r'\+(\d+)', lab or '')
        if lv: e['v'] = int(lv.group(1))
        e['key'] = key
        out.append(e)
# ---------- Bonuses the app counts while an item is worn ----------
# Families whose bonus is the variant's number (+1 to +5 and so on).
FAMILY = {
    'cloak of resistance': [('save', 'resistance')], 'ring of resistance': [('save', 'resistance')],
    'ring of protection': [('ac', 'deflection')], 'amulet of natural armor': [('ac', 'naturalEnh')], 'bracers of armor': [('ac', 'armor')],
    'belt of giant strength': [('str', 'enhancement')], 'belt of incredible dexterity': [('dex', 'enhancement')],
    'belt of mighty constitution': [('con', 'enhancement')], 'belt of physical perfection': [('str', 'enhancement'), ('dex', 'enhancement'), ('con', 'enhancement')],
    'headband of vast intelligence': [('int', 'enhancement')], 'headband of inspired wisdom': [('wis', 'enhancement')],
    'headband of alluring charisma': [('cha', 'enhancement')], 'headband of mental superiority': [('int', 'enhancement'), ('wis', 'enhancement'), ('cha', 'enhancement')],
}
FIXED = {'stone of good luck (luckstone)': [('save', 'luck', 1), ('skill', 'luck', 1)], 'stone of good luck': [('save', 'luck', 1), ('skill', 'luck', 1)]}
SKILL_KEYS = {'acrobatics': 'acrobatics', 'appraise': 'appraise', 'bluff': 'bluff', 'climb': 'climb', 'diplomacy': 'diplomacy', 'disable device': 'disable',
    'disguise': 'disguise', 'escape artist': 'escape', 'fly': 'fly', 'handle animal': 'handle', 'heal': 'heal', 'intimidate': 'intimidate',
    'linguistics': 'linguistics', 'perception': 'perception', 'ride': 'ride', 'sense motive': 'sense', 'sleight of hand': 'sleight',
    'spellcraft': 'spellcraft', 'stealth': 'stealth', 'survival': 'survival', 'swim': 'swim', 'use magic device': 'umd'}
TYPES = {'competence', 'resistance', 'deflection', 'insight', 'luck', 'morale', 'sacred', 'profane', 'circumstance', 'dodge', 'enhancement'}
ABIL = {'strength': 'str', 'dexterity': 'dex', 'constitution': 'con', 'intelligence': 'int', 'wisdom': 'wis', 'charisma': 'cha'}
def targets(phrase):
    # The things a bonus applies to, or None if any part isn't a plain number on the sheet.
    phrase = re.sub(r'^(?:the wearer\S* |its wearer\S* |the wielder\S* |all |his |her |its |your )+', '', phrase.strip().lower())
    phrase = re.sub(r'\s+(?:checks?|saves?|saving throws?)$', '', phrase)
    if phrase in ('saving throws', 'all saving throws', 'saves'): return ['save']
    if phrase in ('ac', 'armor class'): return ['ac']
    if phrase == 'initiative': return ['init']
    if phrase in ('cmd', 'combat maneuver defense'): return ['cmd']
    out = []
    for part in re.split(r',\s*(?:and\s+)?|\s+and\s+', phrase):
        part = re.sub(r'\s+(?:checks?|skill checks?)$', '', part.strip())
        if part in SKILL_KEYS: out.append('skill.' + SKILL_KEYS[part])
        elif part in ABIL: out.append(ABIL[part])
        elif part in ('fortitude', 'reflex', 'will'): out.append('save.' + {'fortitude': 'fort', 'reflex': 'ref', 'will': 'will'}[part])
        else: return None
    return out or None
# Pages whose plain-looking bonus sentence only applies while a power is in use.
NOT_ALWAYS = {'ring of chameleon power', 'cape of bravado', 'dryad sandals', "horsemaster's saddle", 'unguent of timelessness', "highwayman's cape"}
def effects_for(title, lab, desc):
    t = title.lower().replace('\u2019', "'")
    if t in NOT_ALWAYS: return []
    v = int(lab[1:]) if re.fullmatch(r'\+\d+', lab or '') else None
    if t in FAMILY and v: return [{'target': x, 'type': y, 'value': v} for x, y in FAMILY[t]]
    if t in FIXED: return [{'target': x, 'type': y, 'value': n} for x, y, n in FIXED[t]]
    out = []
    # Only plain, always-on sentences: "+5 competence bonus on Stealth checks". Anything with when/while/if/against/per day is left as text.
    for sent in re.split(r'(?<=[.;])\s+', desc):
        if re.search(r'\b(when|while|whenever|if|against|per day|times? per|once|command|activate|for \d|rounds?|minutes?|instead|jump\w*|made to|to conceal|this way|terrain|move action|the mount|coated)\b', sent, re.I): continue
        for val, typ, rest in re.findall(r'\+(\d+) (\w+) bonus (?:on|to) ([A-Za-z ,\u2019\x27]+?)(?:[.;]|$| and a| plus)', sent):
            if typ.lower() not in TYPES: continue
            ts = targets(rest)
            if ts: out += [{'target': x, 'type': typ.lower(), 'value': int(val)} for x in ts]
    return out
for e in out:
    if 'key' not in e: continue
    title = e['key'].split(':', 1)[1]
    lab = '+' + str(e['v']) if 'v' in e else ''
    fx = effects_for(title, lab, pages[(e['k'], title)][3])
    if fx: e['fx'] = fx
# Poisons (0.69): one entry per poison page tools/fetch_details.py saved (<HL_DETAILS_DIR>/poison), only those our books link to.
# pz = {t type, sv save, dc, on onset, fr frequency, fx effect, fx2 secondary effect, cure}: rule numbers, as the page gives them.
pdir = os.path.join(os.environ.get('HL_DETAILS_DIR', ''), 'poison')
seen = set()
# Effects the page spells out at length, said short in our own words (the full text is in the rules-text store).
POISON_FX = {
    'Belladonna': '1d2 Str damage; can cure lycanthropy if taken within an hour of the bite',
    'Blue Star': '1d2 Con damage, and −2 on saves against poison for a week',
    'Cloudthorn Venom': '1d3 Str and Dex damage, and it feels no pain for an hour (immune to pain effects, may not notice wounds)',
    "Crone's Curse": '1 Dex and Wis damage; while damaged, −4 on saves against heat and cold and +50% cold and fire damage',
    'Draughtcap Fungus': '1d2 Str damage; while poisoned, it dehydrates however much it drinks and gets nothing from potions or extracts',
    "Goblin's Eye": '1 Con damage and nauseated for 1 minute',
    'Hemlock': '1d6 Dex damage; a creature brought to 0 Dex this way is paralyzed and suffocates',
    'Jackalroot Essence': 'helpless laughter, as hideous laughter',
    "Nymph's Lure": '1d2 Str and Wis damage; while poisoned, it is far easier to track by scent and draws more random encounters',
    'Spellscorch': 'for a minute, casting needs a concentration check (DC 10 + spell level), and other concentration checks to cast take −5',
    'Starving Nettle': '1d3 Dex and Con damage; each failed save leaves it unable to eat for a day',
    'Styx Sap': '1d4 Wis damage, and it loses its memory of the last 10 minutes',
    'Third Eye': '1d3 Wis damage; each time, a DC 17 Will save or confused that round',
    "Witch-Hunter's Sword": '1 Int, Wis and Cha damage; while poisoned, −5 on concentration, and casting needs a concentration check (DC 20 + twice the spell level)',
}
SKIP_POISONS = {'Burnt Other Fumes'}  # a misspelled copy of Burnt Othur Fumes
for (kind, name), srcs in sorted(in_book.items()):
    if kind != 'PoisonDisplay': continue
    f = os.path.join(pdir, ''.join(ch if ch.isalnum() else '_' for ch in name) + '.html')
    if not os.path.exists(f): print('no poison page', name); continue
    t = fix(open(f, encoding='utf-8').read())
    i = t.find('<h1 class="title">'); body = t[i:t.find('<div class="footer"', i)]
    title = text(re.search(r'<h1 class="title">(.*?)</h1>', body, re.S).group(1))
    if title.lower() in seen or title.lower() in {x.lower() for x in SKIP_POISONS}: continue
    seen.add(title.lower())
    F = {}
    for k, v in re.findall(r'<b>([^<]+)</b>\s*:?\s*(.*?)(?=<b>|<h\d|</span>|$)', body.split('</h1>', 1)[1], re.S):
        F.setdefault(k.strip().rstrip(':'), text(v).strip().rstrip(';').strip())
    sv = re.match(r'(Fortitude|Fort|Reflex|Will)\s*DC\s*(\d+)', F.get('Save', ''), re.I)
    pz = {'t': F.get('Type', '').split(';')[0].strip().lower(), 'sv': ('Fort' if sv and sv.group(1).lower().startswith('fort') else sv.group(1).title()) if sv else '',
          'dc': int(sv.group(2)) if sv else None, 'on': F.get('Onset', ''), 'fr': F.get('Frequency', ''),
          'fx': F.get('Effect', '') or F.get('Initial Effect', ''), 'fx2': F.get('Secondary Effect', ''), 'cure': F.get('Cure', '')}
    if pz['t'] not in ('injury', 'contact', 'ingested', 'inhaled'): continue   # green prismatic poison is part of a spell
    own = {k.lower(): v for k, v in POISON_FX.items()}.get(title.lower())
    if own: pz['fx'] = own
    pz['fx'] = re.sub(r'\s*\(as per ([^)]*?)\s*\)', r' (as \1)', pz['fx'])
    out.append({'n': title, 'k': 'poison', 'cost': F.get('Price', ''), 'src': srcs, 'u': 'PoisonDisplay.aspx?ItemName=' + name,
                'pz': {k: v for k, v in pz.items() if v not in ('', None)}})
    rest = re.sub(r'^\s*<b>Source</b>.*?<br\s*/?>', '', body.split('</h1>', 1)[1], flags=re.S)
    textstore.add('items', 'poison:' + title, title, textstore.clean(rest), kind='poison')
# Cursed items (0.71): one entry per page in <HL_DETAILS_DIR>/cursed our books link to. They can't be bought, so no price;
# what each looks like, what the curse does and the numbers it changes while worn are ours (tools/cursed_summaries.tsv).
cdir = os.path.join(os.environ.get('HL_DETAILS_DIR', ''), 'cursed')
CURSED = {}
for line in open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'cursed_summaries.tsv'), encoding='utf-8'):
    if line.startswith('#') or not line.strip(): continue
    n, looks, s, fx = (line.rstrip('\n').split('\t') + ['', '', ''])[:4]
    CURSED[n.lower()] = (looks, s, [{'target': m.group(1), 'type': 'untyped', 'value': int(m.group(2).replace('−', '-'))}
                                    for m in re.finditer(r'([a-z.]+)\s*([+−-]\d+)', fx)])
SLOT_FIX = {'none': '', 'armor': 'armor', 'shield': 'held'}
for (kind, name), srcs in sorted(in_book.items()):
    if kind != 'MagicCursedDisplay': continue
    f = os.path.join(cdir, ''.join(ch if ch.isalnum() else '_' for ch in name) + '.html')
    if not os.path.exists(f): print('no cursed page', name); continue
    t = fix(open(f, encoding='utf-8').read())
    i = t.find('<h1 class="title">'); body = t[i:t.find('<div class="footer"', i)]
    title = text(re.search(r'<h1 class="title">(.*?)</h1>', body, re.S).group(1))
    own = CURSED.get(title.lower())
    if not own: sys.exit('no summary for cursed item ' + title)
    pages = [f'{LONG[b]} {pg}' for b, pg in re.findall(r'<i>([^<]+?) pg\. (\d+)</i>', body) if b in LONG]
    slot = (re.search(r'<b>Slot</b>\s*([^;<]*)', body) or [None, ''])[1].strip().lower()
    cl = re.search(r'<b>CL</b>\s*(\d+)', body); wt = re.search(r'<b>Weight</b>\s*([\d.]+)', body)
    e = {'n': title, 'k': 'cursed', 'slot': SLOT_FIX.get(slot, slot), 'cl': int(cl.group(1)) if cl else '', 'wt': float(wt.group(1)) if wt else 0,
         'src': pages or srcs, 'u': 'MagicCursedDisplay.aspx?ItemName=' + name, 'looks': own[0], 's': own[1]}
    if own[2]: e['fx'] = own[2]
    out.append(e)
    rest = re.sub(r'^\s*<b>Source</b>.*?<br\s*/?>', '', body.split('</h1>', 1)[1], flags=re.S)
    textstore.add('items', 'cursed:' + title, title, textstore.clean(rest), kind='cursed')
# Artifacts (0.72): no price; minor or major, what it does and how it can be destroyed are ours (tools/artifact_summaries.tsv).
# Weapon, armor and shield artifacts are built by build_arms.py with the other specific magic arms.
import artifacts
ART = artifacts.summaries()
HELD = {'shadowstaff', 'staff of the magi'}
for (kind, name), srcs in sorted(in_book.items()):
    if kind != 'MagicArtifactsDisplay': continue
    p = artifacts.page(name, LONG)
    if not p: print('no artifact page', name); continue
    own = ART.get(p['title'].lower())
    if not own: sys.exit('no summary for artifact ' + p['title'])
    if own['arms']: continue
    e = {'n': p['title'], 'k': 'artifact', 'art': p['art'], 'slot': 'held' if p['title'].lower() in HELD else p['slot'], 'cl': p['cl'], 'wt': p['wt'],
         'src': p['src'] or srcs, 'u': 'MagicArtifactsDisplay.aspx?ItemName=' + name, 's': own['s'], 'kill': own['kill']}
    if own['fx']: e['fx'] = own['fx']
    out.append(e)
    textstore.add('items', 'artifact:' + p['title'], p['title'], textstore.clean(p['rest']), kind='artifact')
# Link names: the page address for the Full rules link, kept only when it differs from the item name.
import os as _os; sys.path.insert(0, _os.path.dirname(_os.path.abspath(__file__))); from titlecase import title_case
for x in out: x['n'] = title_case(x['n'])
with open(outp, 'w', encoding='utf-8') as f:
    f.write('// Armor, shields, gear and magic items from the Pathfinder RPG Core Rulebook, Advanced Player\'s Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books.\n')
    f.write('// Open Game Content; see OGL.txt. Names and numbers from the Archives of Nethys lists and pages; s is our own summary.\n')
    f.write('// n name, k kind, cat category, cost, wt weight (lb), ac/maxDex/acp/asf armor numbers, slot, cl caster level, v bonus size, src books, u page.\n')
    f.write('export default [\n' + ',\n'.join(json.dumps({k: v for k, v in x.items() if v not in ('', None, []) and k not in ('key', 'aura')}, ensure_ascii=False) for x in out) + '\n];\n')
from collections import Counter
print('items', len(out), Counter(x['k'] for x in out), 'magic pages', len(pages), 'without summary', sum(1 for d in dump if d.split(' | ')[0] not in sums))
if '--dump' in sys.argv:
    k = sys.argv[sys.argv.index('--dump') + 1]
    os.makedirs(k, exist_ok=True)
    todo = [d for d in dump if d.split(' | ')[0] not in sums]
    for i in range(0, len(todo), 120):
        open(os.path.join(k, f'chunk_{i // 120:02d}.txt'), 'w', encoding='utf-8').write('\n'.join(todo[i:i + 120]) + '\n')
