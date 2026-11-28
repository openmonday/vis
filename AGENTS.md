# Agent Guidelines

Read `README.md` first. It holds the settled decisions and the open questions.

## Decisions

- Do not decide any item in the README's "Open questions" section silently. Ask the user first.
- Do not constrain visual design. The session summary contract covers session data only. Do not add fixed visual vocabularies, material lists, or layout rules unless the user asks for them.
- Changes to the session summary file shape must be discussed with the user before they are made.

## Architecture rules

- The front-end never calls an AI model. It only reads session summary files.
- The back-end is the only component that writes session summary files.
- The back-end and front-end share nothing except those files.
- Raw logs and demo output stay local. Do not commit them or publish them.

## Folder layout

- `src/server/`: the back-end. Code that turns raw logs into session summary files.
- `src/client/`: the front-end. Code that reads session summary files and renders the town.
- `tests/server/` and `tests/client/`: tests, mirroring `src/`.
- `data/synthetic/`: fabricated session summaries and SVG images for demos and tests. Local only (excluded in `.git/info/exclude`), like raw logs.
- `demos/`: deprecated. Do not add new work there. See `demos/DEPRECATED.md`.
- `.context/`: local workspace. Not committed.

## Working method

- Use the terms in `.context/GLOSSARY.md`. If a term is missing or in conflict, ask before inventing one.
- Before adding a dependency or using an unfamiliar framework feature, search for existing solutions and check current documentation (Context7 where available).
- `.context/` is a local workspace and is not committed. It holds specs, tasks, research, and reference checkouts.
- Keep demos separate from the main code so they can be discarded without affecting the rest of the project.
