import type { Product } from "@airdesign/doom"

import { type ExportFormat, exportFormats } from "./export-file.js"
import { type PageFormat, pageFormats } from "./page-format.js"
import { type SlideFormat, slideFormats } from "./slide-format.js"

export type FileFormat = SlideFormat | PageFormat

type ProductDefaults = {
  readonly formats: readonly [FileFormat, ...FileFormat[]]
  readonly outputs: readonly ExportFormat[]
  readonly present: boolean
}

export const offeredProducts = ["deck", "page"] as const satisfies readonly Product[]

const pageOutputs: ProductDefaults["outputs"] = ["pdf", "png"]
const noOutputs: ProductDefaults["outputs"] = []

export const productDefaults = {
  deck: { formats: slideFormats, outputs: exportFormats, present: true },
  page: { formats: pageFormats, outputs: pageOutputs, present: false },
  motion: { formats: ["wide"], outputs: noOutputs, present: false },
} as const satisfies Readonly<Record<Product, ProductDefaults>>

export type FormatOf<P extends Product> = (typeof productDefaults)[P]["formats"][number]
