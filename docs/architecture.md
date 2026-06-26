# Architecture — KubeLens Lite

> This document explains the system architecture from first principles. It's written for someone who doesn't know much about Chrome extensions or Kubernetes yet.

---

## Level 1: What Are We Building?

KubeLens Lite is a **Chrome browser extension** that watches you browse GitHub. When you open a file that contains a Kubernetes YAML manifest, it:

1. Detects the YAML automatically
2. Runs local lint rules (e.g., "you forgot resource limits")
3. Optionally calls an AI backend to explain the manifest in plain English

Think of it like a spell-checker, but for Kubernetes config files — and it works right inside GitHub without you installing anything on your machine.

---

## Level 2: The Two Halves

```
┌─────────────────────────────────────────────────────────┐
│                    YOUR BROWSER                          │
│                                                         │
│  ┌─────────────────────────────────────────────────┐    │
│  │  Chrome Extension (Plasmo)                      │    │
│  │                                                 │    │
│  │  Content Script ──► Rule Engine                 │    │
│  │       │                  │                      │    │
│  │       ▼                  ▼                      │    │
│  │  Detection Engine    Inline Badges on GitHub    │    │
│  │       │                                         │    │
│  │       ▼                                         │    │
│  │  Side Panel (React UI)                          │    │
│  └─────────────────────────────────────────────────┘    │
│                         │                               │
│                         │ HTTP (only on button click)    │
│                         ▼                               │
│  ┌─────────────────────────────────────────────────┐    │
│  │  FastAPI Backend (Python, runs locally)          │    │
│  │  POST /analyze → LLM (OpenAI or Gemini)         │    │
│  └─────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
```

### The Extension (TypeScript, runs in browser)

- **Content Script**: Code that Chrome injects into every GitHub page. It can read and modify the page's DOM (the HTML structure).
- **Side Panel**: A React app that lives in Chrome's sidebar. Shows detection results and the "Explain" button.
- **Detection Engine** (`extension/src/core/`): Finds YAML, parses it, validates it's Kubernetes.
- **Rule Engine** (`extension/src/core/rules/`): Four static checks; no network needed.
- **Annotation layer** (`extension/src/core/annotate.ts`): Inline ⚠ badges on GitHub line rows.
- **Manifest sync** (`extension/src/lib/manifest-state.ts`): `chrome.storage.local` bridges content script ↔ side panel.

### The Backend (Python, runs on your machine)

- **FastAPI server**: Receives the parsed YAML + rule results, sends them to an LLM, returns a structured explanation.
- Only called when you click "Explain Manifest" — everything else is local and instant.

---

## Level 3: Why This Architecture?

### Why a Chrome Extension?

Before extensions, if you wanted to lint a YAML file on GitHub you'd have to:
1. Copy the file
2. Paste it into a CLI tool or web app
3. Read the output somewhere else

Extensions let us **meet developers where they already are** — on the GitHub page itself.

### Why Plasmo?

Chrome extensions have a complex build system (manifest.json, service workers, content scripts, popup pages). **Plasmo** is a framework that handles all of that, similar to how Next.js handles React app configuration. It gives us:
- Hot Module Reload during development
- TypeScript + React + Tailwind out of the box
- Automatic manifest generation from code annotations

### Why a Separate Backend?

- **API keys stay safe**: LLM keys never touch the browser. The extension has no secrets.
- **Flexibility**: We can swap LLM providers, add caching, or rate-limit without updating the extension.
- **Size**: LLM SDKs are large Python packages. Bundling them into a browser extension would be impractical.

### Why js-yaml in the Browser?

Parsing YAML locally means lint rules run **instantly** — no network round-trip. The AI explanation is the only thing that needs the network, and it's user-triggered.

### Why MutationObserver?

GitHub is a **Single Page Application (SPA)**. When you click from one file to another, the browser doesn't do a full page reload — it swaps DOM content via JavaScript (historically called Turbolinks/pjax). A MutationObserver watches for these DOM changes and re-triggers our detection pipeline.

---

## Key Concepts Glossary

| Term | What It Means |
|------|---------------|
| **Content Script** | JavaScript that Chrome injects into a web page. It can read/modify the page but runs in an isolated world (can't access the page's JS variables). |
| **Side Panel** | Chrome's built-in sidebar UI (like DevTools). Extensions can put their own React app there. |
| **Manifest (Chrome)** | A JSON file (`manifest.json`) that tells Chrome what permissions the extension needs, what scripts to inject, etc. Plasmo generates this for us. |
| **Manifest (Kubernetes)** | A YAML file that describes a desired state for a Kubernetes resource (e.g., "run 3 copies of this container"). |
| **DOM** | Document Object Model — the tree of HTML elements on a page. Our content script reads it to find code blocks. |
| **SPA Navigation** | When a web app changes the URL and page content without a full browser reload. GitHub does this. |
| **MutationObserver** | A browser API that fires a callback whenever the DOM changes. We use it to detect SPA navigation. |
| **YAML** | A human-readable data format (like JSON but with indentation instead of braces). Kubernetes uses it for configuration. |
| **apiVersion + kind** | The two fields that identify a Kubernetes resource. `apiVersion: apps/v1` + `kind: Deployment` means "this is a Deployment from the apps API group, version 1." |

---

## Data Flow (Rules + inline — Phase 2)

```
Detection success
      │
      ▼
runRules(resource, yamlBlock) → RuleHit[]
      │
      ▼
applyAnnotations(document, element, rules) → badges on GitHub rows
      │
      ▼
saveManifestState({ yaml, resource, rules, url }) → chrome.storage.local
```

## Data Flow (Side panel + AI)

```
Side panel mounts → loadManifestState() + onChanged listener
      │
      ▼
User clicks "Explain Manifest"
      │
      ▼
POST /analyze  { yaml, resource, rules_triggered, provider? }
      │
      ▼
analyze_service → OpenAI (gpt-4o-mini) or Gemini (gemini-2.0-flash)
      │
      ▼
AnalyzeResponse { summary, suggestions, security_notes, provider_used }
      │
      ▼
Side panel renders explanation
```

---

## Data Flow (Phase 1 — Detection)

```
GitHub Page Load
      │
      ▼
Content Script runs (document_idle)
      │
      ▼
scanForContainer() — find the <table> or <pre> with code
      │
      ▼
extractText() — get plain text, strip line numbers
      │
      ▼
identifyYamlBlock() — does it have apiVersion: and kind:?
      │                         │
      │ yes                     │ no → stop, log debug
      ▼
parseYaml() — js-yaml.load() with safe schema
      │                         │
      │ success                 │ syntax error → return ParseError
      ▼
validateKubernetes() — is apiVersion valid? is kind known?
      │                         │
      │ valid                   │ invalid → return SemanticError(s)
      ▼
normalizeResource() — ensure metadata:{}, spec:{} exist
      │
      ▼
Set data-kubelens-id on element (prevent re-processing)
      │
      ▼
Return DetectionResult { resource, errors, source }
```

---

## File Layout

```
kubelens/
├── extension/
│   ├── src/
│   │   ├── contents/github.ts    ← entry point (content script)
│   │   ├── core/
│   │   │   ├── detect.ts, scanner.ts, parser.ts, …  ← detection pipeline
│   │   │   ├── rules/index.ts                      ← static rule engine
│   │   │   ├── annotate.ts                         ← inline DOM badges
│   │   │   └── __tests__/
│   │   ├── sidepanel/index.tsx
│   │   └── lib/
│   │       ├── api.ts, config.ts, types.ts
│   │       └── manifest-state.ts                   ← chrome.storage sync
│   └── package.json
├── backend/
│   ├── app/
│   │   ├── main.py              ← FastAPI app + CORS
│   │   ├── config.py            ← settings from .env
│   │   ├── routers/
│   │   │   ├── health.py        ← GET /health
│   │   │   └── analyze.py       ← POST /analyze
│   │   ├── services/
│   │   │   ├── analyze_service.py
│   │   │   ├── cache.py
│   │   │   └── llm/             ← OpenAI + Gemini providers
│   │   ├── prompts/manifest.py
│   │   └── schemas/analyze.py
│   ├── requirements.txt
│   └── .env.example
├── docs/                          ← you are here
└── README.md
```

---

## Decisions Log

| Decision | Rationale | Alternatives Considered |
|----------|-----------|------------------------|
| First YAML document only | Keeps MVP simple; multi-doc adds complexity with little user value for single-file views | Parse all docs, let user pick |
| Selector priority list | GitHub's DOM changes over time; a single ordered list is easy to patch | CSS `:has()` queries, XPath |
| 500K char text limit | Prevents browser tab from freezing on huge files | No limit (risk OOM), streaming parse |
| 300ms debounce | Balances responsiveness vs. avoiding redundant work during rapid DOM mutations | 100ms (too eager), 1s (too slow) |
| `JSON_SCHEMA` for js-yaml | Safest schema — no custom YAML types that could execute code | `DEFAULT_SCHEMA` (allows !!js/function) |
| Property-based testing | Detection engine is mostly pure functions — ideal for PBT | Only example-based unit tests |

---

*This document will be updated as new phases are implemented.*
