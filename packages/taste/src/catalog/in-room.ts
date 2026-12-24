import type { DeckValues, ProductSize, Theme, TreeNode } from "@airdesign/doom"
import { BlockPropertyError } from "../tree/index.js"
import type { Room } from "../families/kit/index.js"
import { kitFor } from "../parts/index.js"
import { variablesOf } from "../variables/index.js"
import { resolvedMinimum } from "./block-minimums.js"
import type { definitions } from "./block-list.js"

type Deck = { readonly theme: Theme; readonly size: ProductSize; readonly values?: DeckValues | undefined }

function leastWidth(definition: (typeof definitions)[number], deck: Deck) {
  const variables = variablesOf(deck.theme, deck.size, deck.values)
  const kit = kitFor(definition, { theme: deck.theme, variables })
  return resolvedMinimum(definition.minimumOf(definition.forms.at(-1)!, kit), variables).w
}

type Choice<L> = { readonly tree: TreeNode; readonly laid?: L; readonly level?: number }

function inRoom<L>(
  room: Room,
  choose: (room: Room) => Choice<L>,
  { least, laidIn }: { readonly least: () => number; readonly laidIn: (tree: TreeNode, room: Room) => L },
): Choice<L> {
  if (room.w === undefined && room.h === undefined) return choose(room)
  try {
    const got = choose(room)
    if (got.laid !== undefined) return got
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
  }
  const across = room.w === undefined ? {} : { w: Math.max(least(), room.w) }
  const free = choose(across)
  return room.h === undefined ? free : { ...free, laid: laidIn(free.tree, { ...across, h: room.h }) }
}

export function narrowAware<L>(
  definition: (typeof definitions)[number],
  deck: Deck,
  choose: (room: Room) => Choice<L>,
  laidIn: (tree: TreeNode, room: Room) => L,
) {
  return (room: Room): Choice<L> =>
    definition.leastWhenNarrow !== true
      ? choose(room)
      : inRoom(room, choose, { least: () => leastWidth(definition, deck), laidIn })
}
