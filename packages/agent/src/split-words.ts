import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import type { SplitPart } from "./deck-host.js"
import type { Split } from "./split-layers.js"

const mostTold = 60
const mostUnsure = 80
const worth: Readonly<Record<string, number>> = {
  button: 0,
  field: 1,
  bar: 2,
  card: 3,
  row: 4,
  tag: 5,
  words: 6,
  photo: 7,
  box: 8,
  icon: 9,
  line: 10,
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

function whereOf({ box }: SplitPart, { width, height }: Split): string {
  const third = (middle: number, names: readonly [string, string, string]) =>
    names[middle < 1 / 3 ? 0 : middle < 2 / 3 ? 1 : 2]
  const up = third((box.y + box.h / 2) / height, ["top", "", "bottom"])
  const side = third((box.x + box.w / 2) / width, ["left", "", "right"])
  return [up, side].filter((each) => each !== "").join(" ") || "middle"
}

const kindOf = (part: SplitPart) => (part.kind === "words" ? "words" : part.role)

function colourOf(part: SplitPart): string {
  if (part.kind === "words") return colourWord(part.color)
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

export function splitAnswer(view: doom.Doom, id: doom.NodeId, split: Split) {
  const ids = idsOf(view, id, split)
  const parts = split.layers.filter(({ parent }) => parent >= 0)
  const unsure = parts.flatMap((part) =>
    part.kind === "picture" && part.unsure === true ? [{ id: ids.get(part.id)!, reads: part.text ?? "" }] : [],
  )
  const doubted = new Set(unsure.map((each) => each.id))
  const listed = parts
    .filter((part) => !doubted.has(ids.get(part.id)!))
    .toSorted((a, b) => (worth[kindOf(a)] ?? 8) - (worth[kindOf(b)] ?? 8) || b.box.w * b.box.h - a.box.w * a.box.h)
  const told = listed.slice(0, mostTold).map((part) => {
    const still = part.kind === "picture" && part.role === "words" ? "words, still a picture" : ""
    const looks = [still, colourOf(part), whereOf(part, split)].filter((each) => each !== "").join(", ")
    return `${ids.get(part.id)!} ${quote(part.name)} (${looks})`
  })
  const notes = [
    ...(listed.length > mostTold
      ? [`${String(listed.length - mostTold)} smaller layers are not listed: get({ target: "${id}" }) has them all.`]
      : []),
    ...(unsure.length > 0
      ? [
          `${String(unsure.length)} pieces of text could not be read for sure, so they stay sharp pictures, listed in unsure with what they seem to say. Look at the screenshot and send the right words for the ones you will change or bring close, each with split({ target: "<its id>", words: "<the line>" }).${unsure.length > mostUnsure ? ` The first ${String(mostUnsure)} are listed.` : ""} Next time give words, every line you read on the screenshot, in the first call.`,
        ]
      : []),
  ]
  return {
    id,
    layers: told,
    ...(unsure.length > 0 ? { unsure: unsure.slice(0, mostUnsure) } : {}),
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
  }
}
