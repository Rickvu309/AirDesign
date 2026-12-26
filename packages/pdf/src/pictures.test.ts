import { describe, expect, it } from "vitest"
import { imageMatrix, placements } from "./pictures.js"
import { blueHex, greenHex } from "./testing/colors-art.js"
import { photoBase64 } from "./testing/photo-art.js"
import { pngOf } from "./testing/png-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"
import type * as doom from "@airdesign/doom"

const white = [255, 255, 255]
const red = [255, 0, 0]
const blue = [0, 0, 255]
const near = (got: readonly number[], want: readonly number[]) =>
  expect(Math.max(...got.map((value, at) => Math.abs(value - want[at]!)))).toBeLessThan(8)

const photo = Uint8Array.from(atob(photoBase64), (char) => char.charCodeAt(0))

const latin = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes)
const holds = (bytes: Uint8Array, part: Uint8Array) => latin(bytes).includes(latin(part))

const image = (
  asset: string,
  look: Partial<Extract<doom.ResolvedPaint, { kind: "image" }>> = {},
): doom.ResolvedPaint => ({
  kind: "image",
  asset,
  fit: "fill",
  opacity: 1,
  ...look,
})

const halfRed = () => pngOf(4, 4, (x) => (x < 2 ? [255, 0, 0, 255] : [0, 0, 0, 0]))

const occurrences = (bytes: Uint8Array, text: string) => new TextDecoder("latin1").decode(bytes).split(text).length - 1

describe("pictures", () => {
  it("passes a JPEG through untouched as one DCT image however often it is used", async () => {
    const twice = [
      node("one", { box: box(0, 0, 100, 100), fills: [image("photo")] }),
      node("two", { box: box(200, 0, 100, 100), fills: [image("photo", { fit: "fit" })] }),
    ]
    const { bytes, at } = await show(twice, [], { asset: () => Promise.resolve(photo) })
    const without = await show(twice)
    expect(occurrences(bytes, "/DCTDecode")).toBe(1)
    expect(holds(bytes, photo)).toBe(true)
    expect(bytes.length - without.bytes.length - photo.length).toBeLessThan(400)
    expect(at(50, 50)).not.toEqual(white)
    expect(at(150, 50)).toEqual(white)
  })

  it("keeps an even-odd drawing off the page from changing how the next shape is filled", async () => {
    const drawing = (path: string) =>
      new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${path}</svg>`)
    const files: Readonly<Record<string, Uint8Array>> = {
      odd: drawing(`<path fill-rule="evenodd" d="M5 5h20v20H5z"/>`),
      star: drawing(`<path fill="${blueHex}" d="M50 0L80 100L0 35H100L20 100Z"/>`),
    }
    const { at } = await show(
      [
        node("odd", { box: box(-500, 0, 100, 100), fills: [image("odd")] }),
        node("star", { box: box(0, 0, 100, 100), fills: [image("star")] }),
      ],
      [],
      { asset: (name) => Promise.resolve(files[name]!) },
    )
    expect(at(50, 50)).toEqual(blue)
  })

  it.each([
    [
      "its own large units",
      `<g opacity=".5"><rect x="90000" y="90000" width="10000" height="10000" fill="${blueHex}"/></g>`,
      `0 0 100000 100000`,
    ],
    [
      "a small scale, turned over",
      `<g transform="translate(0 100) scale(.001 -.001)" opacity=".5"><rect x="90000" width="10000" height="10000" fill="${blueHex}"/></g>`,
      `0 0 100 100`,
    ],
  ])("shows the far corner of see-through art drawn in %s", async (_, inside, view) => {
    const art = new TextEncoder().encode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${view}">${inside}</svg>`)
    const { at } = await show([node("art", { box: box(0, 0, 100, 100), fills: [image("art")] })], [], {
      asset: () => Promise.resolve(art),
    })
    near(at(95, 95), [127, 127, 255])
    expect(at(50, 50)).toEqual(white)
  })

  it("decodes a PNG and keeps its transparency as a soft mask", async () => {
    const png = await halfRed()
    const { bytes, at } = await show(
      [node("logo", { box: box(0, 0, 100, 100), fills: [solid(blueHex), image("logo")] })],
      [],
      { asset: () => Promise.resolve(png) },
    )
    expect(occurrences(bytes, "/SMask")).toBe(1)
    expect([at(25, 50), at(75, 50)]).toEqual([red, blue])
  })

  it("paints an embedded PNG from its own bytes without asking for an asset", async () => {
    const png = await halfRed()
    const asset = `data:image/png;base64,${btoa(String.fromCharCode(...png))}`
    const asked: string[] = []
    const { at } = await show(
      [node("figure", { box: box(0, 0, 100, 100), fills: [solid(blueHex), image(asset)] })],
      [],
      { asset: (name) => (asked.push(name), Promise.resolve(undefined)) },
    )
    expect(asked).toEqual([])
    expect([at(25, 50), at(75, 50)]).toEqual([red, blue])
  })

  it("recolors a picture through its own transparency", async () => {
    const png = await halfRed()
    const { at } = await show(
      [node("logo", { box: box(0, 0, 100, 100), fills: [image("logo", { recolor: greenHex })] })],
      [],
      {
        asset: () => Promise.resolve(png),
      },
    )
    expect([at(25, 50), at(75, 50)]).toEqual([[0, 255, 0], white])
  })

  it("runs a picture's filters over its pixels", async () => {
    const png = await halfRed()
    const { at } = await show(
      [node("logo", { box: box(0, 0, 100, 100), fills: [image("logo", { filters: { saturation: -1 } })] })],
      [],
      { asset: () => Promise.resolve(png) },
    )
    near(at(25, 50), [54, 54, 54])
  })

  it("asks the caller to decode what the writer cannot read, and skips it when there is no decoder", async () => {
    const odd = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0])
    const shown = await show([node("webp", { box: box(0, 0, 100, 100), fills: [image("webp")] })], [], {
      asset: () => Promise.resolve(odd),
      decode: () => Promise.resolve({ width: 1, height: 1, rgba: new Uint8Array([0, 0, 255, 255]) }),
    })
    expect(shown.at(50, 50)).toEqual(blue)
    const skipped = await show([node("webp", { box: box(0, 0, 100, 100), fills: [image("webp")] })], [], {
      asset: () => Promise.resolve(odd),
    })
    expect(skipped.at(50, 50)).toEqual(white)
  })

  it("places fill, fit, crop and tile as the editor's background layers do", () => {
    expect(placements({ fit: "fill" }, 100, 50, 10, 10)).toEqual([{ x: 0, y: -25, w: 100, h: 100 }])
    expect(placements({ fit: "fit" }, 100, 50, 10, 10)).toEqual([{ x: 25, y: 0, w: 50, h: 50 }])
    expect(placements({ fit: "crop", crop: { x: 0.25, y: 0, w: 0.5, h: 1 } }, 100, 50, 10, 10)).toEqual([
      { x: -50, y: 0, w: 200, h: 50 },
    ])
    expect(placements({ fit: "crop" }, 100, 50, 10, 10)).toEqual(placements({ fit: "fill" }, 100, 50, 10, 10))
    const tiles = placements({ fit: "tile" }, 30, 10, 20, 10)
    expect(tiles.map(({ x }) => x)).toEqual([-15, 5, 25])
  })

  it("turns a JPEG by its camera orientation", () => {
    expect(imageMatrix({ x: 0, y: 0, w: 10, h: 20 })).toEqual([10, 0, 0, -20, 0, 20])
    expect(imageMatrix({ x: 0, y: 0, w: 10, h: 20 }, 6)).toEqual([0, 20, 10, 0, 0, 0])
  })
})
