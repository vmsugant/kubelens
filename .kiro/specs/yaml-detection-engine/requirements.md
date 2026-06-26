# Requirements Document

## Introduction

The YAML Detection Engine is the core detection pipeline for the KubeLens Lite Chrome extension. It scans GitHub blob pages for Kubernetes manifest YAML, parses the first valid document, gates non-Kubernetes YAML, and normalizes the result into an internal resource shape. It also monitors for SPA navigation to re-run detection on page transitions.

## Glossary

- **Detection_Engine**: The module (`extension/src/core/detect.ts`) responsible for scanning the GitHub DOM, extracting YAML text, validating it as a Kubernetes manifest, and producing a normalized resource object.
- **K8sResource**: The internal normalized shape representing a parsed Kubernetes manifest: `{ apiVersion: string, kind: string, metadata: object, spec: object }`.
- **Code_Container**: The primary DOM element on a GitHub blob page that holds rendered source code (e.g., `table.highlight`, `pre` elements within `.blob-code`, or Plasmo-targeted selectors).
- **YAML_Block**: A contiguous text region within the Code_Container that contains YAML content identifiable by the presence of both `apiVersion:` and `kind:` fields.
- **Known_Kind_Set**: The predefined set of Kubernetes resource kinds supported for MVP: Deployment, Service, Pod, ConfigMap, Ingress, StatefulSet, DaemonSet, Job, CronJob, Secret, ServiceAccount, Role, RoleBinding, ClusterRole, ClusterRoleBinding, Namespace, PersistentVolumeClaim, PersistentVolume, HorizontalPodAutoscaler, NetworkPolicy.
- **Navigation_Observer**: The MutationObserver instance attached to `document.body` that detects GitHub SPA navigation events (Turbolinks/pjax) and triggers re-detection.
- **Annotation_Marker**: The `data-kubelens-id` data attribute placed on processed elements to prevent duplicate detection runs.
- **Parser**: The js-yaml `load` function used to parse YAML text into a JavaScript object.
- **Supported_Page**: A GitHub page matching the URL pattern `github.com/*/blob/*` (rendered file view).
- **ParseError**: A structured error produced when js-yaml encounters a syntax error, containing a message, and optionally a line number and column number.
- **SemanticError**: A structured error produced when a parsed YAML object fails Kubernetes-specific validation (missing required fields, invalid apiVersion pattern, or unrecognized kind).

## Requirements

### Requirement 1: DOM Scanning for Code Containers

**User Story:** As a developer viewing a Kubernetes YAML file on GitHub, I want the extension to automatically locate the code container on the page, so that YAML content can be extracted for analysis.

#### Acceptance Criteria

1. WHEN a Supported_Page loads and the DOM reaches idle state, THE Detection_Engine SHALL scan the DOM for a Code_Container by querying selectors in strict priority order: first `table.highlight`, then `pre` elements within `.blob-code` containers, then generic `pre` elements, and SHALL use the first element returned by the highest-priority matching selector.
2. IF no Code_Container is found on the page, THEN THE Detection_Engine SHALL log a debug message to the console and terminate detection without throwing an exception or displaying user-visible errors.
3. WHEN a Code_Container is found, THE Detection_Engine SHALL extract the text content from the matched element, excluding any line-number cells or non-code decorations injected by GitHub's rendering, producing a plain-text string suitable for YAML parsing.
4. IF the extracted text content exceeds 500,000 characters, THEN THE Detection_Engine SHALL truncate the text to the first 500,000 characters and proceed with detection on the truncated content.

### Requirement 2: YAML Block Identification

**User Story:** As a developer, I want the extension to identify YAML content within the code container, so that only relevant Kubernetes manifests are processed.

#### Acceptance Criteria

1. WHEN text is extracted from a Code_Container, THE Detection_Engine SHALL identify a YAML_Block by performing a case-sensitive substring search for `apiVersion:` and `kind:` and confirming both are present in the text.
2. IF the extracted text does not contain both `apiVersion:` and `kind:` substrings, THEN THE Detection_Engine SHALL terminate detection and log a debug message indicating no YAML_Block was found.
3. WHEN multiple YAML documents exist in the text (separated by `---`), THE Detection_Engine SHALL split on `---` delimiters, discard any empty segments produced by a leading `---`, and select the first non-empty document segment for processing.
4. IF the first non-empty document segment does not contain both `apiVersion:` and `kind:` substrings, THEN THE Detection_Engine SHALL terminate detection and log a debug message indicating no valid YAML_Block was found in the first document.

### Requirement 3: Kubernetes Manifest Gating

**User Story:** As a developer, I want the extension to distinguish Kubernetes YAML from other YAML files, so that only valid Kubernetes manifests trigger analysis.

#### Acceptance Criteria

1. WHEN a YAML_Block is identified, THE Detection_Engine SHALL validate that the `apiVersion` field matches the pattern `<group>/v<version>` or `v<version>` (for core API group resources), where `<group>` is one or more DNS label segments separated by dots (e.g., `apps`, `networking.k8s.io`) and `<version>` is a version string starting with a digit followed by an optional pre-release suffix (e.g., `1`, `1beta1`, `2alpha1`).
2. WHEN a YAML_Block is identified, THE Detection_Engine SHALL validate that the `kind` field value exists in the Known_Kind_Set using a case-sensitive comparison.
3. IF the `apiVersion` field does not match the required pattern, THEN THE Detection_Engine SHALL produce a SemanticError indicating the invalid `apiVersion` value and shall not pass the YAML_Block to downstream processing.
4. IF the `kind` field value is not in the Known_Kind_Set, THEN THE Detection_Engine SHALL produce a SemanticError indicating the unrecognized `kind` value and shall not pass the YAML_Block to downstream processing.
5. WHEN a YAML_Block is identified, THE Detection_Engine SHALL perform both `apiVersion` and `kind` validation independently and report all failing validations rather than stopping at the first failure.
6. IF the `apiVersion` or `kind` field is present but has an empty or null value, THEN THE Detection_Engine SHALL treat the field as failing validation and produce a SemanticError indicating the field is empty.

### Requirement 4: YAML Parsing

**User Story:** As a developer, I want the extension to parse YAML content into a structured object, so that downstream rule evaluation and analysis can operate on typed data.

#### Acceptance Criteria

1. WHEN a YAML_Block passes gating and its text is 1 MB or less, THE Parser SHALL parse the YAML text into a JavaScript object using js-yaml `load` with the `JSON_SCHEMA` safe schema.
2. IF the YAML text contains syntax errors, THEN THE Parser SHALL produce a ParseError result containing the error message, line number (when available), and column number (when available).
3. WHEN the YAML text contains multiple documents separated by `---`, THE Parser SHALL parse only the first document and discard subsequent documents.
4. THE Parser SHALL ensure that parsing valid YAML text and then serializing the resulting object back to YAML via js-yaml `dump` and re-parsing produces an object that is deep-equal (identical keys and values compared recursively) to the original parsed object.
5. IF the YAML text exceeds 1 MB in size, THEN THE Parser SHALL produce a ParseError result with a message indicating the input exceeds the maximum allowed size.
6. IF the YAML text parses successfully but the result is not a JavaScript object (e.g., it is a scalar, array, or null), THEN THE Parser SHALL produce a ParseError result with a message indicating that the parsed content is not a valid YAML mapping.

### Requirement 5: Resource Normalization

**User Story:** As a developer, I want parsed manifests normalized to a consistent shape, so that downstream consumers have a predictable interface.

#### Acceptance Criteria

1. WHEN parsing succeeds, THE Detection_Engine SHALL produce a K8sResource object containing the fields: `apiVersion`, `kind`, `metadata`, and `spec`, and SHALL include any additional top-level fields from the parsed object unchanged.
2. IF the parsed object is missing the `metadata` field, THEN THE Detection_Engine SHALL set `metadata` to an empty object `{}`.
3. IF the parsed object is missing the `spec` field, THEN THE Detection_Engine SHALL set `spec` to an empty object `{}`.
4. THE Detection_Engine SHALL preserve all original values of `apiVersion` and `kind` fields without modification during normalization.
5. IF the `metadata` or `spec` field is present but is not a plain object, THEN THE Detection_Engine SHALL replace that field's value with an empty object `{}`.

### Requirement 6: SPA Navigation Detection

**User Story:** As a developer navigating between files on GitHub without full page reloads, I want the extension to re-detect manifests on navigation, so that analysis stays current with the viewed file.

#### Acceptance Criteria

1. THE Navigation_Observer SHALL attach a MutationObserver to `document.body` with `childList` and `subtree` options enabled upon content script initialization.
2. WHEN the MutationObserver fires, THE Navigation_Observer SHALL debounce callbacks using a trailing-edge strategy with a 300 millisecond delay, resetting the timer on each subsequent mutation within the window, before evaluating whether a navigation occurred.
3. WHEN the debounce period elapses and the current `document.location.href` differs from the last recorded URL, THE Detection_Engine SHALL re-run the full detection pipeline on the current page and update the stored URL to the new value.
4. WHILE an element already has an Annotation_Marker attribute, THE Detection_Engine SHALL skip re-detection for that element.
5. IF the debounce period elapses and the current `document.location.href` has not changed from the last recorded URL, THEN THE Navigation_Observer SHALL not trigger re-detection.

### Requirement 7: Duplicate Detection Prevention

**User Story:** As a developer, I want the extension to avoid processing the same manifest multiple times, so that performance remains acceptable and no duplicate annotations appear.

#### Acceptance Criteria

1. WHEN detection completes successfully (producing a K8sResource result) on a Code_Container, THE Detection_Engine SHALL set the Annotation_Marker (`data-kubelens-id`) attribute on the processed element with a value containing a unique identifier for that detection run.
2. IF detection terminates due to gating rejection, parsing failure, or any error, THEN THE Detection_Engine SHALL NOT set the Annotation_Marker attribute on the element, allowing future detection attempts on that element.
3. WHILE a Code_Container has the Annotation_Marker attribute set, THE Detection_Engine SHALL skip detection for that element.
4. WHEN a navigation event causes the previously marked Code_Container element to be removed from the DOM, THE Detection_Engine SHALL allow detection to proceed on any new Code_Container elements present after navigation.

### Requirement 8: Error Handling and Logging

**User Story:** As a developer debugging the extension, I want detection failures logged clearly, so that I can diagnose issues without the extension crashing.

#### Acceptance Criteria

1. IF an unexpected error occurs during any detection pipeline step (DOM scanning, YAML extraction, gating, parsing, or normalization), THEN THE Detection_Engine SHALL catch the error, log the pipeline step name and the error message to the console, and return a null detection result without modifying the DOM.
2. WHEN detection is skipped due to gating (non-K8s YAML), THE Detection_Engine SHALL log the rejection reason (invalid `apiVersion` pattern or unrecognized `kind` value) at debug level.
3. WHEN multiple distinct `kind` values are found in the first YAML block, THE Detection_Engine SHALL use the first `kind` value that exists in the Known_Kind_Set and log each ignored `kind` value to the console at debug level.
4. THE Detection_Engine SHALL not throw unhandled exceptions that propagate to the host page from any detection or observation callback.
5. IF an unexpected error occurs within a Navigation_Observer callback, THEN THE Detection_Engine SHALL catch the error, log the error message to the console, and continue observing subsequent navigation events without disconnecting the observer.

### Requirement 9: Syntax and Semantic Error Reporting

**User Story:** As a developer viewing a malformed or invalid Kubernetes YAML file, I want the extension to surface syntax and semantic errors visibly, so that I can fix issues without switching to another tool.

#### Acceptance Criteria

1. WHEN the Parser produces a ParseError result, THE Detection_Engine SHALL include the error in the detection result with the error type set to "syntax", the error message from the Parser, and the line and column numbers when available from the Parser.
2. WHEN a parsed YAML object is missing required Kubernetes fields (`apiVersion` or `kind`), THE Detection_Engine SHALL produce a SemanticError with the error type set to "semantic", a message identifying which required field is absent, and the field name that is missing.
3. WHEN a parsed YAML object has an `apiVersion` value that does not match the expected pattern, THE Detection_Engine SHALL produce a SemanticError with the error type set to "semantic", a message that includes the actual invalid `apiVersion` value provided, and the expected pattern (`<group>/v<version>` or `v<version>`).
4. WHEN a parsed YAML object has a `kind` value not in the Known_Kind_Set, THE Detection_Engine SHALL produce a SemanticError with the error type set to "semantic" and a message that includes the unrecognized `kind` value provided.
5. THE Detection_Engine SHALL return all detected errors (syntactic and semantic) as a list in the detection result object, alongside any successfully normalized K8sResource fields that were extractable, rather than terminating on the first error.
6. IF the Parser produces a ParseError such that no valid YAML object is available, THEN THE Detection_Engine SHALL return only the syntax error list with no semantic errors and no partial K8sResource, since semantic validation requires a successfully parsed object.
7. WHEN semantic validation detects multiple errors on the same parsed YAML object (e.g., both `apiVersion` invalid and `kind` unrecognized), THE Detection_Engine SHALL include all applicable SemanticErrors in the error list.
