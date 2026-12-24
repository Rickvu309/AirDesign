import * as doom from "@airdesign/doom"
import { newDeckTheme, offeredStyles, style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool } from "./index.js"
import { teal } from "./testing/brand-art.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

function agent() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session = { agent: "aira", mint: () => `style-${String(++calls)}` }
  return {
    decks: host.decks,
    execute: (script: string, deck?: unknown) =>
      callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host),
  }
}

it("creates with the offered style and saves nothing when the script fails", async () => {
  const by = agent()
  const create = 'createDeck({ name: "Regional revenue", style: "house" })'
  const interrupted = await by.execute(`${create}; throw new Error("stop")`)
  expect(interrupted.fields).toMatchObject({ ok: false, refusal: "script" })
  expect(by.decks.size).toBe(0)
  const made = await by.execute(create)
  expect(made.fields).toMatchObject({ ok: true, name: "Regional revenue", style: "house" })
})

it.each(offeredStyles)("writes and reads the full $name theme through createDeck and variables", async (offered) => {
  const by = agent()
  const initial = await by.execute(`createDeck({ style: "${offered.id}" })`)
  expect(initial.fields).toMatchObject({ ok: true, style: offered.id })
  const [made] = [...by.decks.values()]
  expect(doom.deckOf(made!).theme).toEqual(offered.theme)
  const expected = {
    style: offered.id,
    theme: {
      colors: offered.theme.colors,
      fonts: offered.theme.fonts,
      sizes: { title: offered.theme.textStyles.title.size },
    },
  }
  const created = await by.execute("get()", initial.fields.deck)
  expect(created.fields.result).toMatchObject(expected)

  const blank = await by.execute("createDeck()")
  const changed = await by.execute(`variables({ style: "${offered.id}" }); get().style`, blank.fields.deck)
  expect(changed.fields).toMatchObject({ ok: true, result: offered.id })
  const [, saved] = [...by.decks.values()]
  expect(doom.deckOf(saved!).theme).toEqual(offered.theme)
  expect((await by.execute("get()", blank.fields.deck)).fields.result).toMatchObject(expected)
})

it.each(['"constructor"', "{}"])("refuses %s as a style in variables", async (requested) => {
  const by = agent()
  const { deck, rev } = (await by.execute("createDeck()")).fields
  const changed = await by.execute(`variables({ style: ${requested} })`, deck)
  expect(changed.fields).toMatchObject({ ok: false, refusal: "field", field: "style" })
  expect((await by.execute("get()", deck)).fields).toMatchObject({ rev })
})

it("refuses an unknown style name in createDeck without saving a deck", async () => {
  const by = agent()
  const made = await by.execute('createDeck({ style: "constructor" })')
  expect(made.fields).toMatchObject({ ok: false, refusal: "field", field: "style" })
  expect(by.decks.size).toBe(0)
})

it("names no exact style once the sender's colours change", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  const changed = await by.execute(`variables({ colors: { accent1: "${teal}" } }); get().style`, deck)
  expect(changed.fields).toMatchObject({ ok: true, result: null })
  expect((await by.execute("get()", deck)).fields.result).toMatchObject({
    style: null,
    theme: { colors: { accent1: teal } },
  })
})

it("refuses a variant for a style that has none", async () => {
  const by = agent()
  const { deck, rev } = (await by.execute("createDeck()")).fields
  const changed = await by.execute('variables({ style: "house", variant: "loud" })', deck)
  expect(changed.fields).toMatchObject({
    ok: false,
    refusal: "field",
    field: "variant",
    form: "House has no variants; leave variant out.",
  })
  expect((await by.execute("get()", deck)).fields).toMatchObject({ rev })
})

it("refuses a variant sent without its style", async () => {
  const by = agent()
  const { deck, rev } = (await by.execute("createDeck()")).fields
  const changed = await by.execute('variables({ variant: "calm" })', deck)
  expect(changed.fields).toMatchObject({ ok: false, refusal: "field", field: "style", fault: "missing" })
  expect((await by.execute("get()", deck)).fields).toMatchObject({ rev })
})

it("answers every variable by name once, and the theme's colors, fonts and sizes", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "house" })')).fields
  const read = await by.execute(
    'const v = variables({}); [v["radius.card"], v["gap.group"], v["layout.margin.side"], v["color.rule"], v.colors.accent1, v["text.body"].fontSize, v.sizes.body, "accent1" in v, "body" in v]',
    deck,
  )
  const house = style("house")!.theme
  expect(newDeckTheme).toEqual(house)
  expect(read.fields.result).toEqual([
    0,
    24,
    120,
    variablesOf(house, { w: 1920, h: 1080, product: "deck" })["color.rule"],
    house.colors.accent1,
    house.textStyles.body.size,
    house.textStyles.body.size,
    false,
    false,
  ])
})
