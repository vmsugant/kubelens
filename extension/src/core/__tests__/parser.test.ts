import { describe, it, expect } from "vitest"
import { parseYaml } from "../parser"

describe("parseYaml", () => {
  it("parses valid YAML object successfully", () => {
    const result = parseYaml("name: test\nvalue: 42")
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.value).toEqual({ name: "test", value: 42 })
    }
  })

  it("returns ParseError for empty string", () => {
    const result = parseYaml("")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("not a valid YAML mapping")
    }
  })

  it("returns ParseError for whitespace-only string", () => {
    const result = parseYaml("   \n  \t  \n  ")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("not a valid YAML mapping")
    }
  })

  it("returns ParseError for array result", () => {
    const result = parseYaml("- item1\n- item2")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("not a valid YAML mapping")
    }
  })

  it("returns ParseError for scalar result", () => {
    const result = parseYaml("hello")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("not a valid YAML mapping")
    }
  })

  it("returns ParseError for null result", () => {
    const result = parseYaml("null")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("not a valid YAML mapping")
    }
  })

  it("returns ParseError for tilde (YAML null alias)", () => {
    const result = parseYaml("~")
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("not a valid YAML mapping")
    }
  })

  it("returns ParseError with line and column for invalid YAML syntax", () => {
    const invalidYaml = "name: test\n  bad indent: here"
    const result = parseYaml(invalidYaml)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toBeDefined()
      expect(result.error.line).toBeGreaterThan(0)
      expect(result.error.column).toBeGreaterThan(0)
    }
  })

  it("parses input at exactly 1 MB boundary successfully", () => {
    // Create a valid YAML object that is exactly 1 MB (1,048,576 bytes)
    const prefix = "key: "
    const prefixBytes = new TextEncoder().encode(prefix).byteLength
    // Fill remaining bytes with 'a' characters (1 byte each in UTF-8)
    const padding = "a".repeat(1_048_576 - prefixBytes)
    const input = prefix + padding

    // Verify it's exactly 1 MB
    expect(new TextEncoder().encode(input).byteLength).toBe(1_048_576)

    const result = parseYaml(input)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.value.key).toBe(padding)
    }
  })

  it("returns ParseError for input just over 1 MB", () => {
    // Create input that is 1 MB + 1 byte
    const prefix = "key: "
    const prefixBytes = new TextEncoder().encode(prefix).byteLength
    const padding = "a".repeat(1_048_576 - prefixBytes + 1)
    const input = prefix + padding

    // Verify it exceeds 1 MB
    expect(new TextEncoder().encode(input).byteLength).toBeGreaterThan(1_048_576)

    const result = parseYaml(input)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.type).toBe("syntax")
      expect(result.error.message).toContain("1 MB")
    }
  })

  it("parses valid Kubernetes manifest YAML to correct object", () => {
    const k8sYaml = `apiVersion: apps/v1
kind: Deployment
metadata:
  name: nginx-deployment
  labels:
    app: nginx
spec:
  replicas: 3
  selector:
    matchLabels:
      app: nginx
  template:
    metadata:
      labels:
        app: nginx
    spec:
      containers:
        - name: nginx
          image: "nginx:1.25"
          ports:
            - containerPort: 80`

    const result = parseYaml(k8sYaml)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.value.apiVersion).toBe("apps/v1")
      expect(result.value.kind).toBe("Deployment")
      expect(result.value.metadata).toEqual({
        name: "nginx-deployment",
        labels: { app: "nginx" }
      })
      expect(result.value.spec).toEqual({
        replicas: 3,
        selector: { matchLabels: { app: "nginx" } },
        template: {
          metadata: { labels: { app: "nginx" } },
          spec: {
            containers: [
              { name: "nginx", image: "nginx:1.25", ports: [{ containerPort: 80 }] }
            ]
          }
        }
      })
    }
  })
})
