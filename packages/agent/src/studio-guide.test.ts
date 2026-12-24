import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const page = (name: string) => `${guide(name, "deck")?.markdown ?? ""}\n`
const studio = page("studio")
const fenced = (markdown: string, heading: string) =>
  /\n```\n([\s\S]*?)\n```\n/.exec(markdown.split(heading)[1] ?? "")?.[1]
const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `studio-guide${String((calls += 1))}`

async function newDeck() {
  const session = { agent: "studio-guide", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return (script: string) =>
    callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

async function made(script: string | undefined) {
  expect(script).toBeDefined()
  const send = await newDeck()
  const answer = await send(script!)
  expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
  expect(answer.fields.problems).toEqual([])
  return (read: string) => send(`const target = ${JSON.stringify(answer.fields.result)};\n${read}`)
}

describe("the studio guide pages", () => {
  it("names each studio problem code on the studio page", () => {
    for (const code of [
      "figure-floating",
      "figure-buried",
      "figure-poking",
      "figure-arrow-buried",
      "drawing-small",
      "figure-pin-off",
      "figure-view-blocked",
    ])
      expect(studio).toContain(`\`${code}\`: `)
  })

  it(
    "closes in on the bearing's balls with the studio page's lens example",
    { timeout: 3 * scriptLimits.ms },
    async () => {
      const read = await made(fenced(studio, "## Draw a detailed component"))
      const answer = await read(`${fenced(studio, "## Frame and check")!}\n;get({target}).origin.props.camera`)
      expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
      expect(answer.fields.problems).toEqual([])
      expect(answer.fields.result).toEqual({
        azimuth: 35,
        elevation: 42,
        lens: 85,
        target: "Balls",
        aperture: 4,
        focus: "Balls",
      })
    },
  )

  it(
    "dimensions the cut sleeve from the explain page and keeps the uncut shaft",
    { timeout: scriptLimits.ms },
    async () => {
      const read = await made(fenced(page("studio-explain"), "## Dimension and cut"))
      const saved = await read(`[get().layers.includes("Ø40 mm"),get({target}).origin.props.studio.section.whole]`)
      expect(saved.fields.result, JSON.stringify(saved.fields).slice(0, 600)).toEqual([true, ["Shaft"]])
    },
  )

  it("lays out the finish board from the materials page", { timeout: scriptLimits.ms }, async () => {
    const read = await made(fenced(page("studio-materials"), "## Interior finishes"))
    const saved = await read("get({target}).origin.props.studio.materials.map(m=>m.pattern?.kind??m.name)")
    expect(saved.fields.result, JSON.stringify(saved.fields).slice(0, 600)).toEqual([
      "planks",
      "tile",
      "zellige",
      "wood",
      "concrete",
      "terrazzo",
      "quartz",
      "fluted",
      "Board",
    ])
  })

  it("imports the wedge from the shapes page as one studio part", { timeout: scriptLimits.ms }, async () => {
    const read = await made(fenced(page("studio-shapes"), "## Import a model"))
    const saved = await read("get({target}).origin.props.parts.map(p=>[p.name,p.shape.kind])")
    expect(saved.fields.result, JSON.stringify(saved.fields).slice(0, 600)).toEqual([["Wedge", "mesh"]])
  })
})
