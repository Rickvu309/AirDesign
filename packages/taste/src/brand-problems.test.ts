import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { brandProblems } from "./brand-problems.js"
import { coral, navy, teal, violet, yellow } from "./testing/brand-guard-art.js"
import { newDeckTheme, offeredStyles, styles } from "./variables/index.js"

const deckIn = (theme: doom.Theme) => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom

const branded = (colors: Partial<doom.Theme["colors"]>, fonts: Partial<doom.Theme["fonts"]> = {}) =>
  deckIn({ ...newDeckTheme, colors: { ...newDeckTheme.colors, ...colors }, fonts: { ...newDeckTheme.fonts, ...fonts } })

const codes = (fold: doom.Doom) => brandProblems(fold).map(({ code }) => code)

describe("brand guard rails", () => {
  it("finds nothing in the offered theme, and only the rust beside the loss red among the retired ones", () => {
    expect(offeredStyles.flatMap(({ theme }) => codes(deckIn(theme)))).toEqual([])
    expect(styles.flatMap(({ id, theme }) => codes(deckIn(theme)).map((code) => `${id}: ${code}`))).toEqual([
      "editorial: brand-hue",
    ])
  })

  it("says a coral point colour fails words and sits beside the loss red, with the nearest shade that passes", () => {
    const found = brandProblems(branded({ accent1: coral }))
    expect(found).toEqual([
      expect.objectContaining({
        code: "brand-contrast",
        color: coral,
        ratio: 3.6,
        min: 4.5,
        marks: false,
        readable: expect.stringMatching(/^#[0-9a-f]{6}$/),
      }),
      expect.objectContaining({
        code: "brand-hue",
        near: "negative",
        nearColor: newDeckTheme.colors.negative,
        gap: 19,
        min: 30,
      }),
    ])
  })

  it("says a yellow point colour fails even chart marks", () => {
    expect(brandProblems(branded({ accent1: yellow }))[0]).toMatchObject({
      code: "brand-contrast",
      marks: true,
      min: 3,
    })
  })

  it("passes a dark teal, a violet and a navy point colour", () => {
    for (const accent1 of [teal, violet, navy]) expect(codes(branded({ accent1 }))).toEqual([])
  })

  it("passes one family and a serif heading over a sans body, and names two sans faces and a display body", () => {
    expect(codes(branded({}, { heading: "Source Serif 4", body: "Source Sans 3" }))).toEqual([])
    expect(codes(branded({}, { heading: "Inter", body: "Inter" }))).toEqual([])
    expect(brandProblems(branded({}, { heading: "Montserrat", body: "Lato" }))).toEqual([
      expect.objectContaining({ code: "font-pair", heading: "Montserrat", body: "Lato", bodyText: true }),
    ])
    expect(brandProblems(branded({}, { heading: "Inter", body: "Lobster" }))).toEqual([
      expect.objectContaining({ code: "font-pair", body: "Lobster", bodyText: false }),
    ])
  })

  it("speaks for an edit only when the edit wrote the deck's theme", () => {
    const fold = branded({ accent1: coral })
    const deck = doom.deckNode(fold)!.id
    expect(brandProblems(fold, [{ node: deck, prop: "theme", value: doom.deckOf(fold).theme }])).toHaveLength(2)
    expect(brandProblems(fold, [{ node: deck, prop: "name", value: "Q3" }])).toEqual([])
  })
})
