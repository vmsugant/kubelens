import type { YamlFileType } from "./types"

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

/** Classify parsed YAML + page URL into a lint rule pack category. */
export function classifyYaml(
  parsed: Record<string, unknown>,
  pageUrl: string
): YamlFileType {
  if (
    typeof parsed.apiVersion === "string" &&
    typeof parsed.kind === "string"
  ) {
    return "kubernetes"
  }

  if (
    pageUrl.includes("/.github/workflows/") ||
    (parsed.on !== undefined && parsed.jobs !== undefined)
  ) {
    return "github-actions"
  }

  if (parsed.services !== undefined && asRecord(parsed.services)) {
    return "docker-compose"
  }

  return "generic"
}

export function fileTypeLabel(fileType: YamlFileType): string {
  switch (fileType) {
    case "kubernetes":
      return "Kubernetes"
    case "github-actions":
      return "GitHub Actions"
    case "docker-compose":
      return "Docker Compose"
    case "generic":
      return "YAML"
  }
}

export function documentTitle(
  fileType: YamlFileType,
  parsed: Record<string, unknown>,
  index: number
): string {
  if (fileType === "kubernetes") {
    const kind = String(parsed.kind ?? "Resource")
    const name = (asRecord(parsed.metadata)?.name as string | undefined) ?? "?"
    return `${kind}/${name}`
  }
  if (fileType === "github-actions") {
    const name = parsed.name ?? `workflow-${index + 1}`
    return `Workflow/${String(name)}`
  }
  if (fileType === "docker-compose") {
    return `Compose doc ${index + 1}`
  }
  return `Document ${index + 1}`
}
