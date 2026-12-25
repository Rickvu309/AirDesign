import { layOutFromDrafts } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { changed, drawn, partOf, scriptsOf } from "./testing/recipes.js"

layOutFromDrafts()

const script = scriptsOf("archetype-room")[0]!
const cutaway = changed(script, "const eye=true;", "const eye=false;")

it.each([true, false])(
  "opens a glazed skylight under a high sun with eye=%s",
  { timeout: scriptLimits.ms },
  async (eye) => {
    const drawing = await drawn(changed(eye ? script : cutaway, "const skylight=false;", "const skylight=true;"))
    expect(drawing.problems).toEqual([])
    const ceiling = partOf(drawing, "Ceiling")
    expect(ceiling.shape.holes).toHaveLength(1)
    expect(ceiling.seen).toBe(eye)
    expect(partOf(drawing, "Skylight").material).toBe("Glass")
    expect(partOf(drawing, "Skylight").at[2]).toBeGreaterThan(ceiling.at[2]!)
    const { sun } = drawing.props.studio.room!
    expect(sun[2]).toBeGreaterThan(Math.hypot(sun[0]!, sun[1]!))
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
    const preset = changed(cutaway, 'room="living"', `room="${room}"`)
    const drawing = await drawn(changed(preset, "eye?H:24", "eye?H:90"))
    expect(drawing.problems).toEqual([])
    expect(drawing.props.parts.map((part) => part.shape.kind)).toContain(item)
    expect(drawing.props.pins.length).toBeGreaterThanOrEqual(4)
    expect(partOf(drawing, "Front wall").shape.outline?.[2]?.[1]).toBe(90)
  },
)
