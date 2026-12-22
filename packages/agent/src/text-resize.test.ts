import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import type { DeckHost } from "./deck-host.js"
import { memoryDecks } from "./testing/memory-decks.js"

const slides = [{ name: "Notes", children: [] }]

it("fixes a text's box at the height its words have now, after they grew", async () => {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides }).doom)
  const estimate = doom.measureWith({})
  const measure: doom.Measure = (text, theme, width) => {
    const guessed = estimate(text, theme, width)
    return { ...guessed, h: guessed.h * 1.5 }
  }
  const host: DeckHost = { ...decks, measure: async () => ({ measure, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((calls += 1))}` }
  const run = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const args = { ...(deck === undefined ? {} : { deck }), script }
    return (await callTool("airdesign_execute", args, session, host)).fields
  }
  const { deck } = (await run("createDeck()")) as { deck: string }
  const { result } = await run(
    `const note = insert({ parent: get().slides[0], kind: "text", text: "Short", box: { x: 100, y: 100, w: 400, h: 40 } })
update({ target: note, text: "${"Revenue grew in every region. ".repeat(12)}" })
const grown = get({ target: note }).box.h
update({ target: note, resize: "fixed" })
;({ grown, fixed: get({ target: note }).box.h, layers: get({ target: note }).layers })`,
    deck,
  )
  const { grown, fixed, layers } = result as { grown: number; fixed: number; layers: string }
  expect(grown).toBeGreaterThan(200)
  expect(fixed).toBe(grown)
  expect(layers).toContain("resize=fixed")
})
