import type * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import { privateIn } from "./recording-told.js"
import type { SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { bandOf } from "./split-phone.js"

const mostRead = 40
const mostTold = 20
const atEdge = 1.5
const how =
  "On a Mac that is Shift, Command and 4, on Windows the Windows key, Shift and S, on a phone its two side buttons."

const textOf = (part: SplitLayer) => (part.kind === "words" || part.kind === "picture" ? (part.text ?? "") : "")

function readOn({ layers }: Pick<Split, "layers">): string {
  const lines = layers.flatMap((part) => (textOf(part) === "" ? [] : [part])).toSorted((a, b) => a.box.y - b.box.y)
  const shown = lines.slice(0, mostRead).map((part) => quote(textOf(part)))
  return lines.length > shown.length ? `${shown.join(", ")} and more` : shown.join(", ")
}

type Photo = Pick<Split, "layers" | "trouble">

export function photoRefusal(split: Photo): string | undefined {
  if (split.trouble !== "angled") return undefined
  return `This is a photo of a screen, taken at an angle, so its words and buttons can't become layers. Ask the person for the screenshot itself. ${how} If the photo is all they have, build the screen new from the parts you need and let them check every word. It seems to say: ${readOn(split)}.`
}

const troubles = {
  photo: `This looks like a photo of a screen, or a screenshot made larger, so it stays soft up close. Ask the person for the screenshot itself. ${how}`,
  small:
    "This picture is too small to read for sure, and it turns soft up close. A chat often makes pictures smaller, so ask the person for the original file.",
} as const

export function blurryFor(split: Photo, words: readonly string[]): string | undefined {
  const { trouble } = split
  if (trouble === undefined || trouble === "angled") return photoRefusal(split)
  if (words.length > 0) return undefined
  return `Nothing was changed. ${troubles[trouble]} If this is all they have, give words, every line you read on it.`
}

function cutNotes({ layers, width }: Split): string[] {
  const words = layers.filter((part) => {
    const isLine = part.kind === "words" || (part.kind === "picture" && part.role === "words")
    return isLine && /[\p{L}\p{N}]/u.test(textOf(part))
  })
  const sides = [
    { side: "left", own: words.filter(({ box }) => box.x <= atEdge) },
    { side: "right", own: words.filter(({ box }) => box.x + box.w >= width - atEdge) },
  ]
  return sides.flatMap(({ side, own }) =>
    own.length === 0
      ? []
      : [
          `Words are cut off at the ${side} edge: ${own
            .slice(0, 3)
            .map((part) => quote(textOf(part)))
            .join(", ")}. Keep that edge out of the shot, or ask for the whole screen.`,
        ],
  )
}

function phoneNotes(split: Split): string[] {
  const bar = split.layers.find((part) => part.kind === "group" && part.role === "status")
  if (bar === undefined) return []
  const over = bandOf(split.layers, split)
  return [
    `${quote(bar.name)} is the phone's own, with its time and battery. Hide it unless the video shows a phone.`,
    ...(over === undefined
      ? []
      : [
          `A message seems to lie over the top of the app${over === "" ? "" : `, from ${quote(over)}`}. What is under it can't be seen, so ask for the screenshot again without it.`,
        ]),
  ]
}

export function needsOf(split: Split, ids: ReadonlyMap<number, doom.NodeId>) {
  const hidden = split.layers.flatMap((part) => {
    const kind = privateIn(textOf(part))
    return kind === undefined ? [] : [`${ids.get(part.id)!} ${quote(textOf(part))}: ${kind}`]
  })
  const { trouble } = split
  return {
    hidden: hidden.slice(0, mostTold),
    first: trouble === undefined || trouble === "angled" ? [] : [troubles[trouble]],
    notes: [
      ...cutNotes(split),
      ...phoneNotes(split),
      ...(hidden.length === 0 ? [] : ["Hide or rewrite what private lists before anybody sees the video."]),
    ],
  }
}
