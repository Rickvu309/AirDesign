import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `studio-pin-dot${String((calls += 1))}`

async function drawn(radius: number, more: object = {}) {
  const session = { agent: "studio-pin-dot", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const figure = {
    camera: { azimuth: 30, elevation: 25 },
    studio: {
      materials: [
        { name: "Shell", color: testTheme.colors.accent1, roughness: 0.4 },
        { name: "Light", color: testTheme.colors.accent5, roughness: 0.4 },
      ],
    },
    parts: [
      { name: "Case", material: "Shell", shape: { kind: "box", size: [60, 30, 40] } },
      { name: "Status light", material: "Light", shape: { kind: "sphere", radius }, at: [0, 0, 20], ...more },
    ],
    pins: [
      { on: "Case", label: "Case" },
      { on: "Status light", label: "Charge light" },
    ],
  }
  const script = `const s = insert({ kind: "slide" })
const v = variables({})
insert({ kind: "block", block: "figure", parent: s, box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(figure)} })`
  const answer = await callTool(
    "airdesign_execute",
    { deck: created.fields.deck, script },
    { ...session, once: next() },
    host,
  )
  expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
  return JSON.stringify(answer.fields.problems)
}

describe("a pin on a part its dot covers", () => {
  it("is reported with the scale that clears the dot and its ring", { timeout: 2 * scriptLimits.ms }, async () => {
    const small = await drawn(0.6)
    expect(small).toContain("figure-pin-off")
    expect(small).toContain("Status light")
    expect(small).toMatch(/Scale \\"Status light\\" by \d/)
    expect(await drawn(2)).not.toContain("figure-pin-off")
  })

  it("leaves a repeated part alone when its dot covers only one copy", { timeout: scriptLimits.ms }, async () => {
    expect(await drawn(0.6, { at: [10, 0, 20], repeat: { count: 12, turn: 30 } })).not.toContain("figure-pin-off")
  })
})
