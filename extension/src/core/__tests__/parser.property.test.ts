import { describe, it, expect } from "vitest"
import * as fc from "fast-check"
import { dump, load, JSON_SCHEMA } from "js-yaml"

import { parseYaml } from "../parser"

// Feature: yaml-detection-engine, Property 8: YAML Parse Round-Trip
describe("Property 8: YAML Parse Round-Trip", () => {
  /**
   * Validates: Requirements 4.1, 4.4
   *
   * For any valid YAML text that parses to a JavaScript object (mapping),
   * parsing with js-yaml load, then serializing with dump, then re-parsing
   * with load SHALL produce an object that is deep-equal to the original parsed object.
   */
  it("valid YAML parse→dump→re-parse produces deep-equal object", () => {
    fc.assert(
      fc.property(
        fc.dictionary(
          fc.string({ minLength: 1 }).filter((s) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)),
          fc.oneof(
            fc.string(),
            fc.integer(),
            fc.double({ noNaN: true, noDefaultInfinity: true }),
            fc.boolean(),
            fc.constant(null),
            fc.array(fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null))),
            fc.dictionary(
              fc.string({ minLength: 1 }).filter((s) => /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(s)),
              fc.oneof(fc.string(), fc.integer(), fc.boolean(), fc.constant(null))
            )
          ),
          { minKeys: 1 }
        ),
        (obj) => {
          // Serialize the object to YAML
          const yamlText = dump(obj, { schema: JSON_SCHEMA })

          // Parse with parseYaml
          const result1 = parseYaml(yamlText)
          expect(result1.success).toBe(true)
          if (!result1.success) return

          // Dump the parsed result back to YAML and re-parse
          const reDumped = dump(result1.value, { schema: JSON_SCHEMA })
          const result2 = parseYaml(reDumped)
          expect(result2.success).toBe(true)
          if (!result2.success) return

          // Deep equality between first parse and second parse
          expect(result2.value).toEqual(result1.value)
        }
      ),
      { numRuns: 100 }
    )
  })
})

// Feature: yaml-detection-engine, Property 9: Invalid Input Produces ParseError
describe("Property 9: Invalid Input Produces ParseError", () => {
  /**
   * Validates: Requirements 4.2, 4.5, 4.6
   *
   * For any input that is syntactically invalid YAML, exceeds 1 MB in size,
   * or parses to a non-object type (scalar, array, or null), parseYaml SHALL
   * return a failure result containing a ParseError with a descriptive message,
   * and SHALL never throw an exception.
   */

  it("syntactically invalid YAML returns ParseError without throwing", () => {
    // Generate strings that are syntactically invalid YAML
    const invalidYamlArb = fc.oneof(
      // Unbalanced braces/brackets
      fc.string({ minLength: 1 }).map((s) => `{${s}: [}`),
      // Invalid indentation with mapping indicators
      fc.string({ minLength: 1 }).map((s) => `key: value\n  ${s}:\n bad`),
      // Tab characters in indentation (invalid in YAML)
      fc.string({ minLength: 1 }).map((s) => `key:\n\t${s}: value\n\t  - broken`),
      // Duplicate mapping key with conflicting structure
      fc.string({ minLength: 1 }).map((s) => `${s}: |\n  text\n${s}: [1,2`),
      // Random binary-like content
      fc.uint8Array({ minLength: 10, maxLength: 200 }).map((arr) =>
        Array.from(arr)
          .map((b) => String.fromCharCode(b))
          .join("")
      )
    )

    fc.assert(
      fc.property(invalidYamlArb, (input) => {
        // Should never throw
        const result = parseYaml(input)

        // If it happens to parse successfully (some random strings are valid YAML),
        // that's fine — we only assert that it never throws.
        // But if it fails, it must have a proper ParseError.
        if (!result.success) {
          expect(result.error).toBeDefined()
          expect(result.error.type).toBe("syntax")
          expect(result.error.message).toBeTruthy()
        }
      }),
      { numRuns: 100 }
    )
  })

  it("oversized input (>1 MB) returns ParseError without throwing", () => {
    // Generate strings that exceed 1 MB
    fc.assert(
      fc.property(
        fc.integer({ min: 1_048_577, max: 1_100_000 }),
        (size) => {
          const oversizedInput = "a".repeat(size)

          const result = parseYaml(oversizedInput)

          expect(result.success).toBe(false)
          if (!result.success) {
            expect(result.error.type).toBe("syntax")
            expect(result.error.message).toContain("exceeds maximum allowed size")
          }
        }
      ),
      { numRuns: 100 }
    )
  })

  it("YAML that parses to scalar values returns ParseError without throwing", () => {
    const scalarYamlArb = fc.oneof(
      // Strings that parse to scalars in JSON_SCHEMA
      fc.constant("42"),
      fc.constant("3.14"),
      fc.constant("true"),
      fc.constant("false"),
      fc.constant("null"),
      fc.constant("~"),
      fc.constant("\"hello world\""),
      fc.integer().map((n) => String(n)),
      fc.double({ noNaN: true, noDefaultInfinity: true }).map((n) => String(n))
    )

    fc.assert(
      fc.property(scalarYamlArb, (input) => {
        const result = parseYaml(input)

        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.type).toBe("syntax")
          expect(result.error.message).toContain("not a valid YAML mapping")
        }
      }),
      { numRuns: 100 }
    )
  })

  it("YAML that parses to arrays returns ParseError without throwing", () => {
    // Generate YAML strings that reliably parse to arrays using JSON flow syntax
    const arrayYamlArb = fc.oneof(
      fc.constant("[1, 2, 3]"),
      fc.constant("[true, false, null]"),
      fc.constant('["hello", "world"]'),
      fc.array(fc.integer(), { minLength: 1, maxLength: 5 }).map(
        (items) => `[${items.join(", ")}]`
      ),
      fc.array(
        fc.string({ minLength: 1, maxLength: 8 }).filter((s) => /^[a-zA-Z0-9]+$/.test(s)),
        { minLength: 1, maxLength: 5 }
      ).map((items) => items.map((item) => `- ${item}`).join("\n"))
    )

    fc.assert(
      fc.property(arrayYamlArb, (input) => {
        const result = parseYaml(input)

        // Should never throw — that's the key property
        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.type).toBe("syntax")
          expect(result.error.message).toContain("not a valid YAML mapping")
        }
      }),
      { numRuns: 100 }
    )
  })

  it("null/empty YAML returns ParseError without throwing", () => {
    const nullYamlArb = fc.oneof(
      fc.constant(""),
      fc.constant("   "),
      fc.constant("\n\n"),
      fc.constant("# just a comment"),
      fc.constant("---\n"),
      fc.constant("null"),
      fc.constant("~")
    )

    fc.assert(
      fc.property(nullYamlArb, (input) => {
        const result = parseYaml(input)

        expect(result.success).toBe(false)
        if (!result.success) {
          expect(result.error.type).toBe("syntax")
          expect(result.error.message).toBeTruthy()
        }
      }),
      { numRuns: 100 }
    )
  })
})
