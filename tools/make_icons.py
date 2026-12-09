"""Draw the app icons: a ledger book with a twenty-sided-die face on the cover.
Run: python tools/make_icons.py  (needs Pillow)"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (22, 25, 34)
BLUE = (106, 174, 255)
BLUE_DARK = (40, 92, 170)
ORANGE = (255, 166, 77)
PAPER = (235, 232, 225)


def draw(size, maskable=False, rounded=True):
    s = size * 4  # draw large, then shrink for smooth edges
    img = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if maskable or not rounded:
        d.rectangle([0, 0, s, s], fill=BG)
    else:
        d.rounded_rectangle([0, 0, s - 1, s - 1], radius=int(s * 0.22), fill=BG)
    scale = 0.62 if maskable else 0.78  # maskable keeps art inside the safe circle
    w = s * scale
    x0, y0 = (s - w) / 2, (s - w) / 2
    u = w / 100.0

    def P(x, y):
        return (x0 + x * u, y0 + y * u)

    # Book: pages edge, cover, spine band
    d.rounded_rectangle([*P(18, 10), *P(86, 92)], radius=int(6 * u), fill=PAPER)
    d.rounded_rectangle([*P(12, 6), *P(80, 88)], radius=int(6 * u), fill=BLUE_DARK)
    d.rectangle([*P(12, 6), *P(22, 88)], fill=(30, 70, 135))
    # Ribbon bookmark
    d.polygon([P(64, 84), P(72, 84), P(72, 98), P(68, 94), P(64, 98)], fill=ORANGE)
    # d20 face: hexagon outline with inner triangle facets
    cx, cy, r = 51, 46, 24
    import math
    hexpts = [P(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for a in range(-90, 270, 60)]
    d.polygon(hexpts, fill=BLUE)
    tri = [P(cx, cy - r * 0.55), P(cx + r * 0.62, cy + r * 0.42), P(cx - r * 0.62, cy + r * 0.42)]
    d.polygon(tri, fill=(150, 200, 255))
    line = max(2, int(2.2 * u))
    links = [[0], [0, 1], [1], [1, 2], [2], [2, 0]]  # hex corner -> triangle corners
    for h, ts in zip(hexpts, links):
        for t in ts:
            d.line([h, tri[t]], fill=BLUE_DARK, width=line)
    d.polygon(tri, outline=BLUE_DARK, width=line)
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
draw(192).save(OUT / "icon-192.png")
draw(512).save(OUT / "icon-512.png")
draw(512, maskable=True).save(OUT / "maskable-512.png")
draw(180, rounded=False).save(OUT / "apple-touch-icon.png")
draw(32).save(OUT / "favicon-32.png")
print("icons written to", OUT)
