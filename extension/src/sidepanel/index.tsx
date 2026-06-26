import "../style.css"

import { useEffect, useState } from "react"

import { fileTypeLabel } from "../core/classifier"
import type { TreeNode } from "../core/types"
import { analyzeManifest, checkHealth } from "../lib/api"
import { BACKEND_URL } from "../lib/config"
import {
  loadYamlState,
  onYamlStateChanged,
  type YamlAnalysisState
} from "../lib/manifest-state"
import type { AnalyzeResponse, LlmProvider } from "../lib/types"

type BackendStatus = "checking" | "connected" | "error"

function TreeView({ nodes, depth = 0 }: { nodes: TreeNode[]; depth?: number }) {
  if (nodes.length === 0) return null
  return (
    <ul className={depth === 0 ? "space-y-1" : "ml-3 border-l border-slate-700 pl-2 space-y-1"}>
      {nodes.map((node) => (
        <li key={node.path} className="text-xs">
          <span className="text-sky-300">{node.key}</span>
          {node.valuePreview !== undefined && (
            <span className="text-slate-400 ml-1">: {node.valuePreview}</span>
          )}
          {node.children && node.children.length > 0 && (
            <TreeView nodes={node.children} depth={depth + 1} />
          )}
        </li>
      ))}
    </ul>
  )
}

function fileTypeBadgeClass(fileType: YamlAnalysisState["fileType"]): string {
  switch (fileType) {
    case "kubernetes":
      return "bg-sky-900 text-sky-200 border-sky-700"
    case "github-actions":
      return "bg-purple-900 text-purple-200 border-purple-700"
    case "docker-compose":
      return "bg-teal-900 text-teal-200 border-teal-700"
    default:
      return "bg-slate-800 text-slate-200 border-slate-600"
  }
}

function SidePanel() {
  const [backendStatus, setBackendStatus] = useState<BackendStatus>("checking")
  const [yamlState, setYamlState] = useState<YamlAnalysisState | null>(null)
  const [selectedDoc, setSelectedDoc] = useState(0)
  const [provider, setProvider] = useState<LlmProvider>("openai")
  const [explaining, setExplaining] = useState(false)
  const [explainError, setExplainError] = useState<string | null>(null)
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null)
  const [showTree, setShowTree] = useState(true)

  useEffect(() => {
    let cancelled = false
    void checkHealth()
      .then((data) => {
        if (!cancelled) setBackendStatus(data.ok ? "connected" : "error")
      })
      .catch(() => {
        if (!cancelled) setBackendStatus("error")
      })
    return () => {
      cancelled = true
    }
  }, [])

  useEffect(() => {
    void loadYamlState().then(setYamlState)
    return onYamlStateChanged(setYamlState)
  }, [])

  async function handleExplain() {
    if (backendStatus !== "connected" || !yamlState) return

    setExplaining(true)
    setExplainError(null)
    setAnalysis(null)

    try {
      const result = await analyzeManifest({
        yaml: yamlState.yaml,
        resource: yamlState.resource ?? yamlState.parsed,
        rules_triggered: yamlState.rules,
        provider
      })
      setAnalysis(result)
    } catch (err) {
      setExplainError(
        err instanceof Error ? err.message : "Failed to analyze manifest"
      )
    } finally {
      setExplaining(false)
    }
  }

  const title =
    yamlState?.resource != null
      ? `${yamlState.resource.kind} / ${String(yamlState.resource.metadata.name ?? "?")}`
      : yamlState?.documents[selectedDoc]?.label ?? null

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 font-sans">
      <header className="mb-6 border-b border-slate-700 pb-4">
        <h1 className="text-lg font-semibold tracking-tight">KubeLens Lite</h1>
        <p className="text-sm text-slate-400 mt-1">YAML lint &amp; K8s checks on GitHub</p>
      </header>

      <section className="rounded-lg border border-slate-700 bg-slate-900 p-4 mb-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-medium uppercase text-slate-500">File</h2>
          {yamlState && (
            <span
              className={`text-[10px] uppercase tracking-wide px-2 py-0.5 rounded border ${fileTypeBadgeClass(yamlState.fileType)}`}>
              {fileTypeLabel(yamlState.fileType)}
            </span>
          )}
        </div>

        {yamlState ? (
          <div className="space-y-3">
            {title && (
              <p className="text-sm text-slate-200 font-medium">{title}</p>
            )}
            <p className="text-xs text-slate-500 truncate" title={yamlState.url}>
              {yamlState.url}
            </p>

            <div className="flex gap-3 text-xs">
              <span className="text-amber-400">{yamlState.stats.warnings} warnings</span>
              <span className="text-red-400">{yamlState.stats.errors} errors</span>
              <span className="text-slate-400">{yamlState.stats.keyCount} keys</span>
              <span className="text-slate-400">depth {yamlState.stats.depth}</span>
            </div>

            {yamlState.documents.length > 1 && (
              <div>
                <p className="text-xs text-slate-500 mb-1">Documents ({yamlState.documents.length})</p>
                <ul className="text-xs space-y-1">
                  {yamlState.documents.map((doc) => (
                    <li key={doc.index}>
                      <button
                        type="button"
                        className={`text-left w-full rounded px-2 py-1 ${
                          selectedDoc === doc.index
                            ? "bg-slate-800 text-sky-300"
                            : "text-slate-400 hover:bg-slate-800/50"
                        }`}
                        onClick={() => setSelectedDoc(doc.index)}>
                        {doc.label}
                        {doc.parseError && (
                          <span className="text-red-400 ml-1">(parse error)</span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {yamlState.rules.length > 0 ? (
              <ul className="text-sm text-amber-200/90 space-y-1 max-h-40 overflow-y-auto">
                {yamlState.rules.map((rule) => (
                  <li key={`${rule.id}-${rule.path}-${rule.lineHint}`} className="text-xs">
                    {rule.severity === "error" ? "✕" : "⚠"} {rule.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-emerald-400">No issues from rule packs</p>
            )}

            <button
              type="button"
              className="text-xs text-sky-400 hover:text-sky-300"
              onClick={() => setShowTree((v) => !v)}>
              {showTree ? "Hide" : "Show"} structure tree
            </button>
            {showTree && yamlState.tree.length > 0 && (
              <div className="max-h-48 overflow-y-auto rounded border border-slate-800 p-2 bg-slate-950/50">
                <TreeView nodes={yamlState.tree} />
              </div>
            )}
          </div>
        ) : (
          <>
            <p className="text-sm text-slate-300">No YAML detected</p>
            <p className="text-xs text-slate-500 mt-2">
              Open a .yml / .yaml file on GitHub (blob view).
            </p>
          </>
        )}
      </section>

      <section className="rounded-lg border border-slate-700 bg-slate-900 p-4 mb-4">
        <h2 className="text-xs font-medium uppercase text-slate-500 mb-2">AI explain</h2>
        <p className="text-sm mb-3">
          {backendStatus === "checking" && (
            <span className="text-slate-400">Checking {BACKEND_URL}…</span>
          )}
          {backendStatus === "connected" && (
            <span className="text-emerald-400">Backend connected</span>
          )}
          {backendStatus === "error" && (
            <span className="text-amber-400">Backend not reachable</span>
          )}
        </p>

        <div className="flex flex-col gap-3">
          <label className="text-xs text-slate-400">
            Provider
            <select
              className="mt-1 block w-full rounded border border-slate-600 bg-slate-800 px-2 py-1.5 text-sm"
              value={provider}
              onChange={(e) => setProvider(e.target.value as LlmProvider)}
              disabled={explaining}>
              <option value="openai">OpenAI</option>
              <option value="gemini">Gemini</option>
            </select>
          </label>

          <button
            type="button"
            className="rounded bg-sky-600 px-3 py-2 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-50"
            onClick={handleExplain}
            disabled={backendStatus !== "connected" || !yamlState || explaining}>
            {explaining ? "Explaining…" : "Explain (optional)"}
          </button>
          {explainError && <p className="text-sm text-red-400">{explainError}</p>}
        </div>
      </section>

      {analysis && (
        <section className="rounded-lg border border-slate-700 bg-slate-900 p-4 space-y-3">
          <h2 className="text-xs font-medium uppercase text-slate-500">Explanation</h2>
          <p className="text-sm text-slate-200">{analysis.summary}</p>
          <ul className="list-disc list-inside text-sm text-slate-300 space-y-1">
            {analysis.suggestions.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ul>
          <p className="text-xs text-slate-500">Provider: {analysis.provider_used}</p>
        </section>
      )}
    </div>
  )
}

export default SidePanel
