# Usage: python -I tools/build_choices.py <download folder> data/choices.js tools/choice_summaries.tsv [--dump file.jsonl] [--dumppowers file.jsonl]
# Builds the class choices (rage powers, talents, hexes, bloodlines, domains, mysteries, orders ...) from the pages
# tools/fetch_choices.py saved, keeping only what is printed in our ten books. Summaries come from our own tab-separated
# file (name<TAB>kind<TAB>summary), written in our words. --dump writes one JSON line per entry with its rules text,
# for writing those summaries. The output is sorted, so a rebuild gives the same file.
import sys, os, re, html, json, difflib, urllib.parse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from titlecase import title_case
d, outp, sump = sys.argv[1:4]
dumpp = sys.argv[sys.argv.index('--dump') + 1] if '--dump' in sys.argv else ''
# --dumppowers: every granted power's rules text (domain, bloodline, school ... powers), for writing tools/power_rolls.tsv.
powp = sys.argv[sys.argv.index('--dumppowers') + 1] if '--dumppowers' in sys.argv else ''
# --allbooks: every entry from every book (not only ours) to a jsonl file for tools/gather_all.py load; data/choices.js and the
# text store are left alone. Sources are then 'Book name|page' as AoN prints them.
ALLP = sys.argv[sys.argv.index('--allbooks') + 1] if '--allbooks' in sys.argv else ''
PW_LOG = {}
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books, textstore  # tools/books.json: the one book list; textstore: the rules-text store
BOOK = books.LONG
ORDER = books.ORDER

def text(s): return re.sub(r' ([,.:;)])', r'\1', re.sub(r'\( ', '(', re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s or ''))))).strip()
def read(p): return open(p, encoding='utf-8', errors='replace').read()
def main(t):
    i, j = t.find('<h1 class="title"'), t.find('<div class="footer"')
    return t[i if i >= 0 else 0:j if j >= 0 else len(t)]
def uniq(xs): return list(dict.fromkeys(x for x in xs if x))
def books(frag):
    # Books named in a source note: ours as 'CODE page' (AoN shows "pg. 1" when it has no page), and whether any book is named.
    ours, named = [], False
    for b, pg in re.findall(r'<i>\s*([^<]*?)(?:\s*pg\.\s*(\d+))?\s*</i>', frag or ''):
        b = html.unescape(b).strip()
        if not b: continue
        named = True
        if ALLP: ours.append(f'{b}|{pg or ""}')
        elif b in BOOK: ours.append(f'{BOOK[b]} {pg}' if pg and pg != '1' else BOOK[b])
    return uniq(ours), named
def source_of(sec):
    m = re.search(r'<b>Source</b>(.*?)(?:<br|<h\d|$)', sec, re.S)
    return books(m.group(1) if m else '')
def clean_name(raw):
    n = re.sub(r" '(s\b)", r"'\1", text(raw).replace('*', '').replace('’', "'").replace('†', '')).strip()
    ty = ''
    m = re.search(r'\s*\(((?:Ex|Su|Sp)(?:\s*(?:or|/|,)\s*(?:Ex|Su|Sp))*)\)\s*$', n)
    if m:
        tags = re.findall(r'Ex|Su|Sp', m.group(1))
        ty = tags[0] if len(tags) == 1 else ''
        n = n[:m.start()].strip()
    n = re.sub(r'\s*\((?:[A-Z]{2,4})\)$', '', n)  # AoN's book tag on a name used twice, "Order of the Beast (ACG)"
    return title_case(n), ty
ORD = r'(\d+)(?:st|nd|rd|th)'
def level_in(s, default=None):
    # The class level a power starts at: "At 8th level", "Starting at 1st level", "When ... reaches 4th level".
    s = text(s)
    m = re.match(r'\s*(?:At|Starting at|Beginning at|Upon reaching|Once (?:she|he|you)[^,.]{0,30}?reach(?:es)?|When [^,.]{0,60}?reach(?:es)?)\s+(?:an? )?' + ORD, s)
    if m: return int(m.group(1))
    first = re.split(r'(?<=\.)\s', s, 1)
    m = re.search(r'\b(?:at|upon reaching|reaches|reach)\s+' + ORD + r'[ -]level', first[0])
    if m: return int(m.group(1))
    # "Your insight grants you an advantage. At 3rd level and every 4 levels thereafter, ..."
    m = re.match(r'At ' + ORD + r' level and every', first[1]) if len(first) > 1 else None
    return int(m.group(1)) if m else default
def paragraphs(h): return [p for p in re.split(r'(?:<br\s*/?>\s*)+|</?p>', h) if p.strip()]
def powers(h, default_lv=1, bold=False):
    # Named abilities, one per paragraph: <i>Name (Su)</i>: text  (bold=True also takes <b>Name</b>: text).
    out = []
    for p in paragraphs(h):
        m = re.match(r'\s*<(%s)>(.*?)</\1>\s*(?:\((?:Ex|Su|Sp)\))?\s*:\s*(.*)' % ('[ib]' if bold else 'i'), p, re.S)
        if not m: continue
        n, ty = clean_name(m.group(2))
        if not n or len(n) > 60: continue
        out.append({'n': n, 'ty': ty, 'lv': level_in(m.group(3), default_lv), 'text': text(m.group(3))})
        PW_LOG.setdefault(n, set()).add(text(m.group(3))[:2500])
    return out
def between(sec, start, end):
    # The html from a bold label to the next given label (powers can have bold names of their own).
    i = sec.find(f'<b>{start}</b>')
    if i < 0: return ''
    j = sec.find(f'<b>{end}</b>', i)
    return re.sub(r'^<b>[^<]*</b>\s*:?', '', sec[i:j if j > 0 else len(sec)])
def fields(sec):
    # Bold labels on detail pages ("Class Skill", "Bonus Spells" ...) with the html up to the next label.
    parts = re.split(r'<b>([^<]{1,80})</b>\s*:?', re.sub(r'<table.*?</table>', ' ', sec, flags=re.S))
    f = {}
    for k, v in zip(parts[1::2], parts[2::2]): f.setdefault(text(k).rstrip(':').strip(), v)
    return f

# ---------- Names the app looks up: spells and feats ----------
def load(p):
    t = read(os.path.join(root, 'data', p))
    return json.loads(t[t.index('export default ') + 15:].rstrip().rstrip(';'))
SPELLS = {e['n'].lower(): e['n'] for e in load('spells.js')}
FEATS = {e['n'].lower(): e['n'] for e in load('feats.js')}
FEATS_NODASH = {k.replace('-', ' '): v for k, v in FEATS.items()}
ROMAN = {'i': 1, 'ii': 2, 'iii': 3, 'iv': 4, 'v': 5, 'vi': 6, 'vii': 7, 'viii': 8, 'ix': 9}
missing_spells, missing_feats = set(), set()
def spell_name(h):
    # AoN's spell page name when linked, else the printed name put in AoN's order ("greater heroism" -> "Heroism, Greater"),
    # without notes like "(reptiles only)"; matched to data/spells.js where it has the spell (also through a misprint).
    m = re.search(r'SpellDisplay\.aspx\?ItemName=([^"&]+)"', h)
    n = re.sub(r'\s+', ' ', text(re.sub(r'<sup>.*?</sup>', '', h))).replace('’', "'").strip(' ,.;*')
    if m and html.unescape(urllib.parse.unquote(m.group(1))).lower() == n.lower(): n = html.unescape(urllib.parse.unquote(m.group(1)))
    n = re.sub(r'\s*\((?!mass\)|greater\)|lesser\))[^)]*\)$', '', n, flags=re.I)
    if n.lower() in SPELLS: return SPELLS[n.lower()]
    if n == n.lower() or n[:1].islower():
        n = n.lower()
        n = re.sub(r'\s*\((mass|greater|lesser)\)$', r', \1', n)
        mm = re.match(r'(mass|greater|lesser) (.+)$', n)
        if mm: n = f'{mm.group(2)}, {mm.group(1)}'
        n = ', '.join(x[:1].upper() + x[1:] for x in title_case(n).split(', '))
        n = re.sub(r'\b([ivx]+)$', lambda x: x.group(1).upper() if x.group(1).lower() in ROMAN else x.group(1), n, flags=re.I)
    for cand in (n, re.sub(r'\b([IVX]+)$', lambda x: str(ROMAN.get(x.group(1).lower(), x.group(1))), n)):
        if cand.lower() in SPELLS: return SPELLS[cand.lower()]
    close = difflib.get_close_matches(n.lower(), list(SPELLS), 1, 0.92)
    if close and abs(len(close[0]) - len(n)) <= 2 and not re.search(r'\b(?:[IVX]+|\d)$', n): return SPELLS[close[0]]
    missing_spells.add(n)
    return n
def spells_by_ord(h, before=True):
    # "1st—<i>x</i>, 2nd—<i>y</i>" (before=True) or "<i>x</i> (3rd), <i>y</i> (5th)" (before=False) -> {"1": "X", ...}
    out = {}
    h = re.sub(r'<i>\s*</i>', '', h.replace('&mdash;', '—').replace('&ndash;', '–'))
    if before:
        for lv, seg in re.findall(ORD + r'\s*[—–-]\s*(.*?)(?=[,;]?\s*\d+(?:st|nd|rd|th)\s*[—–-]|$)', h, re.S):
            m = re.search(r'(?:<a [^>]*>\s*)?<i>.*?</i>(?:\s*</a>)?', seg, re.S)
            nm = m.group(0) if m else re.split(r'\(|<br', seg)[0]
            if text(nm): out.setdefault(str(int(lv)), spell_name(nm))
    else:
        for nm, lv in re.findall(r'((?:<a [^>]*>\s*)?<i>(?:(?!</i>).)*</i>(?:\s*</a>)?)[^(<]*(?:\([^)0-9]*\)\s*(?:</\w+>\s*)*)?\(' + ORD + r'\)', h, re.S):
            out.setdefault(str(int(lv)), spell_name(nm))
    return out
def split_list(s):
    # Commas outside parentheses and brackets.
    out, depth, cur = [], 0, ''
    for ch in s:
        if ch in '([': depth += 1
        if ch in ')]': depth -= 1
        if ch == ',' and depth <= 0: out.append(cur); cur = ''
        else: cur += ch
    return [x.strip() for x in out + [cur] if x.strip()]
def feat_list(h):
    out = []
    items = []
    for f in split_list(text(h).rstrip('.')):
        f = re.sub(r'^(?:and|or)\s+', '', f.strip())
        parts = re.split(r'\s+and\s+', f)
        items += parts if len(parts) > 1 and f.lower() not in FEATS else [f]
    for f in items:
        f = re.sub(r'^(?:and|or)\s+', '', f).strip(' .')
        f = re.sub(r'\*.*$|\s+(?:APG|UM|UC|OA|ISWG|ACG|ARG)$', '', f).strip()
        m = re.fullmatch(r'(Light|Medium|Heavy) Armor Proficiency', f)
        if m: f = 'Armor Proficiency, ' + m.group(1)
        f = {'Greater Fortitude': 'Great Fortitude'}.get(f, f)  # a misprint on one page
        if f.lower().replace('-', ' ') in FEATS_NODASH: out.append(FEATS_NODASH[f.lower().replace('-', ' ')]); continue
        if f.lower() in FEATS: out.append(FEATS[f.lower()]); continue
        base = f.split(' (')[0].strip()
        if base.lower() in FEATS: out.append(FEATS[base.lower()]); continue
        missing_feats.add(f); out.append(f)
    return uniq(out)
def skill_list(h):
    s = text(h).rstrip('.')
    m = re.search(r'\badds?\s+(.*?)\s+to (?:his|her|their|your) (?:list of )?class skills', s)
    if m: s = m.group(1)
    m = re.search(r'\bgains?\s+(.*?)\s+as class skills', s)
    if m: s = m.group(1)
    s = re.sub(r'\s*\((?:Str|Dex|Con|Int|Wis|Cha)\)', '', s)
    out = []
    for x in split_list(re.sub(r',?\s+and\s+', ', ', s)):
        x = re.sub(r'^(?:and|or)\s+', '', x).strip(' .')
        if re.fullmatch(r'all Knowledge skills', x, re.I): x = 'Knowledge (all)'
        x = re.sub(r'\b(Knowledge|Craft|Perform|Profession) \(([^)]*)\)', lambda m: f'{m.group(1)} ({m.group(2).lower()})', x)
        if x: out.append(x[0].upper() + x[1:])
    return uniq(out)

# ---------- Collecting entries ----------
ENT = {}
dropped = {}
def add(k, n, src, txt='', **kw):
    if not src:
        dropped[k] = dropped.get(k, 0) + 1
        return None
    key = (k, n)
    e = ENT.get(key)
    if e:
        e['src'] = uniq(e['src'] + src)
        if kw.get('g') and kw['g'] not in e.get('g', '').split(', '): e['g'] = ', '.join(sorted(filter(None, e.get('g', '').split(', ') + [kw['g']])))
        if kw.get('parent'): e['parent'] = uniq(e.get('parent', []) + kw['parent'])
        return e
    e = {'k': k, 'n': n, 'src': src, 'text': txt}
    e.update({a: b for a, b in kw.items() if b not in (None, '', [], {})})
    ENT[key] = e
    return e
def sentences(s): return re.split(r'(?<=[.!?])\s+(?=[A-Z(])', s)
PRE_RX = re.compile(r'\b(?:to|before|in order to|when)\s+(?:select(?:ing)?|choos(?:e|ing)|tak(?:e|ing)|learn(?:ing)?|gain(?:ing)?|pick(?:ing)?)\s+(?:this|these|it)\b'
                    r'|\bcan(?:not|\'t)? (?:only )?(?:be )?(?:select|selected|taken|chosen)\b', re.I)
def find_pre(txt):
    # The sentences that say who can take an entry: "must be at least 8th level to select this", "(Catfolk Only)".
    keep = []
    m = re.match(r'\s*(\([A-Z][\w-]+(?: [A-Z][\w-]+)? Only\))\s*', txt)
    if m: keep.append(m.group(1)); txt = txt[m.end():]
    for s in sentences(txt):
        if re.match(r'\s*Prerequisites?\s*:', s, re.I) or (re.search(r'\b(must|only|require[sd]?)\b', s, re.I) and PRE_RX.search(s)):
            if re.search(r'meet the prerequisites|need not meet|doesn.t need to meet|prerequisites of', s, re.I): continue
            keep.append(re.sub(r'^\s*Prerequisites?\s*:\s*', '', s).strip())
    return ' '.join(keep)
def pre_level(pre):
    m = re.search(r'\b' + ORD + r'[ -]level\b|\blevel\s+' + ORD + r'?\b|\b(?:\w+) (\d+)(?:st|nd|rd|th)\b', pre)
    if not m: return None
    v = next(g for g in m.groups() if g)
    return int(v)

# ---------- List pages with one span per entry ----------
SPAN_RX = re.compile(r'<h([12]) class="title">(.*?)</h\1>|<span id="MainContent_\w*?LabelName_\d+">(.*?)</span>\s*</td>', re.S)
def entry_parts(s):
    # Returns raw name html, source html and body html of one list entry.
    m = re.match(r'\s*<h2 class="title">(.*?)</h2>(.*)', s, re.S)
    if m:
        rest = m.group(2)
        sm = re.match(r'\s*<b>Source</b>(.*?)(<br\s*/?>|$)(.*)', rest, re.S)
        if sm: return m.group(1), sm.group(1), sm.group(3)
        return m.group(1), '', rest
    m = re.match(r'\s*<([ib])>(.*?)</\1>\s*(\((?:Ex|Su|Sp)\))?\s*(\((?:\s*<a [^>]*>\s*<i>[^<]*</i>\s*</a>\s*,?)+\))?\s*(\[[^\]]*\])?\s*:?(.*)', s, re.S)
    if m: return m.group(2) + (m.group(3) or ''), m.group(4) or '', ((m.group(5) or '') + m.group(6))
    return '', '', s
def list_page(path, kind_of, g_of=lambda h1, h2: h2, page_src=None, special=None, suffix=None):
    t = main(read(path))
    h1 = h2 = ''
    for m in SPAN_RX.finditer(t):
        if m.group(1):
            lvl, h = m.group(1), text(m.group(2))
            if lvl == '1': h1, h2 = h, ''
            elif h != h1: h2 = h
            continue
        raw, srch, body = entry_parts(m.group(3))
        if not raw: continue
        k = kind_of(h1, h2)
        if not k: continue
        n, ty = clean_name(raw)
        if suffix: n = re.sub(suffix, '', n)
        src, named = books(srch)
        if not named and page_src: src = page_src
        txt = text(body)
        e = {'g': g_of(h1, h2), 'ty': ty}
        pre = find_pre(txt)
        if special: special(e, body, txt)
        pre = e.pop('pre', None) or pre
        if pre: e['pre'] = pre
        add(k, n, src, txt, **e)

P = lambda f: os.path.join(d, f)
def hk(mapping, default):
    def f(h1, h2):
        for k, v in mapping.items():
            if h1.lower().startswith(k.lower()): return v
        return default
    return f
G2 = lambda h1, h2: h2 if h2 and h2 != h1 else ''
list_page(P('AlchemistDiscoveries.html'), hk({'Grand Discoveries': 'grand discovery'}, 'discovery'), G2)
list_page(P('RogueTalents.html'), hk({'Advanced Rogue': 'advanced rogue talent'}, 'rogue talent'), G2)
list_page(P('NinjaTricks.html'), hk({'Advanced Ninja': 'master trick'}, 'ninja trick'), G2)
list_page(P('SlayerTalents.html'), hk({'Advanced Slayer': 'advanced slayer talent'}, 'slayer talent'), G2)
list_page(P('InvestigatorTalents.html'), lambda h1, h2: 'investigator talent', G2)
list_page(P('MagusArcana.html'), lambda h1, h2: 'magus arcana', G2)
list_page(P('WitchHexes.html'), hk({'Major Hex': 'major hex', 'Grand Hex': 'grand hex'}, 'hex'), G2)
list_page(P('ShamanHexes.html'), lambda h1, h2: 'shaman hex', G2)

# Master Chymist advanced mutagens (0.83) and Battle Herald inspiring commands (0.84): their class pages print them as
# options of one feature, and data/classes.js (built before this) already has them as optional features, so they are read
# from there.
OPT_KINDS = {'master chymist': ('Master Chymist', 'advanced mutagen', 2), 'battle herald': ('Battle Herald', 'inspiring command', 1)}
def opt_choices():
    p = os.path.join(os.path.dirname(outp), 'classes.js')
    for ck, (cn, kind, lv) in OPT_KINDS.items():
        # Their full rules text: the class features' text the classes build left in the text store.
        full, tp = {}, os.path.join(os.environ.get('HL_TEXT_DIR', ''), 'class_features.jsonl')
        if os.environ.get('HL_TEXT_DIR') and os.path.exists(tp):
            for l in open(tp, encoding='utf-8'):
                x = json.loads(l)
                if x['key'].startswith(cn + '|'): full[x['key'].split('|', 1)[1]] = x['text']
        for line in read(p).split('\n'):
            if not line.startswith('{"k": "%s"' % ck): continue
            e = json.loads(line.rstrip().rstrip(','))
            for f in e.get('features', []):
                m = re.match(r'(.*?)(?:\s*\((Ex|Su|Sp)\))?$', f['n'])
                if f.get('opt'): add(kind, m.group(1), e['src'], full.get(f['n']) or f.get('s', ''), ty=m.group(2), lv=max(lv, (f.get('lv') or [lv])[0]))
opt_choices()
list_page(P('MonkVows.html'), lambda h1, h2: 'vow', G2)
def mercy_lv(e, body, txt): pass
def mercies():
    t = main(read(P('PaladinMercies.html')))
    h2 = ''
    for m in SPAN_RX.finditer(t):
        if m.group(1): h2 = text(m.group(2)); continue
        raw, srch, body = entry_parts(m.group(3))
        n, ty = clean_name(raw)
        lv = re.match(ORD, h2)
        add('mercy', n, books(srch)[0], text(body), ty=ty, lv=int(lv.group(1)) if lv else None)
mercies()
list_page(P('ClericVariantChanneling.html'), lambda h1, h2: 'variant channeling', G2)
list_page(P('WizardArcaneDiscoveries.html'), lambda h1, h2: 'arcane discovery', G2)
list_page(P('VigilanteTalents.html'), hk({'Social': 'social talent'}, 'vigilante talent'),
          lambda h1, h2: h1.split(' - ', 1)[1] if ' - ' in h1 else '')
list_page(P('GunslingerDares.html'), lambda h1, h2: 'dare', G2)
list_page(P('RangerTraps.html'), lambda h1, h2: 'ranger trap', G2)
def masterpiece(e, body, txt):
    f = fields(body)
    if 'Prerequisite' in f: e['pre'] = text(f['Prerequisite']).rstrip('.')
list_page(P('BardMasterpieces.html'), lambda h1, h2: 'masterpiece', G2, special=masterpiece, suffix=r'\s*\([^)]*\)$')
for typ in sorted(os.listdir(P('BarbarianRagePowers'))):
    list_page(P('BarbarianRagePowers/' + typ), lambda h1, h2: 'rage power' if h1.startswith('Skald') else None,
              lambda h1, h2: re.sub(r'\s*Rage Powers$', '', h2))
# Pathfinder Unchained (0.85): the unchained barbarian, monk and rogue choose from lists of their own, and rogue's edge
# picks skills whose unlocks she gains (one entry per skill, its four rank steps in the text).
for typ in sorted(os.listdir(P('BarbarianUnchainedRagePowers'))):
    list_page(P('BarbarianUnchainedRagePowers/' + typ), lambda h1, h2: 'unchained rage power', lambda h1, h2: re.sub(r'\s*Rage Powers$', '', h2))
list_page(P('MonkUCKiPowers.html'), lambda h1, h2: 'ki power', G2)
list_page(P('MonkUCStyleStrikes.html'), lambda h1, h2: 'style strike', G2)
list_page(P('RogueUnchainedTalents.html'), hk({'Advanced Rogue': 'unchained advanced rogue talent'}, 'unchained rogue talent'), G2)
list_page(P('SkillUnlocks.html'), lambda h1, h2: 'skill unlock', lambda h1, h2: '')
# Out of our books (checked, nothing kept): sagas, banners, bloodline mutations.
list_page(P('SkaldSagas.html'), lambda h1, h2: 'saga', G2)
list_page(P('CavalierBanners.html'), lambda h1, h2: 'banner', G2)
list_page(P('BloodlineMutations.html'), lambda h1, h2: 'bloodline mutation', G2)

def curse(e, body, txt):
    ps = []
    for m in re.finditer(r'At ' + ORD + r' level,', txt):
        ps.append({'n': f'{m.group(1)}{"st" if m.group(1) == "1" else "th"} Level', 'lv': int(m.group(1))})
    if ps: e['powers'] = uniq_pw(ps)
def uniq_pw(ps):
    seen, out = set(), []
    for p in ps:
        if (p['n'], p.get('lv')) in seen: continue
        seen.add((p['n'], p.get('lv'))); out.append(p)
    return out
list_page(P('OracleCurses.html'), lambda h1, h2: 'curse', G2, special=curse)
def patron(e, body, txt): e['spells'] = spells_by_ord(body)
list_page(P('WitchPatrons.html'), lambda h1, h2: 'patron', G2, special=patron)
def inquisition(e, body, txt):
    f = fields(body)
    e['powers'] = [{'n': p['n'], 'text': p['text'], 'lv': p['lv']} for p in powers(between(body, 'Granted Powers', 'Domain Spells'), bold=True)]
list_page(P('Inquisitions.html'), lambda h1, h2: 'inquisition', G2, special=inquisition, suffix=r'\s+Inquisition$')
def druid_domain(e, body, txt):
    f = fields(body)
    e['powers'] = [{'n': p['n'], 'text': p['text'], 'lv': p['lv']} for p in powers(between(body, 'Granted Powers', 'Domain Spells'), bold=True)]
    e['spells'] = spells_by_ord(f.get('Domain Spells', ''))
list_page(P('DruidDomains.html'), lambda h1, h2: 'druid domain', G2, special=druid_domain, suffix=r'\s+Domain$')

# Hunter animal foci: one block, entries split by <hr />.
t = main(read(P('HunterAnimalFocus.html')))
for part in re.split(r'<h1 class="title">', t)[1:]:
    head = text(part.split('</h1>')[0])
    for blk in re.split(r'<hr\s*/?>', part):
        blk = re.sub(r'^.*?<span id="MainContent_OutputLabel\w*">', '', blk, flags=re.S)
        raw, srch, body = entry_parts(blk)
        if not raw or not srch: continue
        n, ty = clean_name(raw)
        arch = re.search(r'\[(.*?)\]\s*:', blk, re.S)
        add('animal focus', n, books(srch)[0], text(body.split(']:', 1)[-1] if arch else body), ty=ty,
            g='Specific Archetypes Only' if head.startswith('Specific') else '', pre=text(arch.group(1)) + ' archetype' if arch else '')

# Arcanist exploits: one h2 per exploit; "Strength Greater" marks greater exploits.
t = main(read(P('ArcanistExploits.html')))
for blk in re.split(r'(?=<h2 class="title">)', t)[1:]:
    m = re.match(r'<h2 class="title">(.*?)</h2>(.*)', blk, re.S)
    n, ty = clean_name(m.group(1))
    u = re.search(r'href="(ArcanistExploits\.aspx\?ID=\d+)"', m.group(1))
    f = fields(m.group(2))
    strength = text(f.get('Strength', ''))
    body = re.sub(r'^.*?<b>Strength</b>\s*\w+\s*<br\s*/?>', '', m.group(2), flags=re.S)
    txt = text(body)
    add('greater exploit' if strength.lower().startswith('greater') else 'exploit', n, source_of(m.group(2))[0], txt, ty=ty,
        pre=find_pre(txt), u=u.group(1) if u else '')

# ---------- Detail pages ----------
def detail_files(sub):
    # Pages that show nothing (no title) are left out.
    p = P(sub)
    fs = sorted(f for f in os.listdir(p) if f.endswith('.html')) if os.path.isdir(p) else []
    return [(os.path.join(p, f), urllib.parse.unquote(f[:-5])) for f in fs if '<h1 class="title"' in read(os.path.join(p, f))]
def first_section(t):
    # The page's own entry: up to the next h1 (some pages add an unrelated section from another book below).
    t = main(t)
    j = t.find('<h1 class="title"', 10)
    return t[:j] if j > 0 else t
def h1_name(sec): return clean_name(re.search(r'<h1 class="title">(.*?)</h1>', sec, re.S).group(1))[0]
def after_fields(sec):
    return re.sub(r'^<h1 class="title">.*?</h1>\s*<b>Source</b>.*?<br\s*/?>', '', sec, flags=re.S)

def bloodline_parts(sec, sorcerer=True):
    f = fields(sec)
    e = {}
    if 'Class Skill' in f: e['skill'] = skill_list(f['Class Skill'])[0] if skill_list(f['Class Skill']) else ''
    e['feats'] = feat_list(f.get('Bonus Feats', ''))
    e['spells'] = spells_by_ord(f.get('Bonus Spells', ''), before=False)
    pw = []
    if 'Bloodline Arcana' in f: pw.append({'n': 'Bloodline Arcana', 'lv': 1, 's': ''})
    for p in powers(f.get('Bloodline Powers', '')):
        pw.append({'n': p['n'], 'text': p['text'], 'lv': p['lv'], 's': ''})
    e['powers'] = pw
    return e
BLOOD = {}
for path, nm in detail_files('BloodlineDisplay'):
    sec = first_section(read(path))
    n = re.sub(r'\s+Bloodline$', '', h1_name(sec))
    e = bloodline_parts(sec)
    BLOOD[nm.lower()] = (n, e, sec)
    add('bloodline', n, source_of(sec)[0], text(after_fields(sec)), u='BloodlineDisplay.aspx?ItemName=' + nm, **e)
for path, nm in detail_files('BloodragerBloodlineDisplay'):
    sec = first_section(read(path))
    n = re.sub(r'\s+Bloodline$', '', h1_name(sec))
    add('bloodrager bloodline', n, source_of(sec)[0], text(after_fields(sec)), u='BloodragerBloodlineDisplay.aspx?ItemName=' + nm,
        **bloodline_parts(sec, False))
for path, nm in detail_files('WildbloodedDisplay'):
    # A wildblooded bloodline changes its associated bloodline's arcana and some powers; the rest is the parent's.
    sec = first_section(read(path))
    n = h1_name(sec)
    f = fields(sec)
    par = text(f.get('Associated Bloodline', '')).rstrip('.')
    pn, pe, _ = BLOOD.get(par.lower(), (par, {'feats': [], 'spells': {}, 'powers': []}, ''))
    e = json.loads(json.dumps(pe))
    pw = [p for p in e.get('powers', [])]
    for p in powers(f.get('Bloodline Powers', '')):
        rep = re.search(r'replaces? (?:the )?([\w\' -]+?)(?: bloodline power)?(?: and| ability|\.|,|$)', p['text'])
        if rep:
            pw = [q for q in pw if q['n'].lower() != rep.group(1).lower().strip()]
        if re.search(r'counts as your bloodline arcana', p['text']): pw = [q for q in pw if q['n'] != 'Bloodline Arcana']
        lv = p['lv']
        if lv == 1 and rep:
            old = [q for q in pe.get('powers', []) if q['n'].lower() == rep.group(1).lower().strip()]
            if old and not re.match(r'\s*(At|Starting)', p['text']): lv = old[0]['lv']
        pw.append({'n': p['n'], 'text': p['text'], 'lv': lv, 's': ''})
    e['powers'] = sorted(pw, key=lambda q: (q['lv'], q['n'] != 'Bloodline Arcana'))
    add('bloodline', n, source_of(sec)[0], text(after_fields(sec)), arch='Wildblooded', parent=[pn],
        u='WildbloodedDisplay.aspx?FixedName=' + nm, **e)

# Cleric domains and their subdomains (the domain's spells and powers with the replacements applied).
DRUID_CORE = {'Air', 'Animal', 'Earth', 'Fire', 'Plant', 'Water', 'Weather'}
SUBS = {}
for path, nm in detail_files('DomainDisplay'):
    t = first_section(read(path))
    parts = re.split(r'(?=<h2 class="title">)', t)
    sec = parts[0]
    n = re.sub(r'\s+Domain$', '', h1_name(sec))
    f = fields(sec)
    pw = [{'n': p['n'], 'text': p['text'], 'lv': p['lv']} for p in powers(between(sec, 'Granted Powers', 'Domain Spells'), bold=True)]
    sp = spells_by_ord(f.get('Domain Spells', ''))
    add('domain', n, source_of(sec)[0], text(after_fields(sec)), u='DomainDisplay.aspx?ItemName=' + nm, powers=pw, spells=sp,
        druid=True if n in DRUID_CORE else None)
    for sub in parts[1:]:
        sn = re.sub(r'\s+Subdomain$', '', clean_name(re.search(r'<h2 class="title">(.*?)</h2>', sub, re.S).group(1))[0])
        sf = fields(sub)
        spw = [dict(p) for p in pw]
        rp = powers(sf.get('Replacement Power', '') + sf.get('Replacement Powers', ''))
        intro = text(sf.get('Replacement Power', '') + sf.get('Replacement Powers', ''))
        for p in rp:
            # "replaces the touch of good power of the Good domain or the touch of law power of the Law domain"
            m = [x for x in re.findall(r'the ([\w\' -]+?) power of the (\w+) domain', intro) if x[1].lower() == n.lower()] \
                or re.findall(r'replaces? the ([\w\' -]+?) power()', intro)
            old = m[0][0].lower().strip() if m else ''
            hit = [i for i, q in enumerate(spw) if q['n'].lower() == old]
            lv = p['lv'] if re.match(r'\s*(At|Starting|Beginning)', p['text']) else (spw[hit[0]]['lv'] if hit else p['lv'])
            if hit: spw[hit[0]] = {'n': p['n'], 'text': p['text'], 'lv': lv}
            else: spw.append({'n': p['n'], 'text': p['text'], 'lv': lv})
        ssp = dict(sp)
        ssp.update(spells_by_ord(sf.get('Replacement Domain Spells', '')))
        SUBS.setdefault(sn, []).append((n, sub, spw, ssp))
for sn, lst in SUBS.items():
    for dom, sub, spw, ssp in lst:
        name = f'{sn} ({dom})' if len(lst) > 1 else sn
        add('subdomain', name, source_of(sub)[0], text(re.sub(r'^<h2 class="title">.*?</h2>', '', sub, flags=re.S)), parent=[dom],
            powers=spw, spells=ssp, druid=True if dom in DRUID_CORE and sn != 'Metal' else None,
            u='DomainDisplay.aspx?ItemName=' + dom)

# Oracle mysteries and their revelations.
for path, nm in detail_files('MysteryDisplay'):
    sec = first_section(read(path))
    n = h1_name(sec)
    f = fields(sec)
    src = source_of(sec)[0]
    final = text(f.get('Final Revelation', ''))
    fm = re.match(r'([A-Z][\w\' -]{2,40}?)\s*\((?:Ex|Su|Sp)\)\s*:', final)
    e = add('mystery', n, src, text(after_fields(sec)), u='MysteryDisplay.aspx?ItemName=' + nm,
            skills=skill_list(f.get('Class Skills', '')), spells=spells_by_ord(f.get('Bonus Spells', ''), before=False),
            final=fm.group(1) if fm else '')
    for p in powers(f.get('Revelations', '')):
        pre = find_pre(p['text'])
        add('revelation', p['n'], src, p['text'], ty=p['ty'], parent=[n], pre=pre, lv=pre_level(pre) if pre else None)

# Paladin oaths.
for path, nm in detail_files('OathDisplay'):
    sec = first_section(read(path))
    n = h1_name(sec)
    f = fields(sec)
    pw = []
    for k, v in f.items():
        if k in ('Source', 'Code of Conduct', 'Oath Spells'): continue
        nn, ty = clean_name(k)
        pw.append({'n': nn, 'lv': level_in(v, None)})
    add('oath', n, source_of(sec)[0], text(after_fields(sec)), u='OathDisplay.aspx?FixedName=' + nm, powers=pw,
        spells=spells_by_ord(f.get('Oath Spells', '')), edict=text(f.get('Code of Conduct', '')))

# Shaman spirits, with their spirit hexes as shaman hexes.
for path, nm in detail_files('ShamanSpiritDisplay'):
    sec = first_section(read(path))
    sec = re.split(r'<h2 class="title">', sec)[0]
    n = re.sub(r'\s+Spirit$', '', h1_name(sec))
    f = fields(sec)
    src = source_of(sec)[0]
    hx = powers(f.get('Hexes', ''))
    pw = []
    for lab, lv in (('Spirit Ability', 1), ('Greater Spirit Ability', 8), ('True Spirit Ability', 16)):
        for p in powers(f.get(lab, ''))[:1]: pw.append({'n': p['n'], 'text': p['text'], 'lv': lv})
    if 'Manifestation' in f: pw.append({'n': 'Manifestation', 'lv': 20})
    add('spirit', n, src, text(after_fields(sec)), u='ShamanSpiritDisplay.aspx?ItemName=' + nm, hexes=[p['n'] for p in hx],
        spells=spells_by_ord(f.get('Spirit Magic Spells', '') or f.get('Spirit Magic', ''), before=False), powers=pw)
    for p in hx:
        pre = find_pre(p['text'])
        add('shaman hex', p['n'], src, p['text'], ty=p['ty'], parent=[n], pre=pre, lv=pre_level(pre) if pre else None)

# Warpriest blessings: a minor and a major power.
# A later book's replacement blessing (an h2 below: Cooperation for Community) swaps one of the two powers: it becomes an
# entry of its own, "Community (Cooperation)", with the blessing it replaces as its parent.
for path, nm in detail_files('WarpriestBlessingDisplay'):
    sec, *swaps = re.split(r'<h2 class="title">', first_section(read(path)))
    n = re.sub(r'\s+Blessing$', '', h1_name(sec))
    pw = []
    for k, v in fields(sec).items():
        m = re.match(r'(.*?)\s*\((minor|major)\)', k)
        if m: pw.append({'n': clean_name(m.group(1))[0], 'lv': level_in(v, 1 if m.group(2) == 'minor' else 10)})
    add('blessing', n, source_of(sec)[0], text(after_fields(sec)), u='WarpriestBlessingDisplay.aspx?ItemName=' + nm, powers=pw)
    for sw in swaps:
        m = re.search(r'<i>([^<]*?)\s*\((Minor|Major)\)</i>\s*:(.*)', sw, re.S)
        if not m or 'Replacement Blessing' not in sw: continue
        at = 0 if m.group(2) == 'Minor' else 1
        txt = text(re.split(r'</span>|<div', m.group(3))[0])
        new = [dict(x) for x in pw]
        new[at] = {'n': clean_name(m.group(1))[0], 'lv': pw[at]['lv'], 'text': txt}
        add('blessing', f'{n} ({clean_name(sw.split("</h2>")[0])[0]})', source_of(sw)[0],
            f'As the {n} blessing, except that {new[at]["n"]} replaces {pw[at]["n"]}.\n{new[at]["n"]}: {txt}',
            u='WarpriestBlessingDisplay.aspx?ItemName=' + nm, powers=new, parent=[n])

# Hexes an archetype adds to the shaman's list (Benefactor): its page has them inside one feature.
def archetype_hexes(page, feature, only):
    p = os.path.join(d, '..', 'arch', page)
    t = re.sub(r'(?is).*?<b>' + re.escape(feature) + r'</b>', '', main(read(p)), count=1)
    body = re.split(r'(?i)<b>|<h[123]|</span>', t)[0]
    for m in re.finditer(r'(?s)<i>([^<]+?)(?:\s*\((Ex|Su|Sp)\))?</i>\s*(?:\((Ex|Su|Sp)\))?\s*:\s*(.*?)(?=<br|$)', body):
        add('shaman hex', clean_name(m.group(1))[0], source_of(main(read(p)))[0], text(m.group(4)), ty=m.group(2) or m.group(3), only=only,
            pre=find_pre(text(m.group(4))))
archetype_hexes('a_Shaman_Benefactor.html', 'Benefactor Hexes', 'Benefactor')

# Druidic herbalism: the third nature bond, beside an animal companion and a domain. Its page is plain paragraphs, so the
# three steps (1st, 4th, 7th level) get names of ours.
_h = main(read(P('DruidHerbalism.html')))
_hp = [text(x) for x in re.split(r'(?:<br\s*/?>\s*)+', _h.split('</h1>', 1)[1]) if text(x)][1:]
_at = lambda n: ' '.join(x for x in _hp if re.search(rf'\b[Aa]t {n}th level', x))
_four, _seven = _at(4), _at(7)
_mix = next(x for x in _hp if re.search(r'\b4th level', x) and re.search(r'\b7th level', x))   # one paragraph covers both
_a, _b = _mix[:_mix.index('At 7th level')].strip(), _mix[_mix.index('At 7th level'):].strip()
add('nature bond', 'Druidic Herbalism', ['HH'] if re.search(r'Healer.s Handbook', _h) else [], '\n'.join(_hp), druid=True, u='DruidHerbalism.aspx',
    powers=[{'n': 'Herbal Concoctions', 'lv': 1, 'text': '\n'.join(x for x in _hp if not re.search(r'\b(?:4|7)th level', x))},
            {'n': 'Disguised and Cheaper Concoctions', 'lv': 4, 'text': _four.replace(_mix, _a)},
            {'n': 'Quick and Higher-Level Concoctions', 'lv': 7, 'text': _seven.replace(_mix, _b)}])

# Arcane schools, elemental schools and focused schools (the main school's powers with the replacements applied).
OPP = {'Air': 'Earth', 'Earth': 'Air', 'Fire': 'Water', 'Water': 'Fire', 'Metal': 'Fire', 'Wood': 'Metal', 'Universalist': 'None'}
for path, nm in detail_files('SchoolDisplay'):
    t = first_section(read(path))
    parts = re.split(r'(?=<h2 class="title">)', t)
    sec = parts[0]
    raw = h1_name(sec)
    elem = '(Elemental School)' in raw or 'Elemental School' in raw
    n = re.sub(r'\s*\(Elemental School\)|\s+School$', '', raw)
    pw = [{'n': p['n'], 'text': p['text'], 'lv': p['lv']} for p in powers(sec)]
    add('school', n, source_of(sec)[0], text(after_fields(sec)), u='SchoolDisplay.aspx?ItemName=' + nm, powers=pw,
        g='Elemental' if elem else '', opp=OPP.get(n, ''))
    for sub in parts[1:]:
        sn = re.sub(r'\s+School$', '', clean_name(re.search(r'<h2 class="title">(.*?)</h2>', sub, re.S).group(1))[0])
        sf = fields(sub)
        par = [x.strip() for x in re.split(r',| or | and ', text(sf.get('Associated School', '')).rstrip('.')) if x.strip()]
        intro = text(sf.get('Replacement Powers', '') or sf.get('Replacement Power', ''))
        m = re.search(r'replaces? the (.*?) powers? of', intro)
        olds = [x.strip().lower() for x in re.split(r',|\band\b', m.group(1))] if m else []
        spw = [dict(p) for p in pw]
        for p in powers(sf.get('Replacement Powers', '') or sf.get('Replacement Power', '')):
            hit = [i for i, q in enumerate(spw) if q['n'].lower() in olds]
            lv = p['lv'] if re.match(r'\s*(At|Starting)', p['text']) else (spw[hit[0]]['lv'] if hit else p['lv'])
            if hit: spw[hit[0]] = {'n': p['n'], 'text': p['text'], 'lv': lv}
            else: spw.append({'n': p['n'], 'text': p['text'], 'lv': lv})
        add('school', sn, source_of(sub)[0], text(re.sub(r'^<h2 class="title">.*?</h2>', '', sub, flags=re.S)), parent=par,
            g='Focused', powers=spw, u='SchoolDisplay.aspx?ItemName=' + nm)

# Cavalier/samurai orders.
for path, nm in detail_files('CavalierOrders'):
    t = main(read(path))
    m = re.search(r'<span id="MainContent_\w*?LabelName_\d+">(.*?)</span>\s*</td>', t, re.S)
    if not m: continue
    raw, srch, body = entry_parts(m.group(1))
    n = clean_name(raw)[0]
    f = fields(body)
    pw = [{'n': p['n'], 'text': p['text'], 'lv': p['lv']} for p in powers(f.get('Order Abilities', ''))]
    add('order', n, books(srch)[0], text(body), u='CavalierOrders.aspx?ItemName=' + nm, skills=skill_list(f.get('Skills', '')),
        powers=pw, edict=text(f.get('Edicts', '')))

# Shifter aspects: one page each (the names come from the source pages).
for path, nm in detail_files('ShifterAspects'):
    t = main(read(path))
    m = re.search(r'<span id="MainContent_\w*?LabelName_\d+">(.*?)</span>\s*</td>', t, re.S)
    if not m: continue
    s = m.group(1)
    hm = re.match(r'\s*<h1 class="title">(.*?)</h1>(.*)', s, re.S)
    n = clean_name(re.sub(r'<a [^>]*$', '', hm.group(1)))[0]
    f = fields(hm.group(2))
    body = re.sub(r'^.*?<br\s*/?>', '', hm.group(2), count=1, flags=re.S)
    pw = [{'n': 'Minor Form', 'lv': 1}] if 'Minor Form' in f else []
    if 'Major Form' in f: pw.append({'n': 'Major Form', 'lv': 1})
    add('shifter aspect', n, source_of(hm.group(2))[0], text(body), u='ShifterAspects.aspx?ItemName=' + nm, powers=pw)

# Unique witch patrons (none are from our books).
for path, nm in detail_files('UniquePatronDisplay'):
    sec = first_section(read(path))
    add('patron', h1_name(sec), source_of(sec)[0], text(after_fields(sec)), g='Unique')

# ---------- Class pages ----------
# Antipaladin cruelties: listed in the class text by the level they become available.
t = main(read(P('class_Antipaladin.html')))
src = source_of(t)[0]
i = t.find('Cruelty (Su)')
seg = t[i:t.find('<b>', i + 20)]
for m in re.finditer(r'At ' + ORD + r' level[^<]*?(?:cruelties|following)[^<]*<ul>(.*?)</ul>', seg, re.S):
    for nm, body in re.findall(r'<li><i>(.*?)</i>:\s*(.*?)</li>', m.group(2), re.S):
        txt = text(body)
        add('cruelty', clean_name(nm)[0], src, txt, lv=int(m.group(1)), pre=find_pre(txt) or (re.search(r'[^.]*must have[^.]*\.', txt) or [''])[0])
# Ranger favored enemies and terrains: the two tables in the class text.
t = main(read(P('class_Ranger.html')))
src = source_of(t)[0]
for tb in re.findall(r'<table class="inner">(.*?)</table>', t, re.S):
    cells = [text(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', tb, re.S)]
    if cells and cells[0] == 'Type (Subtype)':
        for c in cells[1:]: add('favored enemy', title_case(c), src, c)
    elif cells and cells[0].startswith('Cold'):
        for c in cells:
            m = re.match(r'(.*?)\s*(?:\((.*)\))?$', c)
            add('favored terrain', title_case(m.group(1)), src, m.group(2) or '')
# Bard versatile performance: the Perform types and their two skills.
t = main(read(P('class_Bard.html')))
src = source_of(t)[0]
m = re.search(r'types of Perform and their associated skills are:(.*?)\.\s*<', t, re.S)
for nm, sk in re.findall(r'([A-Z][A-Za-z ]+?) \(([^)]*)\)', text(m.group(1))):
    nm = re.sub(r'^and ', '', nm.strip())
    if nm in ('Percussion', 'String', 'Wind'): nm += ' Instruments'
    add('versatile performance', nm, src, f'Perform ({nm.lower()}) in place of {sk}', skills=[x.strip() for x in sk.split(',')])

# ---------- Fighter weapon groups: books from the source pages ----------
SRCPAGES = {}
for f in sorted(os.listdir(d)):
    if not (f.startswith('src_') and f.endswith('.html')): continue
    t = read(P(f))
    bk = [v for k, v in BOOK.items() if re.sub(r'\W+', '_', k) == f[4:-5]][0]
    for m in re.finditer(r'<h2 class="title">([^<\[]*)\[\d+\]', t):
        seg = t[m.end():t.find('<h2', m.end())]
        SRCPAGES.setdefault(m.group(1).strip(), {}).setdefault(bk, []).extend(html.unescape(x) for x in re.findall(r'<a href="[^"]*">([^<]*)</a>', seg))
t = main(read(P('FighterWeapons.html')))
for g, weapons in re.findall(r'<h2 class="title">(.*?)</h2>(.*?)(?=<h2|$)', t, re.S):
    g = text(g)
    bks = sorted({bk for bk, items in SRCPAGES.get('Weapon Groups', {}).items() if any(x.endswith(f'({g})') for x in items)}, key=ORDER.index)
    # Weapon groups the Core Rulebook defines are not on its source page; the later ones are (Ultimate Equipment, Wilderness).
    if g in ('Firearms', 'Siege Engines', 'Tribal'): src = bks
    else: src = ['Core']
    add('weapon group', g, src, text(weapons))

# ---------- Checks against the books' source pages ----------
CHECK = {'Barbarian Rage Powers': 'rage power', 'Rogue Talents': ('rogue talent', 'advanced rogue talent'), 'Witch Hexes': ('hex', 'major hex', 'grand hex'),
         'Alchemist Discoveries': ('discovery', 'grand discovery'), 'Oracle Curses': 'curse', 'Oracle Mysteries': 'mystery', 'Sorcerer Bloodlines': 'bloodline',
         'Bloodrager Bloodlines': 'bloodrager bloodline', 'Cleric Domains': 'domain', 'Druid Domains': 'druid domain', 'Subdomains': 'subdomain',
         'Arcane Schools': 'school', 'Arcane Focused Schools': 'school', 'Cavalier Orders': 'order', 'Shaman Spirits': 'spirit', 'Shaman Hexes': 'shaman hex',
         'Paladin Mercies': 'mercy', 'Ninja Tricks': ('ninja trick', 'master trick'), 'Slayer Talents': ('slayer talent', 'advanced slayer talent'),
         'Investigator Talents': 'investigator talent', 'Warpriest Blessings': 'blessing', 'Shifter Aspects': 'shifter aspect',
         'Hunter Animal Focuses': 'animal focus', 'Witch Patrons': 'patron', 'Inquisitions': 'inquisition', 'Vigilante Talents': ('vigilante talent', 'social talent'),
         'Bard Masterpieces': 'masterpiece', 'Arcane Discoveries': 'arcane discovery', 'Monk Vows': 'vow', 'Variant Channeling': 'variant channeling',
         'Ranger Traps': 'ranger trap', 'Paladin Oaths': 'oath', 'Magus Arcana': 'magus arcana', 'Arcanist Exploits': ('exploit', 'greater exploit'),
         'Wild Bloodlines': 'bloodline', 'Gunslinger Dares': 'dare'}
def norm(s): return re.sub(r'[^a-z0-9]', '', re.sub(r'\*|\s*\((?:ex|su|sp)(?: or (?:ex|su|sp))?\)|\s*(?:subdomain|domain|school|bloodline|inquisition|spirit|blessing)\b', '', re.sub(r'\s*\([A-Z]{2,4}\)$', '', s).lower().replace('’', "'")))
problems = []
if ALLP:
    with open(ALLP, 'w', encoding='utf-8', newline='\n') as f:
        for (k, n), e in sorted(ENT.items()):
            lv = e.get('lv') or (pre_level(e['pre']) if e.get('pre') else None)
            f.write(json.dumps({'k': k, 'n': n, 'ty': e.get('ty', ''), 'src': e['src'], 'lv': lv, 'pre': e.get('pre', ''), 'g': e.get('g', ''),
                                'parent': e.get('parent', []), 'u': e.get('u', ''), 'text': e.get('text', '')}, ensure_ascii=False) + '\n')
    print('all books:', len(ENT), 'entries;', len({s.split('|')[0] for e in ENT.values() for s in e['src']}), 'books')
    sys.exit(0)
have = {}
for (k, n), e in ENT.items(): have.setdefault(k, {})[norm(n)] = e
for cat, kinds in CHECK.items():
    kinds = kinds if isinstance(kinds, tuple) else (kinds,)
    for bk, items in SRCPAGES.get(cat, {}).items():
        for x in items:
            if x.startswith(('Site Owner', 'Email Spam')): continue
            nx = norm(re.sub(r'\s*\((?:Act|Comedy|Dance|Keyboard|Oratory|Percussion|Sing|String|Wind)[^)]*\)$', '', x))
            hit = [have[k][nx] for k in kinds if nx in have.get(k, {})]
            if not hit: problems.append(f'{cat}: "{x}" ({bk}) not built')
            elif not any(s.split()[0] == bk for h in hit for s in h['src']): problems.append(f'{cat}: "{x}" listed in {bk}, built with {hit[0]["src"]}')

# ---------- Output ----------
for e in ENT.values():
    if e.get('pre') and 'lv' not in e:
        lv = pre_level(e['pre'])
        if lv: e['lv'] = lv
    if e.get('pre'):
        # Other entries of the same kind named in the prerequisite ("Beast Totem, Lesser" is printed "lesser beast totem"),
        # longest names first; a name followed by "feat" is the feat, not the entry.
        others = []
        for (k, x) in ENT:
            if k != e['k'] or x == e['n'] or x.lower() == 'feat': continue
            forms = {x.lower()}
            m = re.match(r'(.*), (greater|lesser|improved)$', x.lower())
            if m: forms.add(f'{m.group(2)} {m.group(1)}')
            if x.lower().endswith('ued'): forms.add(x.lower()[:-1])
            others += [(f, x) for f in forms]
        low, req = e['pre'].lower(), []
        for f, x in sorted(others, key=lambda p: (-len(p[0]), p[0])):
            rx = r'\b' + re.escape(f) + r'\b(?!\s+(?:combat\s+)?feat)'
            if re.search(rx, low):
                req.append(x); low = re.sub(rx, ' ', low)
        if req: e['req'] = sorted(req)
sums = {}
if os.path.exists(sump):
    for line in open(sump, encoding='utf-8'):
        p = line.rstrip('\n').split('\t')
        if len(p) >= 3: sums[(p[0].strip(), p[1].strip())] = p[2].strip()
FIELDS = ['k', 'n', 'ty', 'arch', 'only', 'g', 'parent', 'src', 'lv', 'pre', 'req', 'druid', 'skill', 'skills', 'feats', 'spells', 'hexes', 'powers',
          'final', 'opp', 'edict', 's', 'u']
out, missing = [], 0
for key in sorted(ENT, key=lambda x: (x[0], x[1].lower(), x[1])):
    e = ENT[key]
    e['src'] = sorted(e['src'], key=lambda s: (ORDER.index(s.split()[0]), s))
    e['s'] = sums.get((e['n'], e['k']), '')
    if not e['s']: missing += 1
    textstore.add('choices', f"{e['k']}|{e['n']}", e['n'], e.get('text', ''), k=e['k'], parent=sorted(e.get('parent', [])), src=e['src'])
    for pw in e.get('powers', []):
        textstore.add('powers', f"{e['k']}|{e['n']}|{pw['n']}", pw['n'], pw.pop('text', ''), k=e['k'], parent=e['n'], lv=pw.get('lv'))
    if 'powers' in e: e['powers'] = [{a: b for a, b in pw.items() if b is not None} for pw in e['powers']]
    o = {f: e[f] for f in FIELDS if f in e and e[f] not in (None, '', [], {})}
    if 'parent' in o: o['parent'] = sorted(o['parent'])
    o['s'] = e['s']
    out.append(o)
# Spell names as data/spells.js writes them: Summon Monster V → Summon Monster 5, Heroism, Greater ↔ Greater Heroism.
ROMAN = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6, 'VII': 7, 'VIII': 8, 'IX': 9}
def spell_name(n):
    if n.lower() in SPELLS: return SPELLS[n.lower()]
    m = re.match(r'^(.*) (I|II|III|IV|V|VI|VII|VIII|IX)$', n)
    tries = [f'{m.group(1)} {ROMAN[m.group(2)]}'] if m else []
    m = re.match(r'^(.*), (Greater|Lesser|Mass|Communal)$', n)
    if m: tries.append(f'{m.group(2)} {m.group(1)}')
    m = re.match(r'^(Greater|Lesser|Mass|Communal) (.*)$', n)
    if m: tries.append(f'{m.group(2)}, {m.group(1)}')
    return next((SPELLS[t.lower()] for t in tries if t.lower() in SPELLS), n)
for o in out:
    if o.get('spells'): o['spells'] = {k: spell_name(v) for k, v in o['spells'].items()}
# Roll data (tools/power_rolls.tsv, format in tools/power_rolls.md): 'Name' or 'Name#class' → r on the power, revelation, hex or exploit.
ROLLS = {}
rp = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'power_rolls.tsv')
if os.path.exists(rp):
    for ln in open(rp, encoding='utf-8'):
        if not ln.strip() or ln.startswith('#'): continue
        k, js = ln.rstrip('\n').split('\t', 1)
        ROLLS[k.strip().lower()] = json.loads(js)
OWNER = {'domain': 'cleric', 'subdomain': 'cleric', 'druid domain': 'druid', 'inquisition': 'inquisitor', 'bloodline': 'sorcerer',
         'bloodrager bloodline': 'bloodrager', 'school': 'wizard', 'spirit': 'shaman', 'blessing': 'warpriest', 'order': 'cavalier',
         'oath': 'paladin', 'mystery': 'oracle', 'patron': 'witch', 'revelation': 'oracle', 'shaman hex': 'shaman', 'hex': 'witch',
         'major hex': 'witch', 'grand hex': 'witch', 'exploit': 'arcanist', 'greater exploit': 'arcanist'}
def roll_for(n, kind):
    return ROLLS.get(f'{n.lower()}#{OWNER.get(kind, "")}') or ROLLS.get(n.lower())
used_rolls = set()
for o in out:
    for pw in o.get('powers', []):
        r = roll_for(pw['n'], o['k'])
        if r: pw['r'] = r; used_rolls.add(pw['n'].lower())
    if o['k'] in ('revelation', 'shaman hex', 'hex', 'major hex', 'grand hex', 'exploit', 'greater exploit'):
        r = roll_for(o['n'], o['k'])
        if r: o['r'] = r; used_rolls.add(o['n'].lower())
FIELDS.append('r')
print('roll data:', len(ROLLS), 'lines;', sum(1 for o in out for pw in o.get('powers', []) if pw.get('r')), 'powers and',
      sum(1 for o in out if o.get('r')), 'choices roll; lines that matched nothing:', sorted(k for k in ROLLS if k.split('#')[0] not in used_rolls))
with open(outp, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Class choices from the Pathfinder RPG Core Rulebook, Advanced Player\'s Guide, Advanced Class Guide, Advanced Race Guide and the Ultimate books:\n')
    f.write('// rage powers, talents, hexes, discoveries, bloodlines, domains, mysteries, orders, spirits, schools and the rest.\n')
    f.write('// Open Game Content; see OGL.txt. Names, books, levels and prerequisites from the Archives of Nethys pages; s is our own summary.\n')
    f.write('// k kind, n name, ty Ex/Su/Sp, arch Wildblooded, g group on the list page, parent mystery/domain/spirit/school/bloodline it belongs to,\n')
    f.write('// src books, lv lowest class level, pre prerequisites as printed, req entries of the same kind it needs, druid also open to druids,\n')
    f.write('// skill/skills class skills (or a Perform type\'s skills), feats bonus feats, spells {level: spell}, hexes spirit hexes,\n')
    f.write('// powers [{n, lv, r?}], final final revelation, opp opposition school, edict code or edicts, s summary, u page,\n')
    f.write('// r roll data (tools/power_rolls.tsv, format in tools/power_rolls.md) on powers, revelations, hexes and exploits.\n')
    f.write('export default [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in out) + '\n];\n')
counts = {}
for o in out: counts[o['k']] = counts.get(o['k'], 0) + 1
print('entries', len(out), 'without a summary yet', missing)
for k in sorted(counts): print(f'  {k}: {counts[k]}')
if dropped: print('dropped (no book of ours):', ', '.join(f'{k} {v}' for k, v in sorted(dropped.items())))
nospell, nofeat = set(), set()
for o in out:
    for sp in list(o.get('spells', {}).values()):
        if sp.lower() not in SPELLS: nospell.add(sp)
    for ft in o.get('feats', []):
        if ft.lower() not in FEATS: nofeat.add(f"{ft} ({o['n']})")
print('spell names not in data/spells.js:', len(nospell), '| feat names not in data/feats.js:', sorted(nofeat))
if problems: print('source page checks:', len(problems)); [print('  ' + p) for p in problems]
if dumpp:
    with open(dumpp, 'w', encoding='utf-8', newline='\n') as f:
        for key in sorted(ENT, key=lambda x: (x[0], x[1].lower(), x[1])):
            e = ENT[key]
            f.write(json.dumps({'k': e['k'], 'n': e['n'], 'src': e['src'], 'pre': e.get('pre', ''), 'parent': e.get('parent', []),
                                'text': e.get('text', '')[:3000]}, ensure_ascii=False) + '\n')
if powp:
    with open(powp, 'w', encoding='utf-8', newline='\n') as f:
        for n in sorted(PW_LOG, key=str.lower):
            for t in sorted(PW_LOG[n]): f.write(json.dumps({'n': n, 'text': t}, ensure_ascii=False) + '\n')
