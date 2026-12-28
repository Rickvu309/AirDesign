import { type Move, sameValue } from "@airdesign/doom"
import { says, shifts } from "./spots.js"
import type { Moves } from "./when.js"

type Runs = { readonly rows: ReadonlyMap<string, readonly Row[]>; readonly tied: ReadonlySet<string> }
type Row = { readonly layer: string; readonly move: number }

const least = 3
export const rowKey = (layer: string, move: number) => `${layer} ${String(move)}`

const isPlain = (move: Move) =>
  (move.by ?? move.part ?? move.press) === undefined &&
  says(move, shifts) &&
  !says(move, ["typed", "count", "mask", "reveal", "scroll", "as"])
const wayOf = ({ from, to, steps, for: long, feel, back }: Move) => [from, to, steps, long, feel, back]

export function runsOf(motion: Moves): Runs {
  const rows = new Map<string, Row[]>()
  for (const [layer, { moves }] of Object.entries(motion))
    for (const move of moves) {
      const mark = move.with
      if (mark?.move === undefined || mark.layer === layer || move.sound !== undefined || !isPlain(move)) continue
      const lead = motion[mark.layer]?.moves.find(({ id }) => id === mark.move)
      if (lead === undefined || !move.plus || !isPlain(lead) || !sameValue(wayOf(lead), wayOf(move))) continue
      const key = rowKey(mark.layer, mark.move)
      const row = rows.get(key) ?? [{ layer: mark.layer, move: mark.move }]
      rows.set(key, [...row, { layer, move: move.id }])
    }
  for (const [key, row] of rows) if (row.length < least) rows.delete(key)
  const tied = [...rows.values()].flatMap((row) => row.slice(1).map(({ layer, move }) => rowKey(layer, move)))
  return { rows, tied: new Set(tied) }
}
