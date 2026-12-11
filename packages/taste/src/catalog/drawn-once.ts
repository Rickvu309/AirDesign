import type { Props, TreeNode } from "@airdesign/doom"

import { fixedFacts } from "../tree/index.js"

type Look = { readonly theme: unknown; readonly size: unknown; readonly values?: unknown }
type Room = { readonly w?: number; readonly h?: number }
type Drawn = { readonly tree: TreeNode; readonly fills: boolean }
type Drawing = { readonly deck: Look; readonly room: Room; readonly drawn: Drawn }

const drawings = new WeakMap<Props["origin"], readonly Drawing[]>()
const kept = fixedFacts.drawingsKeptPerBlock

const same = (one: Drawing, deck: Look, room: Room) =>
  one.deck.theme === deck.theme &&
  one.deck.size === deck.size &&
  one.deck.values === deck.values &&
  one.room.w === room.w &&
  one.room.h === room.h

export function drawnOnce(origin: Props["origin"], deck: Look, room: Room, draw: () => Drawn): Drawn {
  const held = drawings.get(origin) ?? []
  const known = held.find((one) => same(one, deck, room))
  if (known !== undefined) return known.drawn
  const drawn = draw()
  drawings.set(origin, [{ deck, room, drawn }, ...held].slice(0, kept))
  return drawn
}
