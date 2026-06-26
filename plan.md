---
name: KubeLens Lite MVP
overview: Greenfield monorepo (`extension/` + `backend/`) delivering a Plasmo Chrome extension that detects the first Kubernetes YAML block on GitHub, runs client-side validation rules with inline DOM warnings, and calls a FastAPI `/analyze` endpoint for AI explanations—with a provider switch for OpenAI and Gemini.
todos:
  - id: phase-0-scaffold
    content: "Phase 0: Monorepo scaffold — Plasmo extension + FastAPI backend, CORS, env examples, health + stub /analyze"
    status: in_progress
  - id: phase-1-detect
    content: "Phase 1: YAML detection — GitHub selectors, js-yaml parse, K8s gate, MutationObserver, Vitest fixtures"
    status: pending
  - id: phase-2-rules
    content: "Phase 2: Rule engine (4 rules) + inline DOM annotation overlays on GitHub line rows"
    status: pending
  - id: phase-3-sidepanel
    content: "Phase 3: Side panel UI, Explain Manifest button, messaging + API client to backend"
    status: pending
  - id: phase-4-llm
    content: "Phase 4: FastAPI /analyze, Pydantic schemas, OpenAI + Gemini provider switch, prompt orchestration"
    status: pending
  - id: phase-5-ship
    content: "Phase 5: E2E manual test docs, plasmo build, Docker/deploy instructions, Chrome permissions README"
    status: pending
isProject: false
---

# KubeLens Lite — Starting Plan (empty directory)

**Current state:** `/Users/vsugant/projects/kubelens` has no files. This plan is the bootstrap order: what to create first, how the pieces connect, and what “done” looks like per phase.

**End state:** A monorepo where Chrome extension + local FastAPI backend run together; GitHub K8s YAML gets inline warnings and optional AI explanation.

---

## Prerequisites (install once)

| Tool | Version | Why |
|------|---------|-----|
| Node.js | 18+ | Plasmo, React, Vitest |
| pnpm or npm | latest | Extension package manager |
| Python | 3.11+ | FastAPI backend |
| Chrome | recent | Load unpacked extension |
| API keys | optional until Phase 4 | `OPENAI_API_KEY`, `GEMINI_API_KEY` in backend `.env` only |

---

## Bootstrap sequence (Phase 0 — do this first)

Execute in order. Nothing else ships until both apps run.

### Step 1 — Repo shell (15 min)

Create at repo root:

- `README.md` — one-paragraph goal, architecture diagram, “Quick start”
- `.gitignore` — `node_modules`, `.env`, `build/`, `__pycache__`, `.venv`
- `.env.example` — backend keys only (never in extension)

```bash
cd /Users/vsugant/projects/kubelens
git init
```

### Step 2 — Extension scaffold (30 min)

```bash
cd extension
pnpm create plasmo --with-tailwindcss   # or: npx create-plasmo
# Name package "kubelens-lite" in package.json
pnpm add js-yaml
pnpm add -D @types/js-yaml vitest
```

Configure in Plasmo:

- `package.json` → `"displayName": "KubeLens Lite"`
- `src/contents/github.ts` — content script, `matches: ["https://github.com/*"]`
- `src/sidepanel/index.tsx` — placeholder “No manifest detected”
- `src/lib/config.ts` — `BACKEND_URL = process.env.PLASMO_PUBLIC_BACKEND_URL ?? "http://localhost:8000"`

Verify:

```bash
pnpm dev
# Chrome → Extensions → Load unpacked → extension/build/chrome-mv3-dev
```

### Step 3 — Backend scaffold (30 min)

```bash
cd ../backend
python -m venv .venv && source .venv/bin/activate
pip install fastapi uvicorn pydantic pydantic-settings httpx openai google-generativeai python-dotenv
```

Minimal files:

- `app/main.py` — FastAPI app, CORS for `http://localhost` + extension origin
- `app/routers/analyze.py` — `POST /analyze` returns mock `{ summary, suggestions, provider_used }`
- `app/routers/health.py` — `GET /health` → `{ "ok": true }`

Verify:

```bash
uvicorn app.main:app --reload --port 8000
curl http://localhost:8000/health
```

### Step 4 — Wire extension ↔ backend (15 min)

- Set `PLASMO_PUBLIC_BACKEND_URL=http://localhost:8000` in `extension/.env.development`
- Side panel: fetch `/health` on mount to show “Backend connected”
- Stub “Explain” → `POST /analyze` with hardcoded YAML; render mock response

**Phase 0 exit:** Two terminals (`pnpm dev`, `uvicorn`), extension loads, side panel talks to backend.

---

## What to build after bootstrap (phase order)

| Phase | Focus | You learn |
|-------|--------|-----------|
| **0** | Scaffold above | Monorepo DX, Plasmo, FastAPI |
| **1** | YAML on GitHub | Content scripts, DOM, js-yaml |
| **2** | Rules + inline badges | Rule engine, DOM injection |
| **3** | Side panel + button | Extension messaging, React UI |
| **4** | Real LLM | Prompts, Pydantic, provider switch |
| **5** | Docs + deploy | Build, CORS, Chrome store basics |

Do **not** skip Phase 0. Phases 1–2 work without API keys; Phase 4 needs keys.

---

## Can this be simplified?

**Yes, for learning velocity** — but your scope is already lean. Recommended cuts vs your full spec:

| Keep (MVP) | Defer or simplify |
|------------|-------------------|
| One YAML block per page | Multiple files, multi-doc `---` splits (treat as “first block only”) |
| 4–5 static rules | Large rule catalog, severity tiers, autofix |
| Inline warnings + side panel | Floating toolbar, PR comments, GitLab |
| Single `/analyze` endpoint | Caching, auth, rate limiting UI |
| GitHub blob/raw + rendered code views | All GitHub surfaces (Gists, PR diffs) in v1 |

**Worth keeping despite “MVP” cost:** monorepo, Plasmo, FastAPI — they pay off immediately for local dev and future features.

**Optional simplification you did not choose:** one LLM provider only. You chose **both with a switch** — plan adds a thin `LLMProvider` interface in the backend (~1 extra day, not a second product).

---

## Why this stack?

```mermaid
flowchart LR
  subgraph browser [Chrome Extension]
    CS[Content Script]
    RE[Rule Engine]
    SP[Side Panel React]
    CS --> RE
    CS --> SP
  end
  subgraph server [FastAPI Backend]
    API["/analyze"]
    PO[Prompt Orchestrator]
    LLM[OpenAI or Gemini]
    API --> PO --> LLM
  end
  CS -->|YAML JSON| API
  API -->|structured explanation| SP
```

| Choice | Role in KubeLens Lite | Why it fits |
|--------|----------------------|-------------|
| **Plasmo** | Extension bundler, manifest, HMR, content-script + side-panel wiring | Avoids hand-rolling Webpack/Vite + MV3 manifest; React/TS/Tailwind are first-class; `plasmo dev` is excellent DX |
| **React + TypeScript** | Side panel UI, shared types with content script | Component model for explanation panel; types for parsed K8s resources and API contracts |
| **TailwindCSS** | Side panel + badge styling | Fast iteration on dense dev-tool UI without a design system |
| **js-yaml** | Parse YAML in the **browser** (no server round-trip for rules) | Rules must feel instant; keeps backend stateless and cheap |
| **FastAPI (Python)** | `/analyze`, prompt orchestration, provider abstraction | Best ergonomics for LLM SDKs (OpenAI + Google GenAI), Pydantic for structured responses, async I/O, auto OpenAPI for debugging |
| **OpenAI + Gemini** | Redundancy, cost/latency experiments, learning | Abstract behind one interface; env keys select default; request can override |

**Not in stack (by design):** kubectl, cluster access, auth — keeps MVP deployable as “browser + optional local API” with no infra secrets beyond API keys on the server.

---

## Target monorepo layout

```
kubelens/
├── extension/          # Plasmo app
│   ├── src/
│   │   ├── contents/   # GitHub content script
│   │   ├── sidepanel/  # Explain Manifest UI
│   │   ├── core/       # detect, parse, rules, annotate
│   │   └── lib/        # api client, types
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── routers/analyze.py
│   │   ├── services/llm/   # openai.py, gemini.py, base.py
│   │   ├── prompts/
│   │   └── schemas/
│   ├── requirements.txt
│   └── .env.example
├── README.md           # local dev + load unpacked + deploy
└── docker-compose.yml  # optional: backend only
```

---

## Phase 0 — Foundation and DX (half day)

**Goal:** Empty repo → `plasmo dev` + `uvicorn` both run.

- Init git, root [README.md](README.md) with architecture diagram and env vars
- Scaffold Plasmo in [extension/](extension/) with React, TypeScript, Tailwind
- Scaffold FastAPI in [backend/](backend/) with `GET /health`, `POST /analyze` stub
- Shared request/response types (duplicate minimal TS/Python shapes or generate from OpenAPI later)
- CORS: allow `chrome-extension://*` and `http://localhost` for dev
- `.env.example`: `OPENAI_API_KEY`, `GEMINI_API_KEY`, `DEFAULT_LLM_PROVIDER`, `BACKEND_URL`

**Exit criteria:** Extension loads on any page; side panel opens; backend returns mock JSON.

---

## Phase 1 — YAML detection engine (1–2 days)

**Goal:** Reliably find **one** Kubernetes manifest on supported GitHub views.

**Supported surfaces (MVP):**
- `github.com/*/blob/*` — rendered file (`.blob-code` / `highlight` pre blocks)
- Raw view if easily reachable from same page context

**Detection pipeline** ([extension/src/core/detect.ts](extension/src/core/detect.ts)):

1. **Scan** primary code container (`table.highlight`, `pre`, or Plasmo-targeted selector)
2. **Extract** text of first fenced/block that looks like YAML (`apiVersion:` + `kind:`)
3. **Gate** non-K8s YAML: require `apiVersion` matching `*.*/v*` and `kind` in known set (Deployment, Service, Pod, ConfigMap, Ingress, etc.)
4. **Parse** with `js-yaml` (`load` single doc — if multi-doc, **first doc only** for MVP)
5. **Normalize** to internal `K8sResource` shape: `{ apiVersion, kind, metadata, spec }`

**MutationObserver:** attach to `document.body` with debounce (300ms); on SPA navigation (GitHub Turbolinks/pjax), re-run detection once; **ignore** if already annotated (data attribute `data-kubelens-id`).

**MVP constraint enforcement:** if zero or multiple distinct `kind` roots in first block, still use first valid doc; log “ignored” cases to console only.

**Exit criteria:** Unit tests for detect/parse (Vitest) with fixture YAML strings; manual test on a public K8s deployment YAML blob URL.

---

## Phase 2 — Rule engine + inline annotations (1–2 days)

**Goal:** Static warnings appear inline on GitHub without AI.

**Rule engine** ([extension/src/core/rules/](extension/src/core/rules/)):

| Rule ID | Condition | Message |
|---------|-----------|---------|
| `image-latest` | container image tag is `latest` or missing tag | Avoid `latest` tag |
| `replicas-one` | `spec.replicas === 1` (Deployment/StatefulSet) | Single replica — no HA |
| `missing-limits` | containers without `resources.limits` | Missing resource limits |
| `missing-probes` | no `livenessProbe` and/or `readinessProbe` on pod template containers | Missing health probes |

Each rule: `id`, `severity: 'warn'`, `path` (JSONPath-like string for UI), `lineHint` (optional), `message`.

**DOM injection** ([extension/src/core/annotate.ts](extension/src/core/annotate.ts)):

- Map rule paths to line numbers via shallow key scan in raw YAML text (good enough for MVP; no full AST)
- Insert **non-destructive** overlays: wrapper spans or absolutely positioned badges beside line rows in GitHub’s table
- Use `data-kubelens-warning` attributes; CSS in content script shadow or injected stylesheet
- **Do not** break GitHub copy/select — overlays are `pointer-events: none` except badge tooltips

**Exit criteria:** Four rules fire on a deliberately bad sample manifest; refreshing page re-applies; no duplicate badges.

---

## Phase 3 — Side panel + “Explain Manifest” (1 day)

**Goal:** User-triggered AI flow from extension UI.

- **Side panel** ([extension/src/sidepanel/](extension/src/sidepanel/)): Plasmo sidepanel route
  - Shows parsed `kind`, `name`, rule summary list
  - **Explain Manifest** button → POST parsed YAML + rules hit to backend
  - Provider dropdown: OpenAI | Gemini (overrides default)
  - Loading / error / result states
- **Messaging:** content script → background (if needed) → side panel via `chrome.runtime.sendMessage` with `{ yaml, resource, rules, provider }`
- **API client** ([extension/src/lib/api.ts](extension/src/lib/api.ts)): `POST ${BACKEND_URL}/analyze`

**Exit criteria:** Button disabled when no manifest detected; successful round-trip shows explanation text.

---

## Phase 4 — FastAPI + LLM orchestration (1–2 days)

**Goal:** Structured, useful AI output with provider switch.

**`POST /analyze`** ([backend/app/routers/analyze.py](backend/app/routers/analyze.py)):

```python
# Request (Pydantic)
class AnalyzeRequest(BaseModel):
    yaml: str
    resource: dict          # normalized K8s object
    rules_triggered: list[RuleHit]
    provider: Literal["openai", "gemini"] | None = None

# Response
class AnalyzeResponse(BaseModel):
    summary: str
    suggestions: list[str]
    security_notes: list[str] = []
    provider_used: str
```

**Prompt orchestration** ([backend/app/prompts/manifest.py](backend/app/prompts/manifest.py)):
- System: “You are a Kubernetes reviewer for developers reading GitHub”
- User: YAML + triggered rules + ask for concise summary + 3–5 actionable suggestions
- Prefer **JSON mode** / response schema where supported; fallback parse with guardrails

**Provider layer** ([backend/app/services/llm/](backend/app/services/llm/)):
- `BaseLLMProvider.analyze(prompt) -> AnalyzeResponse`
- `OpenAIProvider`, `GeminiProvider`
- Factory: `get_provider(name)` from env default + request override

**Optional caching (stretch in Phase 4):** in-memory `dict` keyed by `hash(yaml)` TTL 1h — skip if timeboxed.

**Exit criteria:** Same YAML returns coherent explanation from both providers; missing API key returns 503 with clear message.

---

## Phase 5 — Integration, polish, deploy docs (1 day)

- End-to-end manual test script in README (sample GitHub URLs)
- Extension icons, name “KubeLens Lite”, minimal branding
- `extension` build → `plasmo build` → load unpacked `build/chrome-mv3-dev`
- Backend: `uvicorn app.main:app --reload` locally; Docker optional for Fly/Railway/Cloud Run
- Document **CORS + HTTPS** for production backend URL in extension env
- Chrome Web Store checklist (permissions justification: `activeTab`, host `https://github.com/*`)

**Exit criteria:** New developer can clone, copy `.env`, run both services, annotate a public manifest in &lt;15 minutes.

---

## Architecture (data flow)

```mermaid
sequenceDiagram
  participant GH as GitHub DOM
  participant CS as ContentScript
  participant RE as RuleEngine
  participant SP as SidePanel
  participant API as FastAPI
  participant LLM as OpenAI_or_Gemini

  GH->>CS: MutationObserver / initial scan
  CS->>CS: detect + js-yaml parse
  CS->>RE: evaluate rules
  RE->>GH: inline warning badges
  SP->>CS: request manifest context
  SP->>API: POST /analyze
  API->>LLM: prompt + schema
  LLM->>API: structured response
  API->>SP: summary + suggestions
```

---

## Permissions and security (MVP)

- `host_permissions`: `https://github.com/*` only
- `side_panel` + `storage` (optional: remember last provider)
- **No** `tabs` broad access unless required
- API keys **only** on backend; extension never embeds secrets
- Backend: no auth for MVP — document “do not expose publicly without API gateway”

---

## Testing strategy (proportionate)

| Layer | Approach |
|-------|----------|
| detect/parse/rules | Vitest unit tests with YAML fixtures |
| annotate | Manual on GitHub; optional Playwright later |
| backend | `pytest` + `httpx` mock LLM providers |
| E2E | Manual checklist in README |

---

## Timeline estimate

| Phase | Duration |
|-------|----------|
| 0 Foundation | 0.5 day |
| 1 Detection | 1–2 days |
| 2 Rules + inline | 1–2 days |
| 3 Side panel | 1 day |
| 4 Backend + LLM | 1–2 days |
| 5 Polish + docs | 1 day |
| **Total** | **~6–9 days** focused |

---

## Simplification summary

Your MVP scope is appropriate. The highest-leverage simplifications already applied in this plan:

1. **First YAML block only** — no multi-file PR diff support  
2. **Client-side rules** — AI only on button click  
3. **GitHub-only** host permissions  
4. **Line-based annotation** — not full YAML AST mapping  

What you should **not** cut for learning goals: Plasmo (extension architecture), MutationObserver (SPA behavior), FastAPI + structured LLM responses (fullstack tooling).

---

## Key risks and mitigations

| Risk | Mitigation |
|------|------------|
| GitHub DOM changes | Isolate selectors in `selectors.ts`; one place to patch |
| GitHub CSP blocks inline styles | Inject via extension stylesheet / shadow DOM |
| LLM cost | Button-triggered only; short prompts; cheap models default |
| Multi-doc YAML | Document “first document only”; v2 split docs |
\