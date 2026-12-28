import { ellipsePath, type Resolved, roundedRectPath } from "@airdesign/doom"
import { expect, it } from "vitest"
import { layer } from "../testing/flat-film.js"
import { borderAlong } from "./borders.js"
import { hexOf } from "./hex.js"

const ink = { kind: "solid", color: hexOf([0, 0, 0]), opacity: 1 } as const
const box = (corner: number, more: Partial<NonNullable<Resolved["stroke"]>> = {}) =>
  layer("box", [0, 0, 120, 80], {
    radius: [corner, corner, corner, corner],
    strokes: [ink],
    stroke: { weight: 8, align: "inside", dash: "solid", ...more },
  })
const shapeOf = ({ box: { w, h }, radius }: Resolved) => roundedRectPath(w, h, radius)

it("runs along the middle of a border inside or outside its box", () => {
  const [inside, outside] = [box(12), box(12, { align: "outside" })]
  expect(borderAlong(inside, shapeOf(inside), 8)).toEqual({ d: roundedRectPath(112, 72, [8, 8, 8, 8]), inset: 4 })
  expect(borderAlong(outside, shapeOf(outside), 8)).toEqual({
    d: roundedRectPath(128, 88, [16, 16, 16, 16]),
    inset: -4,
  })
})

it("leaves alone what a middle line can't draw: tight corners, dashes, and other shapes", () => {
  for (const one of [box(4), box(12, { dash: "dash" }), box(12, { align: "center" })])
    expect(borderAlong(one, shapeOf(one), 8)).toBeNull()
  expect(borderAlong(box(0), ellipsePath(120, 80), 20)).toBeNull()
  expect(borderAlong(box(0), shapeOf(box(0)), 200)).toBeNull()
})
