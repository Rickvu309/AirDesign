import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `machine-archetypes${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "machine-archetypes", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

const scriptsOf = (name: string) =>
  [...guide(name, "deck")!.markdown.matchAll(/\n```\n([\s\S]*?)\n```/g)].map((found) => found[1]!)
const scriptOf = (name: string, marker?: string) =>
  scriptsOf(name).find((script) => marker === undefined || script.includes(marker))!

type Props = {
  parts: { name: string; at: number[]; rotate: number[]; shape: Record<string, unknown> }[]
  pins: { label: string }[]
  groups?: { name: string; apart: number[] }[]
  studio: { section?: { whole: string[] } }
}

async function drawn(name: string, from?: string, to?: string) {
  const shown = scriptOf(name, from)
  expect(shown).toBeDefined()
  const send = await newDeck()
  const made = await send(from === undefined ? shown : shown.replace(from, to!))
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const read = await send(`
    const figure = get({target:${JSON.stringify(made.fields.result)}});
    [figure.origin.props, figure.nodes.map(node => node.text).filter(Boolean).sort()]
  `)
  expect(read.ok, JSON.stringify(read.fields).slice(0, 900)).toBe(true)
  const [props, visible] = read.fields.result as [Props, string[]]
  return { props, visible: visible.map((text) => text.replace(/ /g, " ")) }
}

const archetypes = ["archetype-cutaway", "archetype-exploded", "archetype-linkage"]

it("sends a reader with no recipe from the studio page to each machine archetype", () => {
  const studio = guide("studio", "deck")!.markdown
  for (const name of archetypes) {
    expect(studio).toContain(`\`${name}\``)
    expect(guide(name, "deck")?.listed).toBe(false)
    expect(guide(name, "deck")?.files[0]?.size).toBeLessThanOrEqual(12_000)
  }
  expect(guide("products", "deck")!.markdown).toContain("`archetype-exploded`")
  expect(guide("mechanisms", "deck")!.markdown).toContain("`archetype-cutaway`")
  expect(guide("mechanisms", "deck")!.markdown).toContain("`archetype-linkage`")
  expect(guide("products", "deck")!.markdown).toContain("`archetype-linkage`")
})

it.each(archetypes)("draws every label in the %s archetype", { timeout: scriptLimits.ms }, async (name) => {
  const { props, visible } = await drawn(name)
  const labels = props.pins.map((pin) => pin.label).sort()
  expect(labels.length).toBeGreaterThanOrEqual(5)
  expect(visible).toEqual(labels)
})

it(
  "cuts only the casing of the cutaway and keeps the drive train whole",
  { timeout: 2 * scriptLimits.ms },
  async () => {
    const { props } = await drawn("archetype-cutaway")
    const whole = props.studio.section!.whole
    expect(whole).toEqual(expect.arrayContaining(["Armature", "Drive shaft", "Sun gear 1", "Planet 3 at 90"]))
    expect(whole).not.toContain("Motor housing")
    expect(whole).not.toContain("Ring gear 2")
    const ghost = await drawn("archetype-cutaway", "const cut=true;", "const cut=false;")
    expect(ghost.props.studio.section).toBeUndefined()
    const four = await drawn("archetype-cutaway", "const stages=3;", "const stages=4;")
    expect(four.props.parts.filter((part) => part.name.startsWith("Sun gear"))).toHaveLength(4)
    expect(four.visible).toContain("4 planetary stages multiply torque 625 times")
  },
)

it(
  "opens the exploded layers along one axis and closes them at apart 0",
  { timeout: 2 * scriptLimits.ms },
  async () => {
    const { props } = await drawn("archetype-exploded")
    const travel = props.groups!.map((group) => group.apart[0]!)
    expect(travel).toEqual([...travel].sort((a, b) => a - b))
    expect(new Set(travel).size).toBe(travel.length)
    const wider = await drawn("archetype-exploded", "const gap=60;", "const gap=66;")
    expect(wider.props.groups!.at(-1)!.apart[0]).toBeGreaterThan(props.groups!.at(-1)!.apart[0]!)
  },
)

const endOf = (part: Props["parts"][number], sign: number) => {
  const half = (part.shape.height as number) / 2
  const turn = (part.rotate[1]! * Math.PI) / 180
  return [part.at[0]! + sign * half * Math.sin(turn), part.at[2]! + sign * half * Math.cos(turn)]
}

it("opens the linkage page with the short lid script and keeps the drawbridge below it", () => {
  const [first, second] = scriptsOf("archetype-linkage")
  expect(first).toContain("const lid=hinge(pivot,open);")
  expect(second).toContain("const open=55;")
  expect(guide("archetype-linkage", "deck")!.description).toMatch(/\blid\b.*\bpedal\b/)
})

it("draws every label in the drawbridge linkage", { timeout: scriptLimits.ms }, async () => {
  const { props, visible } = await drawn("archetype-linkage", "const open=55;", "const open=55;")
  expect(visible).toEqual(props.pins.map((pin) => pin.label).sort())
})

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
    const { props } = await drawn("archetype-linkage", line, line.replace(/\d+/, String(open)))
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
