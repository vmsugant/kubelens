# Observability — KubeLens Lite

> How to see what the extension is doing, diagnose problems, and understand its behavior. Written from first principles.

---

## Level 1: What Is Observability?

Observability means being able to answer "what is my software doing right now?" and "why did it break?" without adding new code.

For KubeLens Lite, observability comes from three sources:

1. **Console logs** — messages the extension prints to Chrome DevTools
2. **DOM markers** — data attributes on the page that show what was processed
3. **Network tab** — HTTP requests between extension and backend

---

## Level 2: Where to Look

### Chrome DevTools Console (Extension Logs)

The detection engine logs at different levels depending on what happened:

| Level | What It Means | Example |
|-------|---------------|---------|
| `console.info` | Something good happened | `[KubeLens Lite] Detected Deployment "nginx" (apps/v1)` |
| `console.debug` | Normal skip — not an error | `[KubeLens Lite] No YAML block found (missing apiVersion/kind)` |
| `console.error` | Something unexpected broke | `[KubeLens Lite] Error in step "parse": unexpected token at line 12` |

**How to see these:**
1. Right-click the GitHub page → Inspect → Console tab
2. Make sure "All levels" is selected (including Verbose/Debug)
3. Filter by `[KubeLens Lite]` to see only our logs

### DOM Markers (What Was Processed)

After successful detection, the extension sets a `data-kubelens-id` attribute on the code container element. You can inspect this:

1. Right-click the code block on GitHub → Inspect
2. Look for `data-kubelens-id="..."` on the `<table>` or `<pre>` element
3. If present → detection ran successfully on this element
4. If absent → either detection hasn't run, or it failed/was gated

### Network Tab (Backend Communication)

When you click **Explain Manifest** in the side panel:

1. Open DevTools on the **side panel** (right-click inside the panel → Inspect)
2. Go to the **Network** tab
3. Look for `GET /health` on mount and `POST /analyze` after clicking Explain
4. Check the request payload (YAML + rules sent)
5. Check the response (`summary`, `suggestions`, `provider_used`)

If the request fails, the Status column shows the HTTP error code.

> **Tip:** The side panel has its own DevTools context, separate from the GitHub page tab.

### Side Panel State

The side panel itself is a diagnostic tool:
- "No manifest detected" → detection pipeline returned null
- "Backend: Connected" → `/health` endpoint responded OK
- "Backend: Not reachable" → backend is down or CORS is blocking

---

## Level 3: Understanding the Logging Architecture

### Why Console Logging (Not a Logging Service)?

Chrome extensions run in the user's browser. We can't send logs to a server because:
- It would require network permissions we don't need
- It would raise privacy concerns (sending page URLs to our server)
- The extension should work fully offline (except the AI explain feature)

So we use `console.*` methods, which are:
- Always available in any browser
- Filterable by level in DevTools
- Zero performance cost when DevTools is closed (browsers optimize this)

### Log Format Convention

All logs follow this pattern:
```
[KubeLens Lite] <message>
[KubeLens Lite] Error in step "<step_name>": <error_message>
```

The `<step_name>` maps to the pipeline step that failed:
- `scan` — couldn't find a code container
- `extract` — couldn't get text from the element
- `identify` — text didn't look like YAML
- `gate` — YAML wasn't a valid Kubernetes manifest
- `parse` — js-yaml couldn't parse the syntax
- `normalize` — couldn't build the K8sResource shape

### Why Data Attributes Instead of a State Store?

We mark processed elements with `data-kubelens-id` because:

1. **Survives across script re-runs** — if the content script re-initializes, it can see what was already processed
2. **Visible in DevTools** — you can inspect the DOM and immediately see the state
3. **No memory leaks** — when GitHub removes the element (SPA navigation), the marker goes with it
4. **Prevents duplicate work** — the scanner skips marked elements

This is a common pattern in content scripts. The alternative (keeping state in a JavaScript variable) would lose state on script re-injection and wouldn't be inspectable.

### What "Fail-Open" Means

The detection engine follows a "fail-open" philosophy:

- If something breaks, the extension does **nothing** (no crash, no error UI, no broken page)
- The error is logged to console for developers who are debugging
- The host page (GitHub) is never affected by our failures

This is critical because:
- A broken extension that crashes GitHub pages would get uninstalled immediately
- Chrome may disable extensions that throw too many errors
- Users don't need to know about detection failures on non-YAML pages

### Performance Observability

The debounce mechanism (300ms) means you won't see detection run on every tiny DOM change. If you're debugging timing:

1. Open Console
2. Navigate between files on GitHub
3. You should see detection logs appear ~300ms after navigation settles
4. If you see multiple rapid detections, the debounce may not be working

### Backend Observability (Step 3+)

The backend provides:

- **FastAPI auto-docs** at http://localhost:8000/docs — interactive API explorer; try `/health` and `/analyze` without the extension
- **Root endpoint** at http://localhost:8000/ — returns `{"service":"kubelens-lite","docs":"/docs"}`
- **Stub `/analyze`** — logs nothing by default yet; response includes `provider_used: "openai (stub)"` or `"gemini (stub)"` so you can confirm which provider was requested

Phase 4 will add structured logging for LLM requests and 503 responses when API keys are missing.

---

## Quick Diagnostic Checklist

When something isn't working:

```
□ Is the extension loaded? (chrome://extensions → is it listed and enabled?)
□ Is the content script running? (Console → "[KubeLens Lite] Content script active")
□ Is the page a blob view? (URL matches github.com/*/blob/*)
□ Is there a code container? (Console → no "No container found" debug message)
□ Does the YAML have apiVersion + kind? (Console → no "No YAML block" message)
□ Is the kind recognized? (Console → no "Unrecognized kind" error)
□ Is the element already marked? (Inspect → check for data-kubelens-id)
□ Is the backend running? (Side panel → "Connected")
□ Are there CORS errors? (Console → look for "blocked by CORS policy")
```

---

## Metrics We Track (Informally)

Since we can't send telemetry, these are things to check manually during testing:

| Metric | How to Measure | Healthy Value |
|--------|----------------|---------------|
| Detection latency | Console timestamp between "active" and "Detected" | < 100ms |
| False positives | Detection fires on non-K8s YAML | 0 (gating should catch) |
| False negatives | Known K8s YAML not detected | 0 (check selectors) |
| Duplicate detections | Same element processed twice | 0 (marker prevents) |
| Unhandled errors | Errors without `[KubeLens Lite]` prefix in console | 0 |

---

*This document will be updated as backend observability is added in Phase 4.*
