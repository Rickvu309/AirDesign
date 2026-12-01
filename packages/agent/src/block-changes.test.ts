import { blocks } from "@airdesign/taste"
import { expect, it } from "vitest"
import { blockChangesByNeed } from "./testing/block-changes.js"

const needOf = new Map(blocks().map(({ name, need }) => [name, need]))

it.each(Object.entries(blockChangesByNeed))("changes only %s blocks, in name order", (need, changes) => {
  const names = Object.keys(changes)
  expect(names.filter((name) => needOf.get(name) !== need)).toEqual([])
  expect(names).toEqual(names.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
})
