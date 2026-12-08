import type { LayoutProps } from "../../block-tree.js"

export type Span = { readonly from: number; readonly to: number }
export type Cell = (span: Span) => NonNullable<LayoutProps["cell"]>
export type Places = { readonly cell: Cell; readonly tick: (edge: number) => NonNullable<LayoutProps["cell"]> }

export function timeColumns(spans: readonly Span[], total: number, ticks: readonly number[] = []) {
  const edges = [...new Set([0, total, ...ticks, ...spans.flatMap(({ from, to }) => [from, to])])].toSorted(
    (a, b) => a - b,
  )
  const cell: Cell = ({ from, to }) => ({
    row: 0,
    col: edges.indexOf(from),
    colSpan: edges.indexOf(to) - edges.indexOf(from),
  })
  const places: Places = { cell, tick: (edge) => ({ row: 0, col: edges.indexOf(edge) }) }
  return { columns: edges.slice(1).map((edge, at) => ({ fr: edge - edges[at]! })), places }
}
