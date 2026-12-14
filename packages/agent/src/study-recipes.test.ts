import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const index = guide("study")?.markdown ?? ""
const airMode = guide("air-mode")?.markdown ?? ""
const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `study-recipes${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "study-recipes", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

const recipes = [
  "leaf",
  "plant-cell",
  "neuron",
  "dna",
  "nephron",
  "subduction",
  "earth-layers",
  "atom",
  "lens",
  "circuit",
  "salt",
  "sarcomere",
  "chloroplast",
  "water-cycle",
  "meander",
  "sound",
  "digestion",
]

it.each(recipes)("draws every label in the %s study recipe", { timeout: scriptLimits.ms }, async (model) => {
  const name = `study-${model}`
  expect(index).toContain(`\`${name}\``)
  expect(airMode).toContain(`\`${name}\``)
  const page = guide(name)
  expect(page?.listed).toBe(false)
  expect(page?.files[0]?.size).toBeLessThanOrEqual(12_000)
  const script = /\n```\n([\s\S]*?)\n```/.exec(page!.markdown)?.[1]
  expect(script).toBeDefined()
  const send = await newDeck()
  const made = await send(script!)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  expect(made.fields.problems).toEqual([])
  const saved = await send(`
    const figure = get({target:${JSON.stringify(made.fields.result)}});
    const marks = (figure.origin.props.studio.dimensions ?? []).map(mark => mark.value + " " + mark.unit);
    const labels = [...figure.origin.props.pins.map(pin => pin.label), ...marks];
    [labels.sort(), figure.nodes.map(node => node.text).filter(Boolean).sort()]
  `)
  expect(saved.ok, JSON.stringify(saved.fields).slice(0, 900)).toBe(true)
  const [labels, visible] = saved.fields.result as string[][]
  expect(labels!.length).toBeGreaterThanOrEqual(4)
  const drawn = visible!.map((text) => text.replace(/\\(.)/g, "$1").replace(/\u00a0/g, " "))
  expect(drawn).toEqual(labels)
})

it("places the lens image where the thin lens equation puts it", { timeout: 2 * scriptLimits.ms }, async () => {
  const image = async (u: number) => {
    const script = /\n```\n([\s\S]*?)\n```/
      .exec(guide("study-lens")!.markdown)![1]!
      .replace("u = 75", `u = ${String(u)}`)
    const send = await newDeck()
    const made = await send(script)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    const parts = await send(`get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts`)
    return (parts.fields.result as { name: string; shape: { points: number[][] } }[]).find(
      (part) => part.name === "Image",
    )!.shape.points
  }
  expect((await image(75))[0]![0]).toBeCloseTo(50, 6)
  expect((await image(60))[0]![0]).toBeCloseTo(60, 6)
})

it("pairs every base in the DNA recipe with its partner", { timeout: scriptLimits.ms }, async () => {
  const script = /\n```\n([\s\S]*?)\n```/.exec(guide("study-dna")!.markdown)![1]!
  const send = await newDeck()
  const made = await send(script)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  const parts = await send(`get({target:${JSON.stringify(made.fields.result)}}).origin.props.parts`)
  const bases = (parts.fields.result as { material: string }[])
    .map((part) => part.material)
    .filter((material) => ["adenine", "thymine", "guanine", "cytosine"].includes(material))
  const count = (material: string) => bases.filter((each) => each === material).length
  expect(bases.length).toBe(36)
  expect(count("adenine")).toBe(count("thymine"))
  expect(count("guanine")).toBe(count("cytosine"))
})
