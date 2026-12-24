import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }),
}
let calls = 0
const next = () => `room${String((calls += 1))}`

const page = () => guide("archetype-room", "deck")?.markdown ?? ""
const script = () => /\n```\n([\s\S]*?)\n```/.exec(page())?.[1] ?? ""

const cutaway = () => script().replace("const eye=true;", "const eye=false;")

type Part = {
  name: string
  material: string
  seen?: boolean
  shape: { kind: string; size?: number[]; height?: number; holes?: unknown[]; outline?: number[][] }
  at: number[]
}
type Drawn = {
  picture: { w: number; h: number }
  camera: { eye?: number[] }
  room: { sun: number[]; sky: number }
  floor: { kind: string; pitch: number }
  parts: Part[]
  labels: string[]
  texts: string[]
  values: number[]
}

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
    ({picture: figure.nodes.find(n => n.kind === "picture").box, camera: props.camera,
      room: props.studio.room, floor: props.studio.materials.find(m => m.name === "Floor").pattern,
      parts: props.parts.map(({name, material, seen, shape: {kind, size, height, holes, outline}, at}) =>
        ({name, material, seen, shape: {kind, size, height, holes, outline}, at})),
      labels: props.pins.map(pin => pin.label).sort(),
      texts: figure.nodes.map(node => node.text).filter(Boolean),
      values: props.studio.dimensions.map(mark => mark.value)})
  `)
  expect(read.ok, JSON.stringify(read.fields).slice(0, 900)).toBe(true)
  return read.fields.result as Drawn
}

describe("the room archetype", () => {
  it("is read from the studio index, which air-mode names, inside the page cap", () => {
    expect(guide("air-mode", "deck")?.markdown).toContain("`studio`")
    expect(guide("studio", "deck")?.markdown).toContain("`archetype-room`")
    expect(guide("archetype-room", "deck")?.listed).toBe(false)
    expect(guide("archetype-room", "deck")?.files[0]?.size).toBeLessThanOrEqual(12_000)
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
    const { room, floor, parts, labels, texts, values } = await drawn(cutaway())
    expect(texts.map((text) => text.replace(/\\(.)/g, "$1").replace(/\u00a0/g, " ")).sort()).toEqual(
      expect.arrayContaining(labels),
    )
    expect(labels.length).toBeGreaterThanOrEqual(5)
    expect(values).toEqual([5, 4])
    const named = (name: string) => parts.find((part) => part.name === name)!
    expect(named("Back wall").shape.holes).toHaveLength(1)
    expect(named("Plank floor").shape.size).toEqual([500, 400, 2])
    expect(floor).toMatchObject({ kind: "planks", pitch: 20 })
    expect(room.sky).toBeGreaterThan(0)
    expect(room.sun[1]).toBeGreaterThan(0)
    const ceiling = named("Ceiling")
    expect(parts.filter((part) => part.seen === false)).toHaveLength(3)
    expect(ceiling.seen).toBe(false)
    expect(named("Sofa").shape.kind).toBe("sofa")
    expect(named("Window").shape.kind).toBe("window")
    const pendant = named("Pendant")
    expect(pendant.shape.kind).toBe("pendant")
    const track = named("Ceiling track")
    expect(pendant.at[2]! + pendant.shape.height!).toBe(track.at[2]! - track.shape.size![2]! / 2)
    expect(track.at[2]! + track.shape.size![2]! / 2).toBe(ceiling.at[2]! - ceiling.shape.size![2]! / 2)
    const walls = parts.filter((part) => part.name.startsWith("Front wall"))
    expect(walls.map((part) => part.material)).toEqual(["Dark", "Dark"])
  })

  it("opens at eye level with traced light across most of the slide", { timeout: scriptLimits.ms }, async () => {
    const { parts, labels, values, picture, room, camera } = await drawn(script())
    expect(camera.eye).toHaveLength(3)
    expect(room.sky).toBeGreaterThan(0)
    expect(picture.w * picture.h).toBeGreaterThan(1920 * 1080 * 0.75)
    expect(values).toEqual([])
    expect(parts.every((part) => part.seen !== false)).toBe(true)
    expect(labels).toEqual([])
    expect(parts.find((part) => part.name === "Entry")?.shape.kind).toBe("door")
    expect(parts.find((part) => part.name === "Front wall")?.material).toBe("Wall")
  })

  it.each([true, false])(
    "opens a glazed skylight under a high sun with eye=%s",
    { timeout: scriptLimits.ms },
    async (eye) => {
      const { room, parts } = await drawn(
        (eye ? script() : cutaway()).replace("const skylight=false;", "const skylight=true;"),
      )
      const named = (name: string) => parts.find((part) => part.name === name)!
      const ceiling = named("Ceiling")
      expect(ceiling.shape.holes).toHaveLength(1)
      expect(ceiling.seen).toBe(eye)
      expect(named("Skylight").material).toBe("Glass")
      expect(named("Skylight").at[2]).toBeGreaterThan(ceiling.at[2]!)
      expect(room.sun[2]).toBeGreaterThan(Math.hypot(room.sun[0]!, room.sun[1]!))
    },
  )

  it.each([
    ["bedroom", "bed"],
    ["kitchen", "island"],
    ["dining", "chair"],
  ])(
    "furnishes the %s preset with its own finish labels and a 90 cm cut",
    { timeout: scriptLimits.ms },
    async (room, item) => {
      const code = cutaway()
        .replace('room="living"', 'room="' + room + '"')
        .replace("eye?H:24", "eye?H:90")
      const { parts, labels } = await drawn(code)
      expect(parts.map((part) => part.shape.kind)).toContain(item)
      expect(labels.length).toBeGreaterThanOrEqual(4)
      expect(parts.find((part) => part.name === "Front wall")?.shape.outline?.[2]?.[1]).toBe(90)
    },
  )
})
