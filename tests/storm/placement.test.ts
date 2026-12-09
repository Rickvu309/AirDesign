import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { card, start } from "./deck.js"
import { strayChange } from "./rules.js"

const fold = (bound: Readonly<Record<string, string>>) => {
  const next = doom.applyEdit(doom.emptyDoom, {
    ...start,
    writes: [...start.writes, { node: card, prop: "bound", value: bound }],
    rev: doom.rev(1),
  })
  if (doom.isRefusal(next)) throw new Error(JSON.stringify(next))
  return next
}

it("lets a run's undo that moved a layer back drop the bindings of the place it kept, and nothing else", () => {
  const before = fold({ "box.x": "layout.margin.side", "box.w": "layout.region.bar.w" })
  const moved = new Set([`${card}/parent`])
  expect(strayChange(before, fold({ "box.w": "layout.region.bar.w" }), moved)).toBeUndefined()
  expect(strayChange(before, fold({ "box.x": "layout.margin.side" }), moved)?.field).toBe("bound")
  expect(strayChange(before, fold({ "box.w": "layout.region.bar.w" }), new Set())?.field).toBe("bound")
})
