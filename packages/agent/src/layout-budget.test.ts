import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const words = (chars: string, at: ReturnType<typeof box>) => ({
  type: "shape" as const,
  props: { box: at, text: doom.textFromMarkdown(chars, "body") },
})
type Children = Parameters<typeof doom.doomFromTree>[0]["slides"][number]["children"]
const many = <T>(count: number, layer: (at: number) => T): T[] => Array.from({ length: count }, (_, at) => layer(at))
const spread = (at: number) => box((at % 10) * 190, Math.floor(at / 10) * 60, 180, 50)
const title = words("Revenue grew in every region", box(100, 100, 1600, 120))

function agent(...slides: Children[]) {
  const fold = doom.doomFromTree({ theme: testTheme, slides: slides.map((children) => ({ children })) }).doom
  const host: DeckHost = {
    ...memoryDecks(() => fold),
    measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
  }
  let calls = 0
  const session: Session = { agent: "budget", mint: () => `m${String(calls)}` }
  const run = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Record<string, any>
  }
  return { run, fold }
}

describe("a slide too heavy to lay out in time", () => {
  it("is skipped by name and count, never called clean, and the other slides are still checked", async () => {
    const { run } = agent([title, ...many(1_001, (at) => words("Q3", spread(at)))], [title])
    const { deck, slides } = await run("createDeck()")
    const found = await run("findings()", deck)
    expect(found.result.clean).toBe(false)
    expect(found.result.note).toContain(
      `The layout went unchecked on one slide: ${String(slides[0])} has 1,002 text layers, more than the 1,000 checked on one slide. Overflow, overlap and picture problems there are unknown: split it across slides or remove layers.`,
    )
    const other = await run(`findings({ target: ${JSON.stringify(slides[1])} })`, deck)
    expect(other.result.checked).toContain("overflow, overlap")
    expect(other.result.note ?? "").not.toContain("went unchecked")
  })

  it("names text past the characters one slide checks, and an edit there lands with the same words", async () => {
    const { run } = agent(many(3, () => words("word ".repeat(1_400), box(100, 100, 1700, 900))))
    const { deck, slides } = await run("createDeck()")
    const read = await run("get().note", deck)
    expect(read.result).toContain(
      `${String(slides[0])} has 21,000 characters of text, more than the 20,000 checked on one slide`,
    )
    const landed = await run(
      `update({ target: get({ target: ${JSON.stringify(slides[0])} }).children[0], name: "Long" })`,
      deck,
    )
    expect(landed.ok).toBe(true)
    expect(landed.note).toContain("21,000 characters of text")
  })

  it("is skipped when its layers sit over one another past what it compares in time", async () => {
    const { run } = agent(many(900, () => words("Revenue grew 12%", box(100, 100, 600, 200))))
    const { deck, slides } = await run("createDeck()")
    const read = await run(`get({ target: ${JSON.stringify(slides[0])} }).measured`, deck)
    expect(read.result).toBe(false)
    expect((await run("findings()", deck)).result.note).toContain(
      `${String(slides[0])} has too many layers on and over its text to compare in time`,
    )
  })

  it("still checks the densest slide a person has saved", async () => {
    const { run } = agent(
      many(61, (at) => words(at === 0 ? "A word that is too long for its box".repeat(4) : "Q3", spread(at))),
    )
    const { deck } = await run("createDeck()")
    const found = await run("findings()", deck)
    expect(found.result.note ?? "").not.toContain("went unchecked")
    expect(found.result.findings.length).toBeGreaterThan(0)
  })
})
