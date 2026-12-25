import { layOutFromDrafts } from "@airdesign/taste/testing"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { changed, drawn, type Part, scriptsOf } from "./testing/recipes.js"

layOutFromDrafts()

async function sound(script: string) {
  const drawing = await drawn(script)
  expect(drawing.problems).toEqual([])
  return drawing
}

it(
  "cuts only the casing of the cutaway and keeps the drive train whole",
  { timeout: 3 * scriptLimits.ms },
  async () => {
    const [script] = scriptsOf("archetype-cutaway")
    const { whole } = (await sound(script!)).props.studio.section!
    expect(whole).toEqual(expect.arrayContaining(["Armature", "Drive shaft", "Sun gear 1", "Planet 3 at 90"]))
    expect(whole).not.toContain("Motor housing")
    expect(whole).not.toContain("Ring gear 2")
    const ghost = await sound(changed(script!, "const cut=true;", "const cut=false;"))
    expect(ghost.props.studio.section).toBeUndefined()
    const four = await sound(changed(script!, "const stages=3;", "const stages=4;"))
    expect(four.props.parts.filter((part) => part.name.startsWith("Sun gear"))).toHaveLength(4)
    expect(four.shown).toContain("4 planetary stages multiply torque 625 times")
  },
)

it(
  "opens the exploded layers along one axis, and further with a wider gap",
  { timeout: 2 * scriptLimits.ms },
  async () => {
    const [script] = scriptsOf("archetype-exploded")
    const travelOf = async (code: string) => (await sound(code)).props.groups!.map((group) => group.apart[0]!)
    const travel = await travelOf(script!)
    expect(travel).toEqual([...travel].sort((a, b) => a - b))
    expect(new Set(travel).size).toBe(travel.length)
    const wider = await travelOf(changed(script!, "const gap=60;", "const gap=66;"))
    expect(wider.at(-1)).toBeGreaterThan(travel.at(-1)!)
  },
)

const endOf = (part: Part, sign: number) => {
  const half = part.shape.height! / 2
  const turn = (part.rotate![1]! * Math.PI) / 180
  return [part.at[0]! + sign * half * Math.sin(turn), part.at[2]! + sign * half * Math.cos(turn)]
}

it.each([
  ["drawbridge", 0, "const open=55;", 4],
  ["drawbridge", 30, "const open=55;", 4],
  ["drawbridge", 80, "const open=55;", 4],
  ["lid", 0, "const open=50;", 2],
  ["lid", 35, "const open=50;", 2],
  ["lid", 80, "const open=50;", 2],
])(
  "keeps every %s cylinder pinned at both ends at %i degrees",
  { timeout: scriptLimits.ms },
  async (_sample, open, line, count) => {
    const script = scriptsOf("archetype-linkage").find((each) => each.includes(line))!
    const { props } = await sound(changed(script, line, line.replace(/\d+/, String(open))))
    const named = new Map(props.parts.map((part) => [part.name, part]))
    const rods = props.parts.filter((part) => part.name.endsWith(" rod"))
    expect(rods).toHaveLength(count)
    for (const rod of rods) {
      const ram = rod.name.slice(0, -" rod".length)
      const top = named.get(`${ram} rod pin`)!
      const bottom = named.get(`${ram} base pin`)!
      const barrel = named.get(`${ram} barrel`)!
      const [x, z] = endOf(rod, 1)
      expect(Math.hypot(x! - top.at[0]!, z! - top.at[2]!)).toBeLessThan(0.05)
      const [bx, bz] = endOf(barrel, -1)
      expect(Math.hypot(bx! - bottom.at[0]!, bz! - bottom.at[2]!)).toBeLessThan(0.05)
    }
  },
)
