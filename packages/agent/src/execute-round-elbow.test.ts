import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

function agent() {
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return { ...result, fields: result.fields as Record<string, any> }
  }
  return { execute, saved: () => [...decks.decks.values()][0]! }
}

const bends = (d: string) => d.match(/C/g)?.length ?? 0

describe("an elbow connector an agent gives a radius", () => {
  it("paints each bend as a curve, and a radius of zero keeps the bends square", async () => {
    const by = agent()
    const { deck } = (await by.execute("createDeck()")).fields
    const answer = await by.execute(
      `const s = insert({ kind: "slide" })
const a = insert({ parent: s, kind: "frame", box: { x: 100, y: 200, w: 200, h: 100 }, fill: "background2" })
const b = insert({ parent: s, kind: "frame", box: { x: 800, y: 600, w: 200, h: 100 }, fill: "background2" })
const round = insert({ parent: s, kind: "line", route: "elbow", from: { layer: a, side: "right" }, to: { layer: b, side: "left" }, radius: 16 })
const square = insert({ parent: s, kind: "line", route: "elbow", from: { layer: a, side: "bottom" }, to: { layer: b, side: "top" } })
;({ s, round, square })`,
      deck,
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { s, round, square } = answer.fields.result as { s: doom.NodeId; round: doom.NodeId; square: doom.NodeId }
    const fold = by.saved()
    expect(doom.propOf(fold.nodes.get(round), "radius")).toBe(16)
    const drawn = doom.resolveSlide(fold, s, estimate)
    const path = (id: doom.NodeId) => doom.outlineOf(drawn.find((layer) => layer.id === id)!).stroke[0]!
    expect(bends(path(round))).toBe(2)
    expect(bends(path(square))).toBe(0)
  })
})
