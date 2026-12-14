import { describe, expect, it } from "vitest"
import { type CharacterSpec, drawCharacter } from "./character.js"
import { type OutfitName, outfitOf } from "./outfits.js"
import { sheetBase } from "./testing/sheet.js"

const box = { w: 400, h: 900 }
const drawn = (outfit: string, name: CharacterSpec["pose"]["name"], turn: number) =>
  drawCharacter(
    {
      ...sheetBase,
      look: { ...sheetBase.look, outfit: outfit as OutfitName },
      pose: { name, joints: {} },
      view: { turn, tilt: 0, lean: 0 },
    },
    box,
  )
const named = (strokes: readonly { readonly name: string }[], name: string) =>
  strokes.filter((stroke) => stroke.name === name).length

describe("the boys' uniforms", () => {
  for (const outfit of ["schoolboy", "gakuran"])
    it(`dresses ${outfit} in trousers with no skirt and no bow at every turn`, () => {
      expect(outfitOf(outfit as OutfitName).clothes.bottom?.kind).toBe("trousers")
      for (const turn of [-45, 0, 35, 90, 180]) {
        const strokes = drawn(outfit, "stand", turn)
        expect(named(strokes, "Skirt"), `${outfit} ${turn}`).toBe(0)
        expect(named(strokes, "Ribbon"), `${outfit} ${turn}`).toBe(0)
      }
    })

  it("buckles a belt over the tucked white shirt and opens its collar", () => {
    const strokes = drawn("schoolboy", "stand", 0)
    expect(outfitOf("schoolboy" as OutfitName).clothes.top?.paint).toBe("paper")
    expect(named(strokes, "Belt")).toBe(1)
    expect(named(strokes, "Collar")).toBe(2)
  })

  it("closes the gakuran with a stand collar and a column of five buttons", () => {
    const strokes = drawn("gakuran", "stand", 0)
    expect(outfitOf("gakuran" as OutfitName).clothes.top?.paint).toBe("shade")
    expect(named(strokes, "Stand collar")).toBe(1)
    expect(named(strokes, "Button")).toBe(5)
  })
})
