import { DEBOUNCE_MS } from "./constants"

/**
 * Creates and attaches a MutationObserver to document.body.
 * Debounces mutations with trailing-edge 300ms.
 * Calls onNavigate when URL changes after debounce.
 */
export function createNavigationObserver(
  onNavigate: () => void
): { disconnect: () => void } {
  let lastUrl = document.location.href
  let timer: ReturnType<typeof setTimeout> | null = null

  const observer = new MutationObserver(() => {
    if (timer !== null) {
      clearTimeout(timer)
    }

    timer = setTimeout(() => {
      timer = null
      const currentUrl = document.location.href
      if (currentUrl !== lastUrl) {
        lastUrl = currentUrl
        onNavigate()
      }
    }, DEBOUNCE_MS)
  })

  observer.observe(document.body, { childList: true, subtree: true })

  return {
    disconnect() {
      observer.disconnect()
      if (timer !== null) {
        clearTimeout(timer)
        timer = null
      }
    }
  }
}
