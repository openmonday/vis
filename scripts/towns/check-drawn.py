"""Measures how the drawn buildings sit on a town (the output of check-drawn.mjs): the share of drawn ground outside
the real outlines, on the roads (drawn, and for the real outlines), and the pairs of buildings that overlap by more
than 2% of the smaller one (drawn, and real). Needs shapely.

  .context/venv/bin/python scripts/towns/check-drawn.py .context/towns-work/drawn.json
"""
import json
import sys
from shapely.geometry import Polygon
from shapely.ops import unary_union
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else '.context/towns-work/drawn.json'))
P = lambda r: Polygon(r).buffer(0)
for name, t in d.items():
    roads = unary_union([Polygon(p[0], p[1:]).buffer(0) for p in t['roads']]) if t['roads'] else Polygon()
    items = [i for i in t['items'] if i['real']]
    miss = len(t['items']) - len(items)
    drawn = [P(i['drawn']) for i in items]; real = [P(i['real']) for i in items]
    out_real = sum((dr.difference(re)).area for dr, re in zip(drawn, real)) / sum(dr.area for dr in drawn)
    on_road_drawn = sum(dr.intersection(roads).area for dr in drawn) / sum(dr.area for dr in drawn)
    on_road_real = sum(re.intersection(roads).area for re in real) / sum(re.area for re in real)
    pairs = 0; ov = 0
    for i in range(len(drawn)):
        for j in range(i + 1, len(drawn)):
            a = drawn[i].intersection(drawn[j]).area
            if a > 0.02 * min(drawn[i].area, drawn[j].area): pairs += 1; ov += a
    pairs_real = sum(1 for i in range(len(real)) for j in range(i+1, len(real)) if real[i].intersection(real[j]).area > 0.02*min(real[i].area, real[j].area))
    fill = sorted(re.area / dr.area for dr, re in zip(drawn, real))
    print(f"{name:10s} n={len(items)} unmatched={miss} drawn-outside-real={out_real:.0%} drawn-on-road={on_road_drawn:.1%} real-on-road={on_road_real:.1%} overlapping pairs drawn={pairs} real={pairs_real}  real/drawn area min={fill[0]:.2f} median={fill[len(fill)//2]:.2f}")
