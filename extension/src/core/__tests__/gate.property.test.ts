import { describe, it, expect } from "vitest"
import * as fc from "fast-check"
import { validateKubernetes } from "../gate"
import { API_VERSION_PATTERN, KNOWN_KIND_SET } from "../constants"

// Feature: yaml-detection-engine, Property 5: apiVersion Validation
describe("Property 5: apiVersion Validation", () => {
  /**
   * Validates: Requirements 3.1, 3.3, 3.6, 9.3
   *
   * For any string value in the apiVersion field, validateKubernetes SHALL produce
   * a SemanticError iff the string does not match the pattern <group>/v<version> or v<version>.
   */

  // Arbitrary for valid DNS label segment: starts with lowercase letter, followed by lowercase letters/digits
  const dnsLabelArb = fc
    .tuple(
      fc.constantFrom(..."abcdefghijklmnopqrstuvwxyz".split("")),
      fc.stringMatching(/^[a-z0-9]{0,8}$/)
    )
    .map(([first, rest]) => first + rest)

  // Arbitrary for valid group: one or more DNS labels separated by dots
  const groupArb = fc
    .array(dnsLabelArb, { minLength: 1, maxLength: 3 })
    .map((labels) => labels.join("."))

  // Arbitrary for valid version string: digit followed by optional alphanumeric suffix
  const versionArb = fc
    .tuple(
      fc.constantFrom(..."123456789".split("")),
      fc.stringMatching(/^[a-z0-9]{0,6}$/)
    )
    .map(([digit, suffix]) => `v${digit}${suffix}`)

  // Arbitrary for valid apiVersion: either "v<version>" or "<group>/v<version>"
  const validApiVersionArb = fc.oneof(
    versionArb,
    fc.tuple(groupArb, versionArb).map(([group, version]) => `${group}/${version}`)
  )

  // Arbitrary for invalid apiVersion strings that definitely don't match the pattern
  const invalidApiVersionArb = fc.oneof(
    // Missing 'v' prefix on version
    fc.constant("apps/1"),
    // Uppercase letters in group
    fc.constant("Apps/v1"),
    // Empty string
    fc.constant(""),
    // Just a group with no version
    dnsLabelArb.map((label) => `${label}/`),
    // Version without 'v' prefix
    fc.constantFrom("1", "1beta1", "2alpha1"),
    // Slash at start
    fc.constant("/v1"),
    // Double slash
    fc.constant("apps//v1"),
    // Trailing slash
    versionArb.map((v) => `${v}/`),
    // Random uppercase strings that won't match the pattern
    fc
      .stringMatching(/^[A-Z !@#$%]{1,10}$/)
      .filter((s) => !API_VERSION_PATTERN.test(s))
  )

  it("valid apiVersion produces no error for the apiVersion field", () => {
    fc.assert(
      fc.property(validApiVersionArb, (apiVersion) => {
        // Use a valid kind so we only check apiVersion errors
        const errors = validateKubernetes({ apiVersion, kind: "Pod" })
        const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
        expect(apiVersionErrors).toHaveLength(0)
      }),
      { numRuns: 100 }
    )
  })

  it("invalid apiVersion produces a SemanticError for the apiVersion field", () => {
    fc.assert(
      fc.property(invalidApiVersionArb, (apiVersion) => {
        // Use a valid kind so we only check apiVersion errors
        const errors = validateKubernetes({ apiVersion, kind: "Pod" })
        const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
        expect(apiVersionErrors.length).toBeGreaterThanOrEqual(1)
        expect(apiVersionErrors[0].type).toBe("semantic")
      }),
      { numRuns: 100 }
    )
  })

  it("SemanticError for invalid apiVersion contains the actual invalid value", () => {
    fc.assert(
      fc.property(invalidApiVersionArb, (apiVersion) => {
        if (apiVersion === "") return // empty has a different message
        const errors = validateKubernetes({ apiVersion, kind: "Pod" })
        const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
        expect(apiVersionErrors.length).toBeGreaterThanOrEqual(1)
        // The error message should contain the invalid value
        expect(apiVersionErrors[0].message).toContain(apiVersion)
      }),
      { numRuns: 100 }
    )
  })
})

// Feature: yaml-detection-engine, Property 6: Kind Validation
describe("Property 6: Kind Validation", () => {
  /**
   * Validates: Requirements 3.2, 3.4, 3.6, 9.4
   *
   * For any string value in the kind field, validateKubernetes SHALL produce
   * a SemanticError iff the string is not a member of the Known_Kind_Set (case-sensitive).
   */

  const knownKinds = [...KNOWN_KIND_SET]

  // Arbitrary for valid kind: pick from the known set
  const validKindArb = fc.constantFrom(...knownKinds)

  // Arbitrary for invalid kind: strings not in the known set
  const invalidKindArb = fc.oneof(
    // Lowercase versions of known kinds (case-sensitive check)
    fc.constantFrom(...knownKinds.map((k) => k.toLowerCase())),
    // Random strings that are not in the set
    fc
      .string({ minLength: 1, maxLength: 20 })
      .filter((s) => !KNOWN_KIND_SET.has(s)),
    // Known kinds with extra characters
    fc.constantFrom(...knownKinds).map((k) => k + "s"),
    // Empty string
    fc.constant("")
  )

  it("valid kind produces no error for the kind field", () => {
    fc.assert(
      fc.property(validKindArb, (kind) => {
        // Use a valid apiVersion so we only check kind errors
        const errors = validateKubernetes({ apiVersion: "v1", kind })
        const kindErrors = errors.filter((e) => e.field === "kind")
        expect(kindErrors).toHaveLength(0)
      }),
      { numRuns: 100 }
    )
  })

  it("invalid kind produces a SemanticError for the kind field", () => {
    fc.assert(
      fc.property(invalidKindArb, (kind) => {
        // Use a valid apiVersion so we only check kind errors
        const errors = validateKubernetes({ apiVersion: "v1", kind })
        const kindErrors = errors.filter((e) => e.field === "kind")
        expect(kindErrors.length).toBeGreaterThanOrEqual(1)
        expect(kindErrors[0].type).toBe("semantic")
      }),
      { numRuns: 100 }
    )
  })

  it("SemanticError for invalid kind contains the actual unrecognized value", () => {
    fc.assert(
      fc.property(
        fc
          .string({ minLength: 1, maxLength: 20 })
          .filter((s) => !KNOWN_KIND_SET.has(s)),
        (kind) => {
          const errors = validateKubernetes({ apiVersion: "v1", kind })
          const kindErrors = errors.filter((e) => e.field === "kind")
          expect(kindErrors.length).toBeGreaterThanOrEqual(1)
          expect(kindErrors[0].message).toContain(kind)
        }
      ),
      { numRuns: 100 }
    )
  })
})

// Feature: yaml-detection-engine, Property 7: Independent Validation
describe("Property 7: Independent Validation — All Errors Collected", () => {
  /**
   * Validates: Requirements 3.5, 9.5, 9.7
   *
   * For any parsed object with both an invalid apiVersion and an invalid kind,
   * validateKubernetes SHALL return at least two SemanticErrors — one for each
   * invalid field — rather than stopping at the first failure.
   */

  // Arbitrary for invalid apiVersion (definitely won't match pattern)
  const invalidApiVersionArb = fc.oneof(
    fc.constant("INVALID"),
    fc.constant("apps/1"),
    fc.constant("/v1"),
    fc
      .stringMatching(/^[A-Z!@#]{1,10}$/)
      .filter((s) => !API_VERSION_PATTERN.test(s))
  )

  // Arbitrary for invalid kind (definitely not in Known_Kind_Set)
  const invalidKindArb = fc
    .string({ minLength: 1, maxLength: 20 })
    .filter((s) => !KNOWN_KIND_SET.has(s))

  it("both invalid apiVersion and invalid kind produce at least two errors", () => {
    fc.assert(
      fc.property(invalidApiVersionArb, invalidKindArb, (apiVersion, kind) => {
        const errors = validateKubernetes({ apiVersion, kind })
        expect(errors.length).toBeGreaterThanOrEqual(2)

        // One error for apiVersion field
        const apiVersionErrors = errors.filter((e) => e.field === "apiVersion")
        expect(apiVersionErrors.length).toBeGreaterThanOrEqual(1)

        // One error for kind field
        const kindErrors = errors.filter((e) => e.field === "kind")
        expect(kindErrors.length).toBeGreaterThanOrEqual(1)
      }),
      { numRuns: 100 }
    )
  })

  it("all errors are of type semantic", () => {
    fc.assert(
      fc.property(invalidApiVersionArb, invalidKindArb, (apiVersion, kind) => {
        const errors = validateKubernetes({ apiVersion, kind })
        for (const error of errors) {
          expect(error.type).toBe("semantic")
        }
      }),
      { numRuns: 100 }
    )
  })

  it("errors reference distinct fields (apiVersion and kind)", () => {
    fc.assert(
      fc.property(invalidApiVersionArb, invalidKindArb, (apiVersion, kind) => {
        const errors = validateKubernetes({ apiVersion, kind })
        const fields = new Set(errors.map((e) => e.field))
        expect(fields.has("apiVersion")).toBe(true)
        expect(fields.has("kind")).toBe(true)
      }),
      { numRuns: 100 }
    )
  })
})
