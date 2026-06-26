import type { RuleHit } from "../../lib/types"
import type { K8sResource, YamlFileType } from "../types"

import { runGenericRules } from "./generic"
import { runKubernetesRules } from "./kubernetes"

export { findLineHint } from "./shared"

export function runRules(
  fileType: YamlFileType,
  parsed: Record<string, unknown>,
  yamlBlock: string,
  resource: K8sResource | null
): RuleHit[] {
  const generic = runGenericRules(parsed, yamlBlock)

  if (fileType === "kubernetes" && resource) {
    const k8s = runKubernetesRules(resource, yamlBlock)
    return dedupeHits([...generic, ...k8s])
  }

  return dedupeHits(generic)
}

function dedupeHits(hits: RuleHit[]): RuleHit[] {
  const seen = new Set<string>()
  return hits.filter((hit) => {
    const key = `${hit.id}:${hit.path}:${hit.lineHint ?? ""}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
