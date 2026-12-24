import { productDefaults, type ExportFormat } from "@airdesign/catalog"
import { exportCopy, exportFileCopy } from "@/copy/export-copy"
import { slideIndexOf } from "@/lib/slide-numbering"
import type { Product } from "@airdesign/doom"

export type SlideChoice = "all" | "current" | "range"

export type ExportChoice = {
  readonly format: ExportFormat
  readonly slides: SlideChoice
  readonly from: string
  readonly to: string
}

export function firstChoice(count: number, format: ExportFormat = "pdf"): ExportChoice {
  return { format, slides: "all", from: "1", to: String(count) }
}

export function offeredChoice(choice: ExportChoice, product: Product): ExportChoice {
  return productDefaults[product].outputs.includes(choice.format) ? choice : { ...choice, format: "pdf" }
}

function slideAt(text: string, count: number): number | null {
  const trimmed = text.trim()
  return /^\d+$/.test(trimmed) ? slideIndexOf(Number(trimmed), count) : null
}

export function chosenSlides(choice: ExportChoice, count: number, current: number): readonly number[] | null {
  if (choice.slides === "all") return Array.from({ length: count }, (_, at) => at)
  if (choice.slides === "current") return [current]
  const from = slideAt(choice.from, count)
  const to = slideAt(choice.to, count)
  if (from === null || to === null || from > to) return null
  return Array.from({ length: to - from + 1 }, (_, offset) => from + offset)
}

export function problemOn(choice: ExportChoice, count: number, skipped: readonly boolean[]): "range" | "slides" | null {
  const chosen = chosenSlides(choice, count, 0)
  if (chosen === null) return "range"
  if (choice.format === "pptx" || choice.slides === "current" || !chosen.every((at) => skipped[at] === true))
    return null
  return "slides"
}

export function choiceProblem(
  product: Product,
  choice: ExportChoice,
  count: number,
  skipped: readonly boolean[],
): string | null {
  const problem = problemOn(choice, count, skipped)
  if (problem === null) return null
  if (problem === "range") return exportFileCopy[product].rangeOf(count)
  return choice.slides === "all" ? exportCopy.allSkipped : exportCopy.rangeSkipped
}
