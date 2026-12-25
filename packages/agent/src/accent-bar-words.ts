import type { productNouns } from "@airdesign/catalog"
import { type AccentBar, type Said, say } from "@airdesign/taste"

const barPlace = {
  card: { top: "along its card's top edge", left: "along its card's left edge" },
  title: { top: "above the title", left: "beside the title" },
  figure: { top: "above the figure", left: "beside the figure" },
  quote: { top: "above the quote", left: "down the left of the quote" },
  words: { top: "above the words", left: "down the left of the words" },
} as const

const barInstead = {
  card: "to make the card stand out, give its fill a light tint of the accent instead.",
  title: "if the title needs more weight, set it larger or bolder instead.",
  figure: "if the figure needs more weight, set it larger or bolder instead.",
  quote: "if the quote needs emphasis, set its words in bold instead.",
  words: "if the words need emphasis, set them bolder instead, or leave them plain.",
} as const

type Unit = (typeof productNouns)[keyof typeof productNouns]["unit"]["one"]

export function accentBarNote(unit: Unit, { mark, side, on, coloured }: AccentBar): Said {
  const place = on === "slide" ? say`along the ${unit}'s ${side} edge` : barPlace[on][side]
  const instead = on === "slide" ? say`the ${unit} needs no frame, so let the title open it.` : barInstead[on]
  const tone = coloured ? "coloured" : "plain"
  return mark === "stroke"
    ? say`its ${tone} stroke on the ${side} edge is decoration, not content. Take that stroke off; ${instead}`
    : say`this thin ${coloured ? "coloured bar" : "rule"} ${place} is decoration, not content. Delete it; ${instead}`
}
