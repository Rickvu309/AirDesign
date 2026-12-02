import { expect, it } from "vitest"
import { isRefusal, nodeId, onDeck } from "./index.js"
import { invert } from "./invert.js"
import { create, ids, sampleDeck, textOf, tryLand } from "./sample-deck.js"
import { step } from "./testing/invert-edit.js"
import { valuesOf } from "./testing/values-of.js"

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
