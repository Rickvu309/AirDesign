import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `list${String((calls += 1))}`

const example = () =>
  [...(guide("archetype-room", "deck")?.markdown ?? "").matchAll(/\n```\n([\s\S]*?)\n```/g)]
    .map((found) => found[1]!)
    .find((code) => code.includes("product-list"))

async function run(code: string) {
  const session = { agent: "list", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const send = (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
  const made = await send(code)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const read = await send(
    `get().slides.map((slide) => get({ target: slide }).nodes.map((node) => node.text).filter(Boolean))`,
  )
  return read.fields.result as string[][]
}

describe("the product list on the room guide", () => {
  it("prices the rooms an agent copies, with the totals the block adds", async () => {
    const slides = await run(example()!)
    expect(slides.at(-2)).toEqual(expect.arrayContaining(["Subtotal 62.0", "Subtotal 14.0", "3.5", "**76.0**"]))
    expect(slides.at(-1)).toEqual(
      expect.arrayContaining(["**Living room**", "62.0", "**Kitchen**", "14.0", "**76.0**"]),
    )
  })
})
