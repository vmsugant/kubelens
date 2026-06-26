import { describe, it, expect } from "vitest"
import { identifyYamlBlock } from "../identifier"

describe("identifyYamlBlock", () => {
  it("returns null when text has neither apiVersion: nor kind:", () => {
    expect(identifyYamlBlock("name: my-app\nimage: nginx")).toBeNull()
  })

  it("returns null when text has apiVersion: but not kind:", () => {
    expect(identifyYamlBlock("apiVersion: v1\nname: test")).toBeNull()
  })

  it("returns null when text has kind: but not apiVersion:", () => {
    expect(identifyYamlBlock("kind: Deployment\nname: test")).toBeNull()
  })

  it("returns full text when both substrings present and no --- delimiters", () => {
    const text = "apiVersion: v1\nkind: Pod\nmetadata:\n  name: test"
    expect(identifyYamlBlock(text)).toBe(text)
  })

  it("returns first non-empty segment from multi-document YAML", () => {
    const text = "---\napiVersion: v1\nkind: Service\nmetadata:\n  name: svc"
    const result = identifyYamlBlock(text)
    expect(result).not.toBeNull()
    expect(result!.trim()).toBe("apiVersion: v1\nkind: Service\nmetadata:\n  name: svc")
  })

  it("discards leading empty segment from leading ---", () => {
    const text = "---\napiVersion: apps/v1\nkind: Deployment\n---\napiVersion: v1\nkind: Service"
    const result = identifyYamlBlock(text)
    expect(result).not.toBeNull()
    expect(result!).toContain("apiVersion: apps/v1")
    expect(result!).toContain("kind: Deployment")
    expect(result!).not.toContain("kind: Service")
  })

  it("returns null if first non-empty segment lacks both substrings", () => {
    const text = "---\nname: something\n---\napiVersion: v1\nkind: Pod"
    expect(identifyYamlBlock(text)).toBeNull()
  })

  it("returns null if first non-empty segment has apiVersion: but not kind:", () => {
    const text = "---\napiVersion: v1\nname: test\n---\nkind: Pod\napiVersion: v1"
    expect(identifyYamlBlock(text)).toBeNull()
  })

  it("handles --- with trailing whitespace as delimiter", () => {
    const text = "---   \napiVersion: v1\nkind: Pod\nmetadata:\n  name: test"
    const result = identifyYamlBlock(text)
    expect(result).not.toBeNull()
    expect(result!.trim()).toBe("apiVersion: v1\nkind: Pod\nmetadata:\n  name: test")
  })

  it("does not split on --- that is part of a line (not on its own line)", () => {
    const text = "apiVersion: v1\nkind: Pod\ndata: ---inline"
    expect(identifyYamlBlock(text)).toBe(text)
  })

  it("returns null for empty string", () => {
    expect(identifyYamlBlock("")).toBeNull()
  })

  it("handles text with only --- delimiters and no content", () => {
    expect(identifyYamlBlock("---\n---\n---")).toBeNull()
  })

  it("returns null for Docker Compose YAML (has services: but not apiVersion: + kind:)", () => {
    const dockerCompose = `version: "3.8"
services:
  web:
    image: nginx:latest
    ports:
      - "8080:80"
  db:
    image: postgres:15
    environment:
      POSTGRES_PASSWORD: secret`
    expect(identifyYamlBlock(dockerCompose)).toBeNull()
  })

  it("returns null for GitHub Actions YAML (has on: and jobs: but not both required fields)", () => {
    const githubActions = `name: CI Pipeline
on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm test`
    expect(identifyYamlBlock(githubActions)).toBeNull()
  })

  it("skips empty segments between --- delimiters and finds first non-empty segment", () => {
    const text = "---\n\n---\n\n---\napiVersion: v1\nkind: ConfigMap\ndata:\n  key: value"
    const result = identifyYamlBlock(text)
    expect(result).not.toBeNull()
    expect(result!.trim()).toBe("apiVersion: v1\nkind: ConfigMap\ndata:\n  key: value")
  })
})
