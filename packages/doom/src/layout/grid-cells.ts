import { propOf } from "../model/doom-walk.js"
import type { Layout } from "../model/layout.js"
import type { Node } from "../model/doom.js"

type Grid = Extract<Layout, { mode: "grid" }>

type Cell = {
  readonly node: Node
  readonly row: number
  readonly col: number
  readonly rows: number
  readonly cols: number
}

export function cellsOf(grid: Grid, flow: readonly Node[]): readonly Cell[] {
  const taken = new Set<string>()
  const cover = (row: number, col: number, rows: number, cols: number) => {
    for (let r = row; r < row + rows; r += 1)
      for (let c = col; c < col + cols; c += 1) taken.add(`${String(r)}:${String(c)}`)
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
    const width = grid.columns.length
    while (taken.has(`${String(Math.floor(next / width))}:${String(next % width)}`)) next += 1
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
