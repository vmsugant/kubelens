/**
 * YAML block identification — generic + multi-document support.
 */

const YAML_FILE = /\.ya?ml($|\?|#)/i

/** True when the GitHub blob URL looks like a YAML file. */
export function isYamlFileUrl(pageUrl: string): boolean {
  return YAML_FILE.test(pageUrl)
}

/**
 * Returns page text when it plausibly contains YAML.
 * Accepts: `.yml` / `.yaml` blob URLs, or inline K8s-shaped content (apiVersion + kind).
 * Future: content-based heuristic for extensionless paths — see docs/lessons-learned.md.
 */
export function extractYamlContent(text: string, pageUrl: string): string | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (isYamlFileUrl(pageUrl)) return text
  if (trimmed.includes("apiVersion:") && trimmed.includes("kind:")) return text
  return null
}

/** Split multi-document YAML on `---` line separators. */
export function splitYamlDocuments(text: string): string[] {
  const delimiterPattern = /^---\s*$/m
  if (!delimiterPattern.test(text)) {
    const trimmed = text.trim()
    return trimmed ? [text] : []
  }

  return text
    .split(/^---\s*$/m)
    .map((segment) => segment.trim())
    .filter((segment) => segment.length > 0)
}

/**
 * Legacy K8s-only identifier — kept for existing unit tests.
 * Returns first **non-empty** doc segment containing apiVersion + kind.
 */
export function identifyYamlBlock(text: string): string | null {
  // First check: text must contain both required substrings
  if (!text.includes("apiVersion:") || !text.includes("kind:")) {
    return null
  }

  // Check for multi-document separators: lines that are exactly `---` or `---` followed by whitespace
  const delimiterPattern = /^---\s*$/m
  if (!delimiterPattern.test(text)) {
    // No delimiters — return the full text (already passed the check above)
    return text
  }

  // Split on lines that are exactly `---` (or `---` followed by whitespace)
  const segments = text.split(/^---\s*$/m)

  // Find the first non-empty segment (discard leading empty segments)
  for (const segment of segments) {
    const trimmed = segment.trim()
    if (trimmed.length === 0) continue
    if (trimmed.includes("apiVersion:") && trimmed.includes("kind:")) {
      return segment
    }
    return null
  }

  // No non-empty segments found
  return null
}
