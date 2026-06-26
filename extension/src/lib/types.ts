/** Shared API types — mirrors backend Pydantic schemas */

export type LlmProvider = "openai" | "gemini"

export interface RuleHit {
  id: string
  severity: "warn" | "error"
  path: string
  message: string
  lineHint?: number
}

export interface AnalyzeRequest {
  yaml: string
  resource: Record<string, unknown>
  rules_triggered: RuleHit[]
  provider?: LlmProvider | null
}

export interface AnalyzeResponse {
  summary: string
  suggestions: string[]
  security_notes: string[]
  provider_used: string
}

export interface HealthResponse {
  ok: boolean
}
