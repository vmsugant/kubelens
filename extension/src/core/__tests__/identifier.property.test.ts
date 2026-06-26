import { describe, it, expect } from "vitest"
import * as fc from "fast-check"
import { identifyYamlBlock } from "../identifier"

// Feature: yaml-detection-engine, Property 3: YAML Block Identification
describe("Property 3: YAML Block Identification", () => {
  /**
   * **Validates: Requirements 2.1, 2.2, 2.4**
   *
   * For any text string, identifyYamlBlock SHALL return a non-null result
   * if and only if the text (or its first non-empty document segment after
   * splitting on `---`) contains both the substring `apiVersion:` and the
   * substring `kind:`.
   */

  it("returns non-null when text contains both apiVersion: and kind: (no delimiters)", () => {
    fc.assert(
      fc.property(
        // Generate random strings that wrap around both required substrings
        fc.tuple(fc.string(), fc.string(), fc.string()).map(([prefix, middle, suffix]) => {
          // Ensure no accidental `---` on its own line that would trigger splitting
          const safePrefix = prefix.replace(/^---\s*$/gm, "xxx")
          const safeMiddle = middle.replace(/^---\s*$/gm, "xxx")
          const safeSuffix = suffix.replace(/^---\s*$/gm, "xxx")
          return `${safePrefix}apiVersion:${safeMiddle}kind:${safeSuffix}`
        }),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).not.toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })

  it("returns null when text is missing apiVersion:", () => {
    fc.assert(
      fc.property(
        // Generate strings that do NOT contain "apiVersion:" but may contain "kind:"
        fc.string().filter((s) => !s.includes("apiVersion:")),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })

  it("returns null when text is missing kind:", () => {
    fc.assert(
      fc.property(
        // Generate strings that do NOT contain "kind:" but may contain "apiVersion:"
        fc.string().filter((s) => !s.includes("kind:")),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })

  it("returns null when first non-empty segment after --- split lacks both substrings", () => {
    fc.assert(
      fc.property(
        // Generate a first segment without both required substrings, and a second segment with them
        fc
          .tuple(
            fc.string().filter((s) => !s.includes("apiVersion:") || !s.includes("kind:")),
            fc.string()
          )
          .filter(([first]) => first.trim().length > 0)
          .map(([firstSegment, suffix]) => {
            // Ensure first segment doesn't accidentally contain --- delimiter
            const safeFirst = firstSegment.replace(/^---\s*$/gm, "xxx")
            return `---\n${safeFirst}\n---\napiVersion: v1\nkind: Pod\n${suffix}`
          }),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })

  it("returns non-null when first non-empty segment contains both substrings", () => {
    fc.assert(
      fc.property(
        // Generate multi-doc YAML where first non-empty segment has both substrings
        fc.tuple(fc.string(), fc.string()).map(([middle, suffix]) => {
          const safeMiddle = middle.replace(/^---\s*$/gm, "xxx")
          const safeSuffix = suffix.replace(/^---\s*$/gm, "xxx")
          return `---\napiVersion: v1\n${safeMiddle}\nkind: Deployment\n---\n${safeSuffix}`
        }),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).not.toBeNull()
        }
      ),
      { numRuns: 100 }
    )
  })
})

// Feature: yaml-detection-engine, Property 4: Multi-Document Splitting
describe("Property 4: Multi-Document Splitting", () => {
  /**
   * **Validates: Requirements 2.3**
   *
   * For any text string containing `---` delimiters, identifyYamlBlock SHALL
   * return the first non-empty segment after splitting on `---` line delimiters,
   * discarding any leading empty segments produced by a leading `---`.
   */

  it("returns content from the first non-empty segment only", () => {
    fc.assert(
      fc.property(
        // Generate multiple segments, ensuring the first non-empty one has both required substrings
        fc
          .tuple(
            fc.nat({ max: 3 }), // number of leading empty segments (leading ---)
            fc.array(fc.string({ minLength: 1, maxLength: 50 }), { minLength: 1, maxLength: 3 }) // additional segments
          )
          .map(([leadingCount, segments]) => {
            // Build first segment with both required substrings
            const firstContent = `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: test`
            // Build subsequent segments (may or may not have the substrings)
            const otherSegments = segments.map((s) => s.replace(/^---\s*$/gm, "xxx"))
            // Construct multi-doc YAML
            const leading = Array(leadingCount).fill("---\n").join("")
            const allSegments = [firstContent, ...otherSegments]
            return leading + allSegments.join("\n---\n")
          }),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).not.toBeNull()
          // The result should contain content from the first non-empty segment
          expect(result!).toContain("apiVersion: apps/v1")
          expect(result!).toContain("kind: Deployment")
        }
      ),
      { numRuns: 100 }
    )
  })

  it("does not return content from subsequent segments", () => {
    fc.assert(
      fc.property(
        // Generate a unique marker in the second segment to verify it's not returned
        fc.string({ minLength: 1, maxLength: 20 }).map((marker) => {
          const safeMarker = marker
            .replace(/^---\s*$/gm, "xxx")
            .replace(/apiVersion:/g, "")
            .replace(/kind:/g, "")
          const uniqueMarker = `UNIQUE_SECOND_${safeMarker}`
          const text = `---\napiVersion: v1\nkind: Pod\n---\n${uniqueMarker}\napiVersion: apps/v1\nkind: Service`
          return { text, uniqueMarker }
        }),
        ({ text, uniqueMarker }) => {
          const result = identifyYamlBlock(text)
          expect(result).not.toBeNull()
          // Result should NOT contain content from the second segment
          expect(result!).not.toContain(uniqueMarker)
        }
      ),
      { numRuns: 100 }
    )
  })

  it("discards leading empty segments produced by leading ---", () => {
    fc.assert(
      fc.property(
        fc.nat({ max: 5 }).map((leadingCount) => {
          // Create text with N leading --- delimiters followed by valid content
          const leading = "---\n".repeat(leadingCount + 1) // at least one leading ---
          const content = "apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: cfg"
          return leading + content
        }),
        (text) => {
          const result = identifyYamlBlock(text)
          expect(result).not.toBeNull()
          expect(result!.trim()).toContain("apiVersion: v1")
          expect(result!.trim()).toContain("kind: ConfigMap")
        }
      ),
      { numRuns: 100 }
    )
  })

  it("splitting only occurs on --- that appears on its own line", () => {
    fc.assert(
      fc.property(
        // Generate text with --- embedded inline (not on its own line)
        fc.tuple(fc.string({ minLength: 1, maxLength: 30 })).map(([inlineContent]) => {
          const safe = inlineContent.replace(/\n/g, " ").replace(/^---\s*$/gm, "xxx")
          return `apiVersion: v1\nkind: Pod\ndata: ${safe}---more`
        }),
        (text) => {
          const result = identifyYamlBlock(text)
          // Since --- is not on its own line, no splitting occurs
          // The full text has both substrings, so result should be non-null
          expect(result).not.toBeNull()
          // And the result should be the full text (no splitting happened)
          if (!(/^---\s*$/m).test(text)) {
            expect(result).toBe(text)
          }
        }
      ),
      { numRuns: 100 }
    )
  })
})
