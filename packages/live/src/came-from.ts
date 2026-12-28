import type * as doom from "@airdesign/doom"

export type CameFrom = ReadonlyMap<string, string>
type Presses = ReadonlyMap<string, { readonly from?: CameFrom | undefined }>
type Turn = Exclude<doom.Undoable, { readonly pressed: doom.Pressed }>
type Writers = NonNullable<doom.UndoBy["writers"]>
type Cell = Pick<doom.Write, "node" | "prop">

const between = "\u0000"
const cellOf = ({ node, prop }: Cell) => `${node}${between}${prop}`

function runWriter(now: doom.Doom, edits: readonly doom.RunEdit[], { node, prop }: Cell): doom.Rev | null | undefined {
  let writer: doom.Rev | null | undefined
  let first = true
  for (const edit of edits.toReversed()) {
    const was = edit.replaced.find((each) => each.node === node && each.key === prop)
    if (was === undefined) continue
    if (!first && writer !== edit.rev) return writer
    writer = was.rev
    first = false
  }
  return first ? now.revs.get(node)?.get(prop) : writer
}

export function cameFrom(
  now: doom.Doom,
  writes: readonly Cell[],
  turn: Turn,
  presses: Presses,
  hands: ReadonlySet<string>,
): CameFrom {
  const then = "step" in turn ? turn.before : now
  const named = new Map([...then.onces].map(([once, rev]) => [rev, once]))
  return new Map(
    writes.flatMap((cell) => {
      const rev = "step" in turn ? then.revs.get(cell.node)?.get(cell.prop) : runWriter(now, turn.run, cell)
      const once = (rev == null ? undefined : named.get(rev)) ?? ""
      const hand = hands.has(once) ? once : presses.get(once)?.from?.get(cellOf(cell))
      return hand === undefined ? [] : [[cellOf(cell), hand]]
    }),
  )
}

export function writersOf(now: doom.Doom, run: readonly doom.RunEdit[], presses: Presses): Writers {
  const wrote = new Map(
    run.flatMap(({ writes, replaced, rev }) =>
      [...writes, ...replaced.map(({ node, key }) => ({ node, prop: key }))].map(
        (write) => [cellOf(write), rev] as const,
      ),
    ),
  )
  const writers = new Map<doom.NodeId, Map<doom.WriteKey, doom.Rev>>()
  for (const [press, { from }] of presses) {
    const pressed = now.onces.get(press)
    if (pressed === undefined) continue
    for (const [cell, hand] of from ?? []) {
      const [node, prop] = cell.split(between) as [doom.NodeId, doom.WriteKey]
      const by = now.onces.get(hand)
      if (by === undefined || by < (wrote.get(cell) ?? 0) || now.revs.get(node)?.get(prop) !== pressed) continue
      writers.set(node, (writers.get(node) ?? new Map<doom.WriteKey, doom.Rev>()).set(prop, by))
    }
  }
  return writers
}
