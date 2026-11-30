# Town templates

The real towns the world is laid out on (`src/client/towns/*.json`) are made here from OpenStreetMap. No AI is
involved: the map is fetched, cleaned, cut to a square and converted, by these scripts and the pocket-city skill's.

## Build

```sh
node scripts/towns/build.mjs                 # every town in towns.json, into src/client/towns/
node scripts/towns/build.mjs annecy --check  # one town, into .context/towns-work/annecy/town.json only
node scripts/towns/build.mjs annecy --fetch  # download the map again
.context/venv/bin/python scripts/towns/check-water.py src/client/towns/*.json --map .context/towns-work/water-maps
```

Needs a checkout of the pocket-city skill (`POCKET_CITY`, default `.context/reference/pocket-city`) and a Python with
shapely (`PYTHON`, default `.context/venv/bin/python`; `python3 -m venv .context/venv && .context/venv/bin/pip install
shapely`). Work files go to `TOWNS_WORK` (default `.context/towns-work/<name>/`), which stays local.

## Steps

| step | script | what it does |
| --- | --- | --- |
| fetch | pocket-city `fetch_osm.py` | downloads the map round a point (Overpass) to `osm.json` |
| clean | `clean-osm.mjs` | removes the map data that would put water under buildings (below) to `clean.json` |
| plot | pocket-city `plot.py` | fixes the square: centre, turn and side from `towns.json`, `--slide 0` |
| prep | pocket-city `prep.py` | makes the scene in metres: buildings, roads, water, trees, routes, boats |
| convert | `from-scene.mjs` | keeps what the client needs, in world units (0.16 to the metre); thins the boats |
| check | `counts.mjs`, `preview.mjs`, `check-water.py` | counts, a top-view SVG, and the buildings standing in water |
| check | `check-drawn.mjs`, `check-drawn.py` | the world laid out on a town: drawn buildings off their outlines, on roads, overlapping |

`towns.json` lists every town with the exact arguments, so a template can be made again. A town is added by fetching
it, choosing the square with `plot.py` (without `--slide 0`, so it can move to keep famous buildings whole), and
writing the square it chose (`plot.json`: `lat`, `lon`, `rotation`, `size`) into `towns.json`. It is then listed in
`TOWNS` in `src/client/towns/index.js`, and in `PREFERENCE` if the world may take it by default. The towns tried and
rejected, and why, are listed in `towns.json` too.

## Water under buildings

prep.py takes three kinds of map data as open water where there is none; `clean-osm.mjs` removes them before prep:

1. **Water below ground.** Only `tunnel=culvert` was left out. A stream or canal with `tunnel=yes`,
   `tunnel=building_passage`, `covered=yes`, `location=underground` or a negative `layer` runs under the houses
   (Annecy's Canal du Vassé and Canal Saint-Dominique, Hallstatt's Mühlbach) and was drawn as a river across them.
2. **A river drawn twice.** A river mapped by its banks (a water area) and its centreline was also widened from the
   centreline to a guessed 22 m, which spills over the banks onto the quayside houses (Annecy's Thiou).
3. **A ring in pieces.** A multipolygon's outer ring is usually several ways. prep.py closed each way on its own, so a
   river in three pieces became three wedges cut straight across the land (the triangle over Bibury's trout farm).
   The pieces are joined into closed rings.

After cleaning, no whole building is more than 5% in water except four of Hallstatt's lakeside boathouses, which do
stand over the lake.

## Buildings drawn into each other

`from-scene.mjs` leaves out a building that lies inside another (a part or a double mapped as a building), and each
Object is drawn on its building's own outline (`src/client/layers/base/town/outline.js`), not on a made-up plan in
its box: a box is larger than an irregular building and ran into its neighbours and over the street.

Map data © OpenStreetMap contributors, ODbL. pocket-city: PolyForm Noncommercial 1.0.0; see `src/client/NOTICE.md`.
