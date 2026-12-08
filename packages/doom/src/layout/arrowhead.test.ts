import { expect, it } from "vitest"
import { arrowhead } from "./arrowhead.js"
import { readGeometry } from "../model/geometry.js"
import { placeArrowheads } from "./layout-arrowheads.js"

it.each([
  ["zero-or-one", 1, true, false],
  ["exactly-one", 2, false, false],
  ["zero-or-many", 2, true, true],
  ["one-or-many", 3, false, true],
] as const)("draws %s with the minimum inside the maximum", (kind, paths, optional, many) => {
  const geometry = readGeometry({
    kind: "line",
    start: { x: 0, y: 0 },
    end: { x: 160, y: 0 },
    route: "straight",
    arrows: [kind, kind],
  })
  expect(geometry).toMatchObject({ arrows: [kind, kind] })
  const head = arrowhead(kind, 10)
  expect(head.kind).toBe("cardinality")
  if (head.kind !== "cardinality") throw new Error("cardinality expected")
  const outer = head.paths[0]!
  const tip = outer.at(-1)!
  expect(head.paths).toHaveLength(paths)
  expect(head.ring !== undefined).toBe(optional)
  expect(outer).toHaveLength(many ? 3 : 2)
  expect(head.ref.x).toBe(tip.x + head.stroke / 2)
  expect(head.ring?.center.x ?? head.paths.at(-1)![0]!.x).toBeLessThan(outer[1]!.x)
  const points = [
    { x: 0, y: 0 },
    { x: 160, y: 0 },
  ]
  const [start, end] = placeArrowheads({ arrows: [kind, kind], points }, 10, (point) => point)
  expect(start?.box.x).toBeCloseTo(0)
  expect(end!.box.x + end!.box.w).toBeCloseTo(160)
  expect(end?.overlaps({ x: 155, y: tip.y - head.ref.y, w: 2, h: 1 })).toBe(true)
  if (head.ring !== undefined) {
    const x = 160 + head.ring.center.x - head.ref.x
    expect(end?.overlaps({ x: x - 1, y: -1, w: 2, h: 2 })).toBe(false)
    expect(end?.overlaps({ x: x - 1, y: head.ring.radius - 1, w: 2, h: 2 })).toBe(true)
  }
})
