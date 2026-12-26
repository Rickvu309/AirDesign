import { productDefaults, productNouns } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"

export const presents = (view: doom.Doom): boolean => productDefaults[doom.deckProduct(view)].present

export function noPresentLink(product: doom.Product): string {
  const { file, unit } = productNouns[product]
  return `A ${file.one} has no Present, so it has no present link, and nothing changed. A share link shows its ${unit.other}: tell the person to turn one on in the editor with Share.`
}

type SlideLook = Pick<Extract<doom.Intent, { readonly op: "update" }>, "transition" | "notes" | "skipped">

function reasons(product: doom.Product) {
  const { file, unit } = productNouns[product]
  const outputs = productDefaults[product].outputs.map((output) => output.toUpperCase()).join(" or ")
  const shown = outputs === "" ? "A share link shows it." : `It exports as ${outputs}, and a share link shows it.`
  const left = "To leave one out of an export, name the others in exportDeck({ format, slides })."
  return {
    transition: `A ${file.one} has no Present, so it takes no transition. ${shown}`,
    notes: `A ${file.one} has no Present, so it takes no presenter notes. Put the words on the ${unit.one} as text.`,
    skipped: `A ${file.one} has no Present to be skipped in.${outputs === "" ? "" : ` ${left}`}`,
  } as const
}

export function presentOnlyNote(product: doom.Product, field: string): string | undefined {
  const notes: Readonly<Record<string, string>> = reasons(product)
  return notes[field]
}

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
  return field === undefined ? undefined : refused("field", { field, note: reasons(doom.deckProduct(view))[field] })
}
