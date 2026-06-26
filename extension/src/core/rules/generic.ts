import type { RuleHit } from "../../lib/types"

import { findLineHint } from "./shared"

const SECRET_PATTERNS: Array<{ id: string; regex: RegExp; message: string }> = [
  {
    id: "secret-aws-key",
    regex: /AKIA[0-9A-Z]{16}/,
    message: "Possible AWS access key in YAML"
  },
  {
    id: "secret-openai",
    regex: /sk-[A-Za-z0-9]{20,}/,
    message: "Possible OpenAI API key in YAML"
  },
  {
    id: "secret-github",
    regex: /ghp_[A-Za-z0-9]{36,}/,
    message: "Possible GitHub personal access token in YAML"
  },
  {
    id: "secret-generic",
    regex: /(?:password|secret|token|api_key|apikey)\s*:\s*['"]?[A-Za-z0-9+/=_-]{8,}/i,
    message: "Sensitive-looking key/value pair — prefer secrets manager or env refs"
  }
]

const SENSITIVE_KEY = /^(password|secret|token|api_key|apikey|private_key)$/i

function leadingIndent(line: string): number {
  return line.match(/^(\s*)/)?.[1].length ?? 0
}

function isBlankOrComment(line: string): boolean {
  const trimmed = line.trim()
  return trimmed === "" || trimmed.startsWith("#")
}

/** True when the next non-blank line is nested content (mapping, sequence, or block scalar). */
function hasNestedYamlContent(lines: string[], lineIndex: number): boolean {
  const currentIndent = leadingIndent(lines[lineIndex] ?? "")

  for (let i = lineIndex + 1; i < lines.length; i++) {
    const line = lines[i]
    if (isBlankOrComment(line)) continue

    const indent = leadingIndent(line)
    const trimmed = line.trim()

    if (indent > currentIndent) return true
    if (indent === currentIndent && trimmed.startsWith("-")) return true

    break
  }

  return false
}

export function runGenericRules(
  parsed: Record<string, unknown>,
  yamlBlock: string
): RuleHit[] {
  const hits: RuleHit[] = []

  for (const { id, regex, message } of SECRET_PATTERNS) {
    const match = yamlBlock.match(regex)
    if (match) {
      hits.push({
        id,
        severity: "error",
        path: "raw",
        message,
        lineHint: findLineHint(yamlBlock, match[0].slice(0, 12))
      })
    }
  }

  if (yamlBlock.includes("\t")) {
    hits.push({
      id: "yaml-tabs",
      severity: "warn",
      path: "raw",
      message: "YAML contains tab characters — use spaces for indentation",
      lineHint: findLineHint(yamlBlock, "\t")
    })
  }

  const lines = yamlBlock.split("\n")
  lines.forEach((line, index) => {
    if (line.length > 200) {
      hits.push({
        id: "yaml-long-line",
        severity: "warn",
        path: `line:${index + 1}`,
        message: `Line ${index + 1} is very long (${line.length} chars)`,
        lineHint: index + 1
      })
    }
    const trimmed = line.trim()
    if (
      /:\s*['"]?\s*['"]?\s*$/.test(line) &&
      !trimmed.endsWith("|") &&
      !trimmed.endsWith(">") &&
      !hasNestedYamlContent(lines, index)
    ) {
      hits.push({
        id: "yaml-empty-value",
        severity: "warn",
        path: `line:${index + 1}`,
        message: `Empty value on line ${index + 1}`,
        lineHint: index + 1
      })
    }
  })

  walkEmptySensitive(parsed, "", hits, yamlBlock)

  return hits
}

function walkEmptySensitive(
  obj: unknown,
  path: string,
  hits: RuleHit[],
  yaml: string
): void {
  if (obj === null || typeof obj !== "object") return
  if (Array.isArray(obj)) {
    obj.forEach((item, i) => walkEmptySensitive(item, `${path}[${i}]`, hits, yaml))
    return
  }
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    const childPath = path ? `${path}.${key}` : key
    if (value === "" || value === null) {
      hits.push({
        id: "yaml-null-value",
        severity: "warn",
        path: childPath,
        message: `Empty/null value for "${key}"`,
        lineHint: findLineHint(yaml, `${key}:`)
      })
    }
    if (SENSITIVE_KEY.test(key) && typeof value === "string" && value.length > 0 && !value.includes("${{")) {
      if (!hits.some((h) => h.id === "secret-plaintext-key")) {
        hits.push({
          id: "secret-plaintext-key",
          severity: "error",
          path: childPath,
          message: `Plaintext value for sensitive key "${key}"`,
          lineHint: findLineHint(yaml, `${key}:`)
        })
      }
    }
    walkEmptySensitive(value, childPath, hits, yaml)
  }
}
