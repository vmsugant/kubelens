import { describe, expect, it } from "vitest"

import { classifyYaml } from "../classifier"
import { extractYamlContent, splitYamlDocuments } from "../identifier"
import { runRules } from "../rules"
import { runGenericRules } from "../rules/generic"
import type { K8sResource } from "../types"

const BAD_DEPLOYMENT: K8sResource = {
  apiVersion: "apps/v1",
  kind: "Deployment",
  metadata: { name: "nginx" },
  spec: {
    replicas: 1,
    selector: { matchLabels: { app: "nginx" } },
    template: {
      metadata: { labels: { app: "nginx" } },
      spec: {
        containers: [
          {
            name: "nginx",
            image: "nginx:latest",
            ports: [{ containerPort: 80 }]
          }
        ]
      }
    }
  }
}

const BAD_YAML = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: nginx
spec:
  replicas: 1
  template:
    spec:
      containers:
        - name: nginx
          image: nginx:latest
`

describe("extractYamlContent", () => {
  it("accepts .yaml URLs even without k8s keys", () => {
    const text = "services:\n  web:\n    image: nginx\n"
    expect(
      extractYamlContent(text, "https://github.com/o/r/blob/main/docker-compose.yaml")
    ).toBe(text)
  })
})

describe("splitYamlDocuments", () => {
  it("splits on ---", () => {
    const docs = splitYamlDocuments("a: 1\n---\nb: 2\n")
    expect(docs).toHaveLength(2)
  })
})

describe("classifyYaml", () => {
  it("detects kubernetes", () => {
    expect(
      classifyYaml({ apiVersion: "v1", kind: "Pod" }, "https://github.com/x")
    ).toBe("kubernetes")
  })

  it("detects github actions", () => {
    expect(classifyYaml({ on: "push", jobs: {} }, "https://github.com/x")).toBe(
      "github-actions"
    )
  })
})

describe("runRules", () => {
  it("fires multiple k8s rules on a bad deployment", () => {
    const hits = runRules("kubernetes", BAD_DEPLOYMENT, BAD_YAML, BAD_DEPLOYMENT)
    const ids = new Set(hits.map((h) => h.id))
    expect(ids.has("image-latest")).toBe(true)
    expect(ids.has("replicas-one")).toBe(true)
    expect(ids.has("missing-limits")).toBe(true)
    expect(ids.size).toBeGreaterThanOrEqual(6)
  })

  it("runs generic rules on non-k8s yaml", () => {
    const yaml = "password: supersecret123\nkey: value\n"
    const parsed = { password: "supersecret123", key: "value" }
    const hits = runRules("generic", parsed, yaml, null)
    expect(hits.some((h) => h.id.startsWith("secret"))).toBe(true)
  })
})

describe("runGenericRules empty-value", () => {
  const SERVICE_YAML = `apiVersion: v1
kind: Service
metadata:
  name: my-nodeport-wordpress
  namespace: default
spec:
  selector:
    app.kubernetes.io/component: app
  type: NodePort
  ports:
    - name: http
      port: 80
`

  it("does not flag parent keys with nested children", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "Service",
      metadata: { name: "my-nodeport-wordpress", namespace: "default" },
      spec: {
        selector: { "app.kubernetes.io/component": "app" },
        type: "NodePort",
        ports: [{ name: "http", port: 80 }]
      }
    }
    const hits = runGenericRules(parsed, SERVICE_YAML)
    expect(hits.filter((h) => h.id === "yaml-empty-value")).toEqual([])
  })

  it("still flags keys with no nested or sibling value", () => {
    const yaml = "empty:\nnext: value\n"
    const hits = runGenericRules({ empty: null, next: "value" }, yaml)
    const emptyHits = hits.filter((h) => h.id === "yaml-empty-value")
    expect(emptyHits).toHaveLength(1)
    expect(emptyHits[0].lineHint).toBe(1)
  })
})
