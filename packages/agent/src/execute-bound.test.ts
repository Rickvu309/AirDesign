import * as doom from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

function agent() {
  const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  let calls = 0
  const session = { agent: "aira", mint: () => `bound-${String(++calls)}` }
  return {
    decks: host.decks,
    execute: (script: string, deck?: unknown) =>
      callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host),
  }
}

const wide = { w: 1920, h: 1080 }
const card = `insert({ parent: get().slides[0], kind: "frame", layout: "row", radius: "{radius.card}", gap: "{gap.group}", strokeWidth: "{stroke.thin}", stroke: "text", box: { x: "{layout.margin.side}", y: 280, w: "{layout.region.body.w}", h: 400 } })`

it("binds look fields given by name, reads the bindings back, and follows a later style switch", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const made = await by.execute(`const id = ${card}; get({ target: id }).nodes[0]`, deck)
  const consulting = variablesOf(style("consulting")!.theme, wide)
  expect(made.fields.result).toMatchObject({
    box: { x: consulting["layout.margin.side"], w: consulting["layout.region.body.w"] },
    bound: {
      radius: "radius.card",
      "layout.gap": "gap.group",
      "stroke.weight": "stroke.thin",
      "box.x": "layout.margin.side",
      "box.w": "layout.region.body.w",
    },
  })
  const id = (made.fields.result as { id: doom.NodeId }).id
  expect((await by.execute('variables({ style: "midnight" })', deck)).fields).toMatchObject({ ok: true })
  const [saved] = [...by.decks.values()]
  expect(doom.propOf(saved!.nodes.get(id), "radius")).toBe(variablesOf(style("midnight")!.theme, wide)["radius.card"])
  const { theme, size } = doom.deckOf(saved!)
  expect(doom.staleBindings(saved!, variablesOf(theme, size))).toEqual([])
})

it("refuses a name whose group may not set the field, and says which groups may", async () => {
  const by = agent()
  const { deck, rev } = (await by.execute("createDeck()")).fields
  const misnamed = await by.execute(`insert({ parent: get().slides[0], kind: "frame", radius: "{gap.group}" })`, deck)
  expect(misnamed.fields).toMatchObject({ ok: false, field: "radius" })
  expect(String(misnamed.fields.note)).toContain("{radius.*}")
  expect((await by.execute("get()", deck)).fields).toMatchObject({ rev })
})
