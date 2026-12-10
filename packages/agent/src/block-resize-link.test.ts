import * as doom from "@airdesign/doom"
import { startRules, style, variablesOf } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})

function agent() {
  const host = memoryDecks(
    () => doom.doomFromTree({ theme: style("consulting")!.theme, slides: [{ children: [] }] }).doom,
  )
  let calls = 0
  const session: Session = { agent: "resize", mint: () => `resize-${String(++calls)}` }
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

const linked = (fold: doom.Doom, id: doom.NodeId) => doom.propOf(fold.nodes.get(id), "origin") !== undefined

function drawn(fold: doom.Doom, id: doom.NodeId) {
  const slide = doom.slidesOf(fold)[0]!.id
  return doom.resolveSlide(fold, slide, estimate).find((layer) => layer.id === id)!.box
}

const marksAgree = (fold: doom.Doom, id: doom.NodeId) => {
  const node = fold.nodes.get(id)
  const bound = doom.propOf(node, "bound") ?? {}
  const hand = (doom.propOf(node, "hand") ?? {}) as Readonly<Record<string, unknown>>
  return Object.keys(hand).every((field) => !(field in bound))
}

const subtree = (fold: doom.Doom, id: doom.NodeId) =>
  [fold.nodes.get(id)!, ...doom.descendantsOf(fold, id)].map(({ rev: _rev, ...node }) => JSON.stringify(node))

async function placed(name: string) {
  const by = agent()
  const { deck } = (await by.execute('createDeck({ style: "consulting" })')).fields
  const id = (await by.execute(`insert({ kind: "block", block: "${name}", parent: get().slides[0] })`, deck)).fields
    .result as doom.NodeId
  const box = doom.propOf(by.saved().nodes.get(id), "box")!
  return { by, deck, id, w: box.w - 160 }
}

const blocks = ["slope", "column", "table", "flowchart", "card-grid", "figure"]

describe("a block placed with no box stays a block when an agent resizes the whole of it", () => {
  it.each(blocks)(
    "keeps a %s linked, draws it at the new width, and undo brings back the exact block",
    async (name) => {
      const { by, deck, id, w } = await placed(name)
      const before = subtree(by.saved(), id)
      const resized = await by.execute(`update({ target: "${id}", box: { w: ${String(w)} } })`, deck)
      expect(resized.fields).toMatchObject({ ok: true })
      expect(linked(by.saved(), id)).toBe(true)
      expect(drawn(by.saved(), id).w).toBe(w)
      expect(marksAgree(by.saved(), id)).toBe(true)
      expect((await by.undo(deck, resized.fields.runId)).fields).toMatchObject({ ok: true })
      expect(subtree(by.saved(), id)).toEqual(before)
    },
  )

  it.each(blocks)("redraws a resized %s at its new width on a data change and a style switch", async (name) => {
    const { by, deck, id, w } = await placed(name)
    expect((await by.execute(`update({ target: "${id}", box: { w: ${String(w)} } })`, deck)).fields).toMatchObject({
      ok: true,
    })
    expect((await by.execute(`update({ target: "${id}", props: {} })`, deck)).fields).toMatchObject({ ok: true })
    expect(linked(by.saved(), id)).toBe(true)
    expect(drawn(by.saved(), id).w).toBe(w)
    expect((await by.execute('variables({ style: "midnight" })', deck)).fields).toMatchObject({ ok: true })
    expect(linked(by.saved(), id)).toBe(true)
    expect(drawn(by.saved(), id).w).toBe(w)
  })
})

describe("a block keeps the variable an agent names for its own width", () => {
  it("through the next redraw, though the variable holds the width the block's own did", async () => {
    const { by, deck, id } = await placed("column")
    const { theme, size, values } = doom.deckOf(by.saved())
    const variables = variablesOf(theme, size, values)
    const held = doom.propOf(by.saved().nodes.get(id), "bound")!["box.w"]!
    const named = Object.keys(variables).find(
      (name) => name !== held && name.startsWith("layout.region.") && variables[name] === variables[held],
    )!
    expect((await by.execute(`update({ target: "${id}", box: { w: "{${named}}" } })`, deck)).fields).toMatchObject({
      ok: true,
    })
    await by.execute(`update({ target: "${id}", props: {} })`, deck)
    expect(doom.propOf(by.saved().nodes.get(id), "bound")?.["box.w"]).toBe(named)
  })
})

describe("a block placed with no box stays a block when a person drags a corner of it", () => {
  it.each(blocks)("keeps a %s linked and draws it at the new size, through the tab's undo and redo", async (name) => {
    const { by, id, w } = await placed(name)
    const fold = by.saved()
    const box = doom.propOf(fold.nodes.get(id), "box")!
    const sizing = doom.propOf(fold.nodes.get(id), "sizing") ?? { w: "fixed" as const, h: "fixed" as const }
    const drag: doom.Write[] = [
      { node: id, prop: "box", value: { ...box, w, h: box.h - 40 } },
      ...(sizing.w === "fixed" && sizing.h === "fixed"
        ? []
        : [{ node: id, prop: "sizing" as const, value: { ...sizing, w: "fixed" as const, h: "fixed" as const } }]),
    ]
    const dragged = doom.land(fold, drag, {
      author: { kind: "person", id: "tab" },
      once: "drag",
      measure: estimate,
      starts: startRules,
    })
    if (doom.isRefusal(dragged)) throw new Error(JSON.stringify(dragged))
    expect(linked(dragged.after, id)).toBe(true)
    expect(marksAgree(dragged.after, id)).toBe(true)
    expect(drawn(dragged.after, id)).toMatchObject({ w, h: box.h - 40 })
    const step = { ...dragged.edit, rev: dragged.after.rev }
    const undone = doom.undo(
      dragged.after,
      { step, before: fold },
      {
        author: { kind: "person", id: "tab" },
        once: "undo",
        measure: estimate,
        owned: new Set(),
      },
    )
    if (doom.isRefusal(undone)) throw new Error(JSON.stringify(undone))
    expect(subtree(undone.after, id)).toEqual(subtree(fold, id))
    const back = { ...undone.edit, rev: undone.after.rev }
    const redone = doom.undo(
      undone.after,
      { step: back, before: dragged.after },
      {
        author: { kind: "person", id: "tab" },
        once: "redo",
        measure: estimate,
        owned: new Set(),
      },
    )
    if (doom.isRefusal(redone)) throw new Error(JSON.stringify(redone))
    expect(linked(redone.after, id)).toBe(true)
    expect(drawn(redone.after, id)).toMatchObject({ w, h: box.h - 40 })
  })
})
