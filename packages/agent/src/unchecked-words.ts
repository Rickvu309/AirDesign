import type * as doom from "@airdesign/doom"

import { layoutChecked, namedIds } from "./budget.js"

export type Heavy = {
  readonly slide: doom.NodeId
  readonly texts?: number
  readonly chars?: number
  readonly connectors?: number
  readonly labels?: true
  readonly numbers?: true
  readonly undrawn?: true
}

function namesOf(nodes: readonly doom.NodeId[]): string {
  const shown = nodes.slice(0, namedIds)
  const more = nodes.length - shown.length
  const heads = more > 0 ? shown : shown.slice(0, -1)
  const tail = more > 0 ? `${String(more)} more` : shown.at(-1)!
  return heads.length === 0 ? tail : `${heads.join(", ")} and ${tail}`
}

const counted = (count: number) => count.toLocaleString("en")

export const words = {
  edit: "Each problem names what is off on a slide or off the deck's own choices, and the fix: fix it unless the person asked for it.",
  read: "Each problem names what is off on the slides read, and the fix: fix it unless the person asked for it.",
  clear: "Layout clear: no overflow, overlap, line crossings, off-slide or small text.",
  more: (count: number, where: string) => `${String(count)} more are not listed: ${where}.`,
  unread: (nodes: readonly doom.NodeId[]) => {
    const one = nodes.length === 1
    return `${namesOf(nodes)} ${one ? "has a character" : "have characters"} the deck's fonts lack, so ${one ? "its" : "their"} overflow and overlap are unknown. Check ${one ? "it" : "them"} by eye, or change the font or the ${one ? "character" : "characters"}.`
  },
  heavy: (all: readonly Heavy[]) => {
    const numbers = all.filter((each) => each.numbers === true).map(({ slide }) => slide)
    const blocks = all.filter((each) => each.undrawn === true).map(({ slide }) => slide)
    const single = blocks.length === 1
    const typed = [
      numbers.length === 0
        ? ""
        : `Numbers typed by hand into charts went unchecked against their data on ${namesOf(numbers)}: the slide has more charts with such numbers than one answer compares, so a number its data no longer gives may go unnamed. Check those labels by eye, or retype them with the chart's own numbers.`,
      blocks.length === 0
        ? ""
        : `${namesOf(blocks)} ${single ? "holds" : "hold"} more data than one block can draw, so ${single ? "it keeps its" : "they keep their"} last drawing and ${single ? "its" : "their"} numbers typed by hand went unchecked against ${single ? "its" : "their"} data. Split the data across blocks to draw ${single ? "it" : "them"} again.`,
    ]
      .filter(Boolean)
      .join(" ")
    const slides = all.filter((each) => each.numbers !== true && each.undrawn !== true)
    if (slides.length === 0) return typed
    const why = slides
      .slice(0, namedIds)
      .map(({ slide, texts, chars, connectors, labels }) =>
        texts !== undefined
          ? `${slide} has ${counted(texts)} text layers, more than the ${counted(layoutChecked.texts)} checked on one slide`
          : chars !== undefined
            ? `${slide} has ${counted(chars)} characters of text, more than the ${counted(layoutChecked.chars)} checked on one slide`
            : connectors !== undefined
              ? `${slide} has ${counted(connectors)} lines, more than the ${counted(layoutChecked.connectors)} checked on one slide`
              : labels !== undefined
                ? `${slide} has too many line labels crossing other lines to place in time`
                : `${slide} has too many layers on and over its text to compare in time`,
      )
    const more = slides.length - why.length
    const one = slides.length === 1
    const layout = `The layout went unchecked on ${one ? "one slide" : `${String(slides.length)} slides`}: ${why.join("; ")}${more > 0 ? `; and ${String(more)} more` : ""}. Overflow, overlap and picture problems there are unknown: split ${one ? "it" : "them"} across slides or remove layers.`
    return typed === "" ? layout : `${layout} ${typed}`
  },
  unchecked: {
    fonts: "the deck's fonts could not be read",
    time: "the fonts took too long to load; read the deck again in a moment",
    fault: "it could not be worked out",
  },
} as const
