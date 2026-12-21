import * as doom from "@airdesign/doom"
import { newDeckTheme, offeredStyles, style, styles } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool } from "./index.js"
import { coral } from "./testing/brand-art.js"
import { memoryDecks } from "./testing/memory-decks.js"

const house = style("house")!

function agent() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: newDeckTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session = { agent: "aira", mint: () => `one-${String(++calls)}` }
  return {
    decks: host.decks,
    execute: (script: string, deck?: unknown) =>
      callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host),
    tool: (name: string, input: unknown) => callTool(name, input, session, host),
  }
}

const said = (old: string) =>
  `The ${old} theme was retired, so this deck uses House. Set the sender's own colours and fonts with variables({ colors, fonts }).`

it("starts a deck with no style named in House", async () => {
  const by = agent()
  const made = await by.execute('createDeck({ name: "Q3 review" })')
  expect(made.fields).toMatchObject({ ok: true, style: "house" })
  expect(doom.deckOf([...by.decks.values()][0]!).theme).toEqual(house.theme)
})

const retiredStyleIds = styles.map(({ id }) => id).filter((id) => !offeredStyles.some((each) => each.id === id))

it.each(retiredStyleIds)("gives House and says why when an agent asks for %s", async (old) => {
  const by = agent()
  const made = await by.execute(`createDeck({ style: "${old}" })`)
  expect(made.fields).toMatchObject({ ok: true, style: "house", retired: said(old) })
  const changed = await by.execute(`variables({ style: "${old}", variant: "dense" }); get().style`, made.fields.deck)
  expect(changed.fields).toMatchObject({ ok: true, result: "house", retired: said(old) })
  expect(doom.deckOf([...by.decks.values()][0]!).theme).toEqual(house.theme)
  const read = await by.tool("airdesign_get_style", { name: old })
  expect(read.fields).toMatchObject({ ok: true, name: "house", note: said(old) })
})

it("offers House alone and refuses a name it never had", async () => {
  const by = agent()
  expect((await by.tool("airdesign_get_style", {})).fields).toMatchObject({ styles: [{ name: "house" }] })
  const { deck } = (await by.execute("createDeck()")).fields
  expect((await by.execute('variables({ style: "sunset" })', deck)).fields).toMatchObject({
    ok: false,
    refusal: "field",
    field: "style",
    form: "One of house.",
  })
})

it("lands a brand colour that fails contrast and tells the agent what to do, in the answer and in findings", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  const changed = await by.execute(`variables({ colors: { accent1: "${coral}" } })`, deck)
  expect(changed.fields.ok).toBe(true)
  expect(doom.deckOf([...by.decks.values()][0]!).theme.colors.accent1).toBe(coral)
  expect((changed.fields.problems as { code: string }[]).map(({ code }) => code)).toEqual(["brand-contrast"])
  const found = await by.execute("findings()", deck)
  const result = found.fields.result as {
    findings: { code: string }[]
    advisories?: { code: string }[]
    clean: boolean
  }
  expect(result.findings.map(({ code }) => code)).toEqual(["brand-contrast"])
  expect((result.advisories ?? []).map(({ code }) => code)).toEqual(["brand-hue"])
  expect(result.clean).toBe(false)
})
