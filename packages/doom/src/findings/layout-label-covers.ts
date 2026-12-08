import type { NodeId } from "../model/index.js"
import { readNodeId } from "../model/index.js"
import type { Rect } from "../model/index.js"
import type { LayoutProblem } from "./layout-problems.js"

export type LabelCover = { readonly line: NodeId; readonly over: string }

export function labelCovers(
  covers: readonly LabelCover[],
  areas: ReadonlyMap<string, Rect>,
  found: readonly LayoutProblem[],
  everyPair = false,
): readonly LayoutProblem[] {
  const known = new Set(
    covers.length === 0
      ? []
      : found.flatMap((each) =>
          each.code === "overlap" ? [`${each.node} ${each.with}`, `${each.with} ${each.node}`] : [],
        ),
  )
  return covers.flatMap(({ line, over }) => {
    const plate = areas.get(line)
    const under = areas.get(over)
    const other = readNodeId(over)
    const met = everyPair
      ? found.some(
          (each) =>
            each.code === "overlap" &&
            ((each.node === line && each.with === other) || (each.node === other && each.with === line)),
        )
      : known.has(`${line} ${other}`)
    if (plate === undefined || under === undefined || other === undefined || met) return []
    const x = Math.max(plate.x, under.x)
    const y = Math.max(plate.y, under.y)
    const w = Math.min(plate.x + plate.w, under.x + under.w) - x
    const h = Math.min(plate.y + plate.h, under.y + under.h) - y
    if (w <= 0 || h <= 0) return []
    const area = { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) }
    return [{ code: "overlap" as const, node: line, with: other, area }]
  })
}
