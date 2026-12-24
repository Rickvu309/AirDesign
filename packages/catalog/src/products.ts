import type { Product } from "@airdesign/doom"

import { type ExportFormat, exportFormats } from "./export-file.js"
import { type SlideFormat, slideFormats } from "./slide-format.js"

type ProductDefaults = {
  readonly formats: readonly [SlideFormat, ...SlideFormat[]]
  readonly outputs?: readonly ExportFormat[]
  readonly present?: boolean
}

export const productDefaults = {
  deck: { formats: slideFormats, outputs: exportFormats, present: true },
  page: { formats: slideFormats },
} as const satisfies Readonly<Record<Product, ProductDefaults>>
