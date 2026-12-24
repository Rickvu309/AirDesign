import { type FileFormat, type FormatOf, productDefaults } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"

export type NewFile = { readonly product: Product; readonly format?: FileFormat }

function pageFormat(asked: string | null | undefined): FormatOf<"page"> {
  return productDefaults.page.formats.find((format) => format === asked) ?? productDefaults.page.formats[0]
}

export function newFilePath({ product, format }: NewFile): string {
  if (product === "deck") return "/s"
  return `/s?${new URLSearchParams({ product, format: pageFormat(format) }).toString()}`
}

export function searchAfterNewFile(search: string): string {
  const params = new URLSearchParams(search)
  params.delete("product")
  params.delete("format")
  const kept = params.toString()
  return kept === "" ? "" : `?${kept}`
}

export function newFileStart(search: string): NewFile {
  const params = new URLSearchParams(search)
  return params.get("product") === "page"
    ? { product: "page", format: pageFormat(params.get("format")) }
    : { product: "deck" }
}
