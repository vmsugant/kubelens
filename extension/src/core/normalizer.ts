import type { K8sResource } from "./types"

/**
 * Checks if a value is a plain object (non-null, non-array, typeof object).
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Normalizes a parsed K8s object into the K8sResource shape.
 * Defaults metadata and spec to {} if missing or non-object.
 * Preserves all other top-level fields.
 */
export function normalizeResource(parsed: Record<string, unknown>): K8sResource {
  const { apiVersion, kind, metadata, spec, ...rest } = parsed

  return {
    ...rest,
    apiVersion: apiVersion as string,
    kind: kind as string,
    metadata: isPlainObject(metadata) ? metadata : {},
    spec: isPlainObject(spec) ? spec : {}
  }
}
