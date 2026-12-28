import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { openFilm } from "./testing/open-film.js"

const box = (x: number, y: number, w: number, h: number) =>
  `kind: "shape", shape: "rect", box: ${JSON.stringify({ x, y, w, h })}`
const shot = `const shot = insert({ kind: "shot", beats: 8 })
  const card = insert({ parent: shot, kind: "frame", box: { x: 400, y: 300, w: 800, h: 400 } })
  const hand = insert({ parent: shot, ${box(1500, 900, 40, 40)} })
`
const movesOf = (view: doom.Doom, id: string) => doom.propOf(view.nodes.get(id as doom.NodeId), "motion")?.moves

it("keeps what is left at its beat when the layer it waited for is removed", async () => {
  const { landed, fold } = await openFilm()
  const { result, note } = await landed(`${shot}
    const thursday = insert({ parent: card, ${box(0, 0, 700, 60)} })
    const sunday = insert({ parent: card, ${box(0, 80, 700, 60)} })
    const first = animate({ target: thursday, at: 1, for: 2, from: { y: 40 } })
    const second = animate({ target: sunday, after: first, plus: 0.5, from: { y: 40 } })
    animate({ target: hand, with: second, to: { x: 30 } })
    camera({ shot, moves: [{ after: first, see: card }] })
    remove({ target: thursday })
    ;({ sunday, hand, camera: get({ target: shot }).camera, problems: get().problems })`)
  expect(movesOf(fold(), result.sunday)).toMatchObject([{ at: 3.5 }])
  expect(movesOf(fold(), result.sunday)?.[0]).not.toHaveProperty("after")
  expect(movesOf(fold(), result.hand)).toMatchObject([{ with: { layer: result.sunday, move: 1 } }])
  expect(result.camera).toMatchObject([{ at: 3 }])
  expect(JSON.stringify(result.problems)).not.toContain("waits for a move")
  expect(String(note)).toContain("They keep the beats they had")
})

it("leaves a move the person's own edit protects, and still removes the layer it waited for", async () => {
  const size = { w: 1920, h: 1080, product: "motion" as const }
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, size, slides: [{ children: [] }] }).doom)
  const host = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) } as DeckHost
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = async (args: unknown) => {
    session.once = `call${String((calls += 1))}`
    return (await callTool("airdesign_execute", args, session, host)).fields
  }
  const deck = (await call({ script: "createDeck()" })).deck as DeckId
  const made = await call({
    deck,
    script: `${shot} const first = animate({ target: card, at: 1, for: 2, from: { y: 40 } })
      animate({ target: hand, after: first, to: { x: 30 } })
      ;({ card, hand })`,
  })
  const { card, hand } = made.result as { card: doom.NodeId; hand: doom.NodeId }
  const held = doom.propOf(decks.decks.get(deck)!.nodes.get(hand), "box")!
  const writes = [{ node: hand, prop: "box", value: { ...held, x: 1400 } }]
  await host.edit(deck, { once: "nudge", author: { kind: "person", id: "p" }, writes } as doom.Edit)
  const gone = await call({ deck, runId: made.runId, script: `remove({ target: "${card}" })` })
  expect(gone.ok).toBe(true)
  const now = decks.decks.get(deck)!
  expect(doom.onDeck(now.nodes, card)).toBe(false)
  expect(movesOf(now, hand)).toMatchObject([{ after: { layer: card } }])
})
