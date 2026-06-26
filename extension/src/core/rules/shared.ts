export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

/** Find 1-based line number containing a substring in YAML text */
export function findLineHint(yaml: string, needle: string): number | undefined {
  if (!needle) return undefined
  const lines = yaml.split("\n")
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(needle)) return i + 1
  }
  return undefined
}

export function usesLatestTag(image: string): boolean {
  const trimmed = image.trim()
  if (!trimmed || trimmed === "latest") return true
  const slash = trimmed.lastIndexOf("/")
  const ref = slash >= 0 ? trimmed.slice(slash + 1) : trimmed
  if (!ref.includes(":")) return true
  return ref.endsWith(":latest")
}
