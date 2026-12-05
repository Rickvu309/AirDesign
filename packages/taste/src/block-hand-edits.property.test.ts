import fc from "fast-check"
import { expect, it } from "vitest"

import { blocks } from "./index.js"
import { checkHandEdit, coordinatedGrids, handEditLists } from "./testing/hand-edits.js"

const lists = blocks()
  .filter(({ name }) => name !== "calendar-heat-map" && !Object.hasOwn(coordinatedGrids, name))
  .flatMap(({ name, props }) => handEditLists(name, props).map((list) => ({ name, ...list })))

const change = fc.constantFrom(...lists).chain((list) => {
  const items = list.items.slice(list.header)
  const order = fc.shuffledSubarray([...items.keys()], { minLength: 1 })
  return fc.record({ list: fc.constant(list), base: order, next: order })
})

it("keeps a hand edit on its item through any insert, delete or reorder of a block's items", () => {
  let checked = 0
  fc.assert(
    fc.property(change, ({ list: { name, key, items, header, fixture }, base, next }) => {
      const head = items.slice(0, header)
      const body = items.slice(header)
      const kept = new Set(base)
      const moved = next.filter((at) => kept.has(at)).map((at) => body[at])
      const move = {
        change: `items ${JSON.stringify(base)} became ${JSON.stringify(next)}`,
        base: [...head, ...base.map((at) => body[at])],
        next: [...head, ...next.map((at) => body[at])],
        moved,
      }
      if (checkHandEdit(name, key, items, move, fixture)) checked += 1
    }),
    { numRuns: 100 },
  )
  expect(checked).toBeGreaterThan(0)
}, 60_000)
