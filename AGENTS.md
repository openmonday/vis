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
- Raw logs and demo output stay local. Do not commit them or publish them.

## Folder layout

- `src/pipeline/`: the pipeline CLI. Adapters for raw logs, validation, staging and promotion, and the mapping file.
- `src/client/`: the client. Code that reads session summaries and renders the world.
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
