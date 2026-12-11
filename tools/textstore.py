# The rules-text store: every builder hands it the full rules text of each entry it builds, under the same key it
# uses for summaries (so text, summary and table row line up). tools/build_all.py sets HL_TEXT_DIR; the builders then
# write <HL_TEXT_DIR>/<table>.jsonl, one {"key", "n", "text", ...} per line. Without HL_TEXT_DIR nothing is written.
import os, json, atexit, re, html
_dir = os.environ.get('HL_TEXT_DIR', '')
_rows = {}
def clean(s):
    """Page HTML → plain text, keeping paragraph breaks as blank lines and list items on their own lines."""
    s = re.sub(r'(?i)<br\s*/?>|</p>|</li>|</h\d>|</tr>', '\n', s)
    s = re.sub(r'(?i)<li[^>]*>', '\n• ', s)
    s = html.unescape(re.sub(r'<[^>]+>', ' ', s))
    s = re.sub(r'[ \t\xa0]+', ' ', s)
    s = re.sub(r' *\n *', '\n', s)
    return re.sub(r'\n{3,}', '\n\n', s).strip()
def add(table, key, name, text, **extra):
    if not _dir or not text: return
    row = {'key': key, 'n': name, 'text': text.strip(), **{k: v for k, v in extra.items() if v not in (None, '', [], {})}}
    _rows.setdefault(table, {})[key] = row
def _write():
    if not _dir: return
    os.makedirs(_dir, exist_ok=True)
    for table, rows in _rows.items():
        with open(os.path.join(_dir, table + '.jsonl'), 'w', encoding='utf-8', newline='\n') as f:
            for k in sorted(rows, key=str.lower): f.write(json.dumps(rows[k], ensure_ascii=False) + '\n')
atexit.register(_write)

# Detail pages from tools/fetch_details.py (<HL_DETAILS_DIR>/<kind>/<name>.html): the rules text under the title and
# Source line, as plain text with paragraph breaks. '' when the page isn't downloaded (yet).
_details = os.environ.get('HL_DETAILS_DIR', '')
def detail(kind, name):
    if not _details: return ''
    p = os.path.join(_details, kind, ''.join(ch if ch.isalnum() else '_' for ch in name) + '.html')
    if not os.path.exists(p): return ''
    t = open(p, encoding='utf-8', errors='replace').read()
    i = t.find('<h1 class="title"')
    if i < 0: return ''
    j = t.find('<div class="footer"', i)
    body = t[i:j if j > 0 else None]
    body = re.sub(r'(?s)<h1 class="title">.*?</h1>', '', body, count=1)
    body = re.sub(r'(?s)^\s*<b>Source</b>.*?<br\s*/?>', '', body, count=1)
    body = re.sub(r'(?s)<script.*?</script>|<style.*?</style>', '', body)
    return clean(body)
