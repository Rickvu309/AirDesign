import { type FileFormat, offeredProducts, productDefaults } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { buildSettings } from "@/lib/build-settings"

export type NewFile = { readonly product: Product; readonly format?: FileFormat }

function formatOf(product: Product, asked: string | null | undefined): FileFormat {
  const own: readonly [FileFormat, ...FileFormat[]] = productDefaults[product].formats
  return own.find((format) => format === asked) ?? own[0]
}

export function newFilePath({ product, format }: NewFile): string {
  if (product === "deck") return "/s"
  return `/s?${new URLSearchParams({ product, format: formatOf(product, format) }).toString()}`
}

export function searchAfterNewFile(search: string): string {
  const params = new URLSearchParams(search)
  params.delete("product")
  params.delete("format")
  const kept = params.toString()
  return kept === "" ? "" : `?${kept}`
}

const offered: readonly Product[] = buildSettings.films ? [...offeredProducts, "motion"] : offeredProducts

export function newFileStart(search: string): NewFile {
  const params = new URLSearchParams(search)
  const product = offered.find((each) => each === params.get("product")) ?? "deck"
  return product === "deck" ? { product } : { product, format: formatOf(product, params.get("format")) }
}
