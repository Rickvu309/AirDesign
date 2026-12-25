import type { Product, ProductSize } from "@airdesign/doom"

import { productNouns } from "./product-nouns.js"

export const exportFormats = ["pdf", "pptx", "png"] as const

export type ExportFormat = (typeof exportFormats)[number]

export const isExportFormat = (raw: unknown): raw is ExportFormat => exportFormats.some((format) => format === raw)

type SlideSize = { readonly w: number; readonly h: number }

const nameLimit = 120
const unsafe = /[\\/:*?"<>|\p{Cc}\p{Cs}\p{Bidi_Control}]+/gu
const trailing = /(?<![. ])[. ]+$/
const canvasArea = 16_777_216
const canvasSide = 16_384

const printSharpness = 2
const screenSharpness = { deck: 2, page: 1, motion: 1 } as const satisfies Readonly<Record<Product, number>>

export function exportBaseName(name: string, product: Product): string {
  const spaced = name.replace(unsafe, " ").replace(/\s+/g, " ").trim()
  const kept = [...spaced].slice(0, nameLimit).join("").replace(trailing, "")
  return kept === "" ? `Blank ${productNouns[product].file.one}` : kept
}

export function pngSize(size: ProductSize, paper: SlideSize | undefined): SlideSize {
  const sharpest = paper === undefined ? screenSharpness[size.product] : printSharpness
  const scale = Math.min(sharpest, Math.sqrt(canvasArea / (size.w * size.h)), canvasSide / size.w, canvasSide / size.h)
  const w = Math.floor(size.w * scale)
  return { w, h: Math.ceil((w * size.h) / size.w) }
}

export function pngName(name: string, product: Product, number: number, count: number): string {
  return `${exportBaseName(name, product)} ${String(number).padStart(String(count).length, "0")}.png`
}
