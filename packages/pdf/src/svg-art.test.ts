import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { parseSvg } from "./svg-xml.js"
import { blueHex, redHex } from "./testing/colors-art.js"
import { lineIcon, packIcon, textLogo, vectorLogo } from "./testing/icons-art.js"
import { box, node, show, solid } from "./testing/read-pdf.js"

const white = [255, 255, 255]
const red = [255, 0, 0]
const green = [0, 255, 0]
const blue = [0, 0, 255]
const black = [0, 0, 0]

const encoded = (text: string) => new TextEncoder().encode(text)
const pictureCount = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes).split("/Subtype /Image").length - 1

const icon = (name: string, at: ReturnType<typeof box>, tint?: doom.Hex) =>
  node(name, {
    box: at,
    geometry: { kind: "icon", name },
    strokes: tint === undefined ? [] : [solid(tint)],
    stroke: { weight: 4, align: "center", dash: "solid" },
  })

describe("icons and SVG pictures", () => {
  it("strokes a line icon in its colour and weight, as paths", async () => {
    const asked: [string, doom.Hex | undefined][] = []
    const { bytes, at } = await show([icon("lucide/sample", box(0, 0, 96, 96), blueHex)], [], {
      icon: (name, tint) => {
        asked.push([name, tint])
        return Promise.resolve(lineIcon)
      },
    })
    expect(asked).toEqual([["lucide/sample", blueHex]])
    expect(pictureCount(bytes)).toBe(0)
    expect([at(48, 8), at(48, 14), at(48, 64)]).toEqual([blue, white, blue])
  })

  it("paints a pack icon with its gradient, clip path, mask and even-odd holes", async () => {
    const { bytes, at } = await show([icon("pack/sample", box(0, 0, 400, 100))], [], {
      icon: () => Promise.resolve(packIcon),
    })
    expect(pictureCount(bytes)).toBe(0)
    expect(at(5, 50)[0]).toBeGreaterThan(200)
    expect(at(95, 50)[2]).toBeGreaterThan(200)
    expect([at(120, 50), at(170, 50)]).toEqual([green, white])
    expect([at(210, 50), at(250, 50)]).toEqual([blue, white])
    expect([at(310, 50), at(350, 50)]).toEqual([black, white])
  })

  it("draws an SVG picture as vectors", async () => {
    const { bytes, at } = await show(
      [node("logo", { box: box(0, 0, 200, 100), fills: [{ kind: "image", asset: "svg", fit: "fit", opacity: 1 }] })],
      [],
      { asset: () => Promise.resolve(encoded(vectorLogo)) },
    )
    expect(pictureCount(bytes)).toBe(0)
    expect(at(50, 50)).toEqual(red)
    expect(at(150, 50)).toEqual([128, 128, 255].map((value) => expect.closeTo(value, -1)))
  })

  it("rasterises at four times its box only an SVG with parts the converter does not cover", async () => {
    const sizes: unknown[] = []
    const { bytes } = await show(
      [node("logo", { box: box(0, 0, 200, 100), fills: [{ kind: "image", asset: "svg", fit: "fit", opacity: 1 }] })],
      [],
      {
        asset: () => Promise.resolve(encoded(textLogo)),
        decode: (_, size) => {
          sizes.push(size)
          return Promise.resolve({ width: 1, height: 1, rgba: new Uint8Array([0, 0, 0, 255]) })
        },
      },
    )
    expect(sizes).toEqual([{ w: 800, h: 400 }])
    expect(pictureCount(bytes)).toBe(1)
    expect(parseSvg(encoded(textLogo))?.uncovered).toEqual(["text"])
  })

  it("reads an SVG file's size, inline styles, entities and links", () => {
    const parsed = parseSvg(encoded(vectorLogo))
    expect(parsed).toMatchObject({ width: 200, height: 100, uncovered: [] })
    const use = parsed?.art.nodes.find(([tag]) => tag === "use")
    expect(use?.[1]).toEqual({ href: "#half", fill: redHex })
    expect(
      parseSvg(encoded("<svg viewBox='0 0 4 2'><path d='M0 0' fill='a&amp;b'/></svg>"))?.art.nodes[0]?.[1],
    ).toEqual({
      d: "M0 0",
      fill: "a&b",
    })
  })
})
