import type { PlasmoCSConfig } from "plasmo"

import { applyAnnotations, clearAnnotationUI } from "../core/annotate"
import { fileTypeLabel } from "../core/classifier"
import { ANNOTATION_MARKER } from "../core/constants"
import { runDetection } from "../core/detect"
import { createNavigationObserver } from "../core/observer"
import { runRules } from "../core/rules"
import { saveYamlState } from "../lib/manifest-state"

export const config: PlasmoCSConfig = {
  matches: ["https://github.com/*"],
  run_at: "document_idle"
}

const MARKER = "data-kubelens-lite"

async function processPage() {
  document.querySelectorAll(`[${ANNOTATION_MARKER}]`).forEach((el) => {
    clearAnnotationUI(el)
    el.removeAttribute(ANNOTATION_MARKER)
  })

  const result = runDetection(document, location.href)

  if (!result.parsed || !result.yamlBlock || !result.source || !result.fileType) {
    await saveYamlState(null)
    return
  }

  const rules = runRules(
    result.fileType,
    result.parsed,
    result.yamlBlock,
    result.resource
  )

  const stats = {
    warnings: rules.filter((r) => r.severity === "warn").length,
    errors:
      rules.filter((r) => r.severity === "error").length + result.errors.length,
    keyCount: result.stats?.keyCount ?? 0,
    depth: result.stats?.depth ?? 0,
    documentCount: result.documents.length
  }

  applyAnnotations(document, result.source.element, rules)

  await saveYamlState({
    yaml: result.yamlBlock,
    fileType: result.fileType,
    resource: result.resource,
    parsed: result.parsed,
    documents: result.documents,
    rules,
    stats,
    tree: result.tree,
    url: location.href,
    updatedAt: Date.now()
  })

  console.info(
    `[KubeLens Lite] ${fileTypeLabel(result.fileType)} — ${rules.length} issue(s), ${result.documents.length} doc(s)`
  )
}

function init() {
  if (document.documentElement.getAttribute(MARKER)) return
  document.documentElement.setAttribute(MARKER, "true")

  console.info("[KubeLens Lite] Content script active on", location.href)

  void processPage()
  createNavigationObserver(() => {
    void processPage()
  })
}

init()
