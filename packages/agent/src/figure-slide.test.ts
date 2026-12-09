import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const host: DeckHost = {
  ...memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom),
  screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, "QUFB"])),
}
let calls = 0
const next = () => `figure-slide${String((calls += 1))}`

async function run(script: string) {
  const session = { agent: "figure-slide", mint: next }
  const created = await callTool("airdesign_execute", { script: 'createDeck({ format: "wide" })' }, session, host)
  expect(created.ok, JSON.stringify(created.fields)).toBe(true)
  return callTool("airdesign_execute", { deck: created.fields.deck, script }, { ...session, once: next() }, host)
}

const tower = JSON.stringify({
  camera: { azimuth: 40, elevation: 30 },
  parts: [
    { name: "Base", kind: "box", tone: "base", at: [-40, -40, 0], size: [80, 80, 6] },
    { name: "Mast", kind: "cylinder", tone: "structure", at: [0, 0, 6], radius: 8, height: 300 },
    { name: "Cab", kind: "box", tone: "lit", at: [-20, -20, 306], size: [40, 40, 30] },
  ],
  pins: [
    { on: "Cab", label: "Cab" },
    { on: "Mast", label: "Mast carries the load" },
    { on: "Base", label: "Base" },
  ],
})

const slideWith = (before: string, figure: string) => `
const v = variables({})
const s = insert({ kind: "slide" })
${before}
const f = insert({ kind: "block", block: "figure", parent: s, ...${tower}, ${figure} })
;const read = get({ target: f })
const drawn = Math.max(...read.nodes.filter((n) => n.id !== f && n.box !== undefined).map((n) => n.box.y + n.box.h))
;({ box: read.box, drawn, body: [v["layout.margin.side"], v["layout.region.body.y"], v["layout.region.body.w"], v["layout.region.body.h"]] })
`
const title = `insert({ parent: s, kind: "text", textStyle: "title", text: "A tall mast holds the cab up", box: { x: v["layout.margin.side"], y: v["layout.region.title.y"], w: v["layout.region.body.w"], h: 120 } })`

type Read = {
  readonly box: doom.Props["box"]
  readonly drawn: number
  readonly body: readonly [number, number, number, number]
}

describe("a figure placed with no box takes the slide's content area", () => {
  it("fills the body under the slide's title", async () => {
    const answer = await run(slideWith(title, ""))
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { box, drawn, body } = answer.fields.result as Read
    const [x, y, w, h] = body
    expect(box.x).toBe(x)
    expect(box.y).toBe(y)
    expect(box.w).toBe(w)
    expect(box.h).toBeGreaterThanOrEqual(h - 1)
    expect(box.h).toBeLessThanOrEqual(h + 1)
    expect(drawn).toBeGreaterThanOrEqual(h - 1)
    expect(drawn).toBeLessThanOrEqual(box.h + 1)
  })

  it("scales the drawing into a free area that a header and words above it leave short, and never refuses on height", async () => {
    const notes = `insert({ parent: s, kind: "text", textStyle: "body", text: "Notes", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"], w: v["layout.region.body.w"], h: 420 } })`
    const answer = await run(
      slideWith(
        `${title}\n${notes}`,
        'title: "A tall mast holds the cab up", subtitle: "The cab rides at the top of a mast"',
      ),
    )
    expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
    const { box, drawn, body } = answer.fields.result as Read
    expect(box.y + box.h).toBeLessThanOrEqual(body[1] + body[3] + 1)
    expect(box.y).toBeGreaterThan(body[1])
    expect(box.h).toBeLessThan(body[3])
    expect(drawn).toBeLessThanOrEqual(box.h + 1)
  })
})
