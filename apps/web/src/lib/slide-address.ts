import { searchAfterNewFile } from "@/lib/new-file"

const key = "node-id"

export function slideAddressRead(search: string): string | null {
  const id = new URLSearchParams(search).get(key)
  return id === null || id === "" ? null : id
}

const sizesKey = "sizes"

export const sizesAddressOf = (deck: string) => `/s/${deck}?${sizesKey}=on`

export const sizesAddressRead = (search: string) => new URLSearchParams(search).get(sizesKey) === "on"

export function keepSizesAddress(
  history: { readonly state: unknown; replaceState(state: unknown, title: string, url: string): void },
  at: { readonly pathname: string; readonly search: string; readonly hash: string },
  open: boolean,
): void {
  if (sizesAddressRead(at.search) === open) return
  const params = new URLSearchParams(at.search)
  if (open) params.set(sizesKey, "on")
  else params.delete(sizesKey)
  const search = params.toString()
  history.replaceState(history.state, "", `${at.pathname}${search === "" ? "" : `?${search}`}${at.hash}`)
}

export function deckAddressOf(at: { readonly search: string; readonly hash: string }, deck: string): string {
  return `/s/${deck}${searchAfterNewFile(at.search)}${at.hash}`
}

export function replaceDeckAddress(
  history: { readonly state: unknown; replaceState(state: unknown, title: string, url: string): void },
  location: { readonly search: string; readonly hash: string },
  deck: string,
): void {
  history.replaceState(history.state, "", deckAddressOf(location, deck))
}

export function slideAddressOf(
  at: { readonly pathname: string; readonly search: string; readonly hash: string },
  slide: string,
): string {
  const params = new URLSearchParams(at.search)
  params.set(key, slide)
  return `${at.pathname}?${params.toString()}${at.hash}`
}
