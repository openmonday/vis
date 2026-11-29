# Notice

Parts of this client are ported from **Pocket City** by April Zhu — the drawing kit and the page shell. The code was
not copied unchanged: it is restated as ES modules, and the shapes it draws are this project's (session Objects,
regions, roads) rather than a city of buildings.

## Ported files

| in this repository | from Pocket City |
| --- | --- |
| `app/projection.js` | `assets/kit/projection.js` — the projection, shading, ink and shape primitives (`P`, `pd`, `shape`, `edge`, `box`, `cyl`, `loft`, `hull`, `castShadow`, `tone`, `mix`, `soft`, the palettes) |
| `app/painter.js` | `assets/kit/painter.js` — `compileInk`, `paintOps`, the depth sort of the standing parts |
| `app/camera.js` | `assets/page.js` — the orbit, the pitch clamp and the opening angle |
| `layers/objects/style/ink/building.js` | `assets/kit/city.js` — the elevation vocabulary: storey bands, framed windows with a glint, shopfront, awning, gabled and flat roofs, tiles, chimney |
| `layers/objects/style/ink/tree.js` | `assets/kit/models.js`, `assets/kit/foliage.js` — the tree forms, the leaf sprays and the trunk |
| `layers/objects/style/ink/palette.js` | `assets/kit/city.js` — the surface ramps the kit's elevations are painted with |
| `layers/details/vehicles.js` | `assets/kit/models.js` — the mesh helpers (`vNewell`, `vLoft`, `vBox`, `vDet`, `vRing`), `CAR_TYPES`, `drawVehicle`, `vClip` |
| `layers/details/figures.js` | `assets/kit/streetFigures.js`, `assets/kit/models.js`, `assets/kit/city.js` — `pfig`, `pstick`, `ball`, the head and dress shapes, `pedestrian`, the skin and clothing palettes |
| `layers/details/render.js` | `assets/kit/streetFigures.js` — `carDraw`, the ground shadows and the sorting of the small parts |
| `layers/ground/palette.js` | `assets/kit/city.js` — the ground palette (`PAL`) |

## Licence

Pocket City is published under the **PolyForm Noncommercial License 1.0.0**.

> Required Notice: Copyright (c) 2026 April Zhu (Pocket City and Pocket Nature: the engines, page, scripts,
> references and examples; Colorfigures and iso-glow, on which the drawing kit is based).
> <https://april-zhu.com/pocketcity>

Full terms: <https://polyformproject.org/licenses/noncommercial/1.0.0>

In short: noncommercial use only — personal projects, study, research, teaching, charities, schools and public
bodies. Not for selling, paid client work, or a business's products and marketing. This notice travels with the
ported code.
