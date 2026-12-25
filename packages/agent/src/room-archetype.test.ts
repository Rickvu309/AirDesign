import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { changed, drawn, newDeck, partOf, scriptsOf } from "./testing/recipes.js"

const script = scriptsOf("archetype-room")[0]!
const cutaway = changed(script, "const eye=true;", "const eye=false;")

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
    const { send } = await newDeck()
    const answer = await send(`find({ query: ${JSON.stringify(query)}, kind: "guide" })`)
    const names = (answer.fields.result as { found: { name: string }[] }).found.slice(0, 3).map((hit) => hit.name)
    expect(names).toContain("archetype-room")
  })

  it("draws a lit, labelled room whose pendant hangs from the ceiling", { timeout: scriptLimits.ms }, async () => {
    const drawing = await drawn(cutaway)
    const { labels, problems, props, shown } = drawing
    const { room, materials, dimensions } = props.studio
    expect(problems).toEqual([])
    expect(shown).toEqual(expect.arrayContaining(props.pins.map(({ label }) => label)))
    expect(props.pins.length).toBeGreaterThanOrEqual(5)
    expect(labels).toHaveLength(props.pins.length + 2)
    expect(dimensions!.map(({ value }) => value)).toEqual([5, 4])
    const named = (name: string) => partOf(drawing, name)
    expect(named("Back wall").shape.holes).toHaveLength(1)
    expect(named("Plank floor").shape.size).toEqual([500, 400, 2])
    expect(materials.find(({ name }) => name === "Floor")?.pattern).toMatchObject({ kind: "planks", pitch: 20 })
    expect(room!.sky).toBeGreaterThan(0)
    expect(room!.sun[1]).toBeGreaterThan(0)
    const ceiling = named("Ceiling")
    expect(props.parts.filter((part) => part.seen === false)).toHaveLength(3)
    expect(ceiling.seen).toBe(false)
    expect(named("Sofa").shape.kind).toBe("sofa")
    expect(named("Window").shape.kind).toBe("window")
    const pendant = named("Pendant")
    expect(pendant.shape.kind).toBe("pendant")
    const track = named("Ceiling track")
    expect(pendant.at[2]! + pendant.shape.height!).toBe(track.at[2]! - track.shape.size![2]! / 2)
    expect(track.at[2]! + track.shape.size![2]! / 2).toBe(ceiling.at[2]! - ceiling.shape.size![2]! / 2)
    const walls = props.parts.filter((part) => part.name.startsWith("Front wall"))
    expect(walls.map((part) => part.material)).toEqual(["Dark", "Dark"])
  })

  it("opens at eye level with traced light across most of the slide", { timeout: scriptLimits.ms }, async () => {
    const drawing = await drawn(script)
    const { labels, picture, problems, props } = drawing
    expect(problems).toEqual([])
    expect(props.camera.eye).toHaveLength(3)
    expect(props.studio.room!.sky).toBeGreaterThan(0)
    expect(picture.w * picture.h).toBeGreaterThan(1920 * 1080 * 0.75)
    expect(labels).toEqual([])
    expect(props.parts.every((part) => part.seen !== false)).toBe(true)
    expect(partOf(drawing, "Entry").shape.kind).toBe("door")
    expect(partOf(drawing, "Front wall").material).toBe("Wall")
  })
})
