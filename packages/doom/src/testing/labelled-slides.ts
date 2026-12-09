import fc from "fast-check"

import type { TreeNode } from "../history/index.js"
import { textFromMarkdown, type NodeId } from "../model/index.js"

const ink = [{ kind: "solid" as const, color: { var: "text" as const } }]
const words = ["label", "a longer label here", "Q3", "goes to the warehouse"]

export const shapeOf = fc.record({
  x: fc.integer({ min: 0, max: 500 }),
  y: fc.integer({ min: 0, max: 400 }),
  w: fc.integer({ min: 8, max: 300 }),
  h: fc.integer({ min: 8, max: 200 }),
  turn: fc.constantFrom(0, 0, 0, 30, 90),
  text: fc.option(fc.constantFrom(...words)),
})
export const lineOf = fc.record({
  from: fc.integer({ min: 0, max: 40 }),
  to: fc.integer({ min: 0, max: 40 }),
  free: fc.boolean(),
  x1: fc.integer({ min: 0, max: 600 }),
  y1: fc.integer({ min: 0, max: 500 }),
  x2: fc.integer({ min: 0, max: 600 }),
  y2: fc.integer({ min: 0, max: 500 }),
  route: fc.constantFrom("straight" as const, "elbow" as const, "curve" as const),
  arrows: fc.constantFrom(["none", "arrow"], ["arrow", "arrow"], ["none", "none"]),
  label: fc.option(fc.constantFrom(...words), { freq: 4 }),
})

type Shape = { x: number; y: number; w: number; h: number; turn: number; text: string | null }
type Line = {
  from: number
  to: number
  free: boolean
  x1: number
  y1: number
  x2: number
  y2: number
  route: "straight" | "elbow" | "curve"
  arrows: readonly string[]
  label: string | null
}

export function treeOf(shapes: readonly Shape[], lines: readonly Line[]): TreeNode[] {
  const placed = shapes.map((shape, at): TreeNode => ({
    type: "shape",
    name: `b${String(at)}`,
    props: {
      box: { x: shape.x, y: shape.y, w: shape.w, h: shape.h, rotation: shape.turn, flipH: false, flipV: false },
      fills: ink,
      ...(shape.text === null ? {} : { text: textFromMarkdown(shape.text, "body") }),
    },
  }))
  const joined = lines.map((line): TreeNode => ({
    type: "shape",
    props: (ids: Record<string, NodeId>) => {
      const start = ids[`b${String(line.from % shapes.length)}`]!
      const end = ids[`b${String(line.to % shapes.length)}`]!
      return {
        geometry: {
          kind: "line",
          start: line.free ? { x: line.x1, y: line.y1 } : { node: start, site: "r" },
          end: line.free || end === start ? { x: line.x2, y: line.y2 } : { node: end, site: "l" },
          route: line.route,
          arrows: line.arrows as ["none" | "arrow", "none" | "arrow"],
        },
        strokes: ink,
        ...(line.label === null ? {} : { text: textFromMarkdown(line.label, "body") }),
      }
    },
  }))
  return [...placed, ...joined]
}
