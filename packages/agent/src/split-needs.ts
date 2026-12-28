import type * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import { privateIn } from "./recording-told.js"
import type { SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { messageOver } from "./split-phone.js"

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
  return `This is a photo of a screen, taken at an angle, so its words and buttons can't become sharp layers. Tell the person so in one line and ask for the screenshot itself. ${how} Don't wait for it: go on now and draw the few parts you need new and large, with the words you can read on the photo yourself, and ask them to check those words. It seems to say: ${readOn(split)}.`
}

const troubles = {
  photo: `This looks like a photo of a screen, or a screenshot made larger, so it stays soft up close. Ask the person for the screenshot itself. ${how}`,
  small:
    "This picture is too small to read for sure, and it turns soft up close. A chat often makes pictures smaller, so ask the person for the original file.",
} as const

export function blurryFor(split: Photo, words: readonly string[]): string | undefined {
  const { trouble } = split
  if (trouble === undefined) return undefined
  if (trouble === "angled")
    return `Nothing was changed. This is a photo of a screen, taken at an angle. Tell the person so in one line and ask for the screenshot itself. ${how} If only a word or a number is new on it, change that one yourself with update and ask them to check it.`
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

function phoneNotes(split: Split, ids: ReadonlyMap<number, doom.NodeId>): string[] {
  const [bar, message] = (["status", "message"] as const).map((role) =>
    split.layers.find((part) => part.kind === "group" && part.role === role),
  )
  if (bar === undefined) return []
  const show = (id: number) => `update({ target: "${ids.get(id)!}", hidden: false })`
  const over = message === undefined ? messageOver(split.layers, split) : undefined
  const from = over === undefined || over.from === "" ? "" : `, from ${quote(over.from)}`
  return [
    `The phone's own clock and battery are left out: ${quote(bar.name)} is hidden. Show it only if the person asks, with ${show(bar.id)}.`,
    ...(message === undefined
      ? []
      : [
          `${quote(message.name)} lay over the top of the app, so it is hidden too, and the app's own ground shows there. Tell the person in one line, and that a screenshot without it shows what was under it.`,
        ]),
    ...(over === undefined
      ? []
      : [
          `What stands at the top${from}, may be a message that lies over the app, or the app's own. It stays for now. Look at it, and hide it if it isn't the app's.`,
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
      ...phoneNotes(split, ids),
      ...(hidden.length === 0 ? [] : ["Hide or rewrite what private lists before anybody sees the video."]),
    ],
  }
}
