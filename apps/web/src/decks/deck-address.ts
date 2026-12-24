import { type Product, products } from "@airdesign/doom"

export type DeckAddress = {
  readonly list: boolean
  readonly query: string
  readonly product: Product | undefined
}

export function addressRead(search: string): DeckAddress {
  const params = new URLSearchParams(search)
  const asked = params.get("product")
  return {
    list: params.get("view") === "list",
    query: params.get("q") ?? "",
    product: products.find((product) => product === asked),
  }
}

export function addressOf(path: string, address: DeckAddress): string {
  const params = new URLSearchParams()
  if (address.list) params.set("view", "list")
  if (address.product !== undefined) params.set("product", address.product)
  if (address.query !== "") params.set("q", address.query)
  const text = params.toString()
  return text === "" ? path : `${path}?${text}`
}
