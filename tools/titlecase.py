# Title case for names of things from the books, the same rules as titleCase() in rules.js:
# small words stay lower except first ("Bag of Holding", "Bec de Corbin"), and so do units ("Canvas (sq. yd.)").
import re
SMALL_WORDS = {'a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'from', 'in', 'into', 'of', 'on', 'or', 'the', 'to', 'vs', 'with', 'nor',
               'per', 'than', 'via', 'de', 'du', 'des', 'la', 'le', 'en', 'y'}
KEEP_LOWER = {'sq', 'yd', 'mi', 'ft', 'lb', 'lbs', 'gp', 'sp', 'cp', 'oz', 'x'}
def _cap(p, first):
    if not p or not p[0].islower() or p in KEEP_LOWER or (not first and p in SMALL_WORDS): return p
    return p[0].upper() + p[1:]
def title_case(name):
    first, out = True, []
    for tok in str(name or '').split(' '):
        pre, word, post = re.match(r'^([(\["“]*)(.*?)([)\]"”,:;.!?]*)$', tok, re.S).groups()
        if pre: first = True
        parts = re.split(r'([-/])', word)
        out.append(pre + ''.join(x if i % 2 else _cap(x, i == 0 and first) for i, x in enumerate(parts)) + post)
        first = post.endswith(':')
    return ' '.join(out)
