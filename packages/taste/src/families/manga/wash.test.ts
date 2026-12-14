import { describe, expect, it } from "vitest"
import { drawCharacter } from "./character.js"
import { characterLayers } from "./layers.js"
import { scriptOf } from "./scripts.js"
import { sheetBase } from "./testing/sheet.js"

const box = { w: 300, h: 640 }
const spot = "#".concat("000000")

describe("scene light on a figure", () => {
  it("leaves the ink figure uncoloured", () => {
    const strokes = drawCharacter(sheetBase, box)
    expect(strokes.some((stroke) => stroke.color !== undefined)).toBe(false)
    const head = characterLayers(strokes, box.w, box.h).find((layer) => layer.name === "Head")
    expect(head?.props).toMatchObject({ fills: [{ kind: "solid", color: { var: "background" } }] })
  })

  it("paints the shadow side and the lit rim from the same script, and spot blacks as black", () => {
    const rain = scriptOf("rain")
    const strokes = drawCharacter({ ...sheetBase, script: "rain" }, box)
    expect(strokes.some((stroke) => stroke.color === spot)).toBe(true)
    expect(strokes.some((stroke) => stroke.fill === "shade" && stroke.color === rain.shadow)).toBe(true)
    const rim = strokes.find((stroke) => stroke.name === "Head rim")
    expect(rim?.color).toBe(rain.rim)
    const painted = characterLayers(strokes, box.w, box.h)
    expect(painted.find((layer) => layer.name === "Head rim")?.props).toMatchObject({
      fills: [{ kind: "solid", color: rain.rim }],
    })
    expect(painted.find((layer) => layer.name === "Contour")?.props?.strokes?.[0]).toMatchObject({ color: spot })
    expect(painted.find((layer) => layer.name === "Ground shadow")?.props).toMatchObject({
      fills: [{ kind: "solid", color: rain.shadow }],
    })
  })
})
