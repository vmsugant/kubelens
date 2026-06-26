/** Normalized Kubernetes resource */
export interface K8sResource {
  apiVersion: string
  kind: string
  metadata: Record<string, unknown>
  spec: Record<string, unknown>
  [key: string]: unknown
}

export type YamlFileType =
  | "kubernetes"
  | "github-actions"
  | "docker-compose"
  | "generic"

/** Syntax error from js-yaml parsing */
export interface ParseError {
  type: "syntax"
  message: string
  line?: number
  column?: number
}

/** Semantic error from K8s validation */
export interface SemanticError {
  type: "semantic"
  message: string
  field: string
}

export type DetectionError = ParseError | SemanticError

export interface ParsedDocument {
  index: number
  yaml: string
  parsed: Record<string, unknown> | null
  parseError?: ParseError
  label: string
  fileType: YamlFileType
}

export interface YamlStats {
  warnings: number
  errors: number
  keyCount: number
  depth: number
  documentCount: number
}

export interface TreeNode {
  key: string
  path: string
  valuePreview?: string
  children?: TreeNode[]
}

/** Final result of the detection pipeline */
export interface DetectionResult {
  fileType: YamlFileType | null
  resource: K8sResource | null
  parsed: Record<string, unknown> | null
  documents: ParsedDocument[]
  errors: DetectionError[]
  yamlBlock: string | null
  stats: YamlStats | null
  tree: TreeNode[]
  source: {
    element: Element
    rawText: string
    truncated: boolean
  } | null
}

export type PipelineStep =
  | "scan"
  | "extract"
  | "identify"
  | "gate"
  | "parse"
  | "normalize"
  | "classify"
