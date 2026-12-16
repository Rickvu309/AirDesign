import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `loft${String((calls += 1))}`

const page = () => guide("archetype-loft")?.markdown ?? ""
const script = () => /\n```\n([\s\S]*?)\n```/.exec(page())?.[1] ?? ""

type Part = {
  name: string
  seen?: boolean
  shape: { kind: string; size?: number[]; height?: number; steps?: number; tread?: number; outline?: number[][] }
  at: number[]
  rotate?: number[]
  repeat?: { count: number; step: number[] }
}

async function send() {
  const session = { agent: "loft", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  return (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
}

async function drawn(code: string) {
  const run = await send()
  const made = await run(code)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const read = await run(`
    const props = get({target:${JSON.stringify(made.fields.result)}}).origin.props;
    ({parts: props.parts, pins: props.pins.map(pin => pin.on), at: props.pins.find(pin => pin.on === "Oak stair")?.at})
  `)
  expect(read.ok, JSON.stringify(read.fields).slice(0, 900)).toBe(true)
  return read.fields.result as { parts: Part[]; pins: string[]; at?: number[] }
}

const top = (part: Part) => part.at[2]! + part.shape.size![2]! / 2

function landing(parts: Part[]) {
  const named = (name: string) => parts.find((part) => part.name === name)!
  const stair = named("Oak stair"),
    floor = named("Loft floor")
  const run = stair.shape.steps! * stair.shape.tread!
  const turn = (stair.rotate?.[2] ?? 0) * (Math.PI / 180)
  const end = (side: number) => [
    stair.at[0]! - (side * Math.sin(turn) * run) / 2,
    stair.at[1]! + (side * Math.cos(turn) * run) / 2,
  ]
  const [upper, lower] = [end(1), end(-1)]
  return {
    stairTop: stair.at[2]! + stair.shape.height!,
    floorTop: top(floor),
    upper,
    lower,
    edge: floor.at[0]! + floor.shape.size![0]! / 2,
    rise: stair.shape.height! / stair.shape.steps!,
  }
}

describe("the loft archetype", () => {
  it("is read from air-mode and the studio index, inside the page cap", () => {
    for (const from of ["air-mode", "studio"]) expect(guide(from)?.markdown, from).toContain("`archetype-loft`")
    expect(guide("archetype-loft")?.listed).toBe(false)
    expect(guide("archetype-loft")?.files[0]?.size).toBeLessThanOrEqual(12_000)
  })

  it.each([
    "loft apartment with a mezzanine",
    "double-height living room",
    "duplex with a stair to the upper floor",
    "mezzanine bedroom over the dining room",
    "living room with a gallery above",
    "loft conversion with a sleeping platform",
  ])("comes up in the first three guides found for %j", async (query) => {
    const run = await send()
    const answer = await run(`find({ query: ${JSON.stringify(query)}, kind: "guide" })`)
    const names = (answer.fields.result as { found: { name: string }[] }).found.slice(0, 3).map((hit) => hit.name)
    expect(names).toContain("archetype-loft")
  })

  it.each([270, 300])(
    "lands the stair's top tread on a loft at %i cm, behind railings, cut to show both levels",
    { timeout: scriptLimits.ms },
    async (level) => {
      const { parts, pins, at: pinned } = await drawn(script().replace("L=270,", `L=${String(level)},`))
      const { stairTop, floorTop, upper, lower, edge, rise } = landing(parts)
      const width = parts.find((part) => part.name === "Plank floor")!.shape.size![0]!
      expect(lower[0]).toBeLessThanOrEqual(width / 2)
      expect(stairTop).toBe(level)
      expect(floorTop).toBe(level)
      expect(upper[0]).toBeCloseTo(edge, 6)
      expect(rise).toBeGreaterThanOrEqual(15)
      expect(rise).toBeLessThanOrEqual(19)
      const named = (name: string) => parts.find((part) => part.name === name)!
      const rail = named("Loft rail")
      expect(rail.at[0]! + rail.shape.size![0]! / 2).toBeLessThanOrEqual(edge)
      expect(top(rail) - level).toBeGreaterThanOrEqual(95)
      expect(named("Loft balusters").repeat!.count).toBeGreaterThan(20)
      expect(named("Stair balusters").repeat!.step[2]).toBeGreaterThan(0)
      const cut = (name: string) => parts.find((part) => part.name === name)?.shape.outline?.[2]?.[1]
      expect([cut("Front wall"), cut("Left wall")]).toEqual([24, 24])
      expect(parts.filter((part) => part.seen === false).map((part) => part.name)).toEqual(
        expect.arrayContaining(["left enclosure", "front enclosure", "Ceiling"]),
      )
      const bottom = (part: Part) => part.at[2]! - part.shape.size![2]! / 2
      const slab = bottom(named("Loft slab"))
      for (const beam of ["Edge beam", "Front beam"]) expect(top(named(beam)), beam).toBeCloseTo(slab, 6)
      const columns = named("Columns")
      expect(bottom(columns)).toBeCloseTo(0, 6)
      expect(top(columns)).toBeCloseTo(bottom(named("Edge beam")), 6)
      expect(columns.repeat!.count).toBeGreaterThanOrEqual(2)
      expect(Math.abs(columns.at[0]! - named("Edge beam").at[0]!)).toBeLessThan(1)
      const edgeOf = named("Loft slab").at[1]! - named("Loft slab").shape.size![1]! / 2
      expect(edgeOf + named("Plank floor").shape.size![1]! / 2).toBeGreaterThanOrEqual(80)
      const frontRail = named("Front rail")
      expect(Math.abs(frontRail.at[1]! - edgeOf)).toBeLessThan(10)
      expect(frontRail.shape.size![0]).toBeCloseTo(named("Loft slab").shape.size![0]!, 6)
      expect(top(frontRail) - level).toBeGreaterThanOrEqual(95)
      expect(named("Front balusters").repeat!.count).toBeGreaterThan(15)
      expect(Math.abs(named("Front beam").at[1]! - edgeOf)).toBeLessThan(10)
      const stair = named("Oak stair")
      expect(stair.at[2]).toBe(0)
      expect((stair.shape as { open?: boolean }).open).toBe(true)
      const [, along, height] = pinned!
      expect(Math.abs(along!)).toBeLessThan((stair.shape.steps! * stair.shape.tread!) / 2)
      expect((height! * stair.shape.steps!) / level).toBeCloseTo(Math.round((height! * stair.shape.steps!) / level), 1)
      const at = (name: string) => named(name).at[2]!
      expect(pins.some((on) => at(on) >= level)).toBe(true)
      expect(pins.some((on) => at(on) < level / 2)).toBe(true)
    },
  )
})
