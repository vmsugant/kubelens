import { load, JSON_SCHEMA, YAMLException } from "js-yaml"

import { MAX_YAML_SIZE } from "./constants"
import type { ParseError } from "./types"

/**
 * Parses YAML text using js-yaml with JSON_SCHEMA.
 * Returns either the parsed object or a ParseError.
 * Enforces 1MB size limit.
 */
export function parseYaml(
  text: string
): { success: true; value: Record<string, unknown> } | { success: false; error: ParseError } {
  // Enforce size limit (1 MB)
  if (new TextEncoder().encode(text).byteLength > MAX_YAML_SIZE) {
    return {
      success: false,
      error: {
        type: "syntax",
        message: "Input exceeds maximum allowed size of 1 MB"
      }
    }
  }

  let parsed: unknown
  try {
    parsed = load(text, { schema: JSON_SCHEMA })
  } catch (err) {
    if (err instanceof YAMLException) {
      const error: ParseError = {
        type: "syntax",
        message: err.message
      }
      if (err.mark) {
        // js-yaml marks are 0-based; convert to 1-based
        error.line = err.mark.line + 1
        error.column = err.mark.column + 1
      }
      return { success: false, error }
    }
    // Unexpected error — still return a ParseError, never throw
    return {
      success: false,
      error: {
        type: "syntax",
        message: err instanceof Error ? err.message : "Unknown parsing error"
      }
    }
  }

  // Reject non-object results (scalars, arrays, null)
  if (
    parsed === null ||
    parsed === undefined ||
    typeof parsed !== "object" ||
    Array.isArray(parsed)
  ) {
    return {
      success: false,
      error: {
        type: "syntax",
        message: "Parsed content is not a valid YAML mapping"
      }
    }
  }

  return { success: true, value: parsed as Record<string, unknown> }
}
