import { type Cell, forwardWires, type Link } from "./stage-wires.js"

export function rowPlacer({
  cells,
  cardHeight,
  top,
  inset,
  held,
  centre = false,
}: {
  readonly cells: readonly (readonly (readonly Cell[])[])[]
  readonly cardHeight: number
  readonly top: number
  readonly inset: number
  readonly held: (stage: number) => never
  readonly centre?: boolean
}) {
  const rows = cells[0]?.length ?? 0
  return (rowGap: number, room: readonly number[] = [], boundary = rowGap) => {
    const heights = Array.from(
      { length: rows },
      (_, row) =>
        (room[row] ?? 0) +
        Math.max(...cells.map((column) => column[row]!.length)) * (cardHeight + rowGap) -
        rowGap +
        boundary,
    )
    const starts = heights.map(
      (_, row) => top + (room[row] ?? 0) + heights.slice(0, row).reduce((sum, next) => sum + next, 0),
    )
    const most = (row: number) => Math.max(...cells.map((column) => column[row]!.length))
    const shift = (stage: number, row: number) =>
      centre ? ((most(row) - cells[stage]![row]!.length) * (cardHeight + rowGap)) / 2 : 0
    const card = ({ stage, row, slot }: Cell) => starts[row]! + shift(stage, row) + slot * (cardHeight + rowGap)
    const at = (cell: Cell) => {
      if (cell.frame !== true) return card(cell)
      const placed = cells[cell.stage]!.flat().map(card)
      if (placed.length === 0) held(cell.stage)
      return (Math.min(...placed) + Math.max(...placed)) / 2
    }
    return { rowY: starts, y: at, height: top + heights.reduce((sum, next) => sum + next, 0) - boundary + inset }
  }
}

export function shortfallOf(
  gutters: readonly (readonly Link[])[],
  labelHeight: (column: number, name: string) => number,
  {
    cardHeight,
    room,
    endLabels,
    turned,
  }: {
    readonly cardHeight: number
    readonly room: number
    readonly endLabels: boolean
    readonly turned: {
      readonly shortfalls: (rowAt: (cell: Cell) => number, height: number, room: number) => readonly number[]
    }
  },
) {
  return (rowAt: (cell: Cell) => number, within?: boolean) =>
    Math.max(
      0,
      ...(within === false ? [] : turned.shortfalls(rowAt, cardHeight, room)),
      ...gutters.flatMap((group, column) =>
        forwardWires(group, rowAt).map((wire) => {
          const rise = Math.abs(rowAt(wire.from) + cardHeight * wire.start - rowAt(wire.to) - cardHeight * wire.end)
          if (rise < 1 || endLabels || (within !== undefined && within !== (wire.from.row === wire.to.row))) return 0
          return labelHeight(column, wire.name) + room - rise
        }),
      ),
    )
}
