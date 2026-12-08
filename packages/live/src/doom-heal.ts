import * as doom from "@airdesign/doom"
import { variablesOf } from "@airdesign/taste"

export const restyling = (before: doom.Doom, edit: Pick<doom.Edit, "writes">): boolean =>
  edit.writes.some((write) => before.nodes.get(write.node)?.type === "deck" && doom.restyles(write.prop))

const lookOf = (fold: doom.Doom) => {
  const deck = doom.deckNode(fold)
  return [deck?.theme, deck?.size, deck?.values]
}

export const restyled = (before: doom.Doom, after: doom.Doom): boolean => !doom.sameValue(lookOf(before), lookOf(after))

export function healWrites(fold: doom.Doom): readonly doom.Write[] {
  const deck = doom.deckNode(fold)
  if (deck?.theme === undefined || deck.size === undefined) return []
  const { theme, size, values } = doom.deckOf(fold)
  const rebound = doom.reboundWrites(fold, variablesOf(theme, size, values))
  const kept = [...new Set(rebound.map((write) => write.node))].flatMap((node): doom.Write[] => {
    const bound = doom.propOf(fold.nodes.get(node), "bound")
    const base = fold.revs.get(node)?.get("bound")
    return bound === undefined || base === undefined ? [] : [{ node, prop: "bound", value: bound, base }]
  })
  return rebound.length === 0 ? [] : [...rebound, ...kept]
}
