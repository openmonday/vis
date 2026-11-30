# Agent Guidelines

Read `README.md` first. It holds the settled decisions and the open questions.

## Decisions

- Do not decide any item in the README's "Open questions" section silently. Ask the user first.
- Do not constrain visual design. The session summary contract covers session data only. Do not add fixed visual vocabularies, material lists, or layout rules unless the user asks for them. Exception: the Object types in `data/mapping.json` are a list the user asked for.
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
- `src/client/`: the client. It reads session summaries and renders the world.
  - `app/`: page composition and the drawing core.
    - `projection.js`: the camera projection, shading and the shape primitives of the ink kit. Ported; see NOTICE.md.
    - `ink.js`: retained ink. A `Sketch` records a drawing once in world space, and `drawModel` replays it for any
      camera. Buildings, the ground and the details are recorded this way.
    - `sprites.js`: a drawing rendered once to a canvas and reused for nearby views. Trees use it.
    - `markup.js`: compiles the kit's SVG-like markup to canvas paths. Used only for sprites.
    - `painter.js`: one frame. While the camera moves it paints the still world and the movers in one depth order;
      when it stops it caches the still world and paints only the movers over it.
    - `order.js`: the depth order of standing parts, from their footprints on the screen.
    - `sheets.js`: the surface textures for roofs and paving. Ported; see NOTICE.md.
    - `camera.js`: orbit, pan and zoom. `hud.js`: the panel controls.
  - `data/`: reads and checks the summaries and the mapping file.
  - `world/`: shared pure model: style, Object details, types, size, hashing, and text order. `aggregate.js` joins
    sessions into Objects; `families.js` gives each theme its colour family.
  - `layers/`: one folder per layer. Each holds `model.js` (pure data) and `render.js` (records the result into a
    sketch). `index.js` builds the layer stack; `dispatch.js` builds the scene the painter draws.
    - `base/`: the layout. `base/city/` is the city plan: `treemap.js` tiles the rectangle with one district per theme
      region, `blocks.js` lays out a district of buildings (blocks with buildings on their edges, facing the street),
      `park.js` a park of trees, `network.js` cuts the street network at its junctions and bridges, `index.js` runs
      the plan and grows or shrinks districts until every Object fits, and `dimensions.js` holds the sizes. `footprint.js`
      gives each Object's footprint.
    - `boundaries/`: each district's outline, and the street network labelled with the regions on either side.
    - `objects/`: the Objects. `objects/style/ink/` is the current style: `building.js` (the building as a retained
      model), `tree.js` (the tree forms, drawn to sprites), `palette.js`. `crowns.js` is the crown budget.
    - `ground/`: the ground print: region colours, blocks and yards, roads by the road rule table, canals with quay walls,
      ponds, and bridges. `palette.js` and `road-rules.js` are its tables.
    - `details/`: the moving people and cars (`model.js` plans their routes, `figures.js` and `vehicles.js` draw them),
      and, on a real town, its harbour boats (`town.js`, `boats.js`).
    - `base/town/`: laying the world out on a real town: `crop.js` cuts a window of a template, `choose.js` picks the
      town and window that fit the sessions, `fit.js` places one Object on every building and tree.
  - `towns/`: the real-town templates (OpenStreetMap, made by `scripts/towns/from-scene.mjs`) and `loadTown`.
  - `NOTICE.md`: credits the drawing kit the ink style is ported from, and its licence.
- `scripts/`: developer tooling. It holds the Vite data plugin, the comparison scripts, and `towns/`: the scripts that
  build the real-town templates from OpenStreetMap (see `scripts/towns/README.md`). It is neither page code nor tests.
- `tests/pipeline/` and `tests/client/`: tests, mirroring `src/`.
- `skill/`: the summarizing skill. It is kept here once and linked into each agent CLI (Claude Code, Codex, pi). `.agents/skills/` holds the skills used for developing this project, not the summarizing skill.
- `data/`: local only, excluded in `.git/info/exclude`.
  - `data/staging/`: drafts written by agents, one directory per session.
  - `data/summaries/<id>/`: promoted sessions. Each holds `summary.json` and its SVG images.
  - `data/mapping.json`: theme labels mapped to Object types.
  - `data/synthetic/`: fabricated session summaries and SVG images for demos and tests, like raw logs.
- `demos/`: deprecated. Do not add new work there. See `demos/DEPRECATED.md`.
- `.context/`: local workspace. Not committed. Holds specs, tasks, research, and reference checkouts.

## Working method

- Use the terms in `.context/GLOSSARY.md`. If a term is missing or in conflict, ask before inventing one.
- Before adding a dependency or using an unfamiliar framework feature, search for existing solutions and check current documentation (Context7 where available).
- Keep demos separate from the main code so they can be discarded without affecting the rest of the project.
