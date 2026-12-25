import { describe, expect, test } from "vitest"

import { deckRoutes, readPhotoRecipe } from "./index.js"

const readPhotoEdit = deckRoutes.photo.read

const hash = "ab".repeat(32)
const recipeOf = (raw: unknown) => {
  const read = readPhotoRecipe(raw)
  return read.ok ? read.recipe : read
}

describe("a photo recipe", () => {
  test("keeps every part a person asked for", () => {
    const recipe = {
      straighten: -2.5,
      light: { exposure: 20, warmth: -10 },
      look: { like: hash },
      cutOut: { subject: "glass", box: { x: 0.1, y: 0.1, w: 0.9, h: 0.9 } },
      erase: [
        { box: { x: 0, y: 0, w: 0.2, h: 0.2 } },
        {
          points: [
            [0.1, 0.1],
            [0.5, 0.5],
          ],
          width: 0.05,
        },
      ],
    }
    expect(recipeOf(recipe)).toEqual(recipe)
  })

  test("drops the parts that change nothing, so an untouched photo reads as empty", () => {
    expect(recipeOf({ straighten: 0, light: { exposure: 0 }, erase: [] })).toEqual({})
    expect(recipeOf({ light: { exposure: 5, contrast: 0 } })).toEqual({ light: { exposure: 5 } })
    expect(recipeOf({ cutOut: { subject: "auto" } })).toEqual({ cutOut: {} })
  })

  test("keeps how much of the automatic light to use, and reads all of it as auto", () => {
    expect(recipeOf({ light: { auto: 40 } })).toEqual({ light: { auto: 40 } })
    expect(recipeOf({ light: { auto: 100, warmth: 0 } })).toEqual({ light: "auto" })
    expect(recipeOf({ light: { auto: 100, warmth: 5 } })).toEqual({ light: { auto: 100, warmth: 5 } })
    expect(recipeOf({ light: { auto: 0 } })).toEqual({})
  })

  test.each([
    ["straighten", { straighten: 16 }],
    ["light", { light: { auto: 161 } }],
    ["light", { light: { exposure: 101 } }],
    ["light", { light: "bright" }],
    ["look", { look: { like: "not a hash" } }],
    ["cutOut", { cutOut: { box: { x: 0.5, y: 0, w: 0.6, h: 1 } } }],
    ["erase", { erase: [{ points: [], width: 0.1 }] }],
    ["erase", { erase: Array.from({ length: 41 }, () => ({ box: { x: 0, y: 0, w: 1, h: 1 } })) }],
  ])("names %s and its form when the value does not fit", (field, raw) => {
    expect(readPhotoRecipe(raw)).toMatchObject({ ok: false, refusal: "field", field, form: expect.any(String) })
  })

  test("names a part it does not know", () => {
    expect(readPhotoRecipe({ blur: 3 })).toMatchObject({ ok: false, field: "blur", fault: "unknown" })
  })

  test("is read with its deck and picture on the web route", () => {
    expect(readPhotoEdit({ deck: "d1", sha256: hash, recipe: { straighten: 0, light: "auto" } })).toEqual({
      ok: true,
      deck: "d1",
      sha256: hash,
      recipe: { light: "auto" },
    })
    expect(readPhotoEdit({ deck: "d1", sha256: hash })).toMatchObject({ ok: false, refusal: "field" })
    expect(readPhotoEdit({ deck: "no spaces", sha256: hash, recipe: {} })).toMatchObject({ refusal: "deck" })
  })
})
