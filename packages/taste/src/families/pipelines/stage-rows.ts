import { type Cell, forwardWires, type Link } from "./stage-wires.js"

export function rowPlacer({
  cells,
  cardHeight,
  top,
  inset,
  held,
  centre = false,
  links = [],
}: {
  readonly cells: readonly (readonly (readonly Cell[])[])[]
  readonly cardHeight: number
  readonly top: number
  readonly inset: number
  readonly held: (stage: number) => never
  readonly centre?: boolean
  readonly links?: readonly Pick<Link, "from" | "to">[]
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
    const slotted = ({ stage, row, slot }: Cell) => starts[row]! + shift(stage, row) + slot * (cardHeight + rowGap)
    const middleOf = (stage: number, place: (cell: Cell) => number) => {
      const placed = cells[stage]!.flat().map(place)
      if (placed.length === 0) held(stage)
      return (Math.min(...placed) + Math.max(...placed)) / 2
    }
    const lone = (cell: Cell) =>
      !centre && cell.frame !== true && cells[cell.stage]![cell.row]!.length === 1 && most(cell.row) > 1
    const partners = (cell: Cell) =>
      links
        .flatMap(({ from, to }) => (from === cell ? [to] : to === cell ? [from] : []))
        .filter((other) => other.row === cell.row && Math.abs(other.stage - cell.stage) === 1)
    const alone = cells.flat(2).filter(lone)
    let placed = new Map(alone.map((cell) => [cell, slotted(cell)]))
    const settled = (cell: Cell) =>
      placed.get(cell) ?? (cell.frame === true ? middleOf(cell.stage, slotted) : slotted(cell))
    for (let round = 0; round <= alone.length; round += 1)
      placed = new Map(
        alone.map((cell) => {
          const own = slotted(cell)
          const ys = partners(cell).map(settled)
          if (ys.length === 0) return [cell, own]
          const lowest = starts[cell.row]! + (most(cell.row) - 1) * (cardHeight + rowGap)
          return [cell, Math.min(lowest, Math.max(own, (Math.min(...ys) + Math.max(...ys)) / 2))]
        }),
      )
    const card = (cell: Cell) => placed.get(cell) ?? slotted(cell)
    const at = (cell: Cell) => (cell.frame !== true ? card(cell) : middleOf(cell.stage, card))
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
