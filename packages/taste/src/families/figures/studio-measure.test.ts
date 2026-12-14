import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { BlockPropertyError } from "../../tree/index.js"
import { type Point, project, viewOf } from "./camera.js"
import { readStudio as read } from "./studio-scene.js"
import { rasterize } from "./studio-raster.js"

const readStudio = ({ dimensions, section, studio, ...rest }: Record<string, unknown>) =>
  read({
    ...rest,
    studio: {
      ...(studio as object),
      ...(dimensions === undefined ? {} : { dimensions }),
      ...(section === undefined ? {} : { section }),
    },
  })

const materials = [
  { name: "Red", color: testTheme.colors.accent5, roughness: 1 },
  { name: "Blue", color: testTheme.colors.accent1, roughness: 1 },
]
const flange = {
  name: "Flange",
  material: "Red",
  shape: { kind: "cylinder", radius: 40, bore: 12, height: 10, segments: 64 },
  at: [0, 0, 0],
  rotate: [0, 0, 90],
  group: "Top",
}
const marker = {
  name: "Marker",
  material: "Blue",
  shape: { kind: "sphere", radius: 2, segments: 24 },
  at: [0, 40, 5],
  group: "Top",
}
const attached = (azimuth: number) =>
  rasterize(
    readStudio({
      studio: { materials },
      camera: { azimuth, elevation: 35 },
      pose: { apart: 1 },
      groups: [{ name: "Top", apart: [0, 0, 30] }],
      parts: [flange, marker],
      pins: [{ on: "Marker", label: "Marker" }],
      dimensions: [
        { from: { on: "Flange", at: [40, 0, 5] }, to: { on: "Flange", at: [-40, 0, 5] }, value: 80, unit: "mm" },
      ],
    }),
    "drag",
  )

const refusal = (more: Record<string, unknown>) => {
  try {
    readStudio({ studio: { materials }, parts: [flange, marker], groups: [{ name: "Top", apart: [0, 0, 0] }], ...more })
  } catch (error) {
    if (error instanceof BlockPropertyError) return `${error.field}: ${error.message}`
    throw error
  }
  return "accepted"
}

const tube = {
  name: "Tube",
  material: "Red",
  shape: { kind: "cylinder", radius: 20, bore: 10, height: 40, segments: 64 },
}
const shaft = { name: "Shaft", material: "Blue", shape: { kind: "cylinder", radius: 6, height: 40, segments: 48 } }
const camera = { azimuth: 0, elevation: 20 }
const cutAway = (more: Record<string, unknown> = {}) =>
  rasterize(readStudio({ studio: { materials }, camera, parts: [tube, shaft], ...more }), "view")

const spread = (drawn: ReturnType<typeof cutAway>, point: Point) => {
  const { width, height, pixels } = drawn.bitmap
  const scale = width / (drawn.high[0] - drawn.low[0])
  const [sx, sy] = project(point, viewOf(camera))
  const [cx, cy] = [Math.floor((sx - drawn.low[0]) * scale), Math.floor((sy - drawn.low[1]) * scale)]
  let [low, high, opaque, filled] = [Infinity, -Infinity, true, 0]
  const sum = [0, 0, 0]
  for (let y = cy - 8; y <= cy + 8; y++)
    for (let x = cx - 8; x <= cx + 8; x++) {
      if (x < 0 || y < 0 || x >= width || y >= height) continue
      const i = (y * width + x) * 4
      opaque &&= pixels[i + 3] === 255
      if (pixels[i + 3]) filled++
      for (let j = 0; j < 3; j++) sum[j]! += pixels[i + j]!
      const light = pixels[i]! + pixels[i + 1]! + pixels[i + 2]!
      ;[low, high] = [Math.min(low, light), Math.max(high, light)]
    }
  return { opaque, filled, range: high - low, mean: sum.map((each) => each / 289) }
}

describe("studio dimensions and sections", () => {
  it(
    "keeps each end of a dimension on its point of the part as the camera turns and the parts come apart",
    { timeout: 60_000 },
    () => {
      for (let azimuth = -170; azimuth <= 190; azimuth += 90) {
        const drawn = attached(azimuth)
        const pin = drawn.pins[0]!.point
        const end = readStudio({
          studio: { materials },
          camera: { azimuth, elevation: 35 },
          pose: { apart: 1 },
          groups: [{ name: "Top", apart: [0, 0, 30] }],
          parts: [flange, marker],
          dimensions: [
            { from: { on: "Flange", at: [40, 0, 5] }, to: { on: "Flange", at: [-40, 0, 5] }, value: 80, unit: "mm" },
          ],
        }).measures[0]!.points[0]!
        expect(Math.hypot(pin[0] - end[0], pin[1] - end[1])).toBeLessThan(1.5)
      }
    },
  )

  it("writes the value and unit the agent gave, with a diameter or an angle sign", { timeout: 60_000 }, () => {
    const read = readStudio({
      studio: { materials },
      groups: [{ name: "Top", apart: [0, 0, 0] }],
      parts: [flange, marker],
      dimensions: [
        {
          from: { on: "Flange", at: [40, 0, 0] },
          to: { on: "Flange", at: [-40, 0, 0] },
          value: 80,
          unit: "mm",
          symbol: "diameter",
        },
        { vertex: { on: "Flange" }, from: { on: "Flange", at: [40, 0, 0] }, to: { on: "Marker" }, value: 22.5 },
        { from: { on: "Flange" }, to: { on: "Marker" }, value: 1.25, unit: "in" },
      ],
    })
    expect(read.measures.map(({ text }) => text)).toEqual(["Ø80 mm", "22.5°", "1.25 in"])
  })

  it("refuses a dimension or a section that names nothing, naming the field and the fix", { timeout: 60_000 }, () => {
    const end = (on: string) => ({ from: { on }, to: { on: "Flange" }, value: 3, unit: "mm" })
    expect(refusal({ dimensions: [end("Flang")] })).toMatch(/^studio: .*dimension 1 from on names a part; "Flang"/)
    expect(refusal({ dimensions: [{ ...end("Flange"), unit: "millimetres" }] })).toMatch(
      /^studio: .*unit is 1 to 4 letters/,
    )
    expect(refusal({ dimensions: [{ ...end("Flange"), value: -2 }] })).toMatch(/^studio: .*value is a number from 0/)
    expect(refusal({ section: { toward: [0, 0, 0] } })).toMatch(/^studio: .*toward points into the half it removes/)
    expect(refusal({ section: { toward: [1, 0, 0], whole: ["Shaf"] } })).toMatch(/^studio: .*"Shaf" is neither/)
  })

  it("closes the cap of every part the section cuts in the part's own flat colour", { timeout: 60_000 }, () => {
    const cut = cutAway({ section: { toward: [1, 0, 0] } })
    const caps = [
      [0, 15, 0],
      [0, -15, 0],
      [0, 0, 0],
    ].map((point) => spread(cut, point as unknown as Point))
    for (const seen of caps) {
      expect(seen.opaque).toBe(true)
      expect(seen.range).toBeLessThan(40)
    }
    const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((each, j) => each - b[j]!))
    expect(apart(caps[0]!.mean, caps[1]!.mean)).toBeLessThan(20)
    expect(apart(caps[0]!.mean, caps[2]!.mean)).toBeGreaterThan(60)
  })

  it("keeps the caps of two touching parts clean where they share a surface", { timeout: 60_000 }, () => {
    const ring = { name: "Ring", material: "Red", shape: { kind: "cylinder", radius: 20, bore: 10, height: 30 } }
    const core = { name: "Core", material: "Blue", shape: { kind: "cylinder", radius: 10, height: 30, segments: 48 } }
    for (const elevation of [20, 55]) {
      const drawn = rasterize(
        readStudio({
          studio: { materials, section: { toward: [1, 0, 0] } },
          camera: { azimuth: 0, elevation },
          parts: [ring, core],
        }),
        "print",
      )
      for (const point of [
        [0, 15, 0],
        [0, -15, 0],
        [0, 0, 0],
      ] as const) {
        const view = viewOf({ azimuth: 0, elevation })
        const { width, pixels } = drawn.bitmap
        const scale = width / (drawn.high[0] - drawn.low[0])
        const [sx, sy] = project(point, view)
        const [cx, cy] = [Math.floor((sx - drawn.low[0]) * scale), Math.floor((sy - drawn.low[1]) * scale)]
        let [low, high] = [Infinity, -Infinity]
        for (let y = cy - 6; y <= cy + 6; y++)
          for (let x = cx - 6; x <= cx + 6; x++) {
            const i = (y * width + x) * 4
            const light = pixels[i]! + pixels[i + 1]! + pixels[i + 2]!
            ;[low, high] = [Math.min(low, light), Math.max(high, light)]
          }
        expect(high - low).toBeLessThan(40)
      }
    }
  })

  it("leaves nothing of a part the section removes, even a face lying on the cut", { timeout: 60_000 }, () => {
    const drawn = rasterize(
      readStudio({
        studio: { materials, section: { toward: [-1, 0, 0] } },
        camera,
        parts: [
          { name: "Block", material: "Red", shape: { kind: "box", size: [20, 20, 20] }, at: [-10, 0, 0] },
          { name: "Post", material: "Blue", shape: { kind: "box", size: [10, 10, 60] }, at: [5, 30, 0] },
        ],
      }),
      "print",
    )
    expect(spread(drawn, [0, 0, 0]).filled).toBe(0)
  })

  it(
    "fits the drawing to the half the section keeps, and refuses a section that keeps nothing",
    { timeout: 60_000 },
    () => {
      const side = (more: Record<string, unknown>) => {
        const drawn = rasterize(
          readStudio({ studio: { materials }, camera: { azimuth: 90, elevation: 20 }, parts: [tube], ...more }),
          "drag",
        )
        return drawn.high[0] - drawn.low[0]
      }
      const whole = side({})
      expect(side({ section: { toward: [1, 0, 0] } }) / whole).toBeCloseTo(0.5, 1)
      expect(() => side({ section: { at: [-30, 0, 0], toward: [1, 0, 0] } })).toThrow(
        /section removes the whole figure/,
      )
    },
  )

  it("leaves the parts named in whole uncut", { timeout: 60_000 }, () => {
    const kept = cutAway({ section: { toward: [1, 0, 0], whole: ["Shaft"] } })
    const cut = cutAway({ section: { toward: [1, 0, 0] } })
    const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((each, j) => each - b[j]!))
    expect(apart(spread(kept, [0, 15, 0]).mean, spread(cut, [0, 15, 0]).mean)).toBeLessThan(10)
    const side = (whole: readonly string[]) => {
      const drawn = rasterize(
        readStudio({
          studio: { materials },
          camera: { azimuth: 90, elevation: 20 },
          parts: [tube, shaft],
          section: { toward: [1, 0, 0], whole },
        }),
        "drag",
      )
      return drawn.high[0] - drawn.low[0]
    }
    expect(side(["Shaft"]) / side([])).toBeCloseTo(26 / 20, 1)
  })

  it(
    "closes a flat cap on glass, a sculpt and a boolean, and on every part when whole is empty",
    { timeout: 90_000 },
    () => {
      const paints = [...materials, { name: "Clear", finish: "glass" }, { name: "Steel", finish: "steel" }]
      const cut = (parts: readonly object[], whole: readonly string[] = []) =>
        rasterize(
          readStudio({
            studio: { materials: paints, section: { toward: [1, 0, 0], whole } },
            camera,
            parts,
          }),
          "view",
        )
      const block = spread(
        cut([{ name: "Block", material: "Clear", shape: { kind: "box", size: [30, 30, 20] } }]),
        [0, 0, 0],
      )
      const lens = spread(
        cut([{ name: "Lens", material: "Clear", shape: { kind: "sphere", radius: 16, segments: 32 } }]),
        [0, 0, 0],
      )
      const form = spread(
        cut([
          {
            name: "Form",
            material: "Red",
            shape: {
              kind: "sculpt",
              primitives: [
                { kind: "sphere", at: [-8, 0, 0], radius: 10 },
                { kind: "sphere", at: [8, 0, 0], radius: 10 },
              ],
              blend: 4,
            },
          },
        ]),
        [0, 0, 0],
      )
      const plate = spread(
        cut([
          {
            name: "Plate",
            material: "Steel",
            shape: {
              kind: "boolean",
              op: "subtract",
              shapes: [
                { kind: "box", size: [40, 16, 24] },
                { kind: "cylinder", radius: 4, height: 40, segments: 24 },
              ],
            },
          },
        ]),
        [0, 6, 0],
      )
      const tube = cut([
        {
          name: "Tube",
          material: "Steel",
          shape: { kind: "cylinder", radius: 16, bore: 10, height: 36, segments: 48 },
        },
      ])
      const parts = [
        { name: "Tube", material: "Red", shape: { kind: "cylinder", radius: 16, bore: 9, height: 28, segments: 32 } },
        { name: "Shaft", material: "Blue", shape: { kind: "cylinder", radius: 5, height: 28, segments: 24 } },
      ]
      const open = cut(parts, [])
      const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(...a.map((each, j) => each - b[j]!))
      for (const seen of [block, lens, form, plate, spread(tube, [0, 13, 0])]) {
        expect(seen.opaque).toBe(true)
        expect(seen.range).toBeLessThan(40)
      }
      expect(apart(spread(tube, [0, 13, 0]).mean, spread(tube, [0, 0, 0]).mean)).toBeGreaterThan(60)
      expect(apart(spread(open, [0, 0, 0]).mean, spread(open, [0, 13, 0]).mean)).toBeGreaterThan(60)
    },
  )
})
