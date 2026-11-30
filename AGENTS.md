# Agent Guidelines

Read `README.md` first. It holds the settled decisions and the open questions.

## Decisions

- Do not decide any item in the README's "Open questions" section silently. Ask the user first.
- Do not constrain visual design. The session summary contract covers session data only. Do not add fixed visual vocabularies, material lists, or layout rules unless the user asks for them. Exceptions, both asked for by the user: the Object types in `data/mapping.json`, and the theme palette in `src/client/core/palette.js` (every Object colour comes from it).
- Changes to the session summary file shape must be discussed with the user before they are made.

## Architecture rules

- The client never calls an AI model. It only reads session summaries and the mapping file.
- The pipeline is the only component that writes to `data/summaries/` and `data/mapping.json`.
- Agents write session drafts only to `data/staging/`. The pipeline validates them and promotes them.
- The pipeline and client share nothing except those files.
- A layer's `model.js` stays pure: no DOM, no three.js. Its `render.js` draws the result.
- Raw logs and demo output stay local. Do not commit them or publish them.

## Folder layout

- `src/pipeline/`: the pipeline. Raw logs become session summaries.
  - `adapters/`: one reader per raw log format.
  - `session/`: the Session record and its extraction helpers (SVG, date, text).
  - `draft/`: draft validation and promotion from staging to summaries.
  - `mapping.js`: the mapping file, the only writer of theme-to-type entries.
- `src/client/`: the client. It reads session summaries and renders the world. `main.js` composes the page.
  - `data/`: reads and checks the summaries and the mapping file.
  - `core/`: the shared rules, pure. `aggregate.js` joins sessions into Objects; `encode.js` is the encoding (theme
    to colour, importance to height, date to shade, the landmarks); `palette.js` is the only source of Object colours,
    designed in OKLCH (`colour.js`); `types.js` maps themes to Object types; `size.js`, `use.js`, `hash.js`, `text.js`.
  - `towns/`: the real-town templates (OpenStreetMap, made by `scripts/towns/`) and `loadTown`.
  - `layers/`: the steps the world is made in, shown one on another by the layer switcher: `base` (the sessions laid
    out as points), `objects` (the buildings and trees on them), `ground` (the town's streets, water and green),
    `details` (people, cars, boats). Each layer holds `model.js` (pure data) and `render.js` (records the result into
    a sketch). `index.js` builds the stack; `scene.js` builds the scene the painter draws.
    - `base/`: the layout. `town/choose.js` picks the town and the window of it that fit the sessions (`crop.js` cuts
      it), `town/regions.js` splits it into theme regions, `town/fit.js` places one Object on every building and tree,
      `town/outline.js` gives each building its own outline. `footprint.js` gives a tree its crown's footprint.
    - `objects/`: the Objects. `ink/` draws them: `building.js` (the building as a retained model), `tree.js` (the tree
      forms, drawn to sprites), `palette.js` (their inks, from `core/palette.js`). `crowns.js` is the crown budget.
    - `ground/`: the town's ground (`town.js`) and the shadows; `palette.js` holds its inks.
    - `details/`: the moving people and cars (`model.js` sends them along the town's routes, `figures.js` and
      `vehicles.js` draw them) and the harbour boats (`boats.js`).
  - `render/`: the drawing core. `projection.js` (the camera projection, shading and the ink kit's shape primitives;
    ported, see NOTICE.md), `ink.js` (retained ink: a `Sketch` records a drawing once in world space, `drawModel`
    replays it for any camera), `sprites.js` (drawings rendered once and reused for nearby views; trees use it),
    `markup.js`, `painter.js` (one frame; caches the still world while the camera rests), `order.js` (the depth order
    of standing parts), `sheets.js` (roof and paving textures), `paper.js`.
  - `ui/`: the page. `panel.js` and `panel-rows.js` (the layer switcher, the theme regions and the key), `inspector.js`
    and `inspect.js` (the hover note and the Q&A sheet), `labels.js` (the region names over the world), `pick.js` (what
    is under the pointer), `camera.js` (orbit, pan and zoom).
  - `NOTICE.md`: credits the drawing kit the ink style is ported from, the map data, and their licences.
- `scripts/`: developer tooling. It holds the Vite data plugin, `palette-preview.mjs` (draws the theme palette), and
  `towns/`: the scripts that build the real-town templates from OpenStreetMap (see `scripts/towns/README.md`). It is
  neither page code nor tests.
- `tests/pipeline/` and `tests/client/`: tests, mirroring `src/`.
- `skill/`: the summarizing skill. It is kept here once and linked into each agent CLI (Claude Code, Codex, pi). `.agents/skills/` holds the skills used for developing this project, not the summarizing skill.
- `data/`: local only, excluded in `.git/info/exclude`.
  - `data/staging/`: drafts written by agents, one directory per session.
  - `data/summaries/<id>/`: promoted sessions. Each holds `summary.json` and its SVG images.
  - `data/mapping.json`: theme labels mapped to Object types.
  - `data/synthetic/`: fabricated session summaries and SVG images for demos and tests, like raw logs.
- `.context/`: local workspace. Not committed. Holds specs, tasks, research, and reference checkouts.

## Working method

- Use the terms in `.context/GLOSSARY.md`. If a term is missing or in conflict, ask before inventing one.
- Before adding a dependency or using an unfamiliar framework feature, search for existing solutions and check current documentation (Context7 where available).
