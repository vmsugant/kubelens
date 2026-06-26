import { describe, it, expect } from "vitest"
import { validateKubernetes } from "../gate"
import { KNOWN_KIND_SET } from "../constants"

describe("validateKubernetes", () => {
  describe("valid apiVersions produce no apiVersion error", () => {
    const validApiVersions = ["v1", "apps/v1", "networking.k8s.io/v1", "v1beta1", "apps/v1beta2"]

    it.each(validApiVersions)("apiVersion '%s' produces no error", (apiVersion) => {
      const errors = validateKubernetes({ apiVersion, kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(0)
    })
  })

  describe("invalid apiVersions produce SemanticError", () => {
    it("empty string produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "", kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
    })

    it("null produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: null, kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
    })

    it("undefined (missing) produces SemanticError", () => {
      const errors = validateKubernetes({ kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("Missing")
    })

    it("'apps/' (trailing slash, no version) produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "apps/", kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("apps/")
    })

    it("'/v1' (leading slash, no group) produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "/v1", kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("/v1")
    })

    it("'apps/1' (version without 'v' prefix) produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "apps/1", kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("apps/1")
    })

    it("'APPS/v1' (uppercase group) produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "APPS/v1", kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("APPS/v1")
    })
  })

  describe("all 20 known kinds produce no kind error", () => {
    const knownKinds = Array.from(KNOWN_KIND_SET)

    it.each(knownKinds)("kind '%s' produces no error", (kind) => {
      const errors = validateKubernetes({ apiVersion: "v1", kind })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(0)
    })

    it("Known_Kind_Set contains exactly 20 kinds", () => {
      expect(KNOWN_KIND_SET.size).toBe(20)
    })
  })

  describe("unknown kinds produce SemanticError", () => {
    it("'MyCustomResource' produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: "MyCustomResource" })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(1)
      expect(kindErrors[0].type).toBe("semantic")
      expect(kindErrors[0].message).toContain("MyCustomResource")
    })

    it("'deployment' (lowercase) produces SemanticError (case-sensitive)", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: "deployment" })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(1)
      expect(kindErrors[0].type).toBe("semantic")
      expect(kindErrors[0].message).toContain("deployment")
    })

    it("'DEPLOYMENT' (uppercase) produces SemanticError (case-sensitive)", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: "DEPLOYMENT" })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(1)
      expect(kindErrors[0].type).toBe("semantic")
      expect(kindErrors[0].message).toContain("DEPLOYMENT")
    })
  })

  describe("both invalid → at least 2 errors (independent validation)", () => {
    it("invalid apiVersion and invalid kind produce at least 2 errors", () => {
      const errors = validateKubernetes({ apiVersion: "bad/", kind: "Unknown" })
      expect(errors.length).toBeGreaterThanOrEqual(2)
      expect(errors.some((e) => e.field === "apiVersion")).toBe(true)
      expect(errors.some((e) => e.field === "kind")).toBe(true)
    })

    it("missing apiVersion and missing kind produce at least 2 errors", () => {
      const errors = validateKubernetes({})
      expect(errors.length).toBeGreaterThanOrEqual(2)
      expect(errors.some((e) => e.field === "apiVersion")).toBe(true)
      expect(errors.some((e) => e.field === "kind")).toBe(true)
    })
  })

  describe("both valid → empty error array", () => {
    it("valid apiVersion and valid kind produce no errors", () => {
      const errors = validateKubernetes({ apiVersion: "apps/v1", kind: "Deployment" })
      expect(errors).toHaveLength(0)
    })

    it("core apiVersion 'v1' with 'Pod' produces no errors", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: "Pod" })
      expect(errors).toHaveLength(0)
    })

    it("multi-segment group apiVersion with valid kind produces no errors", () => {
      const errors = validateKubernetes({ apiVersion: "networking.k8s.io/v1", kind: "NetworkPolicy" })
      expect(errors).toHaveLength(0)
    })
  })

  describe("error messages include the actual invalid value", () => {
    it("apiVersion error message includes the invalid value", () => {
      const errors = validateKubernetes({ apiVersion: "totally-wrong!", kind: "Pod" })
      const apiVersionError = errors.find((e) => e.field === "apiVersion")
      expect(apiVersionError).toBeDefined()
      expect(apiVersionError!.message).toContain("totally-wrong!")
    })

    it("kind error message includes the unrecognized value", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: "FakeResource" })
      const kindError = errors.find((e) => e.field === "kind")
      expect(kindError).toBeDefined()
      expect(kindError!.message).toContain("FakeResource")
    })
  })

  describe("non-string apiVersion/kind produce SemanticError", () => {
    it("number apiVersion produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: 123, kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("number")
    })

    it("boolean apiVersion produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: true, kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("boolean")
    })

    it("object apiVersion produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: { group: "apps" }, kind: "Pod" })
      const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
      expect(apiVersionErrors).toHaveLength(1)
      expect(apiVersionErrors[0].type).toBe("semantic")
      expect(apiVersionErrors[0].message).toContain("object")
    })

    it("number kind produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: 42 })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(1)
      expect(kindErrors[0].type).toBe("semantic")
      expect(kindErrors[0].message).toContain("number")
    })

    it("boolean kind produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: false })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(1)
      expect(kindErrors[0].type).toBe("semantic")
      expect(kindErrors[0].message).toContain("boolean")
    })

    it("object kind produces SemanticError", () => {
      const errors = validateKubernetes({ apiVersion: "v1", kind: { name: "Pod" } })
      const kindErrors = errors.filter((e) => e.field === "kind")
      expect(kindErrors).toHaveLength(1)
      expect(kindErrors[0].type).toBe("semantic")
      expect(kindErrors[0].message).toContain("object")
    })
  })
})
