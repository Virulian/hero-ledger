# Usage: python -I -X utf8 tools/build_all.py [--fetch] [--only name,name] [--src folder]
# Rebuilds every data/*.js table from the downloaded pages, in the order they depend on each other.
# Pages live outside the repo (never committed): ../hero-ledger-sources/aon next to this project, or --src.
# --fetch first runs the fetchers, which only download pages they don't have yet (a new book in tools/books.json
# brings its new pages). The builders also fill the rules-text store; then tools/extract_attrs.py reads the standard
# attributes from it (tools/attributes.md), tools/ship_rules.py writes data/text/*.js for the app and tools/audit.py checks.
import os, sys, subprocess, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import books
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
args = sys.argv[1:]
def opt(name, default=None):
    return args[args.index(name) + 1] if name in args else default
SRC = os.path.abspath(opt('--src', os.path.join(ROOT, '..', 'hero-ledger-sources', 'aon')))
ONLY = set(filter(None, (opt('--only', '') or '').split(',')))
if not os.path.isdir(SRC): sys.exit(f'No downloaded pages at {SRC} (use --src).')
TEXT = os.path.join(os.path.dirname(SRC), 'text')   # the rules-text store: <table>.jsonl (tools/textstore.py)
S = lambda d: os.path.join(SRC, d)
T = lambda f: os.path.join(HERE, f)
D = lambda f: os.path.join(ROOT, 'data', f)

FETCH = [
    ('weapons', ['fetch_weapons.py', S('raw')]),
    ('races', ['fetch_races.py', S('races')]),
    ('feats', ['fetch_feats.py', S('feats')]),
    ('spells', ['fetch_spells.py', S('feats'), S('spells')]),
    ('items', ['fetch_items.py', S('feats'), S('items')]),
    ('traits', ['fetch_traits.py', S('traits')]),
    ('classes', ['fetch_classes.py', S('classes')]),
    ('prestige', ['fetch_prestige.py', S('prc')]),
    ('archetypes', ['fetch_archetypes.py', S('classes'), S('arch')]),
    ('choices', ['fetch_choices.py', S('choices')]),
    ('companions', ['fetch_companions.py', S('comp')]),
    ('eidolon', ['fetch_eidolon.py', S('eid')]),
    ('details', ['fetch_details.py', S('feats'), S('details')]),
]
BUILD = [
    ('weapons', ['build_weapons.py', S('raw'), D('weapons.js')]),
    ('races', ['build_races.py', S('races'), D('races.js'), T('race_summaries.tsv')]),
    ('feats', ['build_feats.py', S('feats'), D('feats.js'), T('feat_summaries.tsv')]),
    ('spells', ['build_spells.py', S('spells'), D('spells.js'), T('spell_summaries.tsv')]),
    ('items', ['build_items.py', S('feats'), S('items'), D('items.js'), T('item_summaries.tsv')]),
    ('arms', ['build_arms.py', S('items'), D('arms.js'), T('arms_summaries.tsv')]),
    ('traits', ['build_traits.py', S('traits'), D('traits.js'), T('trait_summaries.tsv')]),
    ('classes', ['build_classes.py', S('classes'), D('classes.js'), T('class_summaries.tsv'), T('favored_summaries.tsv'),
                 '--prestige', S('prc'), T('prestige_requirements.tsv')]),
    ('archetypes', ['build_archetypes.py', S('arch'), D('classes.js'), D('archetypes.js'), T('archetype_summaries.tsv')]),
    ('choices', ['build_choices.py', S('choices'), D('choices.js'), T('choice_summaries.tsv')]),
    ('choices', ['build_choice_fx.py']),
    ('choices', ['build_ally_fx.py']),
    ('companions', ['build_companions.py', S('comp'), D('companions.js')]),
    ('eidolon', ['build_eidolon.py', S('eid'), D('eidolon.js')]),
    ('deities', ['build_deities.py', S('details'), D('deities.js')]),
]
AFTER = [('attrs', ['extract_attrs.py', TEXT]), ('rulestext', ['ship_rules.py', TEXT]), ('audit', ['audit.py', SRC])]

def run(name, cmd):
    if ONLY and name not in ONLY: return
    if not os.path.exists(T(cmd[0])): return
    t = time.time()
    env = {**os.environ, 'HL_TEXT_DIR': TEXT, 'HL_DETAILS_DIR': S('details')}
    r = subprocess.run([sys.executable, '-I', '-X', 'utf8', T(cmd[0])] + cmd[1:], cwd=ROOT, capture_output=True, text=True, encoding='utf-8', env=env)
    out = (r.stdout + r.stderr).strip().splitlines()
    print(f'{name:<11} {"ok " if r.returncode == 0 else "FAILED"} {time.time() - t:5.1f}s  {out[-1][:150] if out else ""}', flush=True)
    if r.returncode: print('\n'.join(out[-15:])); sys.exit(1)

if '--fetch' in args:
    for n, c in FETCH: run(n, c)
if "--fetch" in args: print("ogl", "updated" if books.write_ogl() else "unchanged")
for n, c in BUILD: run(n, c)
for n, c in AFTER: run(n, c)
