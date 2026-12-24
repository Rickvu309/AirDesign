import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const page = `${guide("studio-machined", "deck")?.markdown ?? ""}\n`
const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `chain${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "chain-guide", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

describe("the chain guide", () => {
  it("lays the guide's chain round both sprockets of its final drive", { timeout: scriptLimits.ms }, async () => {
    const script = /\n```\n([\s\S]*?)\n```\n/.exec(page.split("## Chains, belts and tracks")[1] ?? "")?.[1]
    expect(script).toBeDefined()
    const send = await newDeck()
    const made = await send(script!)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 600)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const saved = await send(
      `get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts.map(p => [p.name, p.shape.kind, p.shape.form ?? null])`,
    )
    expect(saved.fields.result).toEqual([
      ["15T sprocket", "gear", "sprocket"],
      ["42T sprocket", "gear", "sprocket"],
      ["Chain", "chain", null],
    ])
  })
})
