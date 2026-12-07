import { describe, expect, it, vi } from "vitest"

import { digest } from "./cards.js"
import { unitUses, variablesOfFile } from "./unit-reach.js"
import { drawUnit, looks, samplesOf, units } from "./units.js"

type Testing = typeof import("./index.js")

const lookId = "consulting.wide"

function drawnUnits(code: Pick<Testing, "drawUnit" | "looks" | "samplesOf" | "units">): ReadonlyMap<string, string> {
  const look = code.looks().find(({ id }) => id === lookId)!
  return new Map(
    code
      .units()
      .map((unit) => [unit.id, digest(code.samplesOf(unit).map((sample) => code.drawUnit(unit, look, sample).data))]),
  )
}

const changes = [
  { file: "by-part/legend.json", key: "part.legend.chartGap", value: 61, named: "block/column" },
  { file: "by-part/axis.json", key: "part.axis.weight", value: 9, named: "part/axis" },
  { file: "by-need/compare.json", key: "layout.region.beforeAndAfter.aspectShare", value: 0.5, named: undefined },
] as const

describe("the variable map names every unit a variables file changes", () => {
  const before = drawnUnits({ drawUnit, looks, samplesOf, units })
  const { variables } = unitUses(looks().filter(({ id }) => id === lookId))

  it.each(changes)("$file", { timeout: 120_000 }, async ({ file, key, value, named: unit }) => {
    const path = `../../files/variables/${file}`
    const original = ((await import(path, { with: { type: "json" } })) as { default: Record<string, unknown> }).default
    const changed = file.startsWith("by-need/")
      ? { ...original, base: { ...(original["base"] as object), [key]: value } }
      : { ...original, [key]: value }
    vi.resetModules()
    vi.doMock(path, () => ({ default: changed }))
    const after = drawnUnits((await import("./index.js")) as Testing)
    vi.doUnmock(path)
    vi.resetModules()
    const moved = [...before].filter(([id, drawn]) => after.get(id) !== drawn).map(([id]) => id)
    const named = new Set(
      variablesOfFile(`files/variables/${file}`)!.flatMap((name) => [...(variables.get(name) ?? [])]),
    )
    expect(moved.length).toBeGreaterThan(0)
    if (unit !== undefined) expect(named).toContain(unit)
    expect(moved.filter((id) => !named.has(id))).toEqual([])
  })
})
