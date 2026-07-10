# Magazine Maker App

Local web app for generating Magazine prototypes from JSON/JSONL by calling the real `Magazine-maker-skill` through `@github/copilot-sdk`.

## What this app includes

- A browser UI based on the Magazine shell.
- Import controls in the header.
- Multi-result tabs for repeated generations.
- A Node backend with `POST /api/generate`.
- Real Copilot SDK invocation of the bundled `Magazine-maker-skill`.
- A bundled copy of the skill under `skills/Magazine-maker-skill`.

## Run

```bash
npm install
npm start
```

Open:

```text
http://localhost:4321
```

## Auth

The backend uses `@github/copilot-sdk`. It can use the logged-in GitHub/Copilot CLI user, or an explicit `GITHUB_TOKEN` in `.env`.

Create `.env` from `.env.example` if needed:

```bash
cp .env.example .env
```

## Flow

1. Browser reads a local JSON/JSONL file.
2. Browser sends file content to `POST /api/generate`.
3. Node backend writes the input to `output/jobs/<jobId>/input`.
4. Backend creates a Copilot SDK session with the bundled `Magazine-maker-skill`.
5. The skill generates `output/jobs/<jobId>/segments.json`.
6. Backend injects `SEGMENTS` into the selected shell template.
7. Backend returns generated HTML for preview.

## Can this run on GitHub Pages?

Not by itself.

GitHub Pages can host only static files. This app needs a Node backend because:

- the browser must not hold Copilot/GitHub credentials;
- `@github/copilot-sdk` runs in Node;
- generation happens through `POST /api/generate`;
- the backend writes job files and injects generated `SEGMENTS` into templates.

You can use GitHub Pages only for a static demo shell. To make generation work from a hosted page, deploy the Node backend separately, for example to a VM, Codespace, internal server, Render/Fly/Railway, Azure App Service, or another Node-capable host, then point the frontend to that backend.

## Repository notes

`output/`, `node_modules/`, and `.env` are intentionally ignored.
