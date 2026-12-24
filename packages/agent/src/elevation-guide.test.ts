import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `elevation${String((calls += 1))}`

const page = () => guide("archetype-elevation", "deck")?.markdown ?? ""
const scripts = () => [...page().matchAll(/\n```\n([\s\S]*?)\n```/g)].map((found) => found[1] ?? "")

async function send() {
  const session = { agent: "elevation", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  return (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
}

describe("wall elevations", () => {
  it("routes a drawing ahead of a room view", () => {
    for (const from of ["studio"]) {
      const index = guide(from, "deck")!.markdown
      expect(index).toContain("`archetype-elevation`")
      expect(index.indexOf("`archetype-elevation`")).toBeLessThan(index.indexOf("`archetype-room`"))
    }
    expect(scripts()).toHaveLength(1)
  })

  it.each(["elevation", "wall elevation", "joinery", "altar wall", "mặt đứng nội thất"])(
    "finds the drawing first for %s",
    async (query) => {
      const run = await send()
      const answer = await run(`find({ query: ${JSON.stringify(query)}, kind: "guide" })`)
      const { found } = answer.fields.result as { found: { name: string }[] }
      expect(found[0]?.name).toBe("archetype-elevation")
    },
  )

  it.each([
    ["media", "Screen"],
    ["wardrobe", "Mirror"],
    ["bed", "Headboard"],
    ["run", "Tap"],
    ["shrine", "Offering table"],
  ])("draws the %s wall and its dimensions at one scale", { timeout: scriptLimits.ms }, async (kind, fixture) => {
    const run = await send()
    const code = scripts()[0]?.replace('kind="media"', `kind="${kind}"`).replace("W=4200", "W=3800")
    const made = await run(code ?? "")
    expect(made.ok, JSON.stringify(made.fields).slice(0, 500)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const deck = [...host.decks.values()].at(-1)!
    const nodes = [...deck.nodes.values()]
    const box = (name: string) =>
      doom.propOf(
        nodes.find((n) => doom.propOf(n, "name") === name)!,
        "box",
      )!
    expect(box(fixture).w).toBeGreaterThan(0)
    const scale = box("Wall").w / 3800
    expect(box("Wall").h).toBeCloseTo(2700 * scale, 1)
    expect(box("Scale bar").w).toBeCloseTo(1000 * scale, 1)
    expect(box("Person").h).toBeCloseTo(1700 * scale, 1)
    const read = await run(`get({target:${JSON.stringify(made.fields.result)}}).nodes.map(n=>n.text).filter(Boolean)`)
    expect(read.fields.result).toEqual(
      expect.arrayContaining(["3800", "2700", "2000", "900", "1 m", "WD-01", "ST-01", "MT-01"]),
    )
  })

  it("explains how to fit a centre between the two side bays", async () => {
    const run = await send()
    const answer = await run(scripts()[0]?.replace("W=4200", "W=2000") ?? "")
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer.fields)).toContain("Set W")
  })
})
