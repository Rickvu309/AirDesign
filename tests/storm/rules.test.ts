import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { card, frame, placed, slide, start, title, under } from "./deck.js"
import {
  handLost,
  handOf,
  handOverwritten,
  isShown,
  lostEdits,
  redoSkipsDeletedLayer,
  runUnrestored,
  shownDiff,
  skippedMoves,
  strayChange,
  unbound,
  unrestored,
  type Landing,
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
  expect(shownDiff(first, renamed)?.detail).toContain(title)

  const hidden = { ...first.nodes.get(frame)!, parent: null }
  const gone = { ...first, nodes: new Map(first.nodes).set(frame, hidden) }
  const goneAndRenamed = { ...first, nodes: new Map(first.nodes).set(frame, { ...hidden, name: "Hidden" }) }
  expect(shownDiff(gone, goneAndRenamed)).toBeUndefined()
  const withoutFrame = { ...gone, nodes: new Map([...gone.nodes].filter(([node]) => node !== frame)) }
  expect(shownDiff(gone, withoutFrame)).toBeUndefined()
  expect(shownDiff(first, withoutFrame)?.detail).toBe(`${frame} missing`)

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
  expect(strayChange(first, moved, new Set([`${card}/box`]))?.detail).toBe(`${title}/name: undefined -> "Stray"`)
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
  expect(unrestored(made, after, partly)?.detail).toBe(`${card}/name: "Red", was undefined`)
  const whole = landed(partly, "undo-2", [{ node: card, prop: "name", value: null }])
  expect(unrestored(made, after, whole)).toBeUndefined()
})

it("expects a value someone else wrote after the edit to stay, not to go back", () => {
  const { made, after } = edited([{ node: card, prop: "fills", value: red }])
  const theirs = landed(after, "theirs", [{ node: card, prop: "fills", value: blue }], "b")
  expect(unrestored(made, theirs, theirs)).toBeUndefined()
  const lost = landed(theirs, "undo", [{ node: card, prop: "fills", value: null }])
  expect(unrestored(made, theirs, lost)?.detail).toContain(`${card}/fills`)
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
  expect(unrestored(made, moved, sized)?.detail).toContain(`${title}/box`)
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
  expect(shownDiff(deleted, redone)?.detail).toContain(card)
  expect(shownDiff(deleted, redone, skippedMoves(deleted, undoWrites))).toBeUndefined()
  const renamed = landed(redone, "named", [{ node: title, prop: "name", value: "Stray" }])
  expect(shownDiff(deleted, renamed, skippedMoves(deleted, undoWrites))?.detail).toContain(title)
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
  expect(strayChange(first, sized, new Set([`${card}/parent`]))?.detail).toContain(`${card}/box`)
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
  expect(runUnrestored(run, stays, [], painted, painted)?.detail).toContain(`${card}/fills`)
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

it("reads a layer that is no longer in the deck as not shown, and so every layer inside it", () => {
  const gone = { ...first, nodes: new Map([...first.nodes].filter(([node]) => node !== frame)) }
  const inside = landed(first, "in", [{ node: card, prop: "parent", value: under(frame) }])
  const both = { ...inside, nodes: new Map([...inside.nodes].filter(([node]) => node !== frame)) }
  expect(isShown(gone, frame)).toBe(false)
  expect(isShown(both, card)).toBe(false)
  expect(isShown(first, card)).toBe(true)
})

it("expects nothing back of a layer the run made and its undo took away, but finds one it left showing", () => {
  const run = [
    {
      once: "run",
      author: { kind: "agent", id: "aira", run: "run1" },
      rev: doom.rev(2),
      writes: [{ node: card, prop: "fills", value: red }],
      replaced: [
        { node: card, key: "parent", value: null, rev: null },
        { node: card, key: "fills", value: null, rev: null },
      ],
    },
  ] as const satisfies doom.RunEdit[]
  const stays = { kept: [], left: [], waiting: [] }
  const gone = landed(first, "undo", [{ node: card, prop: "parent", value: null }])
  expect(runUnrestored(run, stays, [], first, gone)).toBeUndefined()
  expect(runUnrestored(run, stays, [], first, first)?.detail).toBe(`${card} made by the run still shows`)
  expect(runUnrestored(run, { kept: [slide], left: [], waiting: [] }, [], first, first)).toBeUndefined()
})

it("claims only the parts of a value a hand write changed, so a style may still move the rest", () => {
  const typed = landed(first, "typed", [
    { node: title, prop: "text", value: { ...doom.propOf(first.nodes.get(title), "text")!, style: "body" } },
  ])
  const text = doom.propOf(typed.nodes.get(title), "text")!
  const hand = handOf(typed, { node: title, prop: "text", value: { ...text, chars: "Mine" } })!
  expect(hand.keys).toEqual(["chars"])
  const restyled = landed(typed, "style", [
    { node: title, prop: "text", value: { ...text, chars: "Mine", style: "label" } },
  ])
  expect(handLost([hand], restyled)).toBeUndefined()
  const lost = landed(typed, "lost", [{ node: title, prop: "text", value: text }])
  expect(handLost([hand], lost)?.detail).toContain(`${title}/text`)
  expect(handOf(typed, { node: title, prop: "text", value: text })).toBeUndefined()
  expect(handOf(typed, { node: title, prop: "bound", value: { "box.w": "layout.w" } })).toBeUndefined()
})

const faded = { opacity: "part.bar.faded" }

const landing = (
  once: string,
  rev: number,
  kind: Landing["kind"],
  written: string[],
  hand: string[] = [],
): Landing => ({
  once,
  rev,
  kind,
  written: new Set(written),
  hand: new Set(hand),
  detached: new Set(),
})

it("finds a hand value the same edit lost, and one a later redraw overwrote, but not one written again or undone", () => {
  const set = { node: card, prop: "opacity", value: 0.9 }
  const kept = landed(first, "set", [{ node: card, prop: "opacity", value: 0.9 }])
  expect(handLost([set], kept)).toBeUndefined()
  const reset = landed(first, "set", [{ node: card, prop: "opacity", value: 0.2 }])
  expect(handLost([set], reset)?.detail).toBe(`${card}/opacity is 0.2, set to 0.9`)
  const deleted = landed(reset, "gone", [{ node: card, prop: "parent", value: null }])
  expect(handLost([set], deleted)).toBeUndefined()
  const mine = landing("set", 2, "edit", [`${card}/opacity`], [`${card}/opacity`])
  const call = landing("set", 2, "redraw", [`${card}/opacity`], [`${card}/opacity`])
  const redraw = landing("data", 3, "redraw", [`${card}/opacity`])
  expect(handOverwritten([set], mine, [mine, redraw], reset)?.kind).toBe("later-redraw")
  expect(handOverwritten([set], call, [call, redraw], reset)?.kind).toBe("call-then-redraw")
  const again = landing("again", 4, "edit", [`${card}/opacity`], [`${card}/opacity`])
  expect(handOverwritten([set], mine, [mine, redraw, again], reset)).toBeUndefined()
  const undone = landing("undo", 4, "undo", [`${card}/opacity`])
  expect(handOverwritten([set], mine, [mine, redraw, undone], reset)).toBeUndefined()
  expect(handOverwritten([set], mine, [mine], kept)).toBeUndefined()
})

it("finds a redraw that drops a binding the new drawing keeps, and excuses a hand set and a drawing that drops it", () => {
  const bound = landed(first, "bound", [
    { node: card, prop: "opacity", value: 0.2 },
    { node: card, prop: "bound", value: faded },
  ])
  const loose = landed(bound, "redraw", [{ node: card, prop: "bound", value: null }])
  const keeps = () => faded
  expect(unbound(bound, bound, [card], new Set(), keeps)).toBeUndefined()
  expect(unbound(bound, loose, [card], new Set(), keeps)?.detail).toContain(
    `${card} (undefined) opacity was bound to part.bar.faded`,
  )
  expect(unbound(bound, loose, [card], new Set([`${card}/opacity`]), keeps)).toBeUndefined()
  expect(unbound(bound, loose, [card], new Set(), () => ({}))).toBeUndefined()
  expect(unbound(bound, loose, [card], new Set(), () => undefined)?.detail).toContain("part.bar.faded")
})

it("lets an undo keep a layer the edit made when someone else has since changed a layer inside it", () => {
  const made: Made = {
    once: "mine",
    before: first,
    seen: first.rev,
    writes: [{ node: frame, prop: "parent", value: under(slide) }],
  }
  const gone = { ...first, nodes: new Map([...first.nodes].filter(([node]) => node !== frame)) }
  const placed = landed(first, "mine", [{ node: card, prop: "parent", value: under(frame) }])
  const mine = { ...made, before: gone, seen: placed.rev - 1 }
  expect(unrestored(mine, placed, placed)?.detail).toBe(`${frame} made by the edit still shows`)
  const theirs = landed(placed, "theirs", [{ node: card, prop: "fills", value: red }], "b")
  expect(unrestored({ ...mine, seen: placed.rev }, theirs, theirs)).toBeUndefined()
})

const bound = landed(first, "bind", [
  { node: card, prop: "bound", value: { "box.w": "layout.w", radius: "radius.card" } },
])

it("expects an undo to put back a binding the server dropped while landing the edit, field by field", () => {
  const writes: doom.Write[] = [{ node: card, prop: "box", value: placed(9) }]
  const after = landed(bound, "mine", writes)
  expect(doom.propOf(after.nodes.get(card), "bound")).toEqual({ radius: "radius.card" })
  const made: Made = {
    once: "mine",
    before: bound,
    seen: bound.rev,
    writes: [...writes, { node: card, prop: "bound", value: { radius: "radius.card" } }],
  }
  const valueOnly = landed(after, "undo", [
    { node: card, prop: "box", value: doom.propOf(bound.nodes.get(card), "box") },
  ])
  expect(unrestored(made, after, valueOnly)?.field).toBe("bound.box.w")
  const whole = landed(valueOnly, "undo-2", [
    { node: card, prop: "bound", value: { "box.w": "layout.w", radius: "radius.card" } },
  ])
  expect(unrestored(made, after, whole)).toBeUndefined()
})

it("expects a binding whose value someone else wrote since to stay as they left it", () => {
  const writes: doom.Write[] = [{ node: card, prop: "box", value: placed(9) }]
  const after = landed(bound, "mine", writes)
  const made: Made = {
    once: "mine",
    before: bound,
    seen: bound.rev,
    writes: [...writes, { node: card, prop: "bound", value: { radius: "radius.card" } }],
  }
  const theirs = landed(after, "theirs", [{ node: card, prop: "radius", value: 3 }], "b")
  expect(doom.propOf(theirs.nodes.get(card), "bound")).toBeUndefined()
  const back = landed(theirs, "undo", [
    { node: card, prop: "box", value: doom.propOf(bound.nodes.get(card), "box") },
    { node: card, prop: "bound", value: { "box.w": "layout.w" } },
  ])
  expect(unrestored(made, theirs, back)).toBeUndefined()
  const over = landed(theirs, "undo", [
    { node: card, prop: "box", value: doom.propOf(bound.nodes.get(card), "box") },
    { node: card, prop: "bound", value: { "box.w": "layout.w", radius: "radius.card" } },
  ])
  expect(unrestored(made, theirs, over)?.field).toBe("bound.radius")
})

it("lets an undo leave a block unlinked when someone else has since changed a layer in it in a way that detaches it", () => {
  const origin = { block: "kpi", props: {} }
  const linked = landed(first, "place", [
    { node: frame, prop: "origin", value: origin },
    { node: card, prop: "parent", value: under(frame) },
  ])
  const writes = [{ node: frame, prop: "origin" as const, value: null }]
  const made: Made = { once: "mine", before: linked, seen: linked.rev, writes }
  const after = landed(linked, "mine", writes)
  const resized = landed(after, "theirs", [{ node: card, prop: "box", value: placed(30) }], "b")
  expect(unrestored(made, resized, resized)).toBeUndefined()
  const recoloured = landed(after, "theirs", [{ node: card, prop: "fills", value: red }], "b")
  expect(unrestored(made, recoloured, recoloured)?.detail).toContain(`${frame}/origin`)
  const run = [
    {
      once: "run",
      author: { kind: "agent", id: "aira", run: "run1" },
      rev: after.rev,
      writes,
      replaced: [{ node: frame, key: "origin", value: origin, rev: linked.rev }],
    },
  ] as const satisfies doom.RunEdit[]
  const stays = { kept: [], left: [], waiting: [] }
  const later = (prop: "box" | "fills", value: unknown) =>
    ({
      once: "b",
      author: { kind: "person", id: "b" },
      rev: doom.rev(after.rev + 1),
      writes: [{ node: card, prop, value }],
    }) as const satisfies doom.Landed
  expect(runUnrestored(run, stays, [later("box", placed(30))], resized, resized)).toBeUndefined()
  expect(runUnrestored(run, stays, [later("fills", red)], recoloured, recoloured)?.detail).toContain(`${frame}/origin`)
})

it("takes a move to a new place in the same frame as a person setting where the layer sits", () => {
  const was = doom.parentOf(first.nodes.get(card))!
  const ahead = { ...was, at: doom.orderKeyBetween(was.at, null) }
  expect(handOf(first, { node: card, prop: "parent", value: was })).toBeUndefined()
  expect(handOf(first, { node: card, prop: "parent", value: ahead })).toEqual({
    node: card,
    prop: "parent",
    value: ahead,
  })
})

it("lets an undo keep a layer a block the edit made holds when someone else has since changed the frame holding it", () => {
  const made: Made = {
    once: "mine",
    before: first,
    seen: first.rev,
    writes: [
      { node: frame, prop: "origin", value: { block: "kpi", props: {} } },
      { node: card, prop: "parent", value: under(frame) },
    ],
  }
  const gone = { ...first, nodes: new Map([...first.nodes].filter(([node]) => node !== frame && node !== card)) }
  const placed = landed(first, "mine", made.writes)
  const mine = { ...made, before: gone, seen: placed.rev - 1 }
  expect(unrestored(mine, placed, placed)?.detail).toBe(`${frame} made by the edit still shows`)
  const detached = landed(placed, "theirs", [{ node: frame, prop: "origin", value: null }], "b")
  expect(unrestored({ ...mine, seen: placed.rev }, detached, detached)?.detail).toContain(
    "made by the edit still shows",
  )
  const redrawn = landed(placed, "theirs", [{ node: frame, prop: "opacity", value: 0.5 }], "b")
  const left = landed(redrawn, "undo", [{ node: frame, prop: "parent", value: null }])
  expect(unrestored({ ...mine, seen: placed.rev }, redrawn, redrawn)).toBeUndefined()
  expect(unrestored({ ...mine, seen: placed.rev }, redrawn, left)).toBeUndefined()
})
