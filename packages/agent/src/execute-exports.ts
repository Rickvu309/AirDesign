import type { ExportFormat } from "@airdesign/catalog"
import { fileWords } from "@airdesign/catalog/product-nouns"
import * as doom from "@airdesign/doom"

import { exportsPerCall } from "./budget.js"
import type { DeckHost } from "./deck-host.js"
import type { Plan } from "./execute-ops.js"

type ExportedFile = {
  readonly format: ExportFormat
  readonly url: string
  readonly expires: string
  readonly file: string
  readonly slides: readonly doom.NodeId[]
  readonly bytes: number
}

function exportSlides(fold: doom.Doom, format: ExportFormat, asked: readonly doom.NodeId[] | undefined) {
  const slides = doom.slidesOf(fold)
  if (asked === undefined)
    return {
      slides: slides.filter((slide) => format === "pptx" || doom.propOf(slide, "skipped") !== true).map(({ id }) => id),
      gone: [],
    }
  const wanted = new Set(asked)
  const kept = slides.filter(({ id }) => wanted.has(id)).map(({ id }) => id)
  return { slides: kept, gone: [...wanted].filter((id) => !kept.includes(id)) }
}

export async function exported(plan: Plan, host: DeckHost) {
  const files: ExportedFile[] = []
  const notes: string[] = []
  if (plan.exports.length === 0) return { files, notes }
  const words = fileWords[doom.deckProduct(plan.opened.fold)]
  if (host.exportDeck === undefined) return { files, notes: [`No export: this server cannot export ${words.file}s.`] }
  const now = await host.open(plan.opened.deck)
  if (!now.ok) return { files, notes: [`No export: the ${words.file} could not be read. Send the call again.`] }
  const asked = plan.exports.slice(0, exportsPerCall)
  if (plan.exports.length > asked.length)
    notes.push(`Exports of the first ${String(exportsPerCall)} asks only. Ask for the rest in another call.`)
  for (const ask of asked) {
    const { slides, gone } = exportSlides(now.fold, ask.format, ask.slides)
    for (const slide of gone)
      notes.push(`No ${slide} in the ${ask.format} export: it is no longer on the ${words.file}.`)
    if (slides.length === 0) {
      notes.push(
        ask.slides === undefined
          ? `No ${ask.format} export: every ${words.unit} is skipped. Name the ${words.units} to export them anyway.`
          : `No ${ask.format} export: none of its ${words.units} is on the ${words.file}.`,
      )
      continue
    }
    const made = await host.exportDeck(now.deck, now.fold, { format: ask.format, slides })
    if (made.ok)
      files.push({
        format: ask.format,
        url: made.url,
        expires: made.expires,
        file: made.file,
        slides,
        bytes: made.bytes,
      })
    else notes.push(made.note)
  }
  if (files.length === 0) return { files, notes }
  const zipped = files.some(({ format, slides }) => format === "png" && slides.length > 1)
  notes.push(
    `Download each export before its link expires, for example curl -o ${words.file}.pdf '<url>'.${zipped ? ` A PNG export of more than one ${words.unit} is a zip with one PNG per ${words.unit}.` : ""}`,
  )
  return { files, notes }
}
