import type * as doom from "@airdesign/doom"

type Stays = Pick<doom.Undone, "kept" | "left" | "waiting">

export function runUndoStays(
  edits: readonly doom.RunEdit[],
  stays: Stays,
  now: doom.Doom,
  owned: ReadonlySet<doom.Rev>,
): Stays & {
  readonly later?: readonly doom.NodeId[]
} {
  const created = new Set(
    edits.flatMap(({ writes }) => writes.filter(({ prop }) => prop === "type").map(({ node }) => node)),
  )
  const since = edits[0]?.rev ?? now.rev
  const mine = new Set<doom.Rev>([...owned, ...edits.map(({ rev }) => rev)])
  const touched = new Set(edits.flatMap(({ writes }) => writes.map(({ node }) => node)))
  const changedLater = [...touched].filter(
    (node) =>
      !created.has(node) &&
      now.nodes.has(node) &&
      [...(now.revs.get(node)?.values() ?? [])].some((at) => at > since && !mine.has(at)),
  )
  const later = [...new Set([...stays.kept.filter((node) => !created.has(node)), ...changedLater])]
  const { kept, left, waiting } = stays
  return { kept, left, waiting, ...(later.length === 0 ? {} : { later }) }
}
