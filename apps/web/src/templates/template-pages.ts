import type { Product } from "@airdesign/doom"
import { productsIn } from "@/decks/deck-listing"
import type { CommunityTab, ListedTemplate } from "./listed-template"

export type TemplatePage = {
  readonly templates: readonly ListedTemplate[]
  readonly next: string | undefined
  readonly products?: readonly Product[] | undefined
}

export type PoolKey = CommunityTab | `${CommunityTab}/${Product}`

export type CommunityPools = {
  readonly [Key in PoolKey]?: TemplatePage | "failed" | undefined
}

export const poolKey = (tab: CommunityTab, product?: Product): PoolKey =>
  product === undefined ? tab : `${tab}/${product}`

export function loadedPool(pools: CommunityPools, key: PoolKey): TemplatePage | undefined {
  const pool = pools[key]
  return pool === "failed" ? undefined : pool
}

export function productsOfTab(pools: CommunityPools, tab: CommunityTab): readonly Product[] {
  const pool = loadedPool(pools, tab)
  return pool === undefined ? [] : (pool.products ?? productsIn(pool.templates))
}

export const productsToFilter = (pools: CommunityPools, tab: CommunityTab): readonly Product[] =>
  loadedPool(pools, tab)?.products ?? []

export function productShown(pools: CommunityPools, tab: CommunityTab, asked?: Product): Product | undefined {
  const products = productsToFilter(pools, tab)
  return products.length > 1 ? products.find((product) => product === asked) : undefined
}

type PageRead = (after?: string) => Promise<TemplatePage | "restart" | undefined>

export async function morePool(held: TemplatePage, read: PageRead): Promise<TemplatePage | undefined> {
  const page = await read(held.next)
  if (page === "restart") {
    const fresh = await read()
    return fresh === "restart" ? undefined : fresh
  }
  if (page === undefined) return undefined
  const shown = new Set(held.templates.map((each) => each.id))
  return { ...page, templates: [...held.templates, ...page.templates.filter((each) => !shown.has(each.id))] }
}
