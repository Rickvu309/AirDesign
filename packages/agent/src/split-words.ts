import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import { isLeftOut, type SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { maybeNote, needsOf } from "./split-needs.js"
import type { Likeness } from "./split-like.js"
import type { Swap } from "./split-swap.js"

const mostTold = 60
const mostUnsure = 80
const worth: Readonly<Record<string, number>> = {
  button: 0,
  field: 1,
  bar: 2,
  card: 3,
  row: 4,
  group: 5,
  status: 5,
  message: 5,
  tag: 6,
  words: 7,
  photo: 8,
  box: 9,
  icon: 10,
  line: 11,
}

function colourWord([r, g, b]: readonly number[]): string {
  const [most, least] = [Math.max(r!, g!, b!), Math.min(r!, g!, b!)]
  const spread = most - least
  if (spread < 18 || spread < 0.1 * most) return most > 238 ? "white" : most < 45 ? "black" : "grey"
  const turn = most === r ? ((g! - b!) / spread + 6) % 6 : most === g ? (b! - r!) / spread + 2 : (r! - g!) / spread + 4
  const names = ["red", "orange", "yellow", "green", "green", "teal", "teal", "blue", "blue", "purple", "pink", "red"]
  const own = names[Math.round(turn * 2) % 12]!
  return least > 200 ? `pale ${own}` : most < 90 ? `dark ${own}` : own
}

function whereOf({ box }: SplitLayer, { width, height }: Split): string {
  const third = (middle: number, names: readonly [string, string, string]) =>
    names[middle < 1 / 3 ? 0 : middle < 2 / 3 ? 1 : 2]
  const up = third((box.y + box.h / 2) / height, ["top", "", "bottom"])
  const side = third((box.x + box.w / 2) / width, ["left", "", "right"])
  return [up, side].filter((each) => each !== "").join(" ") || "middle"
}

const kindOf = (part: SplitLayer) => (part.kind === "words" ? "words" : part.role)

function colourOf(part: SplitLayer): string {
  if (part.kind === "words") return colourWord(part.color)
  if (part.kind === "group") return ""
  if (part.kind === "picture") return part.colour === null ? "" : colourWord(part.colour)
  const { fill } = part
  return colourWord(fill.kind === "flat" ? fill.rgb : fill.at)
}

function idsOf(view: doom.Doom, group: doom.NodeId, split: Split): ReadonlyMap<number, doom.NodeId> {
  const ids = new Map<number, doom.NodeId>()
  const page = split.layers.find(({ parent }) => parent < 0)!
  const walk = (node: doom.NodeId, id: number) => {
    const parts = split.layers.filter(({ parent }) => parent === id)
    const held = doom.childrenOf(view, node)
    const nodes = held.slice(held.length - parts.length)
    for (const [at, part] of parts.entries()) {
      ids.set(part.id, nodes[at]!.id)
      walk(nodes[at]!.id, part.id)
    }
  }
  walk(group, page.id)
  return ids
}

function nearNote(parts: readonly SplitLayer[]): string[] {
  const near = parts.flatMap((part) => (part.kind === "words" && part.near === true ? [part] : []))
  if (near.length === 0) return []
  const shown = near.slice(0, 3).map(({ name }) => quote(name))
  const rest = near.length > shown.length ? ` and ${String(near.length - shown.length)} more` : ""
  const faces = [...new Set(near.map(({ family }) => family))].join(", ")
  return [
    `No font here is exactly like the one of ${shown.join(", ")}${rest}, so the nearest is used: ${faces}. Where the exact letters matter, as in a logo, put a crop of the screenshot there instead.`,
  ]
}

function unsureNote(count: number, isPoor: boolean): string {
  const send = `split({ target: "<its id>", words: "<the line>" })`
  const more = count > mostUnsure ? ` The first ${String(mostUnsure)} are listed.` : ""
  if (isPoor)
    return `Its words stay pictures, listed in unsure with what they seem to say. If this is all there is, send the words you will show, each with ${send}.${more}`
  const [some, stay] =
    count === 1 ? ["1 piece", "it stays a sharp picture"] : [`${String(count)} pieces`, "they stay sharp pictures"]
  return `${some} of text could not be read for sure, so ${stay}, listed in unsure with what it seems to say. Look at the screenshot and send the right words for the ones you will change or bring close, each with ${send}.${more} Next time give words, every line you read on the screenshot, in the first call.`
}

export function splitAnswer(view: doom.Doom, id: doom.NodeId, split: Split, likeness?: Likeness) {
  const ids = idsOf(view, id, split)
  const [hidden, away] = [new Set(split.layers.filter(isLeftOut).map((part) => part.id)), new Set<number>()]
  for (const { id: own, parent } of split.layers) if (hidden.has(parent) || away.has(parent)) away.add(own)
  const parts = split.layers.filter(({ id: own, parent }) => parent >= 0 && !away.has(own))
  const unsure = parts.flatMap((part) =>
    part.kind === "picture" && part.unsure === true ? [{ id: ids.get(part.id)!, reads: part.text ?? "" }] : [],
  )
  const doubted = new Set(unsure.map((each) => each.id))
  const listed = parts
    .filter((part) => !doubted.has(ids.get(part.id)!))
    .toSorted((a, b) => (worth[kindOf(a)] ?? 9) - (worth[kindOf(b)] ?? 9) || b.box.w * b.box.h - a.box.w * a.box.h)
  const plain = (part: SplitLayer) => (part.kind === "words" ? part.text : part.name)
  const again = new Map<string, number>()
  for (const part of parts) again.set(plain(part), (again.get(plain(part)) ?? 0) + 1)
  const homeOf = (part: SplitLayer) => {
    const home = again.get(plain(part))! > 1 ? parts.find(({ id: own }) => own === part.parent) : undefined
    return home === undefined ? "" : `in ${quote(home.name)}`
  }
  const told = listed.slice(0, mostTold).map((part) => {
    const still = part.kind === "picture" && part.role === "words" ? "words, still a picture" : ""
    const looks = [isLeftOut(part) ? "hidden" : "", still, colourOf(part), whereOf(part, split), homeOf(part)]
      .filter((each) => each !== "")
      .join(", ")
    return `${ids.get(part.id)!} ${quote(part.name)} (${looks})`
  })
  const needs = needsOf(
    split,
    split.layers.filter(({ id: own }) => !away.has(own)),
    ids,
  )
  const notes = [
    ...needs.first,
    ...(listed.length > mostTold
      ? [`${String(listed.length - mostTold)} smaller layers are not listed: get({ target: "${id}" }) has them all.`]
      : []),
    ...(unsure.length > 0 ? [unsureNote(unsure.length, split.trouble !== undefined)] : []),
    ...needs.notes,
    ...nearNote(parts),
  ]
  return {
    id,
    layers: told,
    ...(likeness === undefined ? {} : { compared: likeness.tell(ids) }),
    ...(unsure.length > 0 ? { unsure: unsure.slice(0, mostUnsure) } : {}),
    ...(needs.hidden.length > 0 ? { private: needs.hidden } : {}),
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
  }
}

const short = <Item>(items: readonly Item[]) => items.slice(0, mostTold)

export function swapAnswer(swap: Swap) {
  const { intent, changed, moved, added, gone, kept, unsure, lost, names, left, out, stale, message, maybe } = swap
  const notes = [
    ...(message === undefined
      ? []
      : [
          `${quote(message)} lay over the new screenshot, so it is left out. What the film shows under it stays as it was. Tell the person in one line, and that a screenshot without it shows the rest.`,
        ]),
    ...(maybe === undefined ? [] : [maybeNote(maybe)]),
    ...(kept.length > 0 ? ["What the film had changed itself stays as it was, listed in kept."] : []),
    ...(unsure.length > 0
      ? [
          'The words in unsure could not be read for sure, so they are sharp pictures now. Read each on the new screenshot and send it: split({ target: "<its id>", words: "<the line>" }).',
        ]
      : []),
    ...(left.length > 0
      ? [
          "The layers in left stay as they were, because it wasn't sure what they are now: reads is what the new screenshot seems to say there. Look at each, and change it yourself if it should.",
        ]
      : []),
    ...(out.length > 0
      ? [
          'The layers in out may be what the film had taken out, hidden or written over, so they are hidden. Bring one back only if a stranger may read it: update({ target: "<its id>", hidden: false }).',
        ]
      : []),
    ...(stale.length > 0
      ? ["The layers in outside were taken out of this frame and still show the old screenshot's words."]
      : []),
    ...(lost.length > 0
      ? [
          `These layers move, or point at something, that is no longer on the screenshot: ${short(lost).map(quote).join(", ")}. Look at their moves.`,
        ]
      : []),
    ...(added.length > 0 ? ["Look at what was added for private details before you show the film."] : []),
  ]
  const named = (id: doom.NodeId) => `${id} ${quote(names.get(id) ?? "")}`
  return {
    id: intent.target,
    changed: short([...changed]).map(
      ([id, says]) => `${named(id)} ${says === "" ? "looks different" : `now says ${quote(says)}`}`,
    ),
    moved: short(moved).map(named),
    added: short(added).map((name) => `${quote(name)}`),
    gone: short(gone).map((name) => `${quote(name)}`),
    ...(kept.length > 0 ? { kept: short(kept).map(named) } : {}),
    ...(unsure.length > 0 ? { unsure: unsure.slice(0, mostUnsure) } : {}),
    ...(left.length > 0 ? { left: left.slice(0, mostUnsure) } : {}),
    ...(out.length > 0 ? { out: short(out).map(({ id, reads }) => `${id} ${quote(reads)}`) } : {}),
    ...(stale.length > 0 ? { outside: stale.slice(0, mostUnsure) } : {}),
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
  }
}
