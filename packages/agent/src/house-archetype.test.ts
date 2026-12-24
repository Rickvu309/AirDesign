import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `house${String((calls += 1))}`

const page = () => guide("archetype-house", "deck")?.markdown ?? ""
const scripts = () => [...page().matchAll(/\n```\n([\s\S]*?)\n```/g)].map((found) => found[1] ?? "")

async function send() {
  const session = { agent: "house", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  return (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
}

describe("the house archetype", () => {
  it("is read from the studio index, which air-mode names, inside the page cap", () => {
    expect(guide("air-mode", "deck")?.markdown).toContain("`studio`")
    expect(guide("studio", "deck")?.markdown).toContain("`archetype-house`")
    expect(guide("archetype-house", "deck")?.listed).toBe(false)
    expect(guide("archetype-house", "deck")?.files[0]?.size).toBeLessThanOrEqual(11_850)
    expect(scripts()).toHaveLength(1)
  })

  it("offers a house before a single room for a section", async () => {
    const run = await send()
    const answer = await run('find({ query: "section", kind: "guide" })')
    const { found } = answer.fields.result as { found: { name: string }[] }
    expect(found.find((hit) => ["archetype-house", "archetype-room"].includes(hit.name))?.name).toBe("archetype-house")
  })

  it.each([
    "tube house",
    "townhouse",
    "floors",
    "section through a tube house",
    "nhà ống",
    "townhouse with four floors",
    "building section showing the floors and stair",
    "Vietnamese tube house renovation",
    "narrow house with a skylight lightwell",
    "cross-section of a multi-storey home",
    "nhà phố section",
    "the floors of a townhouse",
    "long section through a house with a rear garden",
  ])("comes up first, ahead of the room, for %j", async (query) => {
    const run = await send()
    const answer = await run(`find({ query: ${JSON.stringify(query)}, kind: "guide" })`)
    const names = (answer.fields.result as { found: { name: string }[] }).found.map((hit) => hit.name)
    expect(names[0]).toBe("archetype-house")
  })

  it("leaves the lightwell clear through all four floors", { timeout: scriptLimits.ms }, async () => {
    const run = await send()
    const made = await run(scripts()[0] ?? "")
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    expect(made.fields.problems).toEqual([])
    const read = await run(`get({target:${JSON.stringify(made.fields.result)}}).nodes.map(n=>n.text).filter(Boolean)`)
    expect(read.fields.result).toEqual(
      expect.arrayContaining([
        "\\+0.00",
        "\\+3.60",
        "\\+6.90",
        "\\+10.20",
        "\\+13.50",
        "3.60 m",
        "3.30 m",
        "House   13.00 m",
        "3.00 m",
        "Lot   16.00 m",
        "01  Living room",
        "04  Altar room",
        "Phòng thờ",
        "Drying yard",
        "Sân phơi",
        "Rear garden",
        "Lightwell   /   Giếng trời",
      ]),
    )
    const deck = [...host.decks.values()].at(-1)!
    const shapes = (name: string) =>
      [...deck.nodes.values()].filter((n) => doom.propOf(n, "name") === name).map((n) => doom.propOf(n, "box")!)
    const well = shapes("Lightwell")[0]!
    expect(well.h).toBeGreaterThan(750)
    expect(shapes("Stair")).toHaveLength(6)
    expect(shapes("Landing")).toHaveLength(3)
    expect(shapes("Street door")).toHaveLength(1)
    expect(shapes("Garden door")).toHaveLength(1)
    expect(shapes("Window").length).toBeGreaterThanOrEqual(4)
    expect(JSON.stringify(read.fields.result)).toContain("m²")
    expect(JSON.stringify(read.fields.result)).toContain("oak")
    expect(shapes("Party wall hatch")).toHaveLength(2)
    expect(shapes("Slab hatch")).toHaveLength(9)
    for (const slab of shapes("Slab")) {
      if (slab.y < well.y + well.h - 1)
        expect(slab.x + slab.w <= well.x + 0.01 || slab.x >= well.x + well.w - 0.01).toBe(true)
    }
  })

  it("asks for enough lot depth to fit both rooms, the stair and the well", async () => {
    const run = await send()
    const answer = await run(scripts()[0]!.replace("L=16", "L=12"))
    expect(answer.ok).toBe(false)
    expect(JSON.stringify(answer.fields)).toContain("Set L from 15.70 to 19 m")
  })
})
