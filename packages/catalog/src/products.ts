import { type Product, products } from "@airdesign/doom"

import { clientFormat } from "./deck-format.js"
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

const readsProductSince: Readonly<Record<Product, number>> = { deck: 0, page: 0, motion: 12 }

export function readableFrom(product: Product): { readonly format?: number } {
  const format = readsProductSince[product]
  return format === 0 ? {} : { format }
}

export function readableProducts(raw: unknown): Product[] {
  const format = clientFormat(raw)
  return products.filter((product) => readsProductSince[product] <= (format === "none" ? 0 : format))
}
