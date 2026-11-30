# Notice

Parts of this client are ported from **Pocket City** by April Zhu — the drawing kit and the page shell. The code was
not copied unchanged: it is restated as ES modules, and the shapes it draws are this project's (session Objects,
regions, roads) rather than a city of buildings.

## Ported files

| in this repository | from Pocket City |
| --- | --- |
| `app/projection.js` | `assets/kit/projection.js` — the projection, shading, ink and shape primitives (`P`, `pd`, `shape`, `edge`, `box`, `cyl`, `loft`, `hull`, `castShadow`, `tone`, `mix`, `soft`, the palettes) |
| `app/markup.js` | `assets/kit/painter.js` — `compileInk`, `paintOps` |
| `app/order.js` | `assets/kit/painter.js` — the depth sort of the standing parts |
| `app/sheets.js` | `assets/kit/city.js` — `paintSheet`, the surface textures of roofs and paving (`drawSheetTile`) |
| `app/camera.js` | `assets/page.js` — the orbit, the pitch clamp and the opening angle |
| `layers/objects/style/ink/building.js` | `assets/kit/city.js` — the elevation vocabulary: storey bands, framed windows with a glint, shopfront, awning, gabled and flat roofs, tiles, chimney |
| `layers/objects/style/ink/tree.js` | `assets/kit/models.js`, `assets/kit/foliage.js` — the tree forms, the leaf sprays and the trunk |
| `layers/objects/style/ink/palette.js` | `assets/kit/city.js` — the surface ramps the kit's elevations are painted with |
| `layers/details/vehicles.js` | `assets/kit/models.js` — the mesh helpers (`vNewell`, `vLoft`, `vBox`, `vDet`, `vRing`), `CAR_TYPES`, `drawVehicle`, `vClip` |
| `layers/details/figures.js` | `assets/kit/streetFigures.js`, `assets/kit/models.js`, `assets/kit/city.js` — `pfig`, `pstick`, `ball`, the head and dress shapes, `pedestrian`, the skin and clothing palettes |
| `layers/details/render.js` | `assets/kit/streetFigures.js` — `carDraw`, the sorting of the small parts |
| `layers/ground/palette.js` | `assets/kit/city.js` — the ground palette (`PAL`) |
| `layers/ground/render.js` | `assets/kit/city.js` — the water (`waterInk`, `waterRipples`): the wash along the banks, the light and dark ripples, the quay coping and its shadow on the water, the cut of the plate at the water (`paintSingaporeGround`, `paintGroundInk`) |
| `layers/dispatch.js` | `assets/kit/city.js` — the printed base card (`stamp('ground')`, the slab and its contact shadow) |
| `layers/details/boats.js` | `assets/kit/city.js` — `BOATS`: the moored boats' hull, sheer stripe, deck and cover |
| `layers/ground/town.js` | `assets/kit/city.js` — `cityGround`: the order and inks of a real town's ground (green, water, pavements, roads, quays, markings) |

## Town templates

`towns/*.json` are real towns, made from **OpenStreetMap** data by the Pocket City skill's own layout scripts
(`fetch_osm.py`, `plot.py`, `prep.py`: no AI is involved in them), cleaned before prep and then cut down and scaled to world units by
`scripts/towns/from-scene.mjs`. `towns/portofino.json` and `towns/gion.json` are the skill's example scenes
(`assets/examples/portofino`, `assets/examples/gion`); Hallstatt, Vernazza, Colmar, Bibury and Annecy were fetched
and prepared the same way.

> Map data © OpenStreetMap contributors, available under the Open Database Licence (ODbL).
> <https://www.openstreetmap.org/copyright>

The retained drawing core (`app/ink.js`, `app/sprites.js`), the city plan (`layers/base/city/`) and the fitting of
sessions to a town (`layers/base/town/`, `world/aggregate.js`) are this project's own code. They follow the conventions of the kit's projection (the same ink widths and shading) but copy none of its
drawing loop.

## Licence

Pocket City is published under the **PolyForm Noncommercial License 1.0.0**.

> Required Notice: Copyright (c) 2026 April Zhu (Pocket City and Pocket Nature: the engines, page, scripts,
> references and examples; Colorfigures and iso-glow, on which the drawing kit is based).
> <https://april-zhu.com/pocketcity>

Full terms: <https://polyformproject.org/licenses/noncommercial/1.0.0>

In short: noncommercial use only — personal projects, study, research, teaching, charities, schools and public
bodies. Not for selling, paid client work, or a business's products and marketing. This notice travels with the
ported code.
