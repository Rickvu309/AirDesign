import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { card, frame, placed, start, under } from "./deck.js"
import { runUnrestored, unrestored, type Made } from "./rules.js"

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

const red = [{ kind: "solid", color: { var: "accent2" } }]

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
  const unmarked = landed(after, "theirs", [{ node: card, prop: "fills", value: red }], "b")
  expect(unrestored(made, unmarked, unmarked)).toBeUndefined()
  const marking = [
    { node: card, prop: "fills" as const, value: red },
    { node: card, prop: "hand.fills" as const, value: true },
  ]
  const recoloured = landed(after, "theirs", marking, "b")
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
  const later = (writes: readonly doom.Write[]) =>
    ({
      once: "b",
      author: { kind: "person", id: "b" },
      rev: doom.rev(after.rev + 1),
      writes,
    }) as const satisfies doom.Landed
  expect(
    runUnrestored(run, stays, [later([{ node: card, prop: "box", value: placed(30) }])], resized, resized),
  ).toBeUndefined()
  expect(
    runUnrestored(run, stays, [later([{ node: card, prop: "fills", value: red }])], unmarked, unmarked),
  ).toBeUndefined()
  expect(runUnrestored(run, stays, [later(marking)], recoloured, recoloured)?.detail).toContain(`${frame}/origin`)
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
  const placed = landed(first, "mine", [...made.writes])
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

it("lets a run's undo leave a block unlinked when someone renamed a layer in it and then deleted it", () => {
  const origin = { block: "kpi", props: {} }
  const linked = landed(first, "place", [
    { node: frame, prop: "origin", value: origin },
    { node: card, prop: "parent", value: under(frame) },
  ])
  const writes = [{ node: frame, prop: "origin" as const, value: null }]
  const after = landed(linked, "run", writes)
  const run = [
    {
      once: "run",
      author: { kind: "agent", id: "aira", run: "run1" },
      rev: after.rev,
      writes,
      replaced: [{ node: frame, key: "origin", value: origin, rev: linked.rev }],
    },
  ] as const satisfies doom.RunEdit[]
  const renamed = landed(after, "b1", [{ node: card, prop: "name", value: "Card" }], "b")
  const gone = landed(renamed, "b2", [{ node: card, prop: "parent", value: null }], "b")
  const log = [
    {
      once: "b1",
      author: { kind: "person", id: "b" },
      rev: renamed.rev,
      writes: [{ node: card, prop: "name", value: "Card" }],
    },
    {
      once: "b2",
      author: { kind: "person", id: "b" },
      rev: gone.rev,
      writes: [{ node: card, prop: "parent", value: null }],
    },
  ] as const satisfies doom.Landed[]
  const stays = { kept: [], left: [], waiting: [] }
  expect(runUnrestored(run, stays, log, gone, gone)?.detail).toContain(`${frame}/origin`)
  expect(runUnrestored(run, stays, log, gone, gone, linked)).toBeUndefined()
})

it("lets a run's undo leave the layers of a deleted chart only when the run changed that chart's data", () => {
  const before = { block: "kpi", props: { value: "42" } }
  const linked = landed(first, "place", [
    { node: frame, prop: "origin", value: before },
    { node: card, prop: "parent", value: under(frame) },
  ])
  const recolour = { node: card, prop: "fills" as const, value: red }
  const redraw = [{ node: frame, prop: "origin" as const, value: { block: "kpi", props: { value: "57" } } }, recolour]
  const stays = { kept: [], left: [], waiting: [] }
  const missedAfter = (writes: doom.Write[], kept: doom.NodeId[] = []) => {
    const after = landed(linked, "run", writes)
    const gone = landed(after, "b", [{ node: frame, prop: "parent", value: null }], "b")
    const edit = { once: "run", author: { kind: "agent", id: "aira", run: "run1" }, rev: after.rev, writes } as const
    const deletion = {
      once: "b",
      author: { kind: "person", id: "b" },
      rev: gone.rev,
      writes: [{ node: frame, prop: "parent", value: null }],
    } as const satisfies doom.Landed
    const run = [{ ...edit, replaced: doom.replacedBy(linked, edit) }]
    return runUnrestored(run, { ...stays, kept }, [deletion], gone, gone, linked)
  }
  expect(missedAfter(redraw)).toBeUndefined()
  expect(missedAfter(redraw, [card])?.detail).toBe(`${card} named as staying is in a deleted chart nobody else changed`)
  expect(missedAfter([recolour])?.detail).toContain(`${card}/fills not put back`)
})
