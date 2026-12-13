import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const studio = guide("studio")?.markdown ?? ""
const index = guide("mechanisms")?.markdown ?? ""
const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `mechanism-recipes${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "mechanism-recipes", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

const recipes = ["differential", "gearbox", "engine", "pump", "turbofan", "brake", "bearing"]

it.each(recipes)("draws every label in the %s mechanism recipe", { timeout: scriptLimits.ms }, async (model) => {
  const name = `mechanism-${model}`
  expect(studio).toContain("`mechanisms`")
  expect(index).toContain(name)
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
    const labels = figure.origin.props.pins.map(pin => pin.label);
    [labels.sort(), figure.nodes.map(node => node.text).filter(Boolean).sort()]
  `)
  expect(saved.ok, JSON.stringify(saved.fields).slice(0, 900)).toBe(true)
  const [labels, visible] = saved.fields.result as string[][]
  expect(labels!.length).toBeGreaterThanOrEqual(3)
  expect(visible).toEqual(labels)
})

it("moves the parts together when a recipe's named number changes", { timeout: 2 * scriptLimits.ms }, async () => {
  const read = async (model: string, from: string, to: string) => {
    const script = /\n```\n([\s\S]*?)\n```/.exec(guide(`mechanism-${model}`)!.markdown)![1]!.replace(from, to)
    const send = await newDeck()
    const made = await send(script)
    expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
    const props = await send(`get({target:${JSON.stringify(made.fields.result)}}).origin.props`)
    return props.fields.result as {
      parts: { name: string; material: string; at: number[]; shape: Record<string, unknown> }[]
    }
  }
  const part = (props: Awaited<ReturnType<typeof read>>, name: string) =>
    props.parts.find((each) => each.name === name)!
  const top = await read("engine", "const crank=90;", "const crank=0;")
  const bottom = await read("engine", "const crank=90;", "const crank=180;")
  expect(part(top, "Piston").at[2]! - part(bottom, "Piston").at[2]!).toBeCloseTo(80, 3)
  const fired = await read("engine", "const crank=90;", "const crank=360;")
  const exhaust = await read("engine", "const crank=90;", "const crank=630;")
  expect(part(exhaust, "Exhaust valve").at[2]).toBeLessThan(part(fired, "Exhaust valve").at[2]!)
  expect(part(exhaust, "Intake valve").at[2]).toBe(part(fired, "Intake valve").at[2])
  const second = await read("gearbox", "const gear = 2;", "const gear = 3;")
  expect(part(second, "Sleeve 2").at[0]).toBe(-66)
  expect(part(second, "Gear 3 on output").material).toBe("Engaged")
})
