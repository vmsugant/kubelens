# KubeLens Lite

Chrome extension that detects Kubernetes YAML on GitHub, runs static validation rules with inline warnings, and provides AI-powered manifest explanations via a local FastAPI backend.

## Architecture

```
GitHub page → Content script (detect + rules + inline badges)
                    ↓ chrome.storage
              Side panel UI → FastAPI /analyze → OpenAI or Gemini
```

## Monorepo layout

| Path | Purpose |
|------|---------|
| `extension/` | Plasmo Chrome extension (React, TypeScript, Tailwind) |
| `backend/` | FastAPI API for `/health` and `/analyze` |
| `docs/` | Architecture, deployment, observability, lessons learned |

## Quick start

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Add OPENAI_API_KEY and/or GEMINI_API_KEY for AI explanations
uvicorn app.main:app --reload --port 8000
```

Verify: `curl http://localhost:8000/health` → `{"ok":true}`

API docs: http://localhost:8000/docs

### 2. Extension

```bash
cd extension
nvm use 18                         # see extension/.nvmrc
npm install
npm run dev
```

Load unpacked: `extension/build/chrome-mv3-dev` (Chrome → Extensions → Developer mode → Load unpacked)

### 3. End-to-end test

1. Start backend and extension dev server (above).
2. Open a Kubernetes YAML **blob** on GitHub, for example:
   - https://github.com/kubernetes/examples/blob/master/guestbook-go/redis-master-controller.yaml
3. Open DevTools → Console — look for `[KubeLens Lite]` detection logs and inline ⚠ badges on lines.
4. Open the **KubeLens Lite side panel** — manifest kind/name and rule warnings should appear.
5. Click **Explain Manifest** (requires API key in `backend/.env`).

### Docker (backend only)

```bash
cp backend/.env.example backend/.env   # add API keys
docker compose up --build
```

## Development commands

| Location | Command | Purpose |
|----------|---------|---------|
| `extension/` | `npm run dev` | Plasmo dev build + HMR |
| `extension/` | `npm test` | Vitest (119 tests) |
| `extension/` | `npm run build` | Production extension build |
| `backend/` | `uvicorn app.main:app --reload` | API server |
| `backend/` | `pytest` | API tests |

## Constraints (MVP)

- One YAML manifest block per page (first doc if multi-doc)
- Detection: `.yml` / `.yaml` blob URLs, or content with `apiVersion:` + `kind:` (not extensionless files yet)
- GitHub only (`https://github.com/*`)
- No kubectl, cluster access, or authentication

## Documentation

- [Architecture](docs/architecture.md)
- [Deployment](docs/deployment.md)
- [Observability](docs/observability.md)
- [Lessons learned](docs/lessons-learned.md)

## Chrome Web Store (future)

Permissions to justify: `host_permissions` for `https://github.com/*`, `sidePanel`, `storage`. API keys stay on the backend only.
