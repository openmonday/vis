# vis

Visualize your AI usage. A 3D world built from your AI session logs, inspired by the "fill this room with everything you know about me" prompt. Sessions with similar themes are grouped together, and clicking a group opens the conversations inside it.

**Status:** Pre-design. Demos come first, and the visual design is still open.

## What it does (v1)

1. **Server** reads raw AI session logs and writes one *session summary* file per session.
2. **Client** reads those summary files, groups sessions into *theme clusters*, and renders them as a 3D world.
3. The user clicks a theme cluster to see the sessions in it, then clicks a session to read its Q&A exchanges.

## Data contract

The session summary file is the only interface between the server and the client. There is one file per session. Each file is JSON and contains:

- `id`: the session's ID from the raw log. The server uses it to avoid summarising a session twice.
- `date`: when the session took place, as `YYYY-MM-DD`
- `summary`: a short description of the session
- `source`: `{ "app": ... }`, the AI application the session ran in: `pi`, `claude-code`, or `codex`
- `qa`: between 1 and 5 question-and-answer exchanges that capture the main content of the session. Each exchange is `{ "q", "a", "model" }`, where `model` is the model ID that produced the answer. A session that switches models mid-way shows the switch at the exchange where it happens.
- `images`: zero or more images from the session. Each is `{ "file", "alt"? }`, where `file` is a relative path to an SVG file in the data folder and `alt` is optional text. The server copies only SVG that appears in the raw log; it does not generate new images.

The client reads these files and does not call any AI model. The server is the only writer.

The contract covers session data only. Visuals (layout, materials, shapes, colors) are not part of it, except for the session images listed above, which the session shows as they are. Demos may explore freely, and the contract may gain fields as the design develops; each change to the file shape is agreed with the user first.

## Architecture

```
raw logs ──► server (AI summarizes) ──► session summary files ──► client (reads and renders)
```

- The server and client are separate. They share nothing except the summary files.
- Raw logs stay on the local machine.

## Scope

**In v1**
- One 3D world with theme clusters
- Click to open a theme cluster, then a session, then its Q&A
- Automatic theme grouping

**Out of v1**
- Tracking whether a conversation is progressing or going in circles
- Renaming, merging, or splitting clusters by hand

## Working on this project

See `AGENTS.md`. The domain terms are in `.context/GLOSSARY.md`.
