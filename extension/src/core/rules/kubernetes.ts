import type { RuleHit } from "../../lib/types"
import type { K8sResource } from "../types"

import {
  asArray,
  asRecord,
  findLineHint,
  usesLatestTag
} from "./shared"

const DEPRECATED_API_VERSIONS = new Set([
  "extensions/v1beta1",
  "apps/v1beta1",
  "apps/v1beta2",
  "networking.k8s.io/v1beta1",
  "policy/v1beta1",
  "batch/v1beta1"
])

interface ContainerRef {
  name: string
  container: Record<string, unknown>
  pathPrefix: string
}

function getContainers(resource: K8sResource): ContainerRef[] {
  const spec = resource.spec
  const kind = resource.kind

  if (kind === "Pod") {
    return asArray(spec.containers).flatMap((item, index) => {
      const container = asRecord(item)
      if (!container) return []
      const name = String(container.name ?? `container-${index}`)
      return [{ name, container, pathPrefix: `spec.containers[${index}]` }]
    })
  }

  if (
    kind === "Deployment" ||
    kind === "StatefulSet" ||
    kind === "DaemonSet" ||
    kind === "Job" ||
    kind === "CronJob"
  ) {
    const template =
      kind === "CronJob"
        ? asRecord(asRecord(spec.jobTemplate)?.spec)?.template
        : asRecord(spec.template)
    const podSpec = template ? asRecord(template?.spec) : null
    if (!podSpec) return []

    return asArray(podSpec.containers).flatMap((item, index) => {
      const container = asRecord(item)
      if (!container) return []
      const name = String(container.name ?? `container-${index}`)
      const base =
        kind === "CronJob"
          ? "spec.jobTemplate.spec.template.spec"
          : "spec.template.spec"
      return [
        {
          name,
          container,
          pathPrefix: `${base}.containers[${index}]`
        }
      ]
    })
  }

  return []
}

function getPodSpec(resource: K8sResource): Record<string, unknown> | null {
  if (resource.kind === "Pod") return asRecord(resource.spec)
  const template = asRecord(resource.spec.template)
  return template ? asRecord(template.spec) : null
}

export function runKubernetesRules(
  resource: K8sResource,
  yamlBlock: string
): RuleHit[] {
  const hits: RuleHit[] = []

  if (DEPRECATED_API_VERSIONS.has(resource.apiVersion)) {
    hits.push({
      id: "deprecated-api-version",
      severity: "warn",
      path: "apiVersion",
      message: `Deprecated apiVersion "${resource.apiVersion}"`,
      lineHint: findLineHint(yamlBlock, "apiVersion:")
    })
  }

  const metaName = resource.metadata?.name
  if (
    metaName === undefined ||
    metaName === null ||
    String(metaName).trim() === ""
  ) {
    hits.push({
      id: "missing-metadata-name",
      severity: "warn",
      path: "metadata.name",
      message: "Missing metadata.name",
      lineHint: findLineHint(yamlBlock, "metadata:")
    })
  }

  if (
    (resource.kind === "Deployment" || resource.kind === "StatefulSet") &&
    resource.spec.replicas === 1
  ) {
    hits.push({
      id: "replicas-one",
      severity: "warn",
      path: "spec.replicas",
      message: "Single replica — no high availability",
      lineHint: findLineHint(yamlBlock, "replicas:")
    })
  }

  const podSpec = getPodSpec(resource)
  if (podSpec?.hostNetwork === true) {
    hits.push({
      id: "host-network",
      severity: "warn",
      path: "spec.template.spec.hostNetwork",
      message: "hostNetwork: true — pod uses the node network namespace",
      lineHint: findLineHint(yamlBlock, "hostNetwork:")
    })
  }

  for (const vol of asArray(podSpec?.volumes)) {
    const v = asRecord(vol)
    if (v?.hostPath) {
      hits.push({
        id: "host-path-volume",
        severity: "warn",
        path: "spec.volumes",
        message: `hostPath volume "${String(v.name ?? "?")}" — avoid on multi-tenant clusters`,
        lineHint: findLineHint(yamlBlock, "hostPath:")
      })
    }
  }

  for (const { name, container, pathPrefix } of getContainers(resource)) {
    const image = String(container.image ?? "")
    if (image && usesLatestTag(image)) {
      hits.push({
        id: "image-latest",
        severity: "warn",
        path: `${pathPrefix}.image`,
        message: `Container "${name}" uses :latest or an unpinned image tag`,
        lineHint: findLineHint(yamlBlock, "image:")
      })
    }

    if (
      image &&
      usesLatestTag(image) &&
      container.imagePullPolicy === "Always"
    ) {
      hits.push({
        id: "image-pull-always-latest",
        severity: "warn",
        path: `${pathPrefix}.imagePullPolicy`,
        message: `Container "${name}" pulls :latest on every start`,
        lineHint: findLineHint(yamlBlock, "imagePullPolicy:")
      })
    }

    const resources = asRecord(container.resources)
    const limits = resources ? asRecord(resources.limits) : null
    const requests = resources ? asRecord(resources.requests) : null

    if (!limits || Object.keys(limits).length === 0) {
      hits.push({
        id: "missing-limits",
        severity: "warn",
        path: `${pathPrefix}.resources.limits`,
        message: `Container "${name}" is missing resource limits`,
        lineHint: findLineHint(yamlBlock, "resources:")
      })
    }

    if (!requests || Object.keys(requests).length === 0) {
      hits.push({
        id: "missing-requests",
        severity: "warn",
        path: `${pathPrefix}.resources.requests`,
        message: `Container "${name}" is missing resource requests`,
        lineHint: findLineHint(yamlBlock, "resources:")
      })
    }

    if (!container.livenessProbe) {
      hits.push({
        id: "missing-liveness-probe",
        severity: "warn",
        path: `${pathPrefix}.livenessProbe`,
        message: `Container "${name}" is missing a liveness probe`,
        lineHint: findLineHint(yamlBlock, "livenessProbe:")
      })
    }

    if (!container.readinessProbe) {
      hits.push({
        id: "missing-readiness-probe",
        severity: "warn",
        path: `${pathPrefix}.readinessProbe`,
        message: `Container "${name}" is missing a readiness probe`,
        lineHint: findLineHint(yamlBlock, "readinessProbe:")
      })
    }

    const sec = asRecord(container.securityContext)
    if (sec?.privileged === true) {
      hits.push({
        id: "privileged-container",
        severity: "error",
        path: `${pathPrefix}.securityContext.privileged`,
        message: `Container "${name}" runs privileged`,
        lineHint: findLineHint(yamlBlock, "privileged:")
      })
    }
    if (sec?.runAsUser === 0 || sec?.runAsNonRoot === false) {
      hits.push({
        id: "run-as-root",
        severity: "warn",
        path: `${pathPrefix}.securityContext`,
        message: `Container "${name}" may run as root`,
        lineHint: findLineHint(yamlBlock, "runAsUser:")
      })
    }
  }

  if (resource.kind === "Deployment") {
    const selector = asRecord(resource.spec.selector)?.matchLabels as
      | Record<string, unknown>
      | undefined
    const templateLabels = asRecord(
      asRecord(resource.spec.template)?.metadata
    )?.labels as Record<string, unknown> | undefined
    if (selector && templateLabels) {
      const mismatch = Object.entries(selector).some(
        ([k, v]) => templateLabels[k] !== v
      )
      if (mismatch) {
        hits.push({
          id: "selector-label-mismatch",
          severity: "warn",
          path: "spec.selector",
          message: "Selector matchLabels may not match pod template labels",
          lineHint: findLineHint(yamlBlock, "matchLabels:")
        })
      }
    }
  }

  return hits
}
