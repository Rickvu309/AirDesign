import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { card, frame, placed, slide, start, title, under } from "./deck.js"
import {
  lostEdits,
  redoSkipsDeletedLayer,
  runUnrestored,
  shownDiff,
  skippedMoves,
  strayChange,
  unrestored,
  type Made,
  type Tracked,
} from "./rules.js"

const first = doom.applyEdit(doom.emptyDoom, { ...start, rev: doom.rev(1) })
if (doom.isRefusal(first)) throw new Error("the start deck was refused")

function landed(fold: doom.Doom, once: string, writes: doom.Write[], id = "rules"): doom.Doom {
  const next = doom.applyEdit(fold, {
    once,
    author: { kind: "person", id },
    writes: writes.map((write) => {
      const base = fold.revs.get(write.node)?.get(write.prop)
      return base === undefined ? write : { ...write, base }
    }),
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

const red = [{ kind: "solid", color: { var: "accent2" } }]
const blue = [{ kind: "solid", color: { var: "accent3" } }]

const edited = (writes: doom.Write[]): { readonly made: Made; readonly after: doom.Doom } => ({
  made: { once: "mine", before: first, seen: first.rev, writes },
  after: landed(first, "mine", writes),
})

it("finds an undo that puts back one value less than the edit wrote", () => {
  const { made, after } = edited([
    { node: card, prop: "fills", value: red },
    { node: card, prop: "name", value: "Red" },
  ])
  const partly = landed(after, "undo", [{ node: card, prop: "fills", value: null }])
  expect(unrestored(made, after, partly)).toBe(`${card}/name: "Red", was undefined`)
  const whole = landed(partly, "undo-2", [{ node: card, prop: "name", value: null }])
  expect(unrestored(made, after, whole)).toBeUndefined()
})

it("expects a value someone else wrote after the edit to stay, not to go back", () => {
  const { made, after } = edited([{ node: card, prop: "fills", value: red }])
  const theirs = landed(after, "theirs", [{ node: card, prop: "fills", value: blue }], "b")
  expect(unrestored(made, theirs, theirs)).toBeUndefined()
  const lost = landed(theirs, "undo", [{ node: card, prop: "fills", value: null }])
  expect(unrestored(made, theirs, lost)).toContain(`${card}/fills`)
})

it("excuses every value of a layer someone else deleted since, as an undo leaves its writes out", () => {
  const { made, after } = edited([{ node: card, prop: "fills", value: red }])
  const gone = landed(after, "gone", [{ node: card, prop: "parent", value: null }], "b")
  expect(unrestored(made, gone, gone)).toBeUndefined()
})

it("lets a layer that sits in another frame keep its place but not its size, and reads no box as the zero box", () => {
  const { made, after } = edited([{ node: title, prop: "box", value: placed(9) }])
  const moved = landed(after, "moved", [{ node: title, prop: "parent", value: under(frame) }], "b")
  const inPlace = landed(moved, "undo", [{ node: title, prop: "box", value: { ...placed(0), x: 9, w: 0, h: 0 } }])
  expect(unrestored(made, moved, inPlace)).toBeUndefined()
  const sized = landed(moved, "undo", [{ node: title, prop: "box", value: { ...placed(9), h: 0 } }])
  expect(unrestored(made, moved, sized)).toContain(`${title}/box`)
})

it("lets a redo that skips a move into a deleted frame land the rest, and checks every other layer", () => {
  const inside = landed(first, "in", [
    { node: card, prop: "parent", value: under(frame) },
    { node: card, prop: "fills", value: red },
  ])
  const deleted = landed(inside, "deleted", [{ node: frame, prop: "parent", value: null }], "b")
  const undoWrites = [
    { node: card, prop: "parent", value: under(slide) },
    { node: card, prop: "fills", value: null },
  ] as const satisfies doom.Write[]
  const redone = landed(deleted, "redo", [
    { node: card, prop: "parent", value: under(slide) },
    { node: card, prop: "fills", value: red },
  ])
  expect(shownDiff(deleted, redone)).toContain(card)
  expect(shownDiff(deleted, redone, skippedMoves(deleted, undoWrites))).toBeUndefined()
  const renamed = landed(redone, "named", [{ node: title, prop: "name", value: "Stray" }])
  expect(shownDiff(deleted, renamed, skippedMoves(deleted, undoWrites))).toContain(title)
})

it("lets a run's undo move a layer it moved by the numbers of its old frame, and nothing else it did not write", () => {
  const moved = landed(first, "back", [
    { node: card, prop: "parent", value: under(frame) },
    { node: card, prop: "box", value: placed(40) },
  ])
  expect(strayChange(first, moved, new Set([`${card}/parent`]))).toBeUndefined()
  const sized = landed(first, "sized", [
    { node: card, prop: "parent", value: under(frame) },
    { node: card, prop: "box", value: { ...placed(40), w: 7 } },
  ])
  expect(strayChange(first, sized, new Set([`${card}/parent`]))).toContain(`${card}/box`)
})

it("finds a run's undo that leaves a layer in place without its colour, and excuses what others wrote since", () => {
  const run = [
    {
      once: "run",
      author: { kind: "agent", id: "aira", run: "run1" },
      rev: doom.rev(2),
      writes: [{ node: card, prop: "fills", value: red }],
      replaced: [{ node: card, key: "fills", value: null, rev: null }],
    },
  ] as const satisfies doom.RunEdit[]
  const painted = landed(first, "run", [{ node: card, prop: "fills", value: red }])
  const stays = { kept: [], left: [card], waiting: [] }
  expect(runUnrestored(run, stays, [], painted, painted)).toContain(`${card}/fills`)
  const back = landed(painted, "undo", [{ node: card, prop: "fills", value: null }])
  expect(runUnrestored(run, stays, [], painted, back)).toBeUndefined()
  const theirs = {
    once: "b",
    author: { kind: "person", id: "b" },
    rev: doom.rev(3),
    writes: [{ node: card, prop: "fills", value: blue }],
  } as const satisfies doom.Landed
  expect(runUnrestored(run, stays, [theirs], painted, painted)).toBeUndefined()
})
