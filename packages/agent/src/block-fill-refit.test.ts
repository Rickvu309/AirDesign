import * as doom from "@airdesign/doom"
import { style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "fill", mint: () => `fill-${String(++calls)}` }
  const call = (tool: string, args: Record<string, unknown>) => {
    session.once = `call-${String(++calls)}`
    return callTool(tool, args, session, host)
  }
  return {
    execute: (script: string, deck?: unknown) =>
      call("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }),
    undo: (deck: unknown, runId: unknown) => call("airdesign_undo_run", { deck, runId }),
    saved: () => [...host.decks.values()][0]!,
  }
}

const estimate = doom.measureWith({})

function drawnBlock(fold: doom.Doom, id: doom.NodeId) {
  const slide = doom.slidesOf(fold)[0]!.id
  const root = doom.resolveSlide(fold, slide, estimate).find((layer) => layer.id === id)!
  const lowest = (node: doom.Resolved, top: number): number =>
    Math.max(top + node.box.h, ...node.children.map((child) => lowest(child, top + child.box.y)))
  return { h: root.box.h, reach: Math.max(...root.children.map((child) => lowest(child, child.box.y))) }
}

const subtree = (fold: doom.Doom, id: doom.NodeId) =>
  [fold.nodes.get(id)!, ...doom.descendantsOf(fold, id)].map(({ rev: _rev, ...node }) => JSON.stringify(node))

const placed = (h: number) =>
  `insert({ kind: "block", block: "takeaways", parent: get().slides[0], box: { x: 120, y: 280, w: 1680, h: ${String(h)} } })`

describe("a block refits when its box changes height", () => {
  it.each([600, 900])("refits to an update with a box %i px tall, and undo brings back the exact block", async (h) => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const id = (await by.execute(placed(680), deck)).fields.result as doom.NodeId
    const before = subtree(by.saved(), id)
    expect(drawnBlock(by.saved(), id).h).toBe(680)
    const resized = await by.execute(`update({ target: "${id}", box: { h: ${String(h)} } })`, deck)
    expect(resized.fields).toMatchObject({ ok: true })
    const after = drawnBlock(by.saved(), id)
    expect(after.h).toBe(h)
    expect(after.reach).toBeLessThanOrEqual(h + 1)
    expect((await by.undo(deck, resized.fields.runId)).fields).toMatchObject({ ok: true })
    expect(subtree(by.saved(), id)).toEqual(before)
  })

  it.each(["options-table", "next-steps", "card-grid"])(
    "refits a filled %s to a narrower box, so its rows stay inside it",
    async (name) => {
      const by = agent()
      const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
      const id = (
        await by.execute(
          `insert({ kind: "block", block: "${name}", parent: get().slides[0], box: { x: 120, y: 280, w: 1680, h: 680 } })`,
          deck,
        )
      ).fields.result as doom.NodeId
      const before = subtree(by.saved(), id)
      const narrowed = await by.execute(`update({ target: "${id}", box: { w: 1200 } })`, deck)
      expect(narrowed.fields).toMatchObject({ ok: true })
      const after = drawnBlock(by.saved(), id)
      expect(after.reach).toBeLessThanOrEqual(after.h + 1)
      expect(after.h).toBeGreaterThanOrEqual(680)
      expect((await by.undo(deck, narrowed.fields.runId)).fields).toMatchObject({ ok: true })
      expect(subtree(by.saved(), id)).toEqual(before)
    },
  )

  it("keeps a block filled through a style switch", async () => {
    const by = agent()
    const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
    const id = (await by.execute(placed(680), deck)).fields.result as doom.NodeId
    expect((await by.execute('variables({ style: "midnight" })', deck)).fields).toMatchObject({ ok: true })
    const after = drawnBlock(by.saved(), id)
    expect(after.h).toBe(680)
    expect(after.reach).toBeLessThanOrEqual(681)
  })
})
