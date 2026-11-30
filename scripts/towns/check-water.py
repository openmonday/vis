"""Checks a town template for buildings that stand in water: the share of each whole building's footprint that lies
in the template's water. Developer tooling; needs shapely (the Python the pocket-city scripts use).

  .context/venv/bin/python scripts/towns/check-water.py src/client/towns/*.json [--map out-dir]

With --map, also draws each town as an SVG: the buildings, with the water over them, half clear, so a building under
water shows through it.
"""
import json
import sys
from pathlib import Path

from shapely.geometry import Polygon
from shapely.ops import unary_union

LIMIT = 0.05   # a building with more of its footprint than this in water is reported


def polygon(rings):
    return Polygon(rings[0], rings[1:]).buffer(0)


def draw(town, out):
    h = town['half']
    s = 800 / (2 * h)
    pts = lambda ring: ' '.join(f'{(x + h) * s:.1f},{(h - z) * s:.1f}' for x, z in ring)
    svg = ['<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><rect width="800" height="800" fill="#f3efe4"/>']
    for b in town['buildings']:
        svg.append(f'<polygon points="{pts(b["ring"])}" fill="{"#c66" if b.get("cut") else "#777"}" stroke="#000" stroke-width=".5"/>')
    for poly in town['water']:
        d = ' '.join('M' + pts(r).replace(' ', ' L') + 'Z' for r in poly)
        svg.append(f'<path d="{d}" fill="rgba(40,120,220,.45)" fill-rule="evenodd" stroke="#03c" stroke-width="1.5"/>')
    Path(out).write_text('\n'.join(svg + ['</svg>']))


def main(argv):
    out = None
    if '--map' in argv:
        i = argv.index('--map')
        out = Path(argv[i + 1])
        out.mkdir(parents=True, exist_ok=True)
        argv = argv[:i] + argv[i + 2:]
    for f in argv:
        town = json.loads(Path(f).read_text())
        water = unary_union([polygon(p) for p in town['water']]) if town['water'] else Polygon()
        whole = [b for b in town['buildings'] if not b.get('cut') and len(b['ring']) >= 3]
        wet = []
        for i, b in enumerate(whole):
            ring = Polygon(b['ring']).buffer(0)
            share = ring.intersection(water).area / ring.area if ring.area else 0
            if share > LIMIT:
                wet.append((share, i, b['c']))
        wet.sort(reverse=True)
        worst = ', '.join(f'#{i} {share:.0%} at ({c[0]:.1f}, {c[1]:.1f})' for share, i, c in wet[:5])
        print(f"{town['name']:10s} {len(whole):3d} buildings, {len(wet):3d} over {LIMIT:.0%} in water{': ' + worst if wet else ''}")
        if out:
            draw(town, out / f"{town['name']}-water.svg")


if __name__ == '__main__':
    main(sys.argv[1:])
