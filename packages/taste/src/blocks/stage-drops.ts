import type { Kit } from "../parts/define-part.js"
import type { Cell } from "./stage-wires.js"
import type { Refuse } from "./zone-layout.js"

type Drop = { readonly name: string; readonly from: Cell; readonly to: Cell }

export function checkDrop({ name, from, to }: Drop, cells: readonly (readonly (readonly Cell[])[])[], refuse: Refuse) {
  const column = cells[from.stage]!.flat(1)
  if (column[column.indexOf(from) + 1] !== to)
    refuse(
      "links",
      `${name}: a link inside one stage joins a card to the card straight below it. Move ${to.part.name} under ${from.part.name}`,
    )
  if (to.row === from.row)
    refuse("links", `${name}: a link inside one stage moves to the lane below. Put ${to.part.name} in the next lane`)
}

export function dropRoom<D extends Drop>(
  drops: readonly D[],
  rows: number,
  rowsWith: (room: readonly number[]) => (cell: Cell) => number,
  cardHeight: number,
  need: (drop: D) => number,
) {
  const room = Array.from({ length: rows }, () => 0)
  for (const drop of drops.toSorted((a, b) => a.to.row - b.to.row)) {
    const y = rowsWith(room)
    room[drop.to.row] =
      room[drop.to.row]! + Math.max(0, Math.ceil(need(drop) - (y(drop.to) - y(drop.from) - cardHeight)))
  }
  return room
}

export function dropArrow({ name, from, to }: Drop, label: string, keyFor: (name: string) => string, kit: Kit) {
  return kit.part("arrow", {
    name,
    from: keyFor(from.part.name),
    to: keyFor(to.part.name),
    direction: "down",
    route: "straight",
    label,
  })
}
