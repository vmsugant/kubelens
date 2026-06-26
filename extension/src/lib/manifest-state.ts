import { MANIFEST_STORAGE_KEY } from "../core/constants"
import type {
  K8sResource,
  ParsedDocument,
  TreeNode,
  YamlFileType,
  YamlStats
} from "../core/types"
import type { RuleHit } from "./types"

export interface YamlAnalysisState {
  yaml: string
  fileType: YamlFileType
  resource: K8sResource | null
  parsed: Record<string, unknown>
  documents: ParsedDocument[]
  rules: RuleHit[]
  stats: YamlStats
  tree: TreeNode[]
  url: string
  updatedAt: number
}

/** @deprecated alias */
export type ManifestState = YamlAnalysisState

export async function saveYamlState(
  state: YamlAnalysisState | null
): Promise<void> {
  if (state === null) {
    await chrome.storage.local.remove(MANIFEST_STORAGE_KEY)
    await chrome.runtime.sendMessage({ type: "BADGE_UPDATE", count: 0 }).catch(() => {})
    return
  }
  await chrome.storage.local.set({ [MANIFEST_STORAGE_KEY]: state })
  await chrome.runtime
    .sendMessage({ type: "BADGE_UPDATE", count: state.rules.length })
    .catch(() => {})
}

export const saveManifestState = saveYamlState

export async function loadYamlState(): Promise<YamlAnalysisState | null> {
  const data = await chrome.storage.local.get(MANIFEST_STORAGE_KEY)
  return (data[MANIFEST_STORAGE_KEY] as YamlAnalysisState | undefined) ?? null
}

export const loadManifestState = loadYamlState

export function onYamlStateChanged(
  listener: (state: YamlAnalysisState | null) => void
): () => void {
  const handler = (
    changes: Record<string, chrome.storage.StorageChange>,
    area: string
  ) => {
    if (area !== "local" || !(MANIFEST_STORAGE_KEY in changes)) return
    listener(
      (changes[MANIFEST_STORAGE_KEY].newValue as YamlAnalysisState | undefined) ??
        null
    )
  }

  chrome.storage.onChanged.addListener(handler)
  return () => chrome.storage.onChanged.removeListener(handler)
}

export const onManifestStateChanged = onYamlStateChanged
