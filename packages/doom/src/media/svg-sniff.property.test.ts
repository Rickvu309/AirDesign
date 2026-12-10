import fc from "fast-check"
import { describe, expect, it } from "vitest"

import { mediaTypeOf } from "./media-bytes.js"
import { cleanSvg } from "./svg-clean.js"

const before =
  /^(?:\uFEFF|\u00ef\u00bb\u00bf)?\s*(?:<\?xml\s[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE\s[^>[]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>/]/
const firstClose = String.raw`<!--(?:[^-]|-(?!->))*-->\s*`
const closedOnce = new RegExp(
  String.raw`^(?:\u00ef\u00bb\u00bf)?\s*(?:<\?xml\s[^>]*\?>\s*)?(?:${firstClose})*(?:<!DOCTYPE\s[^>[]*>\s*(?:${firstClose})*)?<svg[\s>/]`,
)

function prefix(bytes: Uint8Array): string {
  let text = ""
  for (let at = 0; at < Math.min(bytes.length, 1024); at += 1) text += String.fromCharCode(bytes[at]!)
  return text
}

function latin(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length)
  for (let at = 0; at < text.length; at += 1) bytes[at] = text.charCodeAt(at) & 0xff
  return bytes
}

const sniffedSvg = (bytes: Uint8Array) => mediaTypeOf(bytes) === "image/svg+xml"

const piece = fc.oneof(
  fc.constantFrom(
    "\u00ef\u00bb\u00bf",
    "\uFEFF",
    " ",
    "\n",
    "\t",
    "\r\n",
    "\u000b",
    "\u000c",
    "\u00a0",
    '<?xml version="1.0"?>',
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    "<?xml?>",
    "<?xml ?>",
    "<?xml >",
    "<?xml\t?>",
    "<?xmlns ?>",
    "<!---->",
    "<!-- made by hand -->",
    "<!-- Generator: Adobe Illustrator 27.0 -->",
    "<!--",
    "-->",
    "--->",
    "<!-->",
    "-",
    "--",
    '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">',
    "<!DOCTYPE svg>",
    "<!DOCTYPE svg [ <!ENTITY x 'y'> ]>",
    "<!DOCTYPE>",
    "<!DOCTYPEsvg>",
    "<svg",
    "<svg ",
    "<svg>",
    "<svg/>",
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">',
    "<svgx>",
    "<SVG>",
    "<html>",
    "<rect/>",
    ">",
    "?",
    "[",
    "<",
    "x",
  ),
  fc.string({ maxLength: 6 }),
  fc.constant(" ".repeat(1_000)),
)

const prefixes = fc.array(piece, { maxLength: 16 }).map((pieces) => latin(pieces.join("")))

const runs = 100_000
const runsMs = 300_000

describe("deciding whether bytes are SVG", () => {
  it(
    "ends a comment at its first close, and differs from the old pattern only where the cleaner refuses",
    () => {
      fc.assert(
        fc.property(prefixes, (bytes) => {
          const sniffed = sniffedSvg(bytes)
          const text = prefix(bytes)
          expect(sniffed).toBe(closedOnce.test(text))
          if (sniffed !== before.test(text)) {
            expect(sniffed).toBe(false)
            expect(cleanSvg(bytes).ok).toBe(false)
          }
        }),
        { numRuns: runs },
      )
    },
    runsMs,
  )
})
