import type { TreeNode } from "./types"

const MAX_CHILDREN = 40

/** Build a shallow tree for the side panel (depth-limited). */
export function buildTree(
  value: unknown,
  path = "root",
  depth = 0,
  maxDepth = 5
): TreeNode[] {
  if (depth >= maxDepth) return []

  if (Array.isArray(value)) {
    return value.slice(0, MAX_CHILDREN).flatMap((item, index) => {
      const childPath = `${path}[${index}]`
      const node: TreeNode = {
        key: `[${index}]`,
        path: childPath
      }
      if (item !== null && typeof item === "object") {
        node.children = buildTree(item, childPath, depth + 1, maxDepth)
      } else {
        node.valuePreview = previewScalar(item)
      }
      return [node]
    })
  }

  if (value !== null && typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .slice(0, MAX_CHILDREN)
      .map(([key, child]) => {
        const childPath = path === "root" ? key : `${path}.${key}`
        const node: TreeNode = {
          key,
          path: childPath
        }
        if (child !== null && typeof child === "object") {
          node.children = buildTree(child, childPath, depth + 1, maxDepth)
          if (Array.isArray(child)) {
            node.valuePreview = `[${child.length} items]`
          }
        } else {
          node.valuePreview = previewScalar(child)
        }
        return node
      })
  }

  return []
}

function previewScalar(value: unknown): string {
  if (value === null || value === undefined) return String(value)
  const text = String(value)
  return text.length > 48 ? `${text.slice(0, 45)}…` : text
}

export function countKeys(value: unknown): number {
  let count = 0
  walk(value, () => {
    count += 1
  })
  return count
}

export function maxDepth(value: unknown, depth = 0): number {
  if (value === null || typeof value !== "object") return depth
  if (Array.isArray(value)) {
    if (value.length === 0) return depth + 1
    return Math.max(...value.map((v) => maxDepth(v, depth + 1)))
  }
  const entries = Object.values(value as Record<string, unknown>)
  if (entries.length === 0) return depth + 1
  return Math.max(...entries.map((v) => maxDepth(v, depth + 1)))
}

function walk(value: unknown, visit: (key: string, path: string) => void, path = ""): void {
  if (value === null || typeof value !== "object") return
  if (Array.isArray(value)) {
    value.forEach((item, i) => {
      const p = `${path}[${i}]`
      visit(String(i), p)
      walk(item, visit, p)
    })
    return
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const p = path ? `${path}.${key}` : key
    visit(key, p)
    walk(child, visit, p)
  }
}
