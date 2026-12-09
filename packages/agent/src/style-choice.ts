import type * as doom from "@airdesign/doom"
import { offeredStyles, style as knownStyle, type Style } from "@airdesign/taste"

import { refused, type Answer } from "./answer.js"

export type StyleChoice = { readonly theme?: doom.Theme; readonly note?: string } | { readonly refusal: Answer }

export const retiredNote = (old: string, now: string) =>
  `The ${old} theme was retired, so this deck uses ${now}. Set the sender's own colours and fonts with variables({ colors, fonts }).`

export function offeredStyle(id: unknown): { readonly style: Style; readonly retired?: string } | undefined {
  const offered = offeredStyles.find((each) => each.id === id)
  if (offered !== undefined) return { style: offered }
  const [house] = offeredStyles
  return typeof id === "string" && knownStyle(id) !== undefined && house !== undefined
    ? { style: house, retired: id }
    : undefined
}

const formOf = () => `One of ${offeredStyles.map(({ id }) => id).join(", ")}.`

export function styleChoice(requested: unknown, wanted: unknown): StyleChoice {
  if (requested === undefined)
    return wanted === undefined ? {} : { refusal: refused("field", { field: "style", fault: "missing" }) }
  const found = offeredStyle(requested)
  if (found === undefined) return { refusal: refused("field", { field: "style", fault: "form", form: formOf() }) }
  const { style, retired } = found
  if (retired !== undefined) return { theme: style.theme, note: retiredNote(retired, style.name) }
  if (wanted === undefined) return { theme: style.theme }
  const variant = style.variants.find(({ name }) => name === wanted)
  if (variant !== undefined) return { theme: variant.theme }
  const names = style.variants.map(({ name }) => name)
  return {
    refusal: refused("field", {
      field: "variant",
      fault: "form",
      form: names.length === 0 ? `${style.name} has no variants; leave variant out.` : `One of ${names.join(", ")}.`,
    }),
  }
}
