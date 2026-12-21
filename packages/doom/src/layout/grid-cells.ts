import { propOf } from "../model/index.js"
import type { Layout } from "../model/index.js"
import type { Node } from "../model/index.js"

type Grid = Extract<Layout, { mode: "grid" }>

type Cell = {
  readonly node: Node
  readonly row: number
  readonly col: number
  readonly rows: number
  readonly cols: number
}

export function cellsOf(grid: Grid, flow: readonly Node[]): readonly Cell[] {
  const width = grid.columns.length
  const spans: (readonly [number, number, number, number])[] = []
  const cover = (row: number, col: number, rows: number, cols: number) =>
    spans.push([row, row + rows, col, Math.min(col + cols, width)])
  const holder = (at: number) => {
    const row = Math.floor(at / width)
    const col = at % width
    return spans.find(([top, bottom, left, right]) => row >= top && row < bottom && col >= left && col < right)
  }
  for (const node of flow) {
    const cell = propOf(node, "cell")
    if (cell !== undefined) cover(cell.row, cell.col, cell.rowSpan ?? 1, cell.colSpan ?? 1)
  }
  let next = 0
  return flow.map((node) => {
    const cell = propOf(node, "cell")
    if (cell !== undefined)
      return { node, row: cell.row, col: cell.col, rows: cell.rowSpan ?? 1, cols: cell.colSpan ?? 1 }
    for (let held = holder(next); held !== undefined; held = holder(next))
      next = Math.floor(next / width) * width + held[3]
    const row = Math.floor(next / width)
    const col = next % width
    cover(row, col, 1, 1)
    return { node, row, col, rows: 1, cols: 1 }
  })
}

export function tracksOf(
  tracks: Grid["columns"],
  space: number | null,
  gap: number,
  content: (index: number) => number,
): readonly number[] {
  const fixed = tracks.map((track, index) => (track === "hug" ? content(index) : "px" in track ? track.px : null))
  const frs = tracks.reduce((sum, track) => sum + (track !== "hug" && "fr" in track ? track.fr : 0), 0)
  const used = fixed.reduce<number>((sum, size) => sum + (size ?? 0), 0) + gap * (tracks.length - 1)
  const left = space === null ? 0 : Math.max(0, space - used)
  return tracks.map((track, index) => {
    const size = fixed[index]
    if (size !== null && size !== undefined) return size
    if (space === null || frs === 0) return content(index)
    return (left * (track as { fr: number }).fr) / frs
  })
}

export const spanOf = (sizes: readonly number[], from: number, count: number, gap: number): number => {
  let total = gap * (count - 1)
  for (let at = from; at < from + count; at += 1) total += sizes[at] ?? 0
  return total
}

export const offsetOf = (sizes: readonly number[], to: number, gap: number): number => {
  let total = 0
  for (let at = 0; at < to; at += 1) total += (sizes[at] ?? 0) + gap
  return total
}
