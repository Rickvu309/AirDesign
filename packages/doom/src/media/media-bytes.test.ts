import { describe, expect, it } from "vitest"
import { limits } from "../model/index.js"
import { acceptedMedia, mediaSize } from "./accepted-media.js"
import { shownRaster, mediaAlpha, mediaTypeOf, mediaTypes } from "./media-bytes.js"
import { jpegOrientation, overPixelLimit } from "./raster-size.js"
import { utf8Bytes, utf8Text } from "../model/index.js"

function png(width: number, height: number, colorType = 2): Uint8Array {
  const bytes = new Uint8Array(33)
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  const view = new DataView(bytes.buffer)
  view.setUint32(8, 13)
  bytes.set([0x49, 0x48, 0x44, 0x52], 12)
  view.setUint32(16, width)
  view.setUint32(20, height)
  bytes[24] = 8
  bytes[25] = colorType
  return bytes
}

const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00, 0x00, 0x00, 0x00])
const jpeg = new Uint8Array([
  0xff,
  0xd8,
  0xff,
  0xc0,
  0x00,
  0x11,
  0x08,
  0x01,
  0xe0,
  0x02,
  0x80,
  0x03,
  ...Array.from({ length: 9 }, () => 0),
])
const ascii = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

function webp(chunk: "VP8 " | "VP8L" | "VP8X", payload: readonly number[]): Uint8Array {
  return Uint8Array.from([...ascii(`RIFF\u0000\u0000\u0000\u0000WEBP${chunk}\u0000\u0000\u0000\u0000`), ...payload])
}

const lossy = webp("VP8 ", [0x50, 0x02, 0x00, 0x9d, 0x01, 0x2a, 0x40, 0x01, 0xf0, 0x00])
const lossless = (alpha: boolean) => {
  const bits = 319 | (239 << 14) | ((alpha ? 1 : 0) << 28)
  return webp("VP8L", [0x2f, bits & 0xff, (bits >>> 8) & 0xff, (bits >>> 16) & 0xff, (bits >>> 24) & 0xff])
}
const extended = (alpha: boolean) => webp("VP8X", [alpha ? 0x10 : 0, 0, 0, 0, 0x3f, 0x01, 0x00, 0xef, 0x00, 0x00])
const svg = (root: string) =>
  ascii(`<svg xmlns="http://www.w3.org/2000/svg" ${root}><rect width="1" height="1"/></svg>`)

const short = (value: number, little: boolean) => (little ? [value & 0xff, value >> 8] : [value >> 8, value & 0xff])

function exif(orientation: number, little = false): readonly number[] {
  const order = little ? [0x49, 0x49, 0x2a, 0, 8, 0, 0, 0] : [0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8]
  const entry = (tag: number, value: number) => [
    ...short(tag, little),
    ...short(3, little),
    ...(little ? [1, 0, 0, 0] : [0, 0, 0, 1]),
    ...short(value, little),
    0,
    0,
  ]
  return [...ascii("Exif\0\0"), ...order, ...short(2, little), ...entry(0x0100, 7), ...entry(0x0112, orientation)]
}

const app1 = (body: readonly number[]) => [0xff, 0xe1, ...short(body.length + 2, false), ...body]
const photo = (...segments: readonly (readonly number[])[]) =>
  Uint8Array.from([0xff, 0xd8, ...segments.flat(), ...jpeg.subarray(2)])

describe("an image's type and size read from its bytes", () => {
  it("names PNG, JPEG, GIF, WebP and SVG from their first bytes and nothing else", () => {
    expect(mediaTypeOf(png(1, 1))).toBe("image/png")
    expect(mediaTypeOf(jpeg)).toBe("image/jpeg")
    expect(mediaTypeOf(gif)).toBe("image/gif")
    expect(mediaTypeOf(lossy)).toBe("image/webp")
    expect(mediaTypeOf(svg('width="10" height="10"'))).toBe("image/svg+xml")
    expect(mediaTypeOf(utf8Bytes('\uFEFF<?xml version="1.0"?>\n<!-- made by hand -->\n<svg viewBox="0 0 1 1"/>'))).toBe(
      "image/svg+xml",
    )
    expect(mediaTypeOf(ascii("<html><svg/></html>"))).toBeNull()
    expect(mediaTypeOf(ascii("RIFF\u0000\u0000\u0000\u0000WAVEfmt "))).toBeNull()
    expect(mediaTypeOf(new Uint8Array())).toBeNull()
  })

  it("reads the pixel size a PNG, a GIF, a JPEG or each kind of WebP declares", () => {
    expect(mediaSize(png(480, 320))).toEqual({ width: 480, height: 320 })
    expect(mediaSize(gif)).toEqual({ width: 320, height: 240 })
    expect(mediaSize(jpeg)).toEqual({ width: 640, height: 480 })
    expect(mediaSize(lossy)).toEqual({ width: 320, height: 240 })
    expect(mediaSize(lossless(false))).toEqual({ width: 320, height: 240 })
    expect(mediaSize(extended(true))).toEqual({ width: 320, height: 240 })
    expect(mediaSize(png(0, 320))).toBeNull()
    expect(mediaSize(webp("VP8 ", [0, 0, 0, 0, 0, 0]))).toBeNull()
  })

  it("reads an SVG's size in pixels from its width and height in any absolute unit, or from its viewBox alone", () => {
    expect(mediaSize(svg('width="120" height="40"'))).toEqual({ width: 120, height: 40 })
    expect(mediaSize(svg('width="120px" height="40px" viewBox="0 0 12 4"'))).toEqual({ width: 120, height: 40 })
    expect(mediaSize(svg('width="75pt" height="30pt" viewBox="0 0 100 40"'))).toEqual({ width: 100, height: 40 })
    expect(mediaSize(svg('width="1in" height="0.5in"'))).toEqual({ width: 96, height: 48 })
    expect(mediaSize(svg('width="25.4mm" height="2.54cm"'))).toEqual({ width: 96, height: 96 })
    expect(mediaSize(svg('viewBox="0 0 200 50"'))).toEqual({ width: 200, height: 50 })
    expect(mediaSize(svg('width="100%" height="100%" viewBox="-10 -10 300,100"'))).toEqual({ width: 300, height: 100 })
    expect(mediaSize(svg('width="400" viewBox="0 0 200 50"'))).toEqual({ width: 400, height: 100 })
    expect(mediaSize(svg(""))).toBeNull()
    expect(mediaSize(svg('viewBox="0 0 0 50"'))).toBeNull()
  })

  it("sizes a camera photo as a person sees it, by the first camera tag that says how it is turned", () => {
    const [lying, standing] = [
      { width: 640, height: 480 },
      { width: 480, height: 640 },
    ]
    for (const little of [true, false])
      for (const orientation of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        const turned = photo(app1(exif(orientation, little)))
        const quarter = orientation >= 5 && orientation <= 8
        expect([orientation, mediaSize(turned)]).toEqual([orientation, quarter ? standing : lying])
        expect(acceptedMedia(turned)).toMatchObject({ bytes: turned, ...(quarter ? standing : lying) })
        expect(jpegOrientation(turned)).toBe(orientation >= 1 && orientation <= 8 ? orientation : 1)
      }
    const words = app1([...ascii("http://ns.adobe.com/xap/1.0/\0<x/>")])
    expect(mediaSize(photo(words, app1(exif(6)), words))).toEqual(standing)
    expect(mediaSize(photo(app1(exif(6)), app1(exif(1))))).toEqual(standing)
  })

  it("reads a photo with a broken or cut camera tag as not turned, and never fails on it", () => {
    const whole = exif(6)
    for (let kept = 0; kept < whole.length - 4; kept += 1)
      expect([kept, mediaSize(photo(app1(whole.slice(0, kept))))]).toEqual([kept, { width: 640, height: 480 }])
    const far = whole.map((byte, at) => (at >= 10 && at < 14 ? 0xff : byte))
    expect(mediaSize(photo(app1(far)))).toEqual({ width: 640, height: 480 })
    expect(jpegOrientation(png(4, 2))).toBe(1)
  })

  it("says whether an image can hold see-through pixels", () => {
    expect(mediaAlpha(png(1, 1, 6))).toBe(true)
    expect(mediaAlpha(png(1, 1, 4))).toBe(true)
    expect(mediaAlpha(png(1, 1, 2))).toBe(false)
    expect(mediaAlpha(jpeg)).toBe(false)
    expect(mediaAlpha(lossy)).toBe(false)
    expect(mediaAlpha(lossless(true))).toBe(true)
    expect(mediaAlpha(lossless(false))).toBe(false)
    expect(mediaAlpha(extended(true))).toBe(true)
    expect(mediaAlpha(extended(false))).toBe(false)
    expect(mediaAlpha(svg('width="1" height="1"'))).toBe(true)
    expect(mediaAlpha(gif)).toBe(false)
  })

  it("finds an image whose pixels pass forty million, however small its file", () => {
    const declared = mediaSize(png(30_000, 30_000))
    expect(declared).toEqual({ width: 30_000, height: 30_000 })
    expect(declared !== null && overPixelLimit(declared)).toBe(true)
    expect(overPixelLimit({ width: 8000, height: 5000 })).toBe(false)
    expect(overPixelLimit({ width: 8000, height: 5001 })).toBe(true)
  })
})

describe("the one gate every image passes before a deck keeps it", () => {
  it("keeps a raster's bytes and reads its type, size and alpha", () => {
    expect(acceptedMedia(lossless(true))).toEqual({
      bytes: lossless(true),
      type: "image/webp",
      width: 320,
      height: 240,
      alpha: true,
    })
  })

  it("keeps an SVG only as the markup it rebuilt", () => {
    const taken = acceptedMedia(svg('width="2" height="1" onload="alert(1)"'))
    if (typeof taken === "string") throw new Error(taken)
    expect(utf8Text(taken.bytes)).toBe(
      '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="1" viewBox="0 0 2 1"><rect width="1" height="1"/></svg>',
    )
    expect(taken).toMatchObject({ type: "image/svg+xml", width: 2, height: 1, alpha: true })
  })

  it("refuses an unknown type, a file of ten megabytes, or a picture over the pixel limit", () => {
    expect(acceptedMedia(ascii("hello"))).toBe("type")
    expect(acceptedMedia(svg(""))).toBe("type")
    const big = new Uint8Array(limits.media)
    big.set(png(10, 10))
    expect(acceptedMedia(big)).toBe("size")
    expect(acceptedMedia(png(30_000, 30_000))).toBe("size")
  })
})

it("accepts PNG, JPEG, GIF, WebP and SVG and keeps one picture under its own limit", () => {
  expect(mediaTypes).toEqual(["image/png", "image/jpeg", "image/gif", "image/webp", "image/svg+xml"])
  expect(limits.media).toBe(10_000_000)
  expect(limits.media).toBeLessThan(limits.bytes)
})

describe("a stored raster is shown only when it would pass the gate today, and an SVG never shows itself", () => {
  it("shows a large honest photo under the pixel limit as it was stored", () => {
    const photo = png(8_000, 5_000)
    expect(shownRaster(photo)).toEqual({ bytes: photo, type: "image/png" })
    expect(shownRaster(jpeg)?.bytes).toBe(jpeg)
  })

  it("leaves every SVG to the server's view of it", () => {
    expect(shownRaster(utf8Bytes('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'))).toBeNull()
  })

  it("shows nothing for a stored raster over the pixel limit or with no size it declares", () => {
    expect(shownRaster(png(30_000, 30_000))).toBeNull()
    expect(shownRaster(extended(false).map((byte, at) => (at >= 24 && at < 30 ? 0xff : byte)))).toBeNull()
    expect(shownRaster(png(0, 10))).toBeNull()
  })

  it("sizes a GIF by its largest frame, as a browser draws it, not by the screen it declares", () => {
    const pair = (n: number) => [n & 0xff, n >> 8]
    const framed = (left: number, width: number) =>
      new Uint8Array([
        ...[0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 1, 0, 1, 0, 0x80, 0, 0, 0, 0, 0, 255, 255, 255],
        ...[0x21, 0xf9, 4, 0, 0, 0, 0, 0],
        ...[0x2c, ...pair(left), ...pair(left), ...pair(width), ...pair(width), 0],
        ...[2, 2, 0x4c, 1, 0, 0x3b],
      ])
    expect(mediaSize(framed(0, 1))).toEqual({ width: 1, height: 1 })
    expect(mediaSize(framed(0, 20_000))).toEqual({ width: 20_000, height: 20_000 })
    expect(shownRaster(framed(0, 20_000))).toBeNull()
    expect(shownRaster(framed(19_999, 1))).toBeNull()
    expect(shownRaster(gif)?.bytes).toBe(gif)
  })
})
