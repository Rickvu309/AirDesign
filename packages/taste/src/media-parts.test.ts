import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { kitFor } from "./parts/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables/index.js"

const photo = "a".repeat(64)
const fillOf = (stored: doom.Node) => doom.propOf(stored, "fills")?.[0]
const middle = (box: doom.Box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })
const placed = (w: number, h: number) =>
  ({
    sizing: { w: "fixed", h: "fixed" },
    box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
  }) as const

const refusal = (props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part("logo", props)
  } catch (error) {
    return error
  }
  throw new Error(`logo drew ${JSON.stringify(props)}`)
}

describe("the padded logo", () => {
  const ratios = [0.25, 0.5, 1, 2, 4, 8]

  for (const look of looks)
    it(`centres a logo of any shape, or the company's name, in its slot alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      const inset = { x: Number(variables["part.logo.padding.x"]), y: Number(variables["part.logo.padding.y"]) }
      for (const emphasis of emphases)
        for (const picture of [photo, ""])
          for (const ratio of picture === "" ? [1] : ratios) {
            const drawn = drawnPart(
              (kit) =>
                kit.part("logo", { name: "Tile", company: "Northwind", picture, ratio, emphasis, padding: "regular" }),
              look,
            )
            const said = `${String(ratio)} ${emphasis} ${picture === "" ? "name" : "mark"}`
            expect(drawn.problems, said).toEqual([])
            const slot = drawn.layer("Tile").box
            const logo = drawn.layer("Tile logo").box
            expect(slot, said).toMatchObject({ w: logo.w + inset.x * 2, h: logo.h + inset.y * 2 })
            expect(middle(logo).x).toBeCloseTo(middle(slot).x, 0)
            expect(middle(logo).y).toBeCloseTo(middle(slot).y, 0)
            const fill = (logo.w / slot.w) * 100
            expect(fill, said).toBeGreaterThanOrEqual(65.3)
            expect(fill, said).toBeLessThanOrEqual(86.7)
          }
    })

  it("keeps the logo centred when a block stretches the slot into a grid cell", () => {
    for (const ratio of [0.5, 4]) {
      const drawn = drawnPart(
        (kit) => kit.part("logo", { name: "Tile", picture: photo, ratio, padding: "regular" }, placed(280, 176)),
        looks[0]!,
      )
      expect(drawn.problems).toEqual([])
      const slot = drawn.layer("Tile").box
      const mark = drawn.layer("Tile logo mark").box
      expect(slot).toMatchObject({ w: 280, h: 176 })
      expect(middle(mark).x).toBeCloseTo(middle(slot).x, 0)
      expect(middle(mark).y).toBeCloseTo(middle(slot).y, 0)
    }
  })

  it("sets every muted logo in one grey tone, a picture greyed and a name in the muted text colour", () => {
    const look = looks[0]!
    const muted = (picture: string) =>
      drawnPart((kit) => kit.part("logo", { name: "Tile", picture, emphasis: "muted", padding: "regular" }), look)
    expect(fillOf(muted(photo).layer("Tile logo mark").stored)).toMatchObject({ filters: { saturation: -1 } })
    const name = muted("").layer("Tile logo name").resolved.text!.lines[0]!.runs[0]!
    expect(name.color).toBe(doom.resolveColor({ var: "text2" }, look.theme))
  })

  it.each(["regular", "tight"] as const)("preserves the %s outer spacing in the logo part", (padding) => {
    const look = looks[0]!
    const variables = variablesOf(look.theme, look.format.size)
    const x = Number(variables["space.200"])
    const y = Number(variables[padding === "regular" ? "space.250" : "space.100"])
    const drawn = drawnPart((kit) => kit.part("logo", { name: "Tile", padding }), look)
    const slot = drawn.layer("Tile").box
    const logo = drawn.layer("Tile logo").box
    expect(slot).toMatchObject({ w: logo.w + x * 2, h: logo.h + y * 2 })
  })

  it("refuses a logo with no company, a picture that is not an asset hash and a ratio out of range, naming the field", () => {
    expect(refusal({ company: " " })).toMatchObject({ field: "company" })
    expect(refusal({ picture: "https://example.com/logo.png" })).toMatchObject({ field: "picture" })
    expect(refusal({ ratio: 40 })).toMatchObject({ field: "ratio" })
    expect(refusal({ padding: "loose" })).toMatchObject({ field: "padding" })
  })
})
