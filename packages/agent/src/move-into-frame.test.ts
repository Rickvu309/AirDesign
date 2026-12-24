import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const start = () => doom.doomFromTree({ theme: testTheme, slides: [{ name: "Ad", children: [] }] }).doom

const prelude = `
  const s = get().slides[0]
  const at = (id) => { const { x, y, w, h } = get({ target: id }).box; return [x, y, w, h] }
  const rect = (parent, x, y, more = {}) => insert({ parent, kind: "shape", shape: "rect", fill: "accent1", box: { x, y, w: 100, h: 80 }, ...more })
  const frame = (more = {}) => insert({ parent: s, kind: "frame", clip: true, box: { x: 600, y: 300, w: 500, h: 400 }, ...more })
  const kids = (id) => get({ target: id }).children
`

async function ad() {
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
  let calls = 0
  const run = async (tool: string, fields: object) => {
    calls += 1
    const session: Session = { agent: "aira", once: `call${String(calls)}`, mint: () => "minted" }
    return callTool(tool, fields, session, host)
  }
  const made = await run("airdesign_execute", { script: "createDeck()" })
  const { deck } = made.fields as { deck: string }
  const script = async (words: string) => {
    const { ok, fields } = await run("airdesign_execute", { deck, script: `${prelude}\n${words}` })
    return { ok, fields: fields as { readonly result?: unknown; readonly note?: string }, said: JSON.stringify(fields) }
  }
  const result = async (words: string) => {
    const { ok, fields, said } = await script(words)
    expect(ok, said).toBe(true)
    return fields.result
  }
  return { script, result, fold: () => [...decks.decks.values()][0]! }
}

describe("move into a frame", () => {
  it("places one layer at a box counted from the frame", async () => {
    const { result } = await ad()
    expect(
      await result(`
        const f = frame(); const a = rect(s, 40, 50)
        move({ target: a, parent: f, box: { x: -20, y: 30 } })
        ;[kids(f).length, at(a)]`),
    ).toEqual([1, [-20, 30, 100, 80]])
  })

  it("keeps the side a box leaves out where it was on the page", async () => {
    const { result } = await ad()
    expect(
      await result(`
        const f = frame(); const a = rect(s, 640, 50)
        move({ target: a, parent: f, box: { y: 30 } })
        ;at(a)`),
    ).toEqual([40, 30, 100, 80])
  })

  it("places several layers as one group, in the order they had, after the sibling named", async () => {
    const { result } = await ad()
    expect(
      await result(`
        const f = frame(); const low = rect(f, 0, 0); const top = rect(f, 5, 5)
        const a = rect(s, 40, 50); const b = rect(s, 240, 150)
        move({ targets: [b, a], parent: f, after: low, box: { x: 10, y: 20 } })
        ;[kids(f).map((id) => [low, a, b, top].indexOf(id)), at(a), at(b)]`),
    ).toEqual([
      [0, 1, 2, 3],
      [10, 20, 100, 80],
      [210, 120, 100, 80],
    ])
  })

  it("keeps several layers where they were on the page with no box, and puts them first with after null", async () => {
    const { result } = await ad()
    expect(
      await result(`
        const f = frame(); const held = rect(f, 0, 0)
        const a = rect(s, 640, 350); const b = rect(s, 700, 420)
        move({ targets: [a, b], parent: f, after: null })
        ;[kids(f).map((id) => [a, b, held].indexOf(id)), at(a), at(b)]`),
    ).toEqual([
      [0, 1, 2],
      [40, 50, 100, 80],
      [100, 120, 100, 80],
    ])
  })

  it("counts a box from a nested frame, not from the slide", async () => {
    const { result } = await ad()
    expect(
      await result(`
        const f = frame(); const inner = insert({ parent: f, kind: "frame", box: { x: 50, y: 60, w: 300, h: 200 } })
        const a = rect(s, 700, 400); const b = rect(f, 0, 0)
        move({ targets: [a, b], parent: inner })
        const kept = [at(a), at(b)]
        move({ targets: [a, b], parent: inner, box: { x: 0, y: 0 } })
        ;[kept, at(a), at(b)]`),
    ).toEqual([
      [
        [50, 40, 100, 80],
        [-50, -60, 100, 80],
      ],
      [100, 100, 100, 80],
      [0, 0, 100, 80],
    ])
  })

  it("orders several layers in a row, which places them itself", async () => {
    const { result } = await ad()
    expect(
      await result(`
        const f = frame({ layout: "row", gap: 10, padding: 0 }); const one = rect(f, 0, 0)
        const a = rect(s, 40, 50); const b = rect(s, 240, 150)
        move({ targets: [a, b], parent: f, after: null })
        move({ targets: [b], parent: f, after: null })
        ;[kids(f).map((id) => [a, b, one].indexOf(id)), at(b), at(a), at(one)]`),
    ).toEqual([
      [1, 0, 2],
      [0, 0, 100, 80],
      [110, 0, 100, 80],
      [220, 0, 100, 80],
    ])
  })

  it("refuses a place in a frame whose layout places its layers, and says what to do", async () => {
    const { script } = await ad()
    const { ok, said } = await script(`
      const f = frame({ layout: "row" }); const a = rect(s, 40, 50)
      move({ target: a, parent: f, box: { x: 0, y: 0 } })`)
    expect(ok).toBe(false)
    expect(said).toContain("Leave x and y out: this frame's layout places its layers. Order them with after.")
  })

  it("refuses a frame moved into itself or into a frame it holds", async () => {
    const { script } = await ad()
    for (const parent of ["f", "inner"]) {
      const { ok, said } = await script(`
        const f = frame(); const inner = insert({ parent: f, kind: "frame", box: { x: 0, y: 0, w: 90, h: 90 } })
        const a = rect(s, 40, 50)
        move({ targets: [a, f], parent: ${parent}, box: { x: 0, y: 0 } })`)
      expect(ok).toBe(false)
      expect(said).toContain("moves a layer into itself or into a layer that cannot hold it")
    }
  })

  it("names parent when it is neither a frame nor a slide", async () => {
    const { script } = await ad()
    const { ok, said } = await script(`
      const a = rect(s, 40, 50); const b = rect(s, 240, 50)
      move({ target: a, parent: b, box: { x: 0, y: 0 } })`)
    expect(ok).toBe(false)
    expect(said).toContain("parent")
    expect(said).toContain("A slide or a frame.")
  })
})
