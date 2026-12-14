import { describe, expect, it } from "vitest"
import { characterCap, drawCharacter } from "./character.js"
import { fxNames } from "./scripts.js"
import { characterLayers } from "./layers.js"
import { scripts } from "./scripts.js"
import { sheetBase } from "./testing/sheet.js"

const box = { w: 220, h: 380 }

describe("colour effects on a character", () => {
  it("keeps the ink drawing when no colour script is set", () => {
    const ink = drawCharacter(sheetBase, box)
    expect(drawCharacter({ ...sheetBase, fx: ["slash", "streak", "eyes"] }, box)).toEqual(ink)
    expect(ink.some((stroke) => stroke.color !== undefined)).toBe(false)
  })

  it("paints a slash in the script accent over a katana", () => {
    const drawn = drawCharacter(
      {
        ...sheetBase,
        script: "fire",
        fx: ["slash"],
        holding: { right: "katana" },
        pose: { name: "lunge", joints: {} },
      },
      box,
    )
    const slash = drawn.find((stroke) => stroke.name === "Slash")
    expect(slash?.color).toBe(scripts.fire.accent)
    expect(drawn.some((stroke) => stroke.name === "Katana")).toBe(true)
  })

  it("skips eye bloom on a full figure and adds it on a face", () => {
    const full = drawCharacter({ ...sheetBase, script: "rain", fx: ["eyes"] }, box)
    expect(full.some((stroke) => stroke.name === "Eye bloom")).toBe(false)
    const face = drawCharacter({ ...sheetBase, script: "rain", fx: ["eyes"], shot: "face" }, box)
    expect(face.some((stroke) => stroke.name === "Eye bloom" && stroke.blur !== undefined)).toBe(true)
  })

  it("stays under the layer cap with every effect on a drawn blade", () => {
    const spec = {
      ...sheetBase,
      script: "fire" as const,
      fx: fxNames,
      holding: { right: "katana" as const },
      pose: { name: "lunge" as const, joints: {} },
    }
    const layers = characterLayers(drawCharacter(spec, box), box.w, box.h)
    expect(layers.length).toBeLessThanOrEqual(characterCap(spec))
    expect(
      layers.some((layer) => {
        const fills = layer.props?.fills
        return Array.isArray(fills) && fills.some((fill) => "color" in fill && fill.color === scripts.fire.accent)
      }),
    ).toBe(true)
  })

  it("keeps an ink layer on the theme and paints a coloured blur as its own fill", () => {
    const ink = characterLayers([{ name: "Head", d: "M0 0H10V10H0Z", fill: "ink" }], 20, 20)
    expect(ink[0]?.props?.fills).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(ink[0]?.props?.effects).toBeUndefined()
    const glow = characterLayers(
      [{ name: "Slash glow", d: "M0 0H10V10H0Z", fill: "paper", color: scripts.fire.accent, opacity: 0.3, blur: 8 }],
      20,
      20,
    )
    expect(glow[0]?.props?.fills).toEqual([{ kind: "solid", color: scripts.fire.accent, opacity: 0.3 }])
    expect(glow[0]?.props?.effects).toEqual([{ kind: "layerBlur", radius: 8 }])
  })
})
