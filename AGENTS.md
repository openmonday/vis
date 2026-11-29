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
  - `app/`: page composition, the camera, the panel controls, and the ink core: `projection.js` (the projection,
    shading and shape primitives) and `painter.js` (compiles ink markup to canvas).
  - `data/`: reads and checks the summaries and the mapping file.
  - `world/`: shared pure model: style, Object details, types, size, hashing, and text order.
  - `layers/`: one folder per layer. Each holds `model.js` (pure data) and `render.js` (draws it in ink). The base layer also owns the layout: `layout/` (the force simulation and the block packing, plus the rectangle collision both share, no boundary), `containment.js` (the region's
    circle or box, derived from the placed Objects), and `footprint.js`. `objects/` holds the pluggable Object styles, and `objects/style/ink/` is the current one: buildings, trees, palettes. `details/` draws what is not a session Object, including the pedestrians and cars (`figures.js`, `vehicles.js`). `index.js` builds the layer stack; `dispatch.js` draws it.
  - `NOTICE.md`: credits the drawing kit the ink style is ported from, and its licence.
- `scripts/`: developer tooling. It holds the Vite data plugin and the comparison scripts. It is neither page code nor tests.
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
