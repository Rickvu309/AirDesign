import type * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { blueHex, greenHex, redHex } from "./testing/colors-art.js"
import { pngOf } from "./testing/png-art.js"
import { box, input, node, openPdf, show, solid } from "./testing/read-pdf.js"
import { softLayers } from "./write-pdf.js"
import { textNode } from "./testing/text-fonts.js"

const white = [255, 255, 255]
const soft = (radius: number): readonly doom.ResolvedEffect[] => [{ kind: "layerBlur", radius }]
const near = (a: readonly number[], b: readonly number[], by = 12) =>
  a.every((value, at) => Math.abs(value - b[at]!) <= by)

describe("a blurred layer", () => {
  it("fades across its edge, half strength on it, and keeps its colour in the middle", async () => {
    const { at } = await show([
      node("card", { box: box(100, 50, 200, 100), fills: [solid(redHex)], effects: soft(20) }),
    ])
    expect(near(at(200, 100), [255, 0, 0])).toBe(true)
    expect(near(at(100, 100), [255, 128, 128], 16)).toBe(true)
    expect(at(92, 100)[1]).toBeGreaterThan(170)
    expect(at(92, 100)[1]).toBeLessThan(250)
    expect(at(60, 100)).toEqual(white)
  })

  it("softens what it paints with: a gradient, a stroke, a picture, a line and words", async () => {
    const png = await pngOf(4, 4, () => [0, 0, 255, 255])
    const stops = [
      { at: 0, color: redHex },
      { at: 1, color: blueHex },
    ] as const
    const { at } = await show(
      [
        node("glow", {
          box: box(20, 20, 80, 80),
          fills: [{ kind: "gradient", shape: "radial", angle: 0, stops, opacity: 1 }],
          geometry: { kind: "ellipse" },
          effects: soft(8),
        }),
        node("ring", {
          box: box(130, 30, 60, 60),
          strokes: [solid(redHex)],
          stroke: { weight: 4, align: "outside", dash: "solid" },
          effects: soft(8),
        }),
        node("photo", {
          box: box(230, 30, 60, 60),
          fills: [{ kind: "image", asset: "photo", fit: "fill", opacity: 1 }],
          effects: soft(8),
        }),
        node("rule", {
          box: box(320, 60, 60, 0),
          strokes: [solid(redHex)],
          stroke: { weight: 4, align: "center", dash: "solid" },
          geometry: {
            kind: "line",
            from: { x: 0, y: 0 },
            to: { x: 60, y: 0 },
            points: [
              { x: 0, y: 0 },
              { x: 60, y: 0 },
            ],
            route: "straight",
            arrows: ["none", "none"],
          },
          effects: soft(8),
        }),
        { ...textNode("words", "HHHH", { size: 60, box: box(20, 120, 360, 70) }), effects: soft(16) },
      ],
      [],
      { asset: () => Promise.resolve(png) },
    )
    expect(near(at(60, 60), [240, 0, 15], 24)).toBe(true)
    for (const [x, y] of [
      [130, 60],
      [228, 60],
      [350, 65],
      [18, 160],
    ] as const) {
      const lightest = Math.min(...at(x, y))
      expect(lightest).toBeGreaterThan(20)
      expect(lightest).toBeLessThan(250)
    }
  })

  it("blurs a frame and its layers as one picture, then fades the whole", async () => {
    const { at } = await show([
      node("group", {
        type: "frame",
        box: box(100, 50, 200, 100),
        opacity: 0.5,
        effects: soft(12),
        children: [
          node("left", { box: box(0, 0, 120, 100), fills: [solid(redHex)] }),
          node("right", { box: box(80, 0, 120, 100), fills: [solid(blueHex)] }),
        ],
      }),
    ])
    expect(near(at(130, 100), [255, 128, 128])).toBe(true)
    expect(near(at(200, 100), [128, 128, 255])).toBe(true)
    expect(near(at(180, 100), [191, 128, 191], 20)).toBe(true)
  })

  it("stops at the edge of a clipping frame and of a mask", async () => {
    const wide = (id: string) => node(id, { box: box(0, 0, 100, 100), fills: [solid(redHex)], effects: soft(30) })
    const { at } = await show([
      node("frame", { type: "frame", box: box(20, 50, 100, 100), clip: true, children: [wide("a")] }),
      node("mask", { box: box(250, 50, 50, 50), mask: true, fills: [solid(greenHex)] }),
      node("b", { box: box(250, 50, 100, 100), fills: [solid(redHex)], effects: soft(30) }),
    ])
    expect(at(22, 100)[1]).toBeGreaterThan(60)
    expect([at(17, 100), at(247, 75), at(303, 75), at(275, 103)]).toEqual([white, white, white, white])
    expect(near(at(290, 90), [255, 0, 0], 24)).toBe(true)
  })

  it("becomes one picture with the mask it lies in, for a file that holds no masks", async () => {
    const shade = node("shade", { box: box(40, 0, 100, 100), fills: [solid(redHex)], effects: soft(20) })
    const mask = node("mask", { box: box(0, 0, 80, 80), mask: true, fills: [solid(greenHex)] })
    const held = node("held", { type: "frame", box: box(100, 50, 80, 80), children: [mask, shade] })
    const { slides, pictures } = await softLayers(input([{ nodes: [held] }]))
    const [frame] = slides[0]!.nodes
    expect(frame!.children).toMatchObject([{ type: "shape", fills: [{ kind: "image", asset: "blur:held" }] }])
    const [{ box: shown }] = frame!.children as [doom.Resolved]
    const { width, height, rgba } = pictures.get("blur:held")!
    const alpha = (x: number, y: number) => {
      const at = Math.floor(((y - shown.y) * height) / shown.h) * width + Math.floor(((x - shown.x) * width) / shown.w)
      return rgba[at * 4 + 3]
    }
    expect([alpha(75, 40), alpha(81, 40), alpha(75, 81), alpha(10, 40)]).toEqual([255, 0, 0, 0])
    expect(alpha(40, 40)).toBeGreaterThan(90)
    expect(alpha(40, 40)).toBeLessThan(170)
  })

  it("turns with its layer and softens the layer's own shadow with it", async () => {
    const turned = { ...box(150, 90, 100, 20), rotation: 90 }
    const cast = { kind: "dropShadow", color: blueHex, opacity: 1, x: 60, y: 0, blur: 0, spread: 0 } as const
    const { at } = await show([
      node("bar", { box: turned, fills: [solid(redHex)], effects: soft(6) }),
      node("card", { box: box(300, 60, 40, 60), fills: [solid(redHex)], effects: [cast, ...soft(8)] }),
    ])
    expect(near(at(200, 60), [255, 0, 0])).toBe(true)
    expect(at(160, 100)).toEqual(white)
    expect(near(at(380, 90), [0, 0, 255])).toBe(true)
    expect(near(at(360, 90), [128, 128, 255], 30)).toBe(true)
  })

  it("paints the part on the slide sharply enough when most of the layer lies far outside it", async () => {
    const { at } = await show([
      node("ground", { box: box(100, -40_000, 80_000, 40_100), fills: [solid(redHex)], effects: soft(8) }),
    ])
    expect(near(at(120, 50), [255, 0, 0])).toBe(true)
    expect(near(at(100, 50), [255, 128, 128], 30)).toBe(true)
    expect(at(85, 50)).toEqual(white)
    expect(at(200, 115)).toEqual(white)
  })

  it("keeps the layer's link and stays small in the file however wide the blur", async () => {
    const { bytes } = await show(
      [node("wash", { box: box(0, 0, 400, 200), fills: [solid(redHex)], effects: soft(200) })],
      [],
      { link: (id) => (id === "wash" ? "https://example.com" : undefined) },
    )
    expect(bytes.length).toBeLessThan(20_000)
    const [link] = await (await (await openPdf(bytes)).getPage(1)).getAnnotations()
    expect(link).toMatchObject({ url: "https://example.com/", rect: [0, 0, 300, 150] })
  })
})
