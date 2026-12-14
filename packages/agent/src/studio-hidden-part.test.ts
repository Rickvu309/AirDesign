import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `studio-hidden-part${String((calls += 1))}`

type Said = { readonly code: string; readonly says: string; readonly node?: string }

const figureOf = (latch: readonly number[]) => ({
  camera: { azimuth: 35, elevation: 25 },
  studio: {
    materials: [
      { name: "Shell", color: testTheme.colors.accent1, roughness: 0.4 },
      { name: "Light", color: testTheme.colors.accent5, roughness: 0.4 },
    ],
  },
  parts: [
    { name: "Base", material: "Shell", shape: { kind: "box", size: [80, 80, 4] }, at: [0, 0, 2] },
    { name: "Plate", material: "Shell", shape: { kind: "box", size: [4, 60, 40] }, at: [0, 0, 24] },
    { name: "Latch", material: "Light", shape: { kind: "box", size: [6, 6, 6] }, at: latch },
  ],
  pins: [
    { on: "Plate", label: "Plate" },
    { on: "Latch", label: "Latch" },
  ],
})

async function deck() {
  const session = { agent: "studio-hidden-part", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  return async (script: string) => {
    const answer = await callTool(
      "airdesign_execute",
      { deck: created.fields.deck, script },
      { ...session, once: next() },
      host,
    )
    expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
    return answer.fields as { readonly result: unknown; readonly problems?: readonly Said[] }
  }
}

async function drawn(latch: readonly number[]) {
  const send = await deck()
  const made = await send(`const s = insert({ kind: "slide" })
const v = variables({})
insert({ kind: "block", block: "figure", parent: s, box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(figureOf(latch))} })`)
  const hidden = (fields: { readonly problems?: readonly Said[] }) =>
    (fields.problems ?? []).filter(({ code, says }) => code === "figure-pin-off" && says.includes('"Latch"'))
  return { send, made, hidden }
}

const behind = [-10, 0, 7]

describe("a pin on a part another part hides", () => {
  it("names the part, what hides it and a cut that shows it", { timeout: 2 * scriptLimits.ms }, async () => {
    const { send, made, hidden } = await drawn(behind)
    const [said] = hidden(made)
    expect(said?.says).toMatch(/of "Latch" shows from this camera: "Plate" hides the rest/)
    const section = /studio\.section (\{.+?\}) \("Latch" then shows/.exec(said!.says)?.[1]
    expect(section).toBeDefined()
    const figure = figureOf(behind)
    const cut = await send(
      `update({ target: "${said!.node!}", props: { studio: ${JSON.stringify({ ...figure.studio, section: JSON.parse(section!) })} } })`,
    )
    expect(hidden(cut)).toEqual([])
  })

  it("names a ghost plate before glass or a cut", { timeout: 2 * scriptLimits.ms }, async () => {
    const { send, made, hidden } = await drawn(behind)
    const [said] = hidden(made)
    const ghostAt = said?.says.indexOf('finish:"ghost"') ?? -1
    const glassAt = said?.says.indexOf('finish:"glass"') ?? -1
    const cutAt = said?.says.indexOf("studio.section") ?? -1
    expect(ghostAt).toBeGreaterThan(-1)
    expect(ghostAt).toBeLessThan(glassAt)
    expect(ghostAt).toBeLessThan(cutAt)
    const figure = figureOf(behind)
    const ghost = await send(
      `update({ target: "${said!.node!}", props: { studio: ${JSON.stringify({ materials: [...figure.studio.materials, { name: "Veil", finish: "ghost" }] })}, parts: ${JSON.stringify(figure.parts.map((part) => (part.name === "Plate" ? { ...part, material: "Veil" } : part)))} } })`,
    )
    expect(hidden(ghost)).toEqual([])
  })

  it("names a glass plate that shows it", { timeout: 2 * scriptLimits.ms }, async () => {
    const { send, made, hidden } = await drawn(behind)
    const [said] = hidden(made)
    expect(said?.says).toContain('give "Plate" a material of its own with finish:"glass"')
    const figure = figureOf(behind)
    const glass = await send(
      `update({ target: "${said!.node!}", props: { studio: ${JSON.stringify({ materials: [...figure.studio.materials, { name: "Clear", finish: "glass" }] })}, parts: ${JSON.stringify(figure.parts.map((part) => (part.name === "Plate" ? { ...part, material: "Clear" } : part)))} } })`,
    )
    expect(hidden(glass)).toEqual([])
  })

  it("stays quiet when the part stands clear of the plate", { timeout: scriptLimits.ms }, async () => {
    const { made, hidden } = await drawn([20, 20, 7])
    expect(hidden(made)).toEqual([])
  })
})
