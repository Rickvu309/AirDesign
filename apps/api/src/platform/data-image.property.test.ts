import fc from "fast-check"
import { expect, it } from "vitest"

import { dataImageBytes } from "./data-image.js"

const declared = fc.constantFrom("", "image/png", "image/svg+xml", "IMAGE/JPEG", "text/plain", "application/x-what")
const parameter = fc.stringMatching(/^;[a-z]{1,8}=[a-zA-Z0-9-]{0,8}$/)
const parameters = fc.array(parameter, { maxLength: 3 }).map((each) => each.join(""))
const base64Word = fc
  .array(fc.boolean(), { minLength: 6, maxLength: 6 })
  .map((upper) => [..."base64"].map((letter, at) => (upper[at] ? letter.toUpperCase() : letter)).join(""))

const wrapped = (text: string, width: number, end: string) =>
  width === 0 ? text : (text.match(new RegExp(`.{1,${String(width)}}`, "g")) ?? []).join(end)

const percentOf = (byte: number, upper: boolean) => {
  const hex = byte.toString(16).padStart(2, "0")
  return `%${upper ? hex.toUpperCase() : hex}`
}

const plainAscii = (byte: number) => byte >= 0x20 && byte < 0x7f && byte !== 0x25

it("decodes a base64 data image to exactly its bytes, whatever its declared type, parameters, letter case or line breaks", () => {
  fc.assert(
    fc.property(
      fc.uint8Array({ maxLength: 600 }),
      declared,
      parameters,
      base64Word,
      fc.constantFrom(0, 4, 60, 76),
      fc.constantFrom("\n", "\r\n", " "),
      fc.boolean(),
      (bytes, type, extra, word, width, end, padded) => {
        const encoded = Buffer.from(bytes).toString("base64")
        const payload = wrapped(padded ? encoded : encoded.replace(/=+$/, ""), width, end)
        expect(dataImageBytes(`data:${type}${extra};${word},${payload}`)).toEqual(bytes)
      },
    ),
  )
})

it("decodes a percent-encoded data image to exactly its bytes, with each escape in either case and plain ASCII left as it is", () => {
  fc.assert(
    fc.property(
      fc.array(fc.tuple(fc.integer({ min: 0, max: 255 }), fc.boolean(), fc.boolean()), { maxLength: 600 }),
      declared,
      parameters,
      (written, type, extra) => {
        const payload = written
          .map(([byte, escape, upper]) =>
            escape || !plainAscii(byte) ? percentOf(byte, upper) : String.fromCharCode(byte),
          )
          .join("")
        expect(dataImageBytes(`data:${type}${extra},${payload}`)).toEqual(
          Uint8Array.from(written.map(([byte]) => byte)),
        )
      },
    ),
  )
})

it("decodes raw SVG text, with # and quotes and any letters, to its UTF-8", () => {
  const text = fc.string({ unit: "grapheme", maxLength: 80 }).filter((each) => !each.includes("%"))
  fc.assert(
    fc.property(text, fc.stringMatching(/^[0-9a-f]{6}$/), (words, color) => {
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect fill="#${color}" width="10" height="10"/><text>${words}</text></svg>`
      expect(dataImageBytes(`data:image/svg+xml,${svg}`)).toEqual(new TextEncoder().encode(svg))
      expect(dataImageBytes(`data:image/svg+xml;charset=utf-8,${svg}`)).toEqual(new TextEncoder().encode(svg))
    }),
  )
})

it("reads nothing from text that is not a data image", () => {
  for (const text of [
    "https://images.example.com/logo.png",
    "d".repeat(64),
    "brand:stripe.com",
    "data:image/png;base64",
    `data:${"x".repeat(201)},AAAA`,
  ])
    expect(dataImageBytes(text)).toBeNull()
})
