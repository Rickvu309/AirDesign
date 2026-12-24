import { limits, type Product } from "../model/index.js"
import { applyBeforeFreeing } from "./apply-edit.js"
import type { Author, Doom, Node, Write } from "../model/index.js"
import { deckNode, deckProduct, descendantsOf, propOf, slidesOf } from "../model/index.js"
import { rev, type NodeId } from "../model/index.js"
import { isRefusal } from "../model/index.js"

export type DeckNameRules = {
  readonly deckName: Readonly<Record<Product, string>>
  readonly title: { readonly chars: string }
}

const author: Author = { kind: "person", id: "deck-name" }

function firstTitleOf(doom: Doom): { readonly id: NodeId | undefined; readonly chars: string } {
  const first = slidesOf(doom)[0]
  const title =
    first === undefined ? undefined : descendantsOf(doom, first.id).find((node) => propOf(node, "role") === "title")
  return { id: title?.id, chars: title === undefined ? "" : (propOf(title, "text")?.chars ?? "") }
}

const nameOf = (chars: string): string => [...(chars.split("\n")[0] ?? "").trim()].slice(0, limits.name).join("").trim()

const isBlank = (name: unknown, blank: string): boolean => name === undefined || name === blank

function appliedOnce(doom: Doom, writes: readonly Write[]): Doom | undefined {
  const stamped = writes.map((write) => {
    const was = doom.revs.get(write.node)?.get(write.prop)
    return write.base !== undefined || was === undefined ? write : { ...write, base: was }
  })
  const after = applyBeforeFreeing(doom, { once: "deck-name", author, writes: stamped, rev: rev(doom.rev + 1) })
  return isRefusal(after) ? undefined : after
}

function nameFollowsTitle(deck: Node, blank: string): boolean {
  const flag = propOf(deck, "nameFollows")
  return flag ?? isBlank(propOf(deck, "name"), blank)
}

export function nameFromTitleWrites(
  doom: Doom,
  writes: readonly Write[],
  starts: DeckNameRules,
  applied?: Doom,
): readonly Write[] {
  const deck = deckNode(doom)
  if (deck === undefined) return []
  const blank = starts.deckName[deckProduct(doom)]
  const ownWrites = writes.filter((write) => write.node === deck.id)
  const renamed = ownWrites.findLast((write) => write.prop === "name")
  if (renamed !== undefined) {
    if (ownWrites.some((write) => write.prop === "nameFollows")) return []
    const following = isBlank(renamed.value, blank)
    return propOf(deck, "nameFollows") === following ? [] : [{ node: deck.id, prop: "nameFollows", value: following }]
  }
  const flagged = ownWrites.findLast((write) => write.prop === "nameFollows")
  if (!(flagged === undefined ? nameFollowsTitle(deck, blank) : flagged.value === true)) return []
  const after = applied ?? appliedOnce(doom, writes)
  if (after === undefined) return []
  const { id, chars } = firstTitleOf(after)
  const before = firstTitleOf(doom).id
  if (before === id && !writes.some((write) => write.node === id && write.prop === "text")) return []
  const unwritten = chars === starts.title.chars
  if (unwritten && before === id) return []
  const typed = unwritten ? "" : nameOf(chars)
  const name = typed === "" ? blank : typed
  if (name === propOf(deck, "name")) return []
  const based = (prop: "name" | "nameFollows", value: unknown): Write => {
    const base = doom.revs.get(deck.id)?.get(prop)
    return { node: deck.id, prop, value, ...(base === undefined ? {} : { base }) }
  }
  const flag = propOf(deck, "nameFollows") === true || flagged !== undefined ? [] : [based("nameFollows", true)]
  return [based("name", name), ...flag]
}

export function deckNameFollows(doom: Doom, starts: DeckNameRules): boolean {
  const deck = deckNode(doom)
  return deck !== undefined && nameFollowsTitle(deck, starts.deckName[deckProduct(doom)])
}
