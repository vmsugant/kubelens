import { WARNING_MARKER } from "./constants"
import type { RuleHit } from "../lib/types"

const STYLE_ID = "kubelens-lite-styles"

function ensureStyles(doc: Document): void {
  if (doc.getElementById(STYLE_ID)) return

  const style = doc.createElement("style")
  style.id = STYLE_ID
  style.textContent = `
    .kubelens-badge {
      display: inline-flex;
      align-items: center;
      margin-left: 8px;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 600;
      line-height: 1.4;
      color: #78350f;
      background: #fef3c7;
      border: 1px solid #f59e0b;
      pointer-events: auto;
      cursor: help;
      vertical-align: middle;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .kubelens-row-highlight td.blob-code {
      box-shadow: inset 3px 0 0 #f59e0b;
    }
  `
  doc.head.appendChild(style)
}

function clearAnnotations(container: Element): void {
  container.querySelectorAll(`[${WARNING_MARKER}]`).forEach((el) => el.remove())
  container
    .querySelectorAll(".kubelens-row-highlight")
    .forEach((row) => row.classList.remove("kubelens-row-highlight"))
}

function findRowForLine(container: Element, lineNumber: number): Element | null {
  const rows = Array.from(container.querySelectorAll("tr"))
  for (const row of rows) {
    const numCell = row.querySelector("td.blob-num, .react-line-number")
    if (!numCell) continue
    const num = parseInt((numCell.textContent ?? "").trim(), 10)
    if (num === lineNumber) return row
  }
  return null
}

function injectBadge(row: Element, rule: RuleHit): void {
  const codeCell =
    row.querySelector("td.blob-code") ??
    row.querySelector(".react-code-line-contents") ??
    row

  if (codeCell.querySelector(`[${WARNING_MARKER}="${rule.id}"]`)) return

  row.classList.add("kubelens-row-highlight")

  const badge = row.ownerDocument.createElement("span")
  badge.className = "kubelens-badge"
  badge.setAttribute(WARNING_MARKER, rule.id)
  badge.title = rule.message
  badge.textContent = "⚠ KubeLens"

  codeCell.appendChild(badge)
}

/**
 * Inject inline warning badges beside GitHub line rows.
 * Non-destructive: badges are appended, not replacing code text.
 */
export function applyAnnotations(
  doc: Document,
  container: Element,
  rules: RuleHit[]
): void {
  ensureStyles(doc)
  clearAnnotations(container)

  const seenLines = new Set<number>()

  for (const rule of rules) {
    if (!rule.lineHint || seenLines.has(rule.lineHint)) continue
    const row = findRowForLine(container, rule.lineHint)
    if (!row) continue
    injectBadge(row, rule)
    seenLines.add(rule.lineHint)
  }

  if (rules.length > 0) {
    console.info(`[KubeLens Lite] Applied ${rules.length} rule warning(s)`)
  }
}

export function clearAnnotationUI(container: Element): void {
  clearAnnotations(container)
}
