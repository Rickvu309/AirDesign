import type { Kit } from "../../parts/index.js"
import type { Cell } from "./stage-wires.js"
import type { Refuse } from "../zones/index.js"
import { quote } from "../../tree/index.js"
import { plain } from "./stage-wires.js"

type Drop = { readonly name: string; readonly from: Cell; readonly to: Cell }

export function checkDrop({ name, from, to }: Drop, cells: readonly (readonly (readonly Cell[])[])[], refuse: Refuse) {
  const column = cells[from.stage]!.flat(1)
  if (column[column.indexOf(from) + 1] === to && to.row !== from.row) return
  const lane = cells
    .map((rows) => rows[from.row + 1]?.[0]?.part.lane?.trim())
    .find((each) => each !== undefined && each !== "")
  const leave = `leave ${quote(to.part.name)} out, with every link to it, and name it in the does of ${quote(from.part.name)}`
  refuse(
    "links",
    lane === undefined
      ? `${name}: a link inside one stage joins a card to the card straight below it, and ${quote(from.part.name)} has no lane below. Best: ${leave}. Or put ${quote(to.part.name)} in the next stage`
      : `${name}: a link inside one stage joins a card to the card straight below it. Best: ${leave}. Or put ${quote(to.part.name)} in lane ${lane}, the lane after ${quote(from.part.name)}, listed before the other parts of that lane in elements`,
  )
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

export function dropArrow(
  { name }: Drop,
  label: string,
  ends: { readonly from: string; readonly to: string },
  kit: Kit,
  lit = false,
) {
  return kit.part("arrow", {
    name,
    from: ends.from,
    to: ends.to,
    direction: "down",
    route: "straight",
    treatment: "route",
    label: plain(label),
    ...(lit ? { emphasis: "emphasised" } : {}),
  })
}
