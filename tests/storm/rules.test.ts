import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { card, frame, placed, slide, start, title, under } from "./deck.js"
import { lostEdits, redoSkipsDeletedLayer, shownDiff, strayChange, type Tracked } from "./rules.js"

const first = doom.applyEdit(doom.emptyDoom, { ...start, rev: doom.rev(1) })
if (doom.isRefusal(first)) throw new Error("the start deck was refused")

function landed(fold: doom.Doom, once: string, writes: doom.Write[]): doom.Doom {
  const next = doom.applyEdit(fold, {
    once,
    author: { kind: "person", id: "rules" },
    writes,
    rev: doom.rev(fold.rev + 1),
  })
  if (doom.isRefusal(next)) throw new Error(`${once} was refused: ${next.refused}`)
  return next
}

const tracked = (entries: Record<string, Partial<Tracked>>) =>
  new Map(
    Object.entries(entries).map(([once, entry]) => [
      once,
      { what: "rename", pressed: false, kept: true, excused: false, ...entry },
    ]),
  )

it("claims a pushed edit kept on the device that neither landed nor was told", () => {
  expect(lostEdits(tracked({ "a1-1": {} }), new Map(), new Set())).toEqual(["rename a1-1"])
  expect(lostEdits(tracked({ "a1-1": {} }), new Map([["a1-1", 2]]), new Set())).toEqual([])
  expect(lostEdits(tracked({ "a1-1": {} }), new Map(), new Set(["a1-1"]))).toEqual([])
})

it("does not claim an undo or redo press, which the turn replay may take off quietly", () => {
  expect(lostEdits(tracked({ "a1-2": { what: "undo", pressed: true } }), new Map(), new Set())).toEqual([])
})

it("does not claim an edit the page crashed before keeping, but does claim one kept before the crash", () => {
  expect(lostEdits(tracked({ "a1-3": { kept: false, excused: true } }), new Map(), new Set())).toEqual([])
  expect(lostEdits(tracked({ "a1-3": { kept: false } }), new Map(), new Set())).toEqual([])
  expect(lostEdits(tracked({ "a1-3": { kept: true, excused: false } }), new Map(), new Set())).toEqual(["rename a1-3"])
})

it("compares only shown layers and ignores each layer's revision", () => {
  const renamed = landed(first, "named", [{ node: title, prop: "name", value: "Named" }])
  expect(shownDiff(first, renamed)).toContain(title)

  const hidden = { ...first.nodes.get(frame)!, parent: null }
  const gone = { ...first, nodes: new Map(first.nodes).set(frame, hidden) }
  const goneAndRenamed = { ...first, nodes: new Map(first.nodes).set(frame, { ...hidden, name: "Hidden" }) }
  expect(shownDiff(gone, goneAndRenamed)).toBeUndefined()
  const withoutFrame = { ...gone, nodes: new Map([...gone.nodes].filter(([node]) => node !== frame)) }
  expect(shownDiff(gone, withoutFrame)).toBeUndefined()
  expect(shownDiff(first, withoutFrame)).toBe(`${frame} missing`)

  const moved = landed(first, "there", [{ node: card, prop: "box", value: placed(7) }])
  const back = landed(moved, "back", [{ node: card, prop: "box", value: placed(0) }])
  expect(shownDiff(first, back)).toBeUndefined()
})

it("excuses a redo only when the undo touched a layer that was not shown when it was pressed", () => {
  const inside = landed(first, "in", [{ node: card, prop: "parent", value: under(frame) }])
  const deleted = landed(inside, "deleted", [{ node: frame, prop: "parent", value: null }])
  const moveOut = [{ node: card, prop: "parent", value: under(slide) }] as const satisfies doom.Write[]
  expect(redoSkipsDeletedLayer(deleted, moveOut)).toBe(true)
  expect(redoSkipsDeletedLayer(inside, moveOut)).toBe(false)
})

it("finds a change a run's undo made outside what the run wrote", () => {
  const moved = landed(first, "moved", [
    { node: card, prop: "box", value: placed(9) },
    { node: title, prop: "name", value: "Stray" },
  ])
  expect(strayChange(first, moved, new Set([`${card}/box`, `${title}/name`]))).toBeUndefined()
  expect(strayChange(first, moved, new Set([`${card}/box`]))).toBe(`${title}/name: undefined -> "Stray"`)
})
