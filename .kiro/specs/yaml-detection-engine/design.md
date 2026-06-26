# Design Document: YAML Detection Engine

## Overview

The YAML Detection Engine is the Phase 1 core module for the KubeLens Lite Chrome extension. It provides a complete pipeline that scans GitHub blob pages for Kubernetes manifest YAML, validates and parses the content, and normalizes it into a typed internal representation. The engine also monitors SPA navigation events to re-run detection as users navigate between files.

The engine runs entirely client-side within the Plasmo content script context on `github.com/*` pages. It uses `js-yaml` for parsing and a MutationObserver for SPA navigation detection. The design prioritizes reliability (never crash the host page), performance (debounced observation, early termination), and testability (pure functions for parsing/validation/normalization, isolated DOM interaction layer).

### Key Design Decisions

1. **Pipeline architecture**: Each detection step is a discrete function that either returns a result or terminates early. This makes each step independently testable and allows clear error attribution.
2. **First-document-only**: Multi-document YAML files are split on `---` but only the first non-empty document is processed, keeping the MVP scope manageable.
3. **Fail-open with logging**: Detection failures never throw to the host page. Errors are caught, logged, and result in a null detection result.
4. **Selector priority list**: GitHub's DOM structure varies; a prioritized selector list provides resilience against layout changes while keeping the logic in one configurable location.

## Architecture

```mermaid
flowchart TD
    subgraph ContentScript["Content Script (github.ts)"]
        INIT[init] --> NAV[NavigationObserver]
        INIT --> DET[runDetection]
        NAV -->|debounced URL change| DET
    end

    subgraph DetectionPipeline["Detection Pipeline (detect.ts)"]
        DET --> SCAN[scanForContainer]
        SCAN --> EXTRACT[extractText]
        EXTRACT --> IDENTIFY[identifyYamlBlock]
        IDENTIFY --> GATE[gateKubernetes]
        GATE --> PARSE[parseYaml]
        PARSE --> NORMALIZE[normalizeResource]
        NORMALIZE --> RESULT[DetectionResult]
    end

    subgraph Errors["Error Collection"]
        GATE -->|SemanticError| ERR[errors list]
        PARSE -->|ParseError| ERR
        ERR --> RESULT
    end

    subgraph DuplicatePrevention["Duplicate Prevention"]
        SCAN -->|has marker?| SKIP[skip element]
        NORMALIZE -->|success| MARK[set annotation marker]
    end
```

### Component Interaction

```mermaid
sequenceDiagram
    participant DOM as GitHub DOM
    participant Nav as NavigationObserver
    participant Det as DetectionPipeline
    participant Parser as YamlParser
    participant Gate as K8sGate
    participant Norm as Normalizer

    DOM->>Nav: MutationObserver fires
    Nav->>Nav: debounce 300ms
    Nav->>Det: URL changed → runDetection()
    Det->>DOM: querySelector (priority list)
    DOM-->>Det: Code_Container element
    Det->>Det: extractText()
    Det->>Det: identifyYamlBlock()
    Det->>Parser: parseYaml(text)
    Parser-->>Det: parsed object or ParseError
    Det->>Gate: validateK8s(parsed)
    Gate-->>Det: valid or SemanticError[]
    Det->>Norm: normalize(parsed)
    Norm-->>Det: K8sResource
    Det->>DOM: set data-kubelens-id
    Det-->>Nav: DetectionResult
```

## Components and Interfaces

### Module Structure

```
extension/src/core/
├── detect.ts           # Main pipeline orchestrator
├── scanner.ts          # DOM scanning and text extraction
├── identifier.ts       # YAML block identification and splitting
├── gate.ts             # Kubernetes manifest validation
├── parser.ts           # js-yaml wrapper with error handling
├── normalizer.ts       # Resource normalization
├── observer.ts         # MutationObserver + debounce logic
├── constants.ts        # Selectors, Known_Kind_Set, regex patterns
└── types.ts            # All shared type definitions
```

### Interface Definitions

```typescript
// === types.ts ===

/** Normalized Kubernetes resource */
export interface K8sResource {
  apiVersion: string
  kind: string
  metadata: Record<string, unknown>
  spec: Record<string, unknown>
  [key: string]: unknown // additional top-level fields preserved
}

/** Syntax error from js-yaml parsing */
export interface ParseError {
  type: "syntax"
  message: string
  line?: number
  column?: number
}

/** Semantic error from K8s validation */
export interface SemanticError {
  type: "semantic"
  message: string
  field: string
}

/** Union of all detection errors */
export type DetectionError = ParseError | SemanticError

/** Final result of the detection pipeline */
export interface DetectionResult {
  resource: K8sResource | null
  errors: DetectionError[]
  source: {
    element: Element
    rawText: string
    truncated: boolean
  } | null
}

/** Pipeline step names for error attribution */
export type PipelineStep =
  | "scan"
  | "extract"
  | "identify"
  | "gate"
  | "parse"
  | "normalize"
```

```typescript
// === scanner.ts ===

/**
 * Scans the DOM for a code container using prioritized selectors.
 * Returns the first matching element or null.
 * Skips elements that already have the annotation marker.
 */
export function scanForContainer(doc: Document): Element | null

/**
 * Extracts plain text from a code container element,
 * stripping line numbers and GitHub decorations.
 * Truncates at MAX_TEXT_LENGTH (500,000 chars).
 */
export function extractText(element: Element): { text: string; truncated: boolean }
```

```typescript
// === identifier.ts ===

/**
 * Checks if text contains both apiVersion: and kind: substrings.
 * If multi-doc (--- separators), splits and returns first non-empty segment.
 * Returns null if no valid YAML block found.
 */
export function identifyYamlBlock(text: string): string | null
```

```typescript
// === gate.ts ===

/**
 * Validates that a parsed object has valid apiVersion and kind for K8s.
 * Returns an array of SemanticErrors (empty if valid).
 * Performs all validations independently (does not short-circuit).
 */
export function validateKubernetes(parsed: Record<string, unknown>): SemanticError[]
```

```typescript
// === parser.ts ===

/**
 * Parses YAML text using js-yaml with JSON_SCHEMA.
 * Returns either the parsed object or a ParseError.
 * Enforces 1MB size limit.
 */
export function parseYaml(
  text: string
): { success: true; value: Record<string, unknown> } | { success: false; error: ParseError }
```

```typescript
// === normalizer.ts ===

/**
 * Normalizes a parsed K8s object into the K8sResource shape.
 * Defaults metadata and spec to {} if missing or non-object.
 * Preserves all other top-level fields.
 */
export function normalizeResource(parsed: Record<string, unknown>): K8sResource
```

```typescript
// === observer.ts ===

/**
 * Creates and attaches a MutationObserver to document.body.
 * Debounces mutations with trailing-edge 300ms.
 * Calls onNavigate when URL changes after debounce.
 */
export function createNavigationObserver(
  onNavigate: () => void
): { disconnect: () => void }
```

```typescript
// === detect.ts (orchestrator) ===

/**
 * Runs the full detection pipeline.
 * Catches all errors, logs them, and returns a safe DetectionResult.
 * Sets annotation marker on successful detection.
 */
export function runDetection(doc: Document): DetectionResult
```

### Constants

```typescript
// === constants.ts ===

/** Ordered selector list — first match wins */
export const CODE_CONTAINER_SELECTORS = [
  "table.highlight",
  ".blob-code pre",
  "pre"
] as const

/** Maximum text length before truncation */
export const MAX_TEXT_LENGTH = 500_000

/** Maximum YAML size for parsing (1 MB) */
export const MAX_YAML_SIZE = 1_048_576

/** Debounce delay for navigation observer */
export const DEBOUNCE_MS = 300

/** Annotation marker attribute name */
export const ANNOTATION_MARKER = "data-kubelens-id"

/** apiVersion regex pattern */
export const API_VERSION_PATTERN =
  /^(?:[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*\/)?v\d[a-z0-9]*$/

/** Known Kubernetes resource kinds (MVP set) */
export const KNOWN_KIND_SET = new Set([
  "Deployment",
  "Service",
  "Pod",
  "ConfigMap",
  "Ingress",
  "StatefulSet",
  "DaemonSet",
  "Job",
  "CronJob",
  "Secret",
  "ServiceAccount",
  "Role",
  "RoleBinding",
  "ClusterRole",
  "ClusterRoleBinding",
  "Namespace",
  "PersistentVolumeClaim",
  "PersistentVolume",
  "HorizontalPodAutoscaler",
  "NetworkPolicy"
])
```

## Data Models

### K8sResource

The normalized output of a successful detection. Preserves all original fields while guaranteeing the four core fields exist.

```typescript
interface K8sResource {
  apiVersion: string        // e.g., "apps/v1", "v1"
  kind: string              // e.g., "Deployment", "Service"
  metadata: Record<string, unknown>  // defaults to {} if missing
  spec: Record<string, unknown>      // defaults to {} if missing
  [key: string]: unknown    // e.g., "status", "data" for ConfigMap
}
```

### ParseError

Produced when js-yaml encounters a syntax issue or the input violates size/type constraints.

```typescript
interface ParseError {
  type: "syntax"            // discriminator
  message: string           // human-readable error description
  line?: number             // 1-based line number (when available)
  column?: number           // 1-based column number (when available)
}
```

### SemanticError

Produced when a parsed YAML object fails Kubernetes-specific validation.

```typescript
interface SemanticError {
  type: "semantic"          // discriminator
  message: string           // e.g., "Unrecognized kind: MyCustomResource"
  field: string             // "apiVersion" | "kind"
}
```

### DetectionResult

The complete output of the detection pipeline, containing either a resource, errors, or both (partial success is not possible — resource is null when errors prevent normalization).

```typescript
interface DetectionResult {
  resource: K8sResource | null
  errors: DetectionError[]
  source: {
    element: Element        // the matched Code_Container
    rawText: string         // extracted text (possibly truncated)
    truncated: boolean      // true if text was truncated at 500K chars
  } | null
}
```

### State Diagram: Detection Pipeline

```mermaid
stateDiagram-v2
    [*] --> Scanning
    Scanning --> NoContainer: no element found
    Scanning --> Extracting: element found
    NoContainer --> [*]: log debug, return null

    Extracting --> Identifying: text extracted
    Identifying --> NoYaml: missing apiVersion/kind
    NoYaml --> [*]: log debug, return null

    Identifying --> Parsing: YAML block found
    Parsing --> ParseFailed: syntax error
    ParseFailed --> [*]: return ParseError

    Parsing --> Gating: parsed successfully
    Gating --> GateFailed: invalid apiVersion/kind
    GateFailed --> [*]: return SemanticErrors

    Gating --> Normalizing: valid K8s manifest
    Normalizing --> Success: K8sResource produced
    Success --> [*]: set marker, return result
```

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Selector Priority

*For any* DOM document containing multiple code container elements matching different selectors from the priority list, `scanForContainer` SHALL always return the element matching the highest-priority selector (table.highlight > .blob-code pre > pre), regardless of document order.

**Validates: Requirements 1.1**

### Property 2: Text Extraction with Truncation

*For any* code container element with text content, `extractText` SHALL return a string that is a prefix of the element's code-only text content (excluding line numbers and decorations), and whose length is at most 500,000 characters. If the original text exceeds 500,000 characters, the returned string SHALL be exactly 500,000 characters long.

**Validates: Requirements 1.3, 1.4**

### Property 3: YAML Block Identification

*For any* text string, `identifyYamlBlock` SHALL return a non-null result if and only if the text (or its first non-empty document segment after splitting on `---`) contains both the substring `apiVersion:` and the substring `kind:`.

**Validates: Requirements 2.1, 2.2, 2.4**

### Property 4: Multi-Document Splitting

*For any* text string containing `---` delimiters, `identifyYamlBlock` SHALL return the first non-empty segment after splitting on `---` line delimiters, discarding any leading empty segments produced by a leading `---`.

**Validates: Requirements 2.3**

### Property 5: apiVersion Validation

*For any* string value in the `apiVersion` field, `validateKubernetes` SHALL produce a SemanticError containing the actual invalid value if and only if the string does not match the pattern `<group>/v<version>` or `v<version>` (where group is DNS labels separated by dots and version starts with a digit). Valid apiVersion strings SHALL produce no error for that field.

**Validates: Requirements 3.1, 3.3, 3.6, 9.3**

### Property 6: Kind Validation

*For any* string value in the `kind` field, `validateKubernetes` SHALL produce a SemanticError containing the actual unrecognized value if and only if the string is not a member of the Known_Kind_Set (case-sensitive comparison). Valid kind strings SHALL produce no error for that field.

**Validates: Requirements 3.2, 3.4, 3.6, 9.4**

### Property 7: Independent Validation — All Errors Collected

*For any* parsed object with both an invalid `apiVersion` and an invalid `kind`, `validateKubernetes` SHALL return at least two SemanticErrors — one for each invalid field — rather than stopping at the first failure.

**Validates: Requirements 3.5, 9.5, 9.7**

### Property 8: YAML Parse Round-Trip

*For any* valid YAML text that parses to a JavaScript object (mapping), parsing the text with js-yaml `load`, then serializing with `dump`, then re-parsing with `load` SHALL produce an object that is deep-equal to the original parsed object.

**Validates: Requirements 4.1, 4.4**

### Property 9: Invalid Input Produces ParseError

*For any* input that is syntactically invalid YAML, exceeds 1 MB in size, or parses to a non-object type (scalar, array, or null), `parseYaml` SHALL return a failure result containing a ParseError with a descriptive message, and SHALL never throw an exception.

**Validates: Requirements 4.2, 4.5, 4.6**

### Property 10: Resource Normalization Preserves Identity and Defaults Missing Fields

*For any* valid parsed object containing `apiVersion` and `kind` fields, `normalizeResource` SHALL produce a K8sResource where: (a) `apiVersion` and `kind` are identical to the input values, (b) `metadata` is the input's metadata if it is a plain object, otherwise `{}`, (c) `spec` is the input's spec if it is a plain object, otherwise `{}`, and (d) all other top-level fields from the input are preserved unchanged.

**Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

### Property 11: Debounce Trailing-Edge Behavior

*For any* sequence of mutation events arriving within a 300ms window, the navigation callback SHALL fire exactly once after 300ms of quiet (no new mutations), and each new mutation within the window SHALL reset the timer.

**Validates: Requirements 6.2**

### Property 12: Navigation Detection on URL Change

*For any* sequence of debounce completions, the detection pipeline SHALL re-run if and only if the current `document.location.href` differs from the last recorded URL. When the URL has not changed, no re-detection SHALL occur.

**Validates: Requirements 6.3, 6.5**

### Property 13: Annotation Marker Invariant

*For any* detection run, the annotation marker (`data-kubelens-id`) SHALL be set on the code container element if and only if detection completes successfully (producing a K8sResource). Failed detections (gating rejection, parse error, or any error) SHALL NOT set the marker.

**Validates: Requirements 7.1, 7.2, 7.3**

### Property 14: Pipeline Error Containment

*For any* unexpected exception thrown during any pipeline step (scan, extract, identify, gate, parse, normalize), the `runDetection` function SHALL catch the error, return a null detection result, and SHALL NOT propagate the exception to the caller.

**Validates: Requirements 8.1, 8.4**

### Property 15: Parse Failure Yields Only Syntax Errors

*For any* YAML text that fails parsing (producing a ParseError), the detection result SHALL contain only syntax-type errors and no semantic-type errors, since semantic validation requires a successfully parsed object.

**Validates: Requirements 9.6**

## Error Handling

### Strategy: Fail-Open with Structured Logging

The detection engine follows a "never crash the host page" philosophy. Every pipeline step is wrapped in error handling that catches exceptions and converts them to structured results.

### Error Flow

```mermaid
flowchart TD
    subgraph Pipeline["Detection Pipeline"]
        STEP[Any Pipeline Step]
        STEP -->|success| NEXT[Next Step]
        STEP -->|expected error| RESULT[DetectionResult with errors]
        STEP -->|unexpected throw| CATCH[catch block]
        CATCH --> LOG[console.error with step name]
        CATCH --> NULL[return null result]
    end

    subgraph Observer["Navigation Observer"]
        MUT[Mutation Callback]
        MUT -->|success| DET[runDetection]
        MUT -->|unexpected throw| OLOG[console.error]
        OLOG --> CONT[continue observing]
    end
```

### Error Categories

| Category | Source | Handling | User Impact |
|----------|--------|----------|-------------|
| No container found | Scanner | Log debug, return null | None — page has no code |
| No YAML block | Identifier | Log debug, return null | None — not a YAML file |
| Syntax error | js-yaml | Return ParseError in result | Error surfaced to user |
| Semantic error | Gate | Return SemanticError(s) in result | Error surfaced to user |
| Size exceeded | Parser | Return ParseError in result | Error surfaced to user |
| Unexpected exception | Any step | Catch, log, return null | Silent — logged for debugging |
| Observer error | MutationObserver callback | Catch, log, continue | Silent — observer stays active |

### Error Accumulation

The pipeline collects all applicable errors rather than short-circuiting:
- If parsing fails → only syntax errors returned (semantic validation cannot run)
- If parsing succeeds but gating fails → all semantic errors collected (both apiVersion and kind checked independently)
- Unexpected exceptions at any step → pipeline terminates with null result and logged error

### Logging Levels

| Level | Usage |
|-------|-------|
| `console.debug` | No container found, no YAML block, gating rejection reasons |
| `console.error` | Unexpected exceptions with pipeline step name |
| `console.info` | Successful detection (resource kind + name) |

## Testing Strategy

### Testing Framework

- **Unit tests**: Vitest (already configured in the project)
- **Property-based tests**: `fast-check` library with Vitest integration
- **Environment**: Node.js (vitest.config.ts already set to `environment: "node"`)
- **DOM mocking**: `jsdom` or lightweight DOM stubs for scanner tests

### Test Organization

```
extension/src/core/__tests__/
├── scanner.test.ts         # DOM scanning + text extraction
├── scanner.property.test.ts # Property tests for selector priority, truncation
├── identifier.test.ts      # YAML block identification
├── identifier.property.test.ts # Property tests for splitting, identification
├── gate.test.ts            # K8s validation
├── gate.property.test.ts   # Property tests for apiVersion/kind validation
├── parser.test.ts          # YAML parsing
├── parser.property.test.ts # Property tests for round-trip, error handling
├── normalizer.test.ts      # Resource normalization
├── normalizer.property.test.ts # Property tests for normalization invariants
├── observer.test.ts        # Navigation observer (fake timers)
├── observer.property.test.ts # Property tests for debounce behavior
├── detect.test.ts          # Integration: full pipeline
└── detect.property.test.ts # Property tests for error containment, marker invariant
```

### Property-Based Testing Configuration

- **Library**: `fast-check` (TypeScript-native, excellent Vitest integration)
- **Minimum iterations**: 100 per property test
- **Tag format**: `// Feature: yaml-detection-engine, Property N: <title>`
- Each property test maps to exactly one Correctness Property from this document

### Unit Test Focus Areas

Unit tests complement property tests by covering:
- Specific GitHub DOM structures (real-world fixture HTML)
- Known Kubernetes manifest examples (Deployment, Service, Pod)
- Specific js-yaml error messages and line numbers
- Observer lifecycle (attach, disconnect, re-attach after navigation)
- Integration between pipeline steps (end-to-end with fixture YAML)

### Test Fixtures

- Valid K8s manifests: Deployment, Service, Pod, ConfigMap (real-world examples)
- Invalid YAML: syntax errors at various positions
- Non-K8s YAML: Docker Compose, GitHub Actions, generic config files
- Multi-document YAML: with leading `---`, empty segments, mixed valid/invalid
- Edge cases: empty files, binary content, extremely long lines

### Coverage Goals

- All pure functions (identifier, gate, parser, normalizer): 100% branch coverage via property + unit tests
- Scanner: tested with DOM stubs covering all selector variants
- Observer: tested with fake timers for debounce behavior
- Pipeline orchestrator: integration tests covering all termination paths

