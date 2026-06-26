import { classifyYaml, documentTitle } from "./classifier"
import { parseYaml } from "./parser"
import { splitYamlDocuments } from "./identifier"
import type { ParsedDocument } from "./types"

/** Parse every `---` document in a YAML buffer. */
export function parseAllDocuments(
  text: string,
  pageUrl: string
): ParsedDocument[] {
  const segments = splitYamlDocuments(text)

  return segments.map((yaml, index) => {
    const parseResult = parseYaml(yaml)
    if (!parseResult.success) {
      return {
        index,
        yaml,
        parsed: null,
        parseError: parseResult.error,
        label: `Document ${index + 1} (parse error)`,
        fileType: "generic" as const
      }
    }

    const fileType = classifyYaml(parseResult.value, pageUrl)
    return {
      index,
      yaml,
      parsed: parseResult.value,
      label: documentTitle(fileType, parseResult.value, index),
      fileType
    }
  })
}
