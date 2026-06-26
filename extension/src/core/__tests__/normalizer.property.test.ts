import { describe, it, expect } from "vitest"
import * as fc from "fast-check"
import { normalizeResource } from "../normalizer"

// Feature: yaml-detection-engine, Property 10: Resource Normalization Preserves Identity and Defaults Missing Fields

/**
 * Validates: Requirements 5.1, 5.2, 5.3, 5.4, 5.5
 *
 * For any valid parsed object containing apiVersion and kind fields,
 * normalizeResource SHALL produce a K8sResource where:
 * (a) apiVersion and kind are identical to the input values
 * (b) metadata is the input's metadata if it is a plain object, otherwise {}
 * (c) spec is the input's spec if it is a plain object, otherwise {}
 * (d) all other top-level fields from the input are preserved unchanged
 */

/**
 * Helper: checks if a value is a plain object (non-null, non-array, typeof object)
 * Mirrors the logic in normalizer.ts
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Arbitrary that generates any JSON-compatible value (used for metadata/spec fields
 * that may or may not be plain objects).
 */
const anyValue = fc.oneof(
  fc.string(),
  fc.integer(),
  fc.double({ noNaN: true }),
  fc.boolean(),
  fc.constant(null),
  fc.constant(undefined),
  fc.array(fc.string(), { maxLength: 3 }),
  fc.dictionary(fc.string().filter((s) => s.length > 0), fc.string(), { maxKeys: 3 })
)

/**
 * Arbitrary that generates a plain object suitable for metadata/spec.
 */
const plainObjectArb = fc.dictionary(
  fc.string().filter((s) => s.length > 0 && s !== "apiVersion" && s !== "kind" && s !== "metadata" && s !== "spec"),
  fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null)),
  { maxKeys: 5 }
)

/**
 * Arbitrary that generates extra top-level fields (keys that are not
 * apiVersion, kind, metadata, or spec).
 */
const extraFieldsArb = fc.dictionary(
  fc.string().filter(
    (s) =>
      s.length > 0 &&
      s !== "apiVersion" &&
      s !== "kind" &&
      s !== "metadata" &&
      s !== "spec"
  ),
  fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null), fc.array(fc.string(), { maxLength: 2 })),
  { maxKeys: 5 }
)

/**
 * Arbitrary that generates a parsed K8s-like object with:
 * - apiVersion (string)
 * - kind (string)
 * - optional metadata (any type)
 * - optional spec (any type)
 * - random extra fields
 */
const parsedResourceArb = fc.record(
  {
    apiVersion: fc.string({ minLength: 1 }),
    kind: fc.string({ minLength: 1 }),
    metadata: anyValue,
    spec: anyValue,
    extras: extraFieldsArb
  },
  { requiredKeys: ["apiVersion", "kind", "extras"] }
).map(({ apiVersion, kind, metadata, spec, extras }) => {
  const obj: Record<string, unknown> = { apiVersion, kind, ...extras }
  if (metadata !== undefined) obj.metadata = metadata
  if (spec !== undefined) obj.spec = spec
  return obj
})

describe("normalizer property tests", () => {
  describe("Property 10: Resource Normalization Preserves Identity and Defaults Missing Fields", () => {
    it("(a) apiVersion and kind in output are identical to input values", () => {
      fc.assert(
        fc.property(parsedResourceArb, (parsed) => {
          const result = normalizeResource(parsed)
          expect(result.apiVersion).toBe(parsed.apiVersion)
          expect(result.kind).toBe(parsed.kind)
        }),
        { numRuns: 100 }
      )
    })

    it("(b) if input metadata is a plain object, output metadata equals it; otherwise output metadata is {}", () => {
      fc.assert(
        fc.property(parsedResourceArb, (parsed) => {
          const result = normalizeResource(parsed)
          if ("metadata" in parsed && isPlainObject(parsed.metadata)) {
            expect(result.metadata).toEqual(parsed.metadata)
          } else {
            expect(result.metadata).toEqual({})
          }
        }),
        { numRuns: 100 }
      )
    })

    it("(c) if input spec is a plain object, output spec equals it; otherwise output spec is {}", () => {
      fc.assert(
        fc.property(parsedResourceArb, (parsed) => {
          const result = normalizeResource(parsed)
          if ("spec" in parsed && isPlainObject(parsed.spec)) {
            expect(result.spec).toEqual(parsed.spec)
          } else {
            expect(result.spec).toEqual({})
          }
        }),
        { numRuns: 100 }
      )
    })

    it("(d) all other top-level fields from input are preserved in output", () => {
      fc.assert(
        fc.property(parsedResourceArb, (parsed) => {
          const result = normalizeResource(parsed)
          const reservedKeys = new Set(["apiVersion", "kind", "metadata", "spec"])
          for (const key of Object.keys(parsed)) {
            if (!reservedKeys.has(key)) {
              expect(result[key]).toEqual(parsed[key])
            }
          }
        }),
        { numRuns: 100 }
      )
    })

    it("output always has metadata and spec as plain objects", () => {
      fc.assert(
        fc.property(parsedResourceArb, (parsed) => {
          const result = normalizeResource(parsed)
          expect(isPlainObject(result.metadata)).toBe(true)
          expect(isPlainObject(result.spec)).toBe(true)
        }),
        { numRuns: 100 }
      )
    })
  })
})
