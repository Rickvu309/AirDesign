import { describe, expect, it, vi } from "vitest"

import { digest } from "./cards.js"
import { unitUses, variablesOfFile } from "./unit-reach.js"
import { drawUnit, looks, samplesOf, units } from "./units.js"

type Testing = typeof import("./index.js")

const lookId = "consulting.wide"

type Drawing = Pick<Testing, "drawUnit" | "looks" | "samplesOf" | "units">

function drawnUnits(code: Drawing, wanted = (_id: string) => true): ReadonlyMap<string, string> {
  const look = code.looks().find(({ id }) => id === lookId)!
  return new Map(
    code
      .units()
      .filter(({ id }) => wanted(id))
      .map((unit) => [unit.id, digest(code.samplesOf(unit).map((sample) => code.drawUnit(unit, look, sample).data))]),
  )
}

const changes = [
  { file: "by-part/legend.json", key: "part.legend.gap", value: 61, moves: "part/legend", names: "block/column" },
  { file: "by-part/axis.json", key: "part.axis.weight", value: 9, moves: "part/axis", names: "part/axis" },
  {
    file: "by-need/compare.json",
    key: "layout.region.beforeAndAfter.aspectShare",
    value: 0.5,
    moves: "block/before-and-after",
    names: "block/before-and-after",
  },
] as const
const pathOf = (file: string) => `../../files/variables/${file}`

describe("the uses map", () => {
  const before = new Map<string, string>()
  const { parts: placed, variables } = unitUses(
    looks().filter(({ id }) => id === lookId),
    ({ id }, data) => before.set(id, digest(data)),
  )
  const named = new Map(
    changes.map(({ file }) => [
      file,
      new Set(variablesOfFile(`files/variables/${file}`)!.flatMap((name) => [...(variables.get(name) ?? [])])),
    ]),
  )
  const isNamed = (id: string) => [...named.values()].some((each) => each.has(id))

  it("draws each unit that a changed file names the same twice", { timeout: 120_000 }, () => {
    const again = drawnUnits({ drawUnit, looks, samplesOf, units }, isNamed)
    expect(again.size).toBeGreaterThan(0)
    expect([...again].filter(([id, drawn]) => before.get(id) !== drawn).map(([id]) => id)).toEqual([])
  })

  it("maps the parts a block places", () => {
    expect([...(placed.get("block/column") ?? [])]).toEqual(expect.arrayContaining(["bar", "value-axis", "label"]))
    expect([...(placed.get("part/value-axis") ?? [])]).toContain("value-axis")
  })

  it(
    "draws every other unit the same again, and names every unit a variables file changes",
    { timeout: 120_000 },
    async () => {
      const originals = await Promise.all(
        changes.map(
          async ({ file }) =>
            ((await import(pathOf(file), { with: { type: "json" } })) as { default: Record<string, unknown> }).default,
        ),
      )
      vi.resetModules()
      for (const [at, { file, key, value }] of changes.entries()) {
        const original = originals[at]!
        const changed = file.startsWith("by-need/")
          ? { ...original, base: { ...(original["base"] as object), [key]: value } }
          : { ...original, [key]: value }
        vi.doMock(pathOf(file), () => ({ default: changed }))
      }
      const after = drawnUnits((await import("./index.js")) as Testing)
      for (const { file } of changes) vi.doUnmock(pathOf(file))
      vi.resetModules()
      const moved = [...before].filter(([id, drawn]) => after.get(id) !== drawn).map(([id]) => id)
      for (const { file, moves, names } of changes) {
        expect(moved, file).toContain(moves)
        expect(named.get(file), file).toContain(moves)
        expect(named.get(file), file).toContain(names)
      }
      expect(moved.filter((id) => !isNamed(id))).toEqual([])
    },
  )
})
