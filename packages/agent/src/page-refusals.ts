import { productDefaults } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"

export const presents = (view: doom.Doom): boolean => productDefaults[doom.deckProduct(view)].present

export const pageHasNoPresent =
  "A page has no Present, so it has no present link, and nothing changed. A share link shows its pages: tell the person to turn one on in the editor with Share."

type SlideLook = Pick<Extract<doom.Intent, { readonly op: "update" }>, "transition" | "notes" | "skipped">

const reasons = {
  transition: "A page has no Present, so it takes no transition. It exports as PDF or PNG, and a share link shows it.",
  notes: "A page has no Present, so it takes no presenter notes. Put the words on the page as text.",
  skipped:
    "A page has no Present to be skipped in. To leave one out of an export, name the others in exportDeck({ format, slides }).",
} as const

export function presentOnlyRefusal(view: doom.Doom, intent: doom.Intent): Answer | undefined {
  if (presents(view)) return undefined
  const { transition, notes, skipped }: SlideLook =
    intent.op === "insert" || intent.op === "update" || intent.op === "replace" ? intent : {}
  const field =
    transition !== undefined && transition.kind !== "none"
      ? "transition"
      : notes !== undefined && notes !== ""
        ? "notes"
        : skipped === true
          ? "skipped"
          : undefined
  return field === undefined ? undefined : refused("field", { field, note: reasons[field] })
}
