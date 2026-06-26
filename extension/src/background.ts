/**
 * Toolbar icon → side panel; badge shows lint issue count.
 */
chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch((error) => {
    console.error("[KubeLens Lite] Failed to set side panel behavior:", error)
  })

function setBadge(count: number) {
  if (count <= 0) {
    void chrome.action.setBadgeText({ text: "" })
    return
  }
  void chrome.action.setBadgeText({ text: String(Math.min(count, 99)) })
  void chrome.action.setBadgeBackgroundColor({ color: "#d97706" })
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "BADGE_UPDATE") {
    setBadge(Number(message.count) || 0)
  }
})

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes["kubelens:manifest-state"]) return
  const state = changes["kubelens:manifest-state"].newValue as
    | { rules?: unknown[] }
    | undefined
  setBadge(state?.rules?.length ?? 0)
})

export {}
