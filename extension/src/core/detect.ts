import { ANNOTATION_MARKER } from "./constants"
import { parseAllDocuments } from "./documents"
import { validateKubernetes } from "./gate"
import { extractYamlContent } from "./identifier"
import { normalizeResource } from "./normalizer"
import { extractText, scanForContainer } from "./scanner"
import { buildTree, countKeys, maxDepth } from "./tree"
import type { DetectionResult, PipelineStep, YamlStats } from "./types"

/**
 * Runs the full YAML detection pipeline on a GitHub page.
 * Catches all errors, logs them, and returns a safe DetectionResult (never throws).
 *
 * Pipeline:
 *   1. scan      — find GitHub code container in the DOM
 *   2. extract   — pull plain text from the container
 *   3. identify  — accept .yml/.yaml URLs or K8s-shaped content
 *   4. parse     — split multi-doc YAML and parse each doc (classify happens here)
 *   5. primary   — pick the first successfully parsed document
 *   6. gate      — validate apiVersion/kind (kubernetes only)
 *   7. normalize — build K8sResource (kubernetes only, if gate passed)
 *   8. enrich    — set annotation marker, stats, and side-panel tree
 */
export function runDetection(doc: Document, pageUrl = doc.location?.href ?? ""): DetectionResult {
  const nullResult: DetectionResult = {
    fileType: null,
    resource: null,
    parsed: null,
    documents: [],
    errors: [],
    yamlBlock: null,
    stats: null,
    tree: [],
    source: null
  }
  let currentStep: PipelineStep = "scan"

  try {
    // Step 1: Scan for a code container element (table.highlight, pre, etc.)
    currentStep = "scan"
    console.log("[KubeLens] Starting detection pipeline...")
    const element = scanForContainer(doc)
    if (element === null) {
      console.log("[KubeLens] ❌ No code container found on page")
      return nullResult
    }
    console.log("[KubeLens] ✓ Found code container:", element.tagName, element.className)

    // Step 2: Extract text from the element (strip line numbers, truncate if huge)
    currentStep = "extract"
    const { text, truncated } = extractText(element)
    console.log(
      `[KubeLens] ✓ Extracted text: ${text.length} chars${truncated ? " (truncated)" : ""}`
    )

    // Step 3: Decide if this page content is YAML we should lint
    currentStep = "identify"
    const yamlBlock = extractYamlContent(text, pageUrl)
    if (yamlBlock === null) {
      console.log("[KubeLens] ❌ No YAML content detected (.yaml URL or apiVersion/kind required)")
      return nullResult
    }
    console.log(`[KubeLens] ✓ YAML content identified: ${yamlBlock.length} chars`)

    // Step 4: Parse each --- document and classify file type (k8s, actions, compose, generic)
    currentStep = "parse"
    const documents = parseAllDocuments(yamlBlock, pageUrl)
    if (documents.length === 0) {
      console.log("[KubeLens] ❌ No documents after split")
      return nullResult
    }
    console.log(`[KubeLens] ✓ Parsed ${documents.length} document(s)`)

    // Step 5: Use the first doc that parsed; fall back to doc 0 for syntax-error reporting
    const primary =
      documents.find((d) => d.parsed !== null) ?? documents[0]

    if (primary.parseError) {
      console.log("[KubeLens] ❌ YAML parse failed:", primary.parseError.message)
      return {
        ...nullResult,
        errors: [primary.parseError],
        yamlBlock: primary.yaml,
        documents,
        source: { element, rawText: text, truncated }
      }
    }

    const parsed = primary.parsed!
    const fileType = primary.fileType
    console.log(`[KubeLens] ✓ Primary document: ${primary.label} (${fileType})`)

    // Step 6–7: Kubernetes-only semantic gate and resource normalization
    currentStep = "classify"
    let resource = null
    const errors = []

    if (fileType === "kubernetes") {
      currentStep = "gate"
      const semanticErrors = validateKubernetes(parsed)
      errors.push(...semanticErrors)
      if (semanticErrors.length > 0) {
        console.log(
          "[KubeLens] ❌ K8s validation failed:",
          semanticErrors.map((e) => e.message).join("; ")
        )
      } else {
        console.log("[KubeLens] ✓ Valid K8s manifest:", parsed.apiVersion, parsed.kind)
        currentStep = "normalize"
        resource = normalizeResource(parsed)
      }
    }

    // Step 8: Mark element as processed; build stats and tree for the side panel
    const markerId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : String(Date.now())
    element.setAttribute(ANNOTATION_MARKER, markerId)

    const stats: YamlStats = {
      warnings: 0,
      errors: errors.length,
      keyCount: countKeys(parsed),
      depth: maxDepth(parsed),
      documentCount: documents.length
    }

    const tree = buildTree(parsed)

    console.log(
      `[KubeLens] ✅ Detection complete: ${fileType} — ${documents.length} doc(s), ${stats.keyCount} keys`
    )

    return {
      fileType,
      resource,
      parsed,
      documents,
      errors,
      yamlBlock: primary.yaml,
      stats,
      tree,
      source: { element, rawText: text, truncated }
    }
  } catch (error) {
    console.error(
      `[KubeLens] 💥 Unexpected error in step "${currentStep}":`,
      error instanceof Error ? error.message : error
    )
    return nullResult
  }
}
