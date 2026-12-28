import { type FileFormat, offeredProducts, productDefaults } from "@airdesign/catalog"
import type { Product } from "@airdesign/doom"
import { useWatchedValue, watchedValue } from "@/lib/watched"

const videos = watchedValue(false)

export const useVideosOpen = () => useWatchedValue(videos)
export const tellVideosOpen = (account: { readonly videos?: boolean | undefined }) =>
  videos.set(account.videos === true)

export type NewFile = { readonly product: Product; readonly format?: FileFormat }

function withFormat(product: Product, asked: string | null | undefined): NewFile {
  const own: readonly FileFormat[] = productDefaults[product].formats
  const format = own.find((known) => known === asked)
  return format === undefined ? { product } : { product, format }
}

export const autoSized = ({ format }: NewFile): boolean => format === undefined

export function newFilePath({ product, format }: NewFile): string {
  const file = withFormat(product, format)
  if (product === "deck" && file.format === undefined) return "/s"
  return `/s?${new URLSearchParams(file).toString()}`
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
  const asked = params.get("product")
  const offered: readonly Product[] = videos.get() ? [...offeredProducts, "motion"] : offeredProducts
  const product = offered.find((each) => each === asked)
  return product === undefined ? { product: "deck" } : withFormat(product, params.get("format"))
}

export function leaveClosedVideo(start: NewFile | undefined, refusal: string): boolean {
  if (start?.product !== "motion" || refusal !== "field") return false
  window.location.assign("/")
  return true
}
