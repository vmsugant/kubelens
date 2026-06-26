# Implementation Plan: YAML Detection Engine

## Overview

Build the YAML Detection Engine as a pipeline of pure, independently testable TypeScript modules in `extension/src/core/`. Start with shared types and constants, implement each pipeline step bottom-up, wire them together in the orchestrator, and integrate into the existing content script. Property-based tests use fast-check with Vitest.

## Tasks

- [x] 1. Set up foundation: types, constants, and test infrastructure
  - [x] 1.1 Create shared type definitions
    - Create `extension/src/core/types.ts` with all interfaces: `K8sResource`, `ParseError`, `SemanticError`, `DetectionError`, `DetectionResult`, `PipelineStep`
    - _Requirements: 5.1, 9.1, 9.2, 9.3, 9.4_

  - [x] 1.2 Create constants module
    - Create `extension/src/core/constants.ts` with `CODE_CONTAINER_SELECTORS`, `MAX_TEXT_LENGTH`, `MAX_YAML_SIZE`, `DEBOUNCE_MS`, `ANNOTATION_MARKER`, `API_VERSION_PATTERN`, and `KNOWN_KIND_SET`
    - _Requirements: 1.1, 3.1, 3.2, 6.2_

  - [x] 1.3 Install fast-check and jsdom dev dependencies
    - Add `fast-check` and `jsdom` as devDependencies in `extension/package.json`
    - Create `extension/src/core/__tests__/` directory structure
    - _Requirements: (testing infrastructure)_

- [x] 2. Implement YAML parser module
  - [x] 2.1 Implement `parseYaml` function
    - Create `extension/src/core/parser.ts`
    - Use js-yaml `load` with `JSON_SCHEMA`
    - Enforce 1 MB size limit, reject non-object results (scalars, arrays, null)
    - Return discriminated union: `{ success: true; value }` or `{ success: false; error: ParseError }`
    - _Requirements: 4.1, 4.2, 4.5, 4.6_

  - [x] 2.2 Write property tests for parser
    - **Property 8: YAML Parse Round-Trip** — valid YAML parse→dump→re-parse produces deep-equal object
    - **Property 9: Invalid Input Produces ParseError** — invalid YAML, oversized input, and non-object results all return ParseError without throwing
    - **Validates: Requirements 4.1, 4.2, 4.4, 4.5, 4.6**

  - [x] 2.3 Write unit tests for parser
    - Test specific js-yaml error messages and line/column numbers
    - Test edge cases: empty string, whitespace-only, array result, scalar result, exactly 1 MB boundary
    - _Requirements: 4.1, 4.2, 4.5, 4.6_

- [x] 3. Implement YAML block identifier module
  - [x] 3.1 Implement `identifyYamlBlock` function
    - Create `extension/src/core/identifier.ts`
    - Check for both `apiVersion:` and `kind:` substrings (case-sensitive)
    - Split on `---` delimiters, discard leading empty segments, return first non-empty segment
    - Return `null` if no valid block found
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

  - [x] 3.2 Write property tests for identifier
    - **Property 3: YAML Block Identification** — returns non-null iff text contains both `apiVersion:` and `kind:`
    - **Property 4: Multi-Document Splitting** — returns first non-empty segment after splitting on `---`
    - **Validates: Requirements 2.1, 2.2, 2.3, 2.4**

  - [x] 3.3 Write unit tests for identifier
    - Test multi-document YAML with leading `---`, empty segments, mixed content
    - Test non-YAML content (Docker Compose, GitHub Actions without both fields)
    - _Requirements: 2.1, 2.2, 2.3, 2.4_

- [x] 4. Implement Kubernetes gating module
  - [x] 4.1 Implement `validateKubernetes` function
    - Create `extension/src/core/gate.ts`
    - Validate `apiVersion` against `API_VERSION_PATTERN` regex
    - Validate `kind` against `KNOWN_KIND_SET` (case-sensitive)
    - Handle empty/null/missing fields as validation failures
    - Collect all errors independently (no short-circuit)
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

  - [x] 4.2 Write property tests for gate
    - **Property 5: apiVersion Validation** — SemanticError iff string doesn't match `<group>/v<version>` or `v<version>`
    - **Property 6: Kind Validation** — SemanticError iff string not in Known_Kind_Set
    - **Property 7: Independent Validation** — both invalid fields produce at least two errors
    - **Validates: Requirements 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 9.3, 9.4, 9.5, 9.7**

  - [x] 4.3 Write unit tests for gate
    - Test known valid apiVersions: `v1`, `apps/v1`, `networking.k8s.io/v1`
    - Test invalid apiVersions: empty, null, `apps/`, `/v1`, `apps/1`
    - Test all 20 known kinds and several unknown kinds
    - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6_

- [x] 5. Implement resource normalizer module
  - [x] 5.1 Implement `normalizeResource` function
    - Create `extension/src/core/normalizer.ts`
    - Copy `apiVersion` and `kind` unchanged
    - Default `metadata` and `spec` to `{}` if missing or non-object
    - Preserve all other top-level fields
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

  - [x] 5.2 Write property tests for normalizer
    - **Property 10: Resource Normalization Preserves Identity and Defaults Missing Fields** — apiVersion/kind preserved, metadata/spec defaulted, extra fields kept
    - **Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5**

  - [x] 5.3 Write unit tests for normalizer
    - Test with complete objects, missing metadata, missing spec, non-object metadata/spec (arrays, strings)
    - Test preservation of extra fields like `data`, `status`
    - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_

- [x] 6. Checkpoint - Core pure functions
  - Ensure all tests pass, ask the user if questions arise.

- [x] 7. Implement DOM scanner module
  - [x] 7.1 Implement `scanForContainer` and `extractText` functions
    - Create `extension/src/core/scanner.ts`
    - Query selectors in priority order from `CODE_CONTAINER_SELECTORS`
    - Skip elements with `ANNOTATION_MARKER` attribute
    - Extract text content excluding line-number cells and GitHub decorations
    - Truncate at `MAX_TEXT_LENGTH` (500,000 chars)
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 7.3_

  - [x] 7.2 Write property tests for scanner
    - **Property 1: Selector Priority** — highest-priority selector always wins regardless of document order
    - **Property 2: Text Extraction with Truncation** — output is prefix of code text, capped at 500K chars
    - **Validates: Requirements 1.1, 1.3, 1.4**

  - [x] 7.3 Write unit tests for scanner
    - Test with jsdom fixtures mimicking GitHub DOM structures (table.highlight, .blob-code pre, generic pre)
    - Test annotation marker skip behavior
    - Test line-number stripping from table rows
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 7.3_

- [x] 8. Implement navigation observer module
  - [x] 8.1 Implement `createNavigationObserver` function
    - Create `extension/src/core/observer.ts`
    - Attach MutationObserver to `document.body` with `childList` and `subtree` options
    - Implement trailing-edge debounce with 300ms delay
    - Track last URL and only fire callback on URL change
    - Return `{ disconnect }` handle
    - _Requirements: 6.1, 6.2, 6.3, 6.5_

  - [x] 8.2 Write property tests for observer
    - **Property 11: Debounce Trailing-Edge Behavior** — callback fires exactly once after 300ms quiet period
    - **Property 12: Navigation Detection on URL Change** — re-detection iff URL differs from last recorded
    - **Validates: Requirements 6.2, 6.3, 6.5**

  - [x] 8.3 Write unit tests for observer
    - Test with fake timers: rapid mutations within window, timer reset behavior
    - Test disconnect stops observation
    - Test URL comparison logic
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

- [x] 9. Implement detection pipeline orchestrator
  - [x] 9.1 Implement `runDetection` function
    - Create `extension/src/core/detect.ts`
    - Wire pipeline: scanForContainer → extractText → identifyYamlBlock → parseYaml → validateKubernetes → normalizeResource
    - Wrap entire pipeline in try/catch for error containment
    - Set `ANNOTATION_MARKER` on successful detection only
    - Log errors with pipeline step name
    - Return `DetectionResult` in all cases (never throw)
    - _Requirements: 7.1, 7.2, 8.1, 8.4, 9.5, 9.6_

  - [x] 9.2 Write property tests for orchestrator
    - **Property 13: Annotation Marker Invariant** — marker set iff detection succeeds
    - **Property 14: Pipeline Error Containment** — exceptions at any step caught, null result returned
    - **Property 15: Parse Failure Yields Only Syntax Errors** — parse failure means no semantic errors in result
    - **Validates: Requirements 7.1, 7.2, 7.3, 8.1, 8.4, 9.5, 9.6**

  - [x] 9.3 Write integration tests for full pipeline
    - Test end-to-end with real K8s manifests (Deployment, Service, Pod, ConfigMap)
    - Test with non-K8s YAML (Docker Compose, GitHub Actions)
    - Test with invalid YAML syntax
    - Test with multi-document YAML
    - _Requirements: 1.1, 2.1, 3.1, 4.1, 5.1_

- [x] 10. Integrate into content script
  - [x] 10.1 Wire detection engine into `github.ts` content script
    - Import `runDetection` and `createNavigationObserver` into `extension/src/contents/github.ts`
    - Call `runDetection(document)` on init
    - Set up navigation observer to call `runDetection` on SPA navigation
    - Preserve existing `data-kubelens-lite` guard for script deduplication
    - _Requirements: 6.1, 6.3, 6.4, 7.4, 8.5_

- [x] 11. Final checkpoint - Full integration
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation
- Property tests validate universal correctness properties from the design document
- Unit tests validate specific examples and edge cases
- All modules in `extension/src/core/` are pure functions except `scanner.ts` (DOM) and `observer.ts` (MutationObserver)
- `fast-check` and `jsdom` need to be installed as devDependencies before running tests

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2", "1.3"] },
    { "id": 1, "tasks": ["2.1", "3.1", "4.1", "5.1"] },
    { "id": 2, "tasks": ["2.2", "2.3", "3.2", "3.3", "4.2", "4.3", "5.2", "5.3"] },
    { "id": 3, "tasks": ["7.1", "8.1"] },
    { "id": 4, "tasks": ["7.2", "7.3", "8.2", "8.3"] },
    { "id": 5, "tasks": ["9.1"] },
    { "id": 6, "tasks": ["9.2", "9.3"] },
    { "id": 7, "tasks": ["10.1"] }
  ]
}
```
