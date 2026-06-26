import { describe, it, expect } from "vitest"
import { normalizeResource } from "../normalizer"

describe("normalizeResource", () => {
  it("preserves all fields from a complete object", () => {
    const parsed = {
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: { name: "nginx", namespace: "default" },
      spec: { replicas: 3 }
    }

    const result = normalizeResource(parsed)

    expect(result.apiVersion).toBe("apps/v1")
    expect(result.kind).toBe("Deployment")
    expect(result.metadata).toEqual({ name: "nginx", namespace: "default" })
    expect(result.spec).toEqual({ replicas: 3 })
  })

  it("defaults metadata to {} when missing", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "Service",
      spec: { type: "ClusterIP" }
    }

    const result = normalizeResource(parsed)

    expect(result.metadata).toEqual({})
    expect(result.spec).toEqual({ type: "ClusterIP" })
  })

  it("defaults spec to {} when missing", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "ConfigMap",
      metadata: { name: "my-config" }
    }

    const result = normalizeResource(parsed)

    expect(result.spec).toEqual({})
    expect(result.metadata).toEqual({ name: "my-config" })
  })

  it("defaults both metadata and spec to {} when both are missing", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "Namespace"
    }

    const result = normalizeResource(parsed)

    expect(result.metadata).toEqual({})
    expect(result.spec).toEqual({})
    expect(result.apiVersion).toBe("v1")
    expect(result.kind).toBe("Namespace")
  })

  it("replaces metadata with {} when it is an array", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "Pod",
      metadata: ["name", "labels"],
      spec: { containers: [] }
    }

    const result = normalizeResource(parsed)

    expect(result.metadata).toEqual({})
    expect(result.spec).toEqual({ containers: [] })
  })

  it("replaces metadata with {} when it is a string", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "Pod",
      metadata: "invalid-metadata",
      spec: { containers: [] }
    }

    const result = normalizeResource(parsed)

    expect(result.metadata).toEqual({})
  })

  it("replaces metadata with {} when it is null", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "Pod",
      metadata: null,
      spec: { containers: [] }
    }

    const result = normalizeResource(parsed)

    expect(result.metadata).toEqual({})
  })

  it("replaces spec with {} when it is an array", () => {
    const parsed = {
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: { name: "test" },
      spec: [1, 2, 3]
    }

    const result = normalizeResource(parsed)

    expect(result.spec).toEqual({})
    expect(result.metadata).toEqual({ name: "test" })
  })

  it("replaces spec with {} when it is a string", () => {
    const parsed = {
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: { name: "test" },
      spec: "invalid-spec"
    }

    const result = normalizeResource(parsed)

    expect(result.spec).toEqual({})
  })

  it("replaces spec with {} when it is null", () => {
    const parsed = {
      apiVersion: "apps/v1",
      kind: "Deployment",
      metadata: { name: "test" },
      spec: null
    }

    const result = normalizeResource(parsed)

    expect(result.spec).toEqual({})
  })

  it("preserves extra fields like data, status, and rules", () => {
    const parsed = {
      apiVersion: "v1",
      kind: "ConfigMap",
      metadata: { name: "app-config" },
      spec: {},
      data: { "config.yaml": "key: value" },
      status: { phase: "Active" },
      rules: [{ apiGroups: [""], resources: ["pods"], verbs: ["get"] }]
    }

    const result = normalizeResource(parsed)

    expect(result.data).toEqual({ "config.yaml": "key: value" })
    expect(result.status).toEqual({ phase: "Active" })
    expect(result.rules).toEqual([
      { apiGroups: [""], resources: ["pods"], verbs: ["get"] }
    ])
  })

  it("preserves apiVersion and kind exactly without modification", () => {
    const parsed = {
      apiVersion: "networking.k8s.io/v1beta1",
      kind: "Ingress",
      metadata: {},
      spec: {}
    }

    const result = normalizeResource(parsed)

    expect(result.apiVersion).toBe("networking.k8s.io/v1beta1")
    expect(result.kind).toBe("Ingress")
  })
})
