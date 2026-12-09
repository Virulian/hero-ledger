"""Set the app version in app.js and sw.js so installed phones pick up the update.
Run: python tools/bump.py 0.2.0"""
import re
import sys
from pathlib import Path

root = Path(__file__).resolve().parent.parent
if len(sys.argv) != 2 or not re.fullmatch(r"\d+\.\d+\.\d+", sys.argv[1]):
    sys.exit("usage: python tools/bump.py X.Y.Z")
v = sys.argv[1]
for name, pattern in (("app.js", r"const APP_VERSION = '[^']*';"), ("sw.js", r"const VERSION = '[^']*';")):
    p = root / name
    text = p.read_text(encoding="utf-8")
    new = re.sub(pattern, pattern.split(" = ")[0] + f" = '{v}';", text, count=1)
    if new == text:
        sys.exit(f"version line not found or unchanged in {name}")
    p.write_text(new, encoding="utf-8")
print("version set to", v)
