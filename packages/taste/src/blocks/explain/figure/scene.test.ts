import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { deck } from "../../../testing/laid-block.js"
import { BlockPropertyError } from "../../../tree/index.js"
import { figureCaps, readScene } from "../../../families/figures/index.js"
import { viseScene } from "./sample.js"

type Raw = Record<string, unknown>

const refusal = (raw: unknown): string => {
  try {
    readScene(raw)
  } catch (error) {
    if (error instanceof BlockPropertyError) return error.message
    throw error
  }
  return "accepted"
}

const sample = (): Raw => JSON.parse(JSON.stringify(viseScene)) as Raw
const parts = (scene: Raw) => scene.parts as Raw[]
const withParts = (list: readonly Raw[]): Raw => ({ ...sample(), parts: list })
const plate = (name: string, tone = "structure", x = 0): Raw => ({
  name,
  group: "base",
  kind: "box",
  tone,
  at: [x, 0, 0],
  size: [10, 10, 2],
})

describe("figure scene", () => {
  it("reads the sample machine of at least 40 parts with one lit part", () => {
    const scene = readScene(sample())
    expect(scene.parts.length).toBeGreaterThanOrEqual(40)
    expect(scene.parts.filter((part) => part.tone === "lit" && !("on" in part))).toHaveLength(1)
  })

  it("refuses a part kind it does not draw and names the kinds it does", () => {
    const scene = sample()
    parts(scene)[3] = { ...parts(scene)[3], kind: "sphere" }
    expect(refusal(scene)).toMatch(/sphere.*box, cylinder, rod, ticks, knurl, ring, dots or needle/)
  })

  it("refuses a field a part kind does not take", () => {
    const scene = sample()
    parts(scene)[0] = { ...parts(scene)[0], label: "Vise" }
    expect(refusal(scene)).toMatch(/label/)
  })

  it("refuses a number past its bound and says the bound", () => {
    const scene = sample()
    parts(scene)[0] = { ...parts(scene)[0], at: [0, 0, 90_000] }
    expect(refusal(scene)).toMatch(/5,000/)
    expect(refusal({ ...sample(), camera: { azimuth: 30, elevation: 95 } })).toMatch(/elevation.*80/)
    expect(refusal({ ...sample(), pose: { apart: 2 } })).toMatch(/apart.*0 to 1/)
  })

  it("refuses two parts with one name", () => {
    expect(refusal(withParts([plate("Jaw", "lit"), plate("Jaw")]))).toMatch(/Jaw/)
  })

  it("refuses a detail on a part the scene does not have, or on a part it cannot sit on", () => {
    const lit = plate("Base", "lit")
    expect(refusal(withParts([lit, { name: "Grip", kind: "knurl", on: "Handle", tone: "base", count: 20 }]))).toMatch(
      /Handle/,
    )
    expect(refusal(withParts([lit, { name: "Grip", kind: "knurl", on: "Base", tone: "base", count: 20 }]))).toMatch(
      /cylinder or a rod/,
    )
  })

  it("refuses a figure with no lit part, or with more than one", () => {
    expect(refusal(withParts([plate("A"), plate("B")]))).toMatch(/one part.*lit/)
    expect(refusal(withParts([plate("A", "lit"), plate("B", "lit")]))).toMatch(/"A" and "B" are both lit/)
  })

  it(`refuses more than ${String(figureCaps.parts)} parts`, () => {
    const many = Array.from({ length: figureCaps.parts + 1 }, (_, at) => plate(`P${String(at)}`, at ? "base" : "lit"))
    expect(refusal(withParts(many))).toMatch(/200 parts/)
  })

  it("refuses a scene past 32 KB", () => {
    const wide = Array.from({ length: 190 }, (_, at) => ({
      ...plate(`A part with a long name number ${String(at)}`, at ? "base" : "lit", at * 10.123456789),
      size: [10.123456789, 10.123456789, 2.123456789],
      round: 1.123456789,
      bevel: 0.123456789,
    }))
    expect(JSON.stringify(wide).length).toBeGreaterThan(figureCaps.bytes)
    expect(refusal(withParts(wide))).toMatch(/32,768/)
  })

  it(`refuses a figure that would draw more than ${String(figureCaps.layers)} layers`, () => {
    const host = plate("Board", "lit")
    const grids = Array.from({ length: figureCaps.parts - 1 }, (_, at) => ({
      name: `Grid ${String(at)}`,
      kind: "dots",
      on: "Board",
      tone: "base",
      at: [0, 0, 2],
      columns: 30,
      rows: 20,
      gap: 0.3,
    }))
    expect(refusal(withParts([host, ...grids]))).toBe("accepted")
    expect(() => block("figure", { parts: [host, ...grids] }, deck)).toThrow(/1,500 layers/)
  })
})
