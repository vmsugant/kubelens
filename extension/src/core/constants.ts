/** Ordered selector list — first match wins */
export const CODE_CONTAINER_SELECTORS = [
  "table.highlight",
  "div.react-code-lines",
  ".react-blob-print-hide .react-code-lines",
  ".blob-code pre",
  "pre"
] as const

/** Maximum text length before truncation */
export const MAX_TEXT_LENGTH = 500_000

/** Maximum YAML size for parsing (1 MB) */
export const MAX_YAML_SIZE = 1_048_576

/** Debounce delay for navigation observer */
export const DEBOUNCE_MS = 300

/** Annotation marker attribute name */
export const ANNOTATION_MARKER = "data-kubelens-id"

/** Inline warning badge marker */
export const WARNING_MARKER = "data-kubelens-warning"

/** chrome.storage key for latest manifest state */
export const MANIFEST_STORAGE_KEY = "kubelens:manifest-state"

/** apiVersion regex pattern */
export const API_VERSION_PATTERN =
  /^(?:[a-z][a-z0-9]*(?:\.[a-z][a-z0-9]*)*\/)?v\d[a-z0-9]*$/

/** Known Kubernetes resource kinds (MVP set) */
export const KNOWN_KIND_SET = new Set([
  "Deployment",
  "Service",
  "Pod",
  "ConfigMap",
  "Ingress",
  "StatefulSet",
  "DaemonSet",
  "Job",
  "CronJob",
  "Secret",
  "ServiceAccount",
  "Role",
  "RoleBinding",
  "ClusterRole",
  "ClusterRoleBinding",
  "Namespace",
  "PersistentVolumeClaim",
  "PersistentVolume",
  "HorizontalPodAutoscaler",
  "NetworkPolicy"
])
