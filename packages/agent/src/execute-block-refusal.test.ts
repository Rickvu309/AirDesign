import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})

async function opened() {
  const decks = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [{ children: [] }] }).doom)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String(calls)}` }
  const call = (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    return callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  }
  const { deck, slides } = (await call("createDeck({})")).fields as { deck: string; slides: string[] }
  return { call: (script: string) => call(script, deck), slide: slides[0]! }
}

const outgrown = {
  steps: [
    ["Jan", 9e14],
    ["Feb", 9e14],
  ],
}

it("refuses a block whose values Doom cannot draw by field, never as an internal error", async () => {
  const { call, slide } = await opened()
  const inserted = await call(
    `insert({ kind: "block", block: "waterfall", parent: "${slide}", ...${JSON.stringify(outgrown)} })`,
  )
  expect(inserted.ok).toBe(false)
  expect(inserted.fields).toMatchObject({ field: "block", note: expect.stringMatching(/waterfall: .*larger unit/u) })

  const placed = await call(`insert({ kind: "block", block: "waterfall", parent: "${slide}" })`)
  expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
  const target = (placed.fields as { result: string }).result
  const updated = await call(`update({ target: "${target}", props: ${JSON.stringify(outgrown)} })`)
  expect(updated.ok).toBe(false)
  expect(updated.fields).toMatchObject({ field: "props", note: expect.stringMatching(/waterfall: .*larger unit/u) })
})
