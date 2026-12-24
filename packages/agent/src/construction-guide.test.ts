import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `construction${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "construction-guide", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

const details = ["steel", "stud"]

describe("the construction recipes", () => {
  it("are reached from the studio index", () => {
    const studio = guide("studio", "deck")?.markdown ?? ""
    const index = guide("construction", "deck")?.markdown ?? ""
    expect(studio).toContain("`construction`")
    for (const detail of details) expect(index).toContain(`construction-${detail}`)
  })

  it.each(details)(
    "draws every label of the %s detail with no problems",
    { timeout: scriptLimits.ms },
    async (detail) => {
      const page = guide(`construction-${detail}`, "deck")
      expect(page?.listed).toBe(false)
      expect(page?.files[0]?.size).toBeLessThanOrEqual(12_000)
      const script = /\n```\n([\s\S]*?)\n```/.exec(page!.markdown)?.[1]
      expect(script).toBeDefined()
      const send = await newDeck()
      const made = await send(script!)
      expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
      expect(made.fields.problems).toEqual([])
      const saved = await send(`
      const figure = get({target:${JSON.stringify(made.fields.result)}});
      const labels = figure.origin.props.pins.map(pin => pin.label);
      [labels.sort(), figure.nodes.map(node => node.text).filter(Boolean).map(text => text.replace(/\u00a0/g, " ")).sort(), figure.origin.props.studio.dimensions ?? []]
    `)
      expect(saved.ok, JSON.stringify(saved.fields).slice(0, 900)).toBe(true)
      const [labels, visible, dimensions] = saved.fields.result as [string[], string[], unknown[]]
      expect(labels.length).toBeGreaterThanOrEqual(5)
      expect(visible).toEqual(expect.arrayContaining(labels))
      expect(dimensions.length + labels.length).toBeGreaterThanOrEqual(6)
    },
  )
})
