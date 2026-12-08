import { describe, expect, it } from "vitest"

import { kitFor } from "./parts/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables/index.js"

describe("the region", () => {
  it.each(looks)("draws a filled outline with a quiet border in $label", (look) => {
    const base = drawnPart((kit) => kit.part("region"), look)
    expect(base.problems).toEqual([])
    const layer = base.layer("Region")
    expect(layer.resolved.geometry).toMatchObject({
      kind: "path",
      bounds: { x: 0, y: 0, width: layer.box.w, height: layer.box.h },
    })
    expect(layer.resolved.fills).toHaveLength(1)
    const variables = variablesOf(look.theme, look.format.size)
    expect(layer.resolved.stroke?.weight).toBe(variables["part.region.border.weight"])

    const value = drawnPart((kit) => kit.part("region", { fill: "diverging 5" }), look)
    expect(value.problems).toEqual([])
    expect(value.layer("Region").resolved.fills).not.toEqual(layer.resolved.fills)
    expect(value.layer("Region").resolved.strokes).toEqual(layer.resolved.strokes)
  })

  it.each(looks)("draws missing map data with a readable dashed border in $label", (look) => {
    const map = drawnPart((kit) => kit.part("region", { fill: "missing", edge: "map" }), look)
    const variables = variablesOf(look.theme, look.format.size)
    expect(map.layer("Region").resolved.stroke).toMatchObject({ dash: "dash", weight: variables["stroke.thin"] })
  })

  it.each(["M0 0L1 1", "M0 0L1 0L2 1Z"])("refuses an unusable outline %s", (outline) => {
    expect(() => kitFor({ name: "Map" }).part("region", { outline })).toThrow(/outline/)
  })
})
