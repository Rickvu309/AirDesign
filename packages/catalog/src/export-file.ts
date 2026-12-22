export const exportFormats = ["pdf", "pptx", "png"] as const

export type ExportFormat = (typeof exportFormats)[number]

export const isExportFormat = (raw: unknown): raw is ExportFormat => exportFormats.some((format) => format === raw)

type SlideSize = { readonly w: number; readonly h: number }

const nameLimit = 120
const unsafe = /[\\/:*?"<>|\p{Cc}\p{Cs}\p{Bidi_Control}]+/gu
const trailing = /(?<![. ])[. ]+$/
const blankDeck = "Blank deck"
const canvasArea = 16_777_216
const canvasSide = 16_384

export function exportBaseName(name: string): string {
  const spaced = name.replace(unsafe, " ").replace(/\s+/g, " ").trim()
  const kept = [...spaced].slice(0, nameLimit).join("").replace(trailing, "")
  return kept === "" ? blankDeck : kept
}

export function pngSize(size: SlideSize): SlideSize {
  const scale = Math.min(2, Math.sqrt(canvasArea / (size.w * size.h)), canvasSide / size.w, canvasSide / size.h)
  const w = Math.floor(size.w * scale)
  return { w, h: Math.ceil((w * size.h) / size.w) }
}

export function pngName(deck: string, number: number, count: number): string {
  return `${exportBaseName(deck)} ${String(number).padStart(String(count).length, "0")}.png`
}
