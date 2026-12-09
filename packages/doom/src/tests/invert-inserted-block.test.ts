import { expect, it } from "vitest"
import {
  applyEdit,
  isRefusal,
  land,
  measureWith,
  nodeId,
  type NodeId,
  onDeck,
  propOf,
  readFold,
  rev,
  undo,
} from "../index.js"
import { foldToJson } from "../model/index.js"
import { invert } from "../history/index.js"
import { agent, create, ids, once, person, sampleDeck, textOf, tryLand } from "../testing/sample-deck.js"
import { step } from "../testing/invert-edit.js"
import { starts } from "../testing/start-rules.js"
import { valuesOf } from "../testing/values-of.js"

it("discards an inserted block with one write and redoes it with every child intact", () => {
  const frame = nodeId("t:41")
  const title = nodeId("t:42")
  const holder = nodeId("t:43")
  const deck = step(sampleDeck(), create(holder, "frame", ids.slide)).after
  const inserted = step(deck, [
    ...create(frame, "frame", holder),
    { node: frame, prop: "origin", value: { block: "card", props: {} } },
    ...create(title, "shape", frame),
    { node: title, prop: "text", value: textOf("Block title") },
  ])
  const writes = invert(inserted.before, inserted.after, inserted.edit)
  expect(writes).toEqual([{ node: frame, prop: "parent", value: null, base: inserted.edit.rev, blockUndo: "discard" }])
  const undone = step(inserted.after, writes)
  expect(valuesOf(undone.after)).toEqual(valuesOf(inserted.before))
  const redone = step(undone.after, invert(undone.before, undone.after, undone.edit))
  expect(redone.after.children).toEqual(inserted.after.children)
  expect(valuesOf(redone.after)).toEqual(valuesOf(inserted.after))
  const changed = step(inserted.after, [
    { node: title, prop: "text", value: textOf("Changed elsewhere"), base: inserted.edit.rev },
  ])
  expect(isRefusal(tryLand(changed.after, writes))).toBe(true)
  const sibling = nodeId("t:44")
  const twoCells = step(deck, [...inserted.edit.writes, ...create(sibling, "shape", frame)])
  const editedCell = step(twoCells.after, [
    { node: title, prop: "text", value: textOf("Changed elsewhere"), base: twoCells.edit.rev },
  ])
  const fallback = step(editedCell.after, invert(twoCells.before, editedCell.after, twoCells.edit)).after
  expect(onDeck(fallback.nodes, title)).toBe(true)
  expect(fallback.nodes.get(title)).toMatchObject({ text: { chars: "Changed elsewhere" } })
  expect(fallback.nodes.get(sibling)).toMatchObject({ parent: null })

  const removed = step(undone.after, [{ node: holder, prop: "parent", value: null }])
  const restored = step(removed.after, invert(undone.before, removed.after, undone.edit)).after
  expect(onDeck(restored.nodes, title)).toBe(false)
  const shown = step(restored, invert(removed.before, restored, removed.edit)).after
  expect(valuesOf(shown)).toEqual(valuesOf(inserted.after))
})

it("keeps a peer's edited and renamed child when undoing the detached block insert", () => {
  const frame = nodeId("t:41")
  const title = nodeId("t:42")
  const sibling = nodeId("t:43")
  const inserted = step(sampleDeck(), [
    ...create(frame, "frame", ids.slide),
    { node: frame, prop: "origin", value: { block: "card", props: {} } },
    ...create(title, "shape", frame),
    { node: title, prop: "text", value: textOf("Before") },
    ...create(sibling, "shape", frame),
  ])
  const measure = measureWith({})
  const changed = land(
    inserted.after,
    [
      { node: title, prop: "text", value: textOf("Peer edit") },
      { node: title, prop: "name", value: "Structural rename" },
    ],
    { author: { kind: "person", id: "peer" }, once: once(), measure, starts },
  )
  if (isRefusal(changed)) throw new Error(JSON.stringify(changed))
  expect(propOf(changed.after.nodes.get(frame), "origin")).toBeUndefined()
  const undone = undo(
    changed.after,
    { step: inserted.edit, before: inserted.before },
    {
      author: person,
      once: once(),
      measure,
      owned: new Set(),
    },
  )
  if (isRefusal(undone)) throw new Error(JSON.stringify(undone))
  expect(onDeck(undone.after.nodes, title)).toBe(true)
  expect(undone.after.nodes.get(title)).toMatchObject({ name: "Structural rename", text: { chars: "Peer edit" } })
  expect(undone.edit.writes).toEqual([{ node: sibling, prop: "parent", value: null, base: inserted.edit.rev }])
})

it("forgets a discarded block in a running agent's guarded layers, so the deck still opens", () => {
  const frame = nodeId("t:41")
  const title = nodeId("t:42")
  const base = sampleDeck()
  const running = applyEdit(base, {
    once: once(),
    author: agent("r1"),
    writes: [],
    phase: "start",
    rev: rev(base.rev + 1),
  })
  if (isRefusal(running)) throw new Error(JSON.stringify(running))
  const inserted = step(running, [
    ...create(frame, "frame", ids.slide),
    { node: frame, prop: "origin", value: { block: "card", props: {} } },
    ...create(title, "shape", frame),
  ])
  const undone = step(inserted.after, invert(inserted.before, inserted.after, inserted.edit)).after
  expect(undone.nodes.has(frame)).toBe(false)
  expect([...undone.runs.get("r1")!.guarded].filter((id) => !undone.nodes.has(id))).toEqual([])
  expect(readFold(JSON.parse(JSON.stringify(foldToJson(undone))))).toBeDefined()
})

it("keeps a deleted layer's guard through a discard, whether or not the copy holds that layer's row", () => {
  const frame = nodeId("t:41")
  const title = nodeId("t:42")
  const base = sampleDeck()
  const running = applyEdit(base, {
    once: once(),
    author: agent("r1"),
    writes: [],
    phase: "start",
    rev: rev(base.rev + 1),
  })
  if (isRefusal(running)) throw new Error(JSON.stringify(running))
  const deleted = step(running, [{ node: ids.caption, prop: "parent", value: null }]).after
  const inserted = step(deleted, [
    ...create(frame, "frame", ids.slide),
    { node: frame, prop: "origin", value: { block: "card", props: {} } },
    ...create(title, "shape", frame),
  ])
  const undone = step(inserted.after, invert(inserted.before, inserted.after, inserted.edit))
  const without = <Value>(map: ReadonlyMap<NodeId, Value>) => new Map([...map].filter(([id]) => id !== ids.caption))
  const tab = applyEdit(
    { ...inserted.after, nodes: without(inserted.after.nodes), revs: without(inserted.after.revs) },
    undone.edit,
  )
  if (isRefusal(tab)) throw new Error(JSON.stringify(tab))
  expect([...undone.after.runs.get("r1")!.guarded]).toEqual([ids.caption])
  expect([...tab.runs.get("r1")!.guarded]).toEqual([ids.caption])
})
