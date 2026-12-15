import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `room${String((calls += 1))}`

const page = () => guide("archetype-room")?.markdown ?? ""
const script = () => /\n```\n([\s\S]*?)\n```/.exec(page())?.[1] ?? ""
const scene = (code: string) => code.slice(code.indexOf('rug("Rug"'), code.indexOf("const z=H"))

type Part = {
  name: string
  material: string
  repeat?: { count: number }
  shape: { kind: string; size?: number[]; height?: number; holes?: unknown[] }
  at: number[]
}
type Drawn = { parts: Part[]; labels: string[]; texts: string[]; values: number[] }

async function send() {
  const session = { agent: "room", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  return (code: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script: code }, { ...session, once: next() }, host)
}

async function drawn(code: string): Promise<Drawn> {
  const run = await send()
  const made = await run(code)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const read = await run(`
    const figure = get({target:${JSON.stringify(made.fields.result)}});
    const props = figure.origin.props;
    ({parts: props.parts.map(({name, material, repeat, shape, at}) => ({name, material, repeat, shape:{kind:shape.kind, size:shape.size, height:shape.height, holes:shape.holes}, at})),
      labels: props.pins.map(pin => pin.label).sort(),
      texts: figure.nodes.map(node => node.text).filter(Boolean),
      values: props.studio.dimensions.map(mark => mark.value)})
  `)
  expect(read.ok, JSON.stringify(read.fields).slice(0, 900)).toBe(true)
  return read.fields.result as Drawn
}

const rooms = () => [...page().matchAll(/\n```\n([\s\S]*?)\n```/g)][1]?.[1]?.split("\n") ?? []

describe("the room archetype", () => {
  it("is read from air-mode and the studio index, inside the page cap", () => {
    for (const from of ["air-mode", "studio"]) expect(guide(from)?.markdown, from).toContain("`archetype-room`")
    expect(guide("archetype-room")?.listed).toBe(false)
    expect(guide("archetype-room")?.files[0]?.size).toBeLessThanOrEqual(12_000)
    expect(page()).toContain("Change these to make your room:")
  })

  it.each([
    "living room with a sofa",
    "bedroom interior for a client",
    "kitchen and dining room design",
    "home office layout in 3D",
    "bathroom renovation",
    "dollhouse view of a room",
    "furnished room with furniture",
    "interior design concept for a homeowner",
    "apartment room with doors and windows",
    "3D room render",
  ])("comes up in the first three guides found for %j", async (query) => {
    const run = await send()
    const answer = await run(`find({ query: ${JSON.stringify(query)}, kind: "guide" })`)
    const names = (answer.fields.result as { found: { name: string }[] }).found.slice(0, 3).map((hit) => hit.name)
    expect(names).toContain("archetype-room")
  })

  it("draws a lit, labelled room whose pendant hangs from the ceiling", { timeout: scriptLimits.ms }, async () => {
    const { parts, labels, texts, values } = await drawn(script())
    expect(texts.map((text) => text.replace(/\\(.)/g, "$1").replace(/\u00a0/g, " ")).sort()).toEqual(
      expect.arrayContaining(labels),
    )
    expect(labels.length).toBeGreaterThanOrEqual(5)
    expect(values).toEqual([5, 4])
    const named = (name: string) => parts.find((part) => part.name === name)!
    expect(named("Back wall").shape.holes).toHaveLength(1)
    expect(named("Plank floor").repeat?.count).toBe(20)
    const ceiling = named("Ceiling")
    const canopy = named("Pendant canopy")
    expect(canopy.at[2]! + canopy.shape.height! / 2).toBe(ceiling.at[2]! - ceiling.shape.size![2]! / 2)
    expect(parts.filter((part) => part.name.startsWith("Front wall")).map((part) => part.material)).toEqual(["Dark"])
  })

  it("stands the client inside the room at eye level", { timeout: scriptLimits.ms }, async () => {
    const { parts, labels, texts, values } = await drawn(script().replace("const eye=false;", "const eye=true;"))
    expect(values).toEqual([])
    expect(labels.length).toBeGreaterThanOrEqual(5)
    expect(texts.map((text) => text.replace(/\\(.)/g, "$1").replace(/\u00a0/g, " ")).sort()).toEqual(
      expect.arrayContaining(labels),
    )
    expect(parts.find((part) => part.name === "Front wall")?.material).toBe("Wall")
  })

  it("names two more rooms", () => expect(rooms()).toHaveLength(2))

  it.each([0, 1])(
    "draws room %i from the second block, with the near walls cut low",
    { timeout: scriptLimits.ms },
    async (room) => {
      const code = script()
        .replace(scene(script()), `${rooms()[room]!}\nconst pins=[{on:"Plank floor",label:"Oak planks"}];\n`)
        .replace("const near=24;", "const near=90;")
      const { parts } = await drawn(code)
      expect(parts.filter((part) => part.name.startsWith("Front wall")).length).toBeGreaterThan(0)
    },
  )
})
