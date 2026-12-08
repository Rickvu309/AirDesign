import { expect, it } from "vitest"
import { applyEdit } from "../history/index.js"
import { type Write, nodeId, rev } from "../model/index.js"
import { box, create, ids, land, sampleDeck } from "../testing/sample-deck.js"

it("reads each write of a landing a bounded number of times however many bound layers it rebinds", () => {
  const count = 400
  const shapes = Array.from({ length: count }, (_, at) => nodeId(`r:${String(at + 1)}`))
  const before = land(
    sampleDeck(),
    shapes.flatMap((node) =>
      create(
        node,
        "shape",
        ids.slide,
        { node, prop: "box", value: box(0, 0, 20, 20) },
        { node, prop: "radius", value: 4 },
        { node, prop: "bound", value: { radius: "radius.card" } },
      ),
    ),
  )
  const writes: Write[] = shapes.map((node) => ({ node, prop: "radius", value: 14 }))
  let reads = 0
  const counted = new Proxy(writes, {
    get(target, key, receiver) {
      if (typeof key === "string" && /^\d+$/.test(key)) reads += 1
      return Reflect.get(target, key, receiver) as unknown
    },
  })
  const after = applyEdit(before, {
    once: "radii",
    author: { kind: "person", id: "p" },
    writes: counted,
    rev: rev(before.rev + 1),
  })
  expect("nodes" in after).toBe(true)
  expect(reads).toBeLessThan(50 * count)
})
