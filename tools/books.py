# The books Hero Ledger covers, from tools/books.json: the one list every fetch and build script uses.
# Adding a book: add its entry there (short code, the name aonprd.com prints, its OGL Section 15 line), then run
# python -I -X utf8 tools/build_all.py --fetch
import os, json
_here = os.path.dirname(os.path.abspath(__file__))
_data = json.load(open(os.path.join(_here, 'books.json'), encoding='utf-8'))
BOOKS = _data['books']
ALSO_OGL = _data.get('also_ogl', [])                   # Section 15 lines of books we took a single entry from
ORDER = [b['short'] for b in BOOKS]                    # Core, APG, … in display order
NAMES = [b['aon'] for b in BOOKS]                      # 'PRPG Core Rulebook', "Advanced Player's Guide", …
LONG = {b['aon']: b['short'] for b in BOOKS}           # aon name → short code
LONG['Core Rulebook'] = 'Core'                         # how the weapon tables print it
def stem(name): return ''.join(ch if ch.isalnum() else '_' for ch in name)   # file name part: Advanced_Player_s_Guide

def write_ogl(path=os.path.join(os.path.dirname(_here), 'OGL.txt')):
    """Rewrite the book lines of OGL.txt's Section 15 from books.json; everything around them stays as it is."""
    old = open(path, encoding='utf-8').read()
    lines = old.split('\n')
    book = [i for i, l in enumerate(lines) if (l.startswith('Pathfinder Roleplaying Game ') or l.startswith('Pathfinder RPG ') or l.startswith('Pathfinder Player Companion: '))
            and not l.startswith('Pathfinder Roleplaying Game Reference Document')]
    a, b = book[0], book[-1]
    block = [x for bk in BOOKS for x in (bk['ogl'], '')] + [x for o in ALSO_OGL for x in (o, '')]
    block = block[:-1]
    new = '\n'.join(lines[:a] + block + lines[b + 1:])
    if new == old: return False
    open(path, 'w', encoding='utf-8', newline='\n').write(new)
    return True
