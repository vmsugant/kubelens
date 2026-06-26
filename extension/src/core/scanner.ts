import { CODE_CONTAINER_SELECTORS, ANNOTATION_MARKER, MAX_TEXT_LENGTH } from "./constants"

/**
 * Scans the DOM for a code container using prioritized selectors.
 * Returns the first matching element that does not have the annotation marker.
 * Returns null if no suitable element is found.
 */
export function scanForContainer(doc: Document): Element | null {
  for (const selector of CODE_CONTAINER_SELECTORS) {
    const elements = Array.from(doc.querySelectorAll(selector))
    for (const el of elements) {
      if (!el.hasAttribute(ANNOTATION_MARKER)) {
        return el
      }
    }
  }
  return null
}

/**
 * Extracts plain text from a code container element,
 * stripping line numbers and GitHub decorations.
 * Truncates at MAX_TEXT_LENGTH (500,000 chars).
 */
export function extractText(element: Element): { text: string; truncated: boolean } {
  let raw: string

  if (element.tagName === "TABLE") {
    // For table.highlight (legacy GitHub), iterate rows and extract only blob-code cells
    const rows = Array.from(element.querySelectorAll("tr"))
    const lines: string[] = []
    for (const row of rows) {
      const codeCells = Array.from(row.querySelectorAll("td.blob-code"))
      for (const cell of codeCells) {
        const clone = cell.cloneNode(true) as Element
        const markers = Array.from(clone.querySelectorAll(".blob-code-marker"))
        for (const marker of markers) {
          marker.remove()
        }
        lines.push(clone.textContent ?? "")
      }
    }
    raw = lines.join("\n")
  } else if (element.classList.contains("react-code-lines")) {
    // For GitHub's React-based code viewer (2024+)
    // Each line is a div with class containing "react-file-line"
    const lineElements = Array.from(element.querySelectorAll("[class*='react-file-line']"))
    if (lineElements.length > 0) {
      raw = lineElements.map(el => el.textContent ?? "").join("\n")
    } else {
      // Fallback: just get all direct child divs (each is a line)
      const children = Array.from(element.children)
      raw = children.map(el => el.textContent ?? "").join("\n")
    }
  } else {
    // For pre elements or other containers, clone and strip decorations
    const clone = element.cloneNode(true) as Element
    const markers = Array.from(clone.querySelectorAll(".blob-code-marker, .react-line-number"))
    for (const marker of markers) {
      marker.remove()
    }
    raw = clone.textContent ?? ""
  }

  const truncated = raw.length > MAX_TEXT_LENGTH
  const text = truncated ? raw.slice(0, MAX_TEXT_LENGTH) : raw

  return { text, truncated }
}
