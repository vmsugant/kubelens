import { BACKEND_URL } from "./config"
import type {
  AnalyzeRequest,
  AnalyzeResponse,
  HealthResponse
} from "./types"

async function parseJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text().catch(() => "")
    throw new Error(text || `HTTP ${res.status}`)
  }
  return res.json() as Promise<T>
}

export async function checkHealth(): Promise<HealthResponse> {
  const res = await fetch(`${BACKEND_URL}/health`)
  return parseJson<HealthResponse>(res)
}

export async function analyzeManifest(
  request: AnalyzeRequest
): Promise<AnalyzeResponse> {
  const res = await fetch(`${BACKEND_URL}/analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(request)
  })
  return parseJson<AnalyzeResponse>(res)
}
