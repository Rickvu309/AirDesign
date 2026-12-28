import type * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import { privateIn } from "./recording-told.js"
import type { SplitLayer } from "./split-groups.js"
import type { Split } from "./split-layers.js"
import { appWordsIn, messageOver } from "./split-phone.js"

const mostRead = 40
const mostTold = 20
const atEdge = 1.5
const nearlyAll = 0.85
const how =
  "On a Mac that is Shift, Command and 4, on Windows the Windows key, Shift and S, on a phone its two side buttons."

const textOf = (part: SplitLayer) => (part.kind === "words" || part.kind === "picture" ? (part.text ?? "") : "")

function readOn({ layers }: Pick<Split, "layers">): string {
  const lines = layers.flatMap((part) => (textOf(part) === "" ? [] : [part])).toSorted((a, b) => a.box.y - b.box.y)
  const shown = lines.slice(0, mostRead).map((part) => quote(textOf(part)))
  return lines.length > shown.length ? `${shown.join(", ")} and more` : shown.join(", ")
}

function isWhole({ layers, clear, width, height }: Split): boolean {
  if (clear || layers.filter(({ kind }) => kind === "shape").length > 1) return false
  const pictures = layers.filter(({ kind }) => kind === "picture")
  const sure = layers.filter(({ kind }) => kind === "words").length
  const isMost = pictures.some(({ box }) => box.w * box.h > nearlyAll * width * height)
  return isMost && sure <= pictures.filter((part) => textOf(part) !== "").length
}

export function photoRefusal(split: Split): string | undefined {
  const isLeaning = split.trouble === "angled"
  if (!isLeaning && !isWhole(split)) return undefined
  const read = readOn(split)
  return [
    isLeaning
      ? "This is a photo of a screen, taken at an angle, so its words and buttons can't become sharp layers. Tell"
      : "This is one picture with nothing in it to take apart, so it stays as it is and can be used whole. If it's a camera photo of an app on a screen, tell",
    `the person so in one line and ask for the screenshot itself. ${how} Don't wait for it: go on now and draw the few parts you need new and large, with the words you can read on the photo yourself, and ask them to check those words.`,
    ...(read === "" ? [] : [`It seems to say: ${read}.`]),
  ].join(" ")
}

const troubles = {
  photo: `This looks like a photo of a screen, or a screenshot made larger, so it stays soft up close. Ask the person for the screenshot itself. ${how}`,
  small:
    "This picture is too small to read for sure, and it turns soft up close. A chat often makes pictures smaller, so ask the person for the original file.",
} as const

export function blurryFor(split: Split, words: readonly string[], was: Split): string | undefined {
  const { trouble } = split
  if (trouble === "angled" || (isWhole(split) && !isWhole(was)))
    return `Nothing was changed. This is one picture with nothing in it to compare, as a camera photo of a screen is. Tell the person so in one line and ask for the screenshot itself. ${how} If only a word or a number is new on it, change that one yourself with update and ask them to check it.`
  if (trouble === undefined || words.length > 0) return undefined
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

export const coveredNote = (name: string) =>
  `Nothing was changed. ${quote(name)} lies over the new screenshot and hides a part of the app. Tell the person so in one line and ask for the same screenshot without the message.`

export const maybeNote = (from: string) =>
  `What stands at the top${from === "" ? "" : `, from ${quote(from)}`}, may be a message that lies over the app, or the app's own. It stays for now. Look at it, and hide it if it isn't the app's.`

const listed = (texts: readonly string[]) => texts.map((text) => quote(text)).join(", ")

function phoneNotes(split: Split, ids: ReadonlyMap<number, doom.NodeId>): string[] {
  const { layers } = split
  const [bars, messages] = (["status", "message"] as const).map((role) =>
    layers.filter((part) => part.kind === "group" && part.role === role),
  ) as [SplitLayer[], SplitLayer[]]
  const show = (own: readonly SplitLayer[]) =>
    own.map(({ id }) => `update({ target: "${ids.get(id)!}", hidden: false })`).join(" and ")
  const names = (own: readonly SplitLayer[]) =>
    `${listed(own.map(({ name }) => name))} ${own.length === 1 ? "is" : "are"} hidden`
  const away = new Set(messages.map(({ id }) => id))
  for (const { id, parent } of layers) if (away.has(parent)) away.add(id)
  const cut = appWordsIn(layers.filter(({ id }) => away.has(id)))
  const over = messages.length > 0 ? undefined : messageOver(layers, split)
  return [
    ...(bars.length === 0
      ? []
      : [
          `The phone's own clock and battery are left out: ${names(bars)}. Show it only if the person asks, with ${show(bars)}.`,
        ]),
    ...(messages.length === 0
      ? []
      : [
          `A message lay over the top of the app, so it is left out too: ${names(messages.slice(0, 1))}, and the app's own ground shows there. Tell the person in one line, and that a screenshot without it shows what was under it.`,
        ]),
    ...(cut.length === 0 ? [] : [`The app's own ${listed(cut)} lay half under it and are hidden with it.`]),
    ...(over === undefined ? [] : [maybeNote(over.from)]),
  ]
}

export function needsOf(split: Split, shown: Split["layers"], ids: ReadonlyMap<number, doom.NodeId>) {
  const hidden = shown.flatMap((part) => {
    const kind = privateIn(textOf(part))
    return kind === undefined ? [] : [`${ids.get(part.id)!} ${quote(textOf(part))}: ${kind}`]
  })
  const { trouble } = split
  return {
    hidden: hidden.slice(0, mostTold),
    first: trouble === undefined || trouble === "angled" ? [] : [troubles[trouble]],
    notes: [
      ...cutNotes({ ...split, layers: shown }),
      ...phoneNotes(split, ids),
      ...(hidden.length === 0 ? [] : ["Hide or rewrite what private lists before anybody sees the video."]),
    ],
  }
}
