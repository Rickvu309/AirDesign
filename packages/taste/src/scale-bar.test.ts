import { doomFromTree, measureWith, propOf, resolveSlide } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { formats, styles, variablesOf } from "./index.js"
import { kitFor } from "./parts/index.js"
import { pieceFromFile } from "./pieces.js"

const kit = kitFor({ name: "Calibrated figure" })
const calibrated = { length: 5, unit: "mm", pixelSize: 0.08, imageScale: 0.75 }

describe("scale bar", () => {
  it.each(styles)("draws a calibrated bar and a readable label in $id", ({ theme }) => {
    for (const { size } of formats) {
      const part = kit.part("scale-bar", calibrated)
      const variables = variablesOf(theme, size)
      const { tree } = pieceFromFile("scale-bar", part, variables)
      const { doom, slides } = doomFromTree({ theme, size, slides: [{ children: [tree] }] })
      const [scale] = resolveSlide(doom, slides[0]!, measureWith({}))
      const [bar, label] = scale!.children

      expect(bar?.box.w).toBeCloseTo(46.875)
      expect(bar?.box.h).toBeGreaterThan(0)
      expect(bar?.stroke).toMatchObject({ align: "outside", weight: expect.any(Number) })
      expect(bar!.stroke!.weight).toBeGreaterThan(0)
      expect(label?.box.x).toBeGreaterThan(bar!.box.x + bar!.box.w + bar!.stroke!.weight)
      expect(label!.box.y + label!.box.h / 2).toBeCloseTo(bar!.box.y + bar!.box.h / 2)

      const parts = [...doom.nodes.values()]
      const barNode = parts.find((node) => propOf(node, "name") === "Bar")
      const labelNode = parts.find((node) => propOf(node, "name") === "Length")
      const ink = variables["part.leader-line.photo.ink"]
      const halo = variables["part.leader-line.photo.halo"]
      expect(propOf(barNode, "fills")).toEqual([{ kind: "solid", color: ink }])
      expect(propOf(barNode, "strokes")).toEqual([{ kind: "solid", color: halo }])
      expect(propOf(labelNode, "fills")).toEqual([{ kind: "solid", color: halo }])
      expect(propOf(labelNode, "text")).toMatchObject({ chars: "5 mm", spans: [{ color: ink }] })
    }
  })

  it("omits the scale when the image has no calibration", () => {
    expect(kit.part("scale-bar").children).toEqual([])
  })

  it.each([0, -0.1, Infinity, NaN])("rejects an invalid pixel size of %s", (pixelSize) => {
    expect(() => kit.part("scale-bar", { ...calibrated, pixelSize })).toThrow(/pixelSize/)
  })

  it("rejects an overflowing scale instead of altering the measurement", () => {
    expect(() => kit.part("scale-bar", { ...calibrated, pixelSize: Number.MIN_VALUE })).toThrow(/calibration/)
  })
})
