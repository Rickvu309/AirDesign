import * as doom from "@airdesign/doom"
import { style, variablesOf } from "@airdesign/taste"
import { expect, it } from "vitest"

import { callTool } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { starts, testTheme } from "@airdesign/doom/testing"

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

const wide = { w: 1920, h: 1080, product: "deck" as const }

function oldPicker(decks: Map<unknown, doom.Doom>, deck: unknown, id: string) {
  const fold = decks.get(deck)!
  const landing = doom.land(fold, [{ node: doom.deckNode(fold)!.id, prop: "theme", value: style(id)!.theme }], {
    author: { kind: "person", id: "person" },
    once: `old-picker-${id}`,
    measure: doom.measureWith({}),
    starts,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  decks.set(deck, landing.after)
}
const card = `insert({ parent: get().slides[0], kind: "frame", layout: "row", radius: "{radius.card}", gap: "{gap.group}", strokeWidth: "{stroke.thin}", stroke: "text", box: { x: "{layout.margin.side}", y: 280, w: "{layout.region.body.w}", h: 400 } })`

it("binds look fields given by name, reads the bindings back, and follows a later style switch", async () => {
  const by = agent()
  const { deck } = (await by.execute("createDeck()")).fields
  oldPicker(by.decks as Map<unknown, doom.Doom>, deck, "consulting")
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
  expect((await by.execute('variables({ style: "house" })', deck)).fields).toMatchObject({ ok: true })
  const [saved] = [...by.decks.values()]
  expect(consulting["radius.card"]).not.toBe(variablesOf(style("house")!.theme, wide)["radius.card"])
  expect(doom.propOf(saved!.nodes.get(id), "radius")).toBe(variablesOf(style("house")!.theme, wide)["radius.card"])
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

it("gaps a line at the layers it joins, binds the gap by name, and drops the binding for a plain write", async () => {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const made = await by.execute(
    `const s = get().slides[0]
    const a = insert({ parent: s, kind: "shape", box: { x: 200, y: 400, w: 300, h: 200 } })
    const b = insert({ parent: s, kind: "shape", box: { x: 900, y: 400, w: 300, h: 200 } })
    const id = insert({ parent: s, kind: "line", from: { layer: a, side: "right" }, to: { layer: b, side: "left" }, arrow: true, gap: "{part.arrow.gap}" })
    get({ target: id }).nodes[0]`,
    deck,
  )
  expect(made.fields.result).toMatchObject({ bound: { "geometry.gap": "part.arrow.gap" } })
  const id = (made.fields.result as { id: doom.NodeId }).id
  const gapOf = () => {
    const [saved] = [...by.decks.values()]
    const geometry = doom.propOf(saved!.nodes.get(id), "geometry")
    return {
      gap: geometry?.kind === "line" ? geometry.gap : undefined,
      bound: doom.propOf(saved!.nodes.get(id), "bound"),
    }
  }
  const consulting = variablesOf(style("consulting")!.theme, wide)["part.arrow.gap"]
  expect(gapOf()).toEqual({ gap: consulting, bound: { "geometry.gap": "part.arrow.gap" } })
  expect((await by.execute(`update({ target: "${id}", gap: 5 })`, deck)).fields).toMatchObject({ ok: true })
  expect(gapOf()).toEqual({ gap: 5, bound: undefined })
  const refused = await by.execute(`update({ target: "${id}", gap: -4 })`, deck)
  expect(refused.fields).toMatchObject({ ok: false, field: "gap" })
  const misnamed = await by.execute(`update({ target: "${id}", gap: "{radius.card}" })`, deck)
  expect(misnamed.fields).toMatchObject({ ok: false, field: "gap" })
})
