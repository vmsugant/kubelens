# Lessons Learned — KubeLens Lite

> A running log of what we learned, what surprised us, and what we'd do differently. Updated as each phase is completed.

---

## How to Use This Document

After completing each task or phase, add an entry here if you:
- Hit a surprising bug or behavior
- Discovered something non-obvious about the tools/APIs
- Made a decision you want to remember the reasoning for
- Found a better way to do something after the fact

Format: `### [Phase.Task] Title` with date, what happened, and the takeaway.

---

## Phase 0: Scaffold

### [0.2] Plasmo's Manifest Generation Is Magic (But Opaque)

**Date:** (fill in when encountered)

**What happened:** Plasmo generates `manifest.json` from annotations in your code (`PlasmoCSConfig`) and fields in `package.json` (`manifest` key). You never edit `manifest.json` directly.

**Takeaway:** If you need a Chrome permission or host pattern, look for where to declare it in Plasmo's conventions — not in a JSON file. The `package.json` → `manifest` field is the source of truth.

**First principles:** Chrome extensions need a `manifest.json` that declares permissions, scripts, and metadata. Traditionally you'd write this by hand. Plasmo abstracts it so you declare intent in TypeScript and it generates the manifest. Trade-off: less boilerplate, but you need to learn Plasmo's conventions instead of Chrome's raw API.

---

### [0.3] CORS Is Not Optional for Extensions

**Date:** 2026-05-24

**What happened:** The side panel runs in a `chrome-extension://` origin. When it fetches `http://localhost:8000`, the browser enforces CORS. Without explicit `Access-Control-Allow-Origin` headers from the backend, all requests fail with a CORS policy error in DevTools.

**Takeaway:** Always configure CORS on the backend from day one. We use `allow_origin_regex` in `backend/app/main.py` to match `chrome-extension://*` and localhost. Wildcard strings like `chrome-extension://*` do **not** work in Starlette's `allow_origins` list — use regex instead.

**First principles:** CORS exists because browsers don't trust scripts on one origin (github.com or chrome-extension://abc) to talk to servers on another origin (localhost:8000). The server must opt-in by sending headers. This prevents malicious websites from making requests to your local services.

---

### [0.4] Stub /analyze Before Real LLM (Step 3)

**Date:** 2026-05-24

**What happened:** We shipped `POST /analyze` as a **stub** that returns a structured `AnalyzeResponse` without calling OpenAI/Gemini. The side panel uses a sample Deployment manifest until Phase 3 wires real detection results via Chrome messaging.

**Takeaway:** Validate the full HTTP contract (request shape, CORS, UI states) before adding LLM complexity and API keys. The extension's `src/lib/types.ts` mirrors the backend Pydantic schemas.

**First principles:** Separate "does the pipe work?" from "is the AI good?" — integration failures (CORS, JSON shape, loading states) are easier to debug without network calls to external APIs.

---

## Phase 2: Rules + Inline Annotations

### [2.1] chrome.storage Instead of tabs Permission

**Date:** 2026-05-24

**What happened:** The side panel needs the latest manifest from the active GitHub tab. We used `chrome.storage.local` written by the content script and read by the side panel, with `chrome.storage.onChanged` for live updates.

**Takeaway:** Avoids `tabs` permission and background message routing for MVP. Trade-off: side panel only updates when detection runs on the current tab's page.

---

## Phase 3: Side Panel Wiring

### [3.1] Side Panel Has Its Own DevTools

**Date:** 2026-05-24

**What happened:** Network requests to `/analyze` appear in the side panel's DevTools context, not the GitHub tab's console.

**Takeaway:** Right-click inside the side panel → Inspect when debugging API calls.

---

## Phase 4: LLM Backend

### [4.1] Stub First, Then Real Providers

**Date:** 2026-05-24

**What happened:** `/analyze` now calls OpenAI (`gpt-4o-mini`, JSON mode) or Gemini (`gemini-2.0-flash`) via a shared `complete()` interface. Without API keys, the endpoint returns **503** with a clear message.

**Takeaway:** `pytest` verifies health and 503 without keys; add keys locally to test real explanations.

---

## Phase 1: YAML Detection

### [1.9] crypto.randomUUID() Availability in Content Scripts

**Date:** 2025

**What happened:** When implementing the annotation marker in `detect.ts`, we needed a unique ID for the `data-kubelens-id` attribute. `crypto.randomUUID()` is the cleanest option but isn't available in all environments (e.g., non-secure contexts, older browsers, Node.js test environments without the Web Crypto API). Added a fallback to `Date.now()` for environments where `crypto.randomUUID` is undefined.

**Takeaway:** Always guard browser-specific APIs with feature detection, especially in code that also runs in test environments (jsdom/Node). Content scripts run in secure contexts (HTTPS GitHub pages), so `crypto.randomUUID()` will work in production, but tests may need the fallback.

**First principles:** `crypto.randomUUID()` generates a v4 UUID using the Web Crypto API. It requires a secure context (HTTPS or localhost). Chrome extension content scripts always run in secure contexts on HTTPS pages, but test runners (Vitest with jsdom) may not provide it by default.

---

### [1.x] Template Entry

**Date:**

**What happened:**

**Takeaway:**

**First principles:**

---

## Concepts I Learned Along the Way

This section captures "aha moments" about Kubernetes and Chrome extensions.

### What Is Kubernetes, Actually?

Kubernetes (K8s) is a system that runs your applications across multiple machines. You describe what you want ("run 3 copies of my web server, each with 512MB RAM") in a YAML file called a **manifest**, and Kubernetes makes it happen.

The key insight: Kubernetes is **declarative**. You don't say "start a container." You say "I want this state to exist" and K8s figures out how to get there.

### What's in a Kubernetes Manifest?

Every manifest has at minimum:
```yaml
apiVersion: apps/v1      # Which API group and version
kind: Deployment         # What type of resource
metadata:
  name: my-app          # Human-readable identifier
spec:
  ...                   # The desired state (varies by kind)
```

- `apiVersion` tells K8s which API to use. `v1` = core (Pods, Services). `apps/v1` = the apps group (Deployments, StatefulSets).
- `kind` tells K8s what you're creating. Each kind has different `spec` fields.
- `metadata.name` is how you refer to this resource later.

### What's a Chrome Content Script?

A content script is JavaScript that Chrome injects into a web page. It can:
- Read and modify the page's DOM (HTML elements)
- Listen for DOM changes (MutationObserver)
- Communicate with other extension parts (side panel, background script)

It **cannot**:
- Access the page's JavaScript variables (isolated world)
- Make requests that violate CORS (same rules as the page)
- Run before the page loads (unless configured with `run_at: "document_start"`)

### What's a MutationObserver?

A browser API that calls your function whenever the DOM changes. You specify what to watch:
- `childList: true` — elements added/removed
- `subtree: true` — watch all descendants, not just direct children

GitHub uses SPA navigation (changes the URL and swaps page content without a full reload). MutationObserver is how we detect "the user navigated to a new file" without the page actually reloading.

### What's Property-Based Testing?

Instead of writing specific test cases ("given this input, expect this output"), you describe **properties** that should always hold:

- "For ANY valid YAML, parse→dump→re-parse produces the same object"
- "For ANY string not in the Known_Kind_Set, validation returns an error"

The testing library (fast-check) generates hundreds of random inputs and checks the property holds for all of them. This catches edge cases you'd never think to write manually.

---

## Mistakes to Avoid (Collected Wisdom)

| Mistake | Why It's Bad | What to Do Instead |
|---------|--------------|-------------------|
| Editing `manifest.json` directly | Plasmo overwrites it on every build | Edit `package.json` → `manifest` field |
| Putting API keys in extension code | Anyone can extract them from the `.crx` file | Keys only in backend `.env` |
| Using `DEFAULT_SCHEMA` in js-yaml | Allows `!!js/function` which executes code | Always use `JSON_SCHEMA` (safe) |
| Not debouncing MutationObserver | GitHub's DOM changes rapidly during navigation; you'd run detection 50+ times | Trailing-edge debounce (300ms) |
| Throwing errors from content scripts | Can crash the host page or get extension disabled | Always catch, log, return null |
| Testing DOM code without jsdom | Real browser tests are slow and flaky | Use jsdom for unit tests, manual test for visual verification |

---

## Future features (deferred)

### Content-based YAML detection (`looksLikeYamlContent`)

**Deferred:** 2026-05-24

**Idea:** Scan file text for multiple `key: value` lines (YAML-shaped) even when the GitHub URL has no `.yml` / `.yaml` extension — e.g. `K8sManifest`, `values`, `.txt` files containing YAML.

**Why deferred:** Extension-in-URL is enough for most blob views; content heuristics add false positives (README snippets, markdown code blocks).

**When to add:** Support extensionless manifest paths, Helm `values` without suffix, or gist URLs.

**Sketch:**

```typescript
// Require ≥2 lines matching /^\s*[\w"'*-][\w".\/-]*:\s/
// Run only after isYamlFileUrl() fails; before or instead of K8s apiVersion/kind fallback
```

---

*Add entries as you work through each phase. This is your personal knowledge base.*
