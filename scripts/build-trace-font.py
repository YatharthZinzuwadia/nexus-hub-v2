"""
Builds the NexusHub Trace typeface from lib/type/trace-glyphs.json.

Every glyph is a set of centre lines that only run at 0, 45 and 90 degrees,
the way copper is routed on a board. This script strokes those lines with
square ends and mitred corners (one stroke width per weight) and writes WOFF2 files. The same
JSON feeds <TraceText>, which draws the letters on as live strokes.

Run:  pip install fonttools brotli shapely && python scripts/build-trace-font.py
"""

import json
from pathlib import Path

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely.geometry import LineString, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parent.parent
GLYPHS = json.loads((ROOT / "lib/type/trace-glyphs.json").read_text())
OUT = ROOT / "public/fonts"
WEIGHTS = {"Light": (300, 44), "Regular": (400, 62), "Bold": (700, 92)}
SIDE = 46  # white space between a glyph's edge and its advance


def outline(lines, stroke):
    """Stroke the centre lines, inset so the caps still sit on the baseline."""
    k = (700 - stroke) / 700
    half = stroke / 2
    parts = []
    for line in lines:
        pts = [(x + SIDE + half, y * k + half) for x, y in line]
        dot = all(p == pts[0] for p in pts)
        # Dots are a touch bigger than the stroke so they hold their own
        x, y = pts[0]
        r = half * 1.2
        parts.append(box(x - r, y - r, x + r, y + r) if dot else LineString(pts).buffer(half, cap_style="flat", join_style="mitre", mitre_limit=3))
    shape = unary_union(parts).simplify(0.4)
    return shape.geoms if shape.geom_type == "MultiPolygon" else [shape]


def draw(polys):
    pen = TTGlyphPen(None)
    for poly in polys:
        poly = orient(poly, -1)
        for ring in [poly.exterior, *poly.interiors]:
            pts = [(round(x), round(y)) for x, y in ring.coords[:-1]]
            pen.moveTo(pts[0])
            for p in pts[1:]:
                pen.lineTo(p)
            pen.closePath()
    return pen.glyph()


OUT.mkdir(parents=True, exist_ok=True)
for name, (weight, stroke) in WEIGHTS.items():
    order = [".notdef", "space"] + [f"u{ord(c):04X}" for c in GLYPHS]
    empty = TTGlyphPen(None).glyph()
    glyphs = {".notdef": empty, "space": empty}
    metrics = {".notdef": (500, 0), "space": (280, 0)}
    for char, (width, *lines) in GLYPHS.items():
        g = f"u{ord(char):04X}"
        glyphs[g] = draw(outline(lines, stroke))
        metrics[g] = (width + stroke + SIDE * 2, 0)
    fb = FontBuilder(1000, isTTF=True)
    fb.setupGlyphOrder(order)
    fb.setupCharacterMap({32: "space", 160: "space", **{ord(c): f"u{ord(c):04X}" for c in GLYPHS}})
    fb.setupGlyf(glyphs)
    glyf = fb.font["glyf"]
    fb.setupHorizontalMetrics({g: (w, glyf[g].xMin if hasattr(glyf[g], "xMin") else 0) for g, (w, _) in metrics.items()})
    fb.setupHorizontalHeader(ascent=900, descent=-260)
    fb.setupNameTable({"familyName": "NexusHub Trace", "styleName": name})
    fb.setupOS2(sTypoAscender=900, sTypoDescender=-260, usWinAscent=900, usWinDescent=260, usWeightClass=weight, sCapHeight=700, sxHeight=500)
    fb.setupPost()
    fb.font.flavor = "woff2"
    path = OUT / f"nexushub-trace-{weight}.woff2"
    fb.save(path)
    print(path.name, path.stat().st_size)
