import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "./budget.js"
import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `studio-hidden-pin-moves${String((calls += 1))}`

type Said = { readonly code: string; readonly says: string }

const figure = {
  camera: { azimuth: 35, elevation: 25 },
  studio: { materials: [{ name: "Shell", color: testTheme.colors.accent1, roughness: 0.4 }] },
  parts: [
    { name: "Housing", material: "Shell", shape: { kind: "box", size: [60, 60, 40] }, at: [0, 0, 20] },
    { name: "Rotor", material: "Shell", shape: { kind: "cylinder", radius: 8, height: 10 }, at: [0, 0, 20] },
  ],
  pins: [
    { on: "Housing", label: "Housing" },
    { on: "Rotor", label: "Rotor spins inside" },
  ],
}

describe("a pin on a part that shows nowhere", () => {
  it("keeps its label, puts the dot on the part in front and says so", { timeout: 2 * scriptLimits.ms }, async () => {
    const session = { agent: "studio-hidden-pin-moves", mint: next }
    const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
    const answer = await callTool(
      "airdesign_execute",
      {
        deck: created.fields.deck,
        script: `const s = insert({ kind: "slide" })
const v = variables({})
insert({ kind: "block", block: "figure", parent: s, box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: v["layout.region.body.h"] }, ...${JSON.stringify(figure)} })
get({ target: s }).layers`,
      },
      { ...session, once: next() },
      host,
    )
    expect(answer.ok, JSON.stringify(answer.fields).slice(0, 600)).toBe(true)
    const fields = answer.fields as { readonly result: string; readonly problems?: readonly Said[] }
    expect(fields.result).toContain('name="Label: Rotor"')
    expect(fields.result).toContain('name="Point: Rotor"')
    const said = (fields.problems ?? []).filter(
      ({ code, says }) => code === "figure-pin-off" && says.includes('"Rotor"'),
    )
    expect(said.map(({ says }) => says).join(" ")).toMatch(/dot (moved to|sits on) "Housing", in front of it/)
  })
})
