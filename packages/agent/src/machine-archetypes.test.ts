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

const scriptOf = (name: string) => /\n```\n([\s\S]*?)\n```/.exec(guide(name)!.markdown)![1]!

type Props = {
  parts: { name: string; at: number[]; shape: Record<string, unknown> }[]
  pins: { label: string }[]
  groups?: { name: string; apart: number[] }[]
  studio: { section?: { whole: string[] } }
}

async function drawn(name: string, from?: string, to?: string) {
  const shown = scriptOf(name)
  if (from !== undefined) expect(shown).toContain(from)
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

const archetypes = ["archetype-cutaway", "archetype-exploded"]

it("sends a reader with no recipe from the studio page to each machine archetype", () => {
  const studio = guide("studio")!.markdown
  for (const name of archetypes) {
    expect(studio).toContain(`\`${name}\``)
    expect(guide(name)?.listed).toBe(false)
    expect(guide(name)?.files[0]?.size).toBeLessThanOrEqual(12_000)
  }
  expect(guide("products")!.markdown).toContain("`archetype-exploded`")
  expect(guide("mechanisms")!.markdown).toContain("`archetype-cutaway`")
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
