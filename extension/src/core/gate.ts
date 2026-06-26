import type { SemanticError } from "./types"
import { API_VERSION_PATTERN, KNOWN_KIND_SET } from "./constants"

/**
 * Validates that a parsed object has valid apiVersion and kind for K8s.
 * Returns an array of SemanticErrors (empty if valid).
 * Performs all validations independently (does not short-circuit).
 */
export function validateKubernetes(parsed: Record<string, unknown>): SemanticError[] {
  const errors: SemanticError[] = []

  // Validate apiVersion
  const apiVersion = parsed.apiVersion
  if (apiVersion === undefined || apiVersion === null || apiVersion === "") {
    errors.push({
      type: "semantic",
      message: apiVersion === undefined
        ? "Missing required field: apiVersion"
        : "Field apiVersion is empty",
      field: "apiVersion"
    })
  } else if (typeof apiVersion !== "string") {
    errors.push({
      type: "semantic",
      message: `Invalid apiVersion: expected a string but got ${typeof apiVersion}`,
      field: "apiVersion"
    })
  } else if (!API_VERSION_PATTERN.test(apiVersion)) {
    errors.push({
      type: "semantic",
      message: `Invalid apiVersion: "${apiVersion}" does not match pattern <group>/v<version> or v<version>`,
      field: "apiVersion"
    })
  }

  // Validate kind
  const kind = parsed.kind
  if (kind === undefined || kind === null || kind === "") {
    errors.push({
      type: "semantic",
      message: kind === undefined
        ? "Missing required field: kind"
        : "Field kind is empty",
      field: "kind"
    })
  } else if (typeof kind !== "string") {
    errors.push({
      type: "semantic",
      message: `Invalid kind: expected a string but got ${typeof kind}`,
      field: "kind"
    })
  } else if (!KNOWN_KIND_SET.has(kind)) {
    errors.push({
      type: "semantic",
      message: `Unrecognized kind: "${kind}"`,
      field: "kind"
    })
  }

  return errors
}
