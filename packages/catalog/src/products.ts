import type { Product } from "@airdesign/doom"

import { type ExportFormat, exportFormats } from "./export-file.js"
import { type PageFormat, pageFormats } from "./page-format.js"
import { type SlideFormat, slideFormats } from "./slide-format.js"

export type FileFormat = SlideFormat | PageFormat

type ProductDefaults = {
  readonly formats: readonly [FileFormat, ...FileFormat[]]
  readonly outputs: readonly [ExportFormat, ...ExportFormat[]]
  readonly present: boolean
}

const pageOutputs: ProductDefaults["outputs"] = ["pdf", "png"]

export const productDefaults = {
  deck: { formats: slideFormats, outputs: exportFormats, present: true },
  page: { formats: pageFormats, outputs: pageOutputs, present: false },
} as const satisfies Readonly<Record<Product, ProductDefaults>>

export type FormatOf<P extends Product> = (typeof productDefaults)[P]["formats"][number]
