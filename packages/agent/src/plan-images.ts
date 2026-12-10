import { readStoredPicture } from "@airdesign/catalog"
import { imagesPerCall } from "./budget.js"
import type { DeckHost, Opened } from "./deck-host.js"
import type { NamedImage, NamedImages } from "./named-image.js"

type Fetching = {
  readonly host: DeckHost
  readonly opened: Opened
  readonly found: Map<string, NamedImage>
  images: number
}

export async function planImages(plan: Fetching, names: readonly string[]): Promise<NamedImages | undefined> {
  const fresh = [...new Set(names)].filter((name) => !plan.found.has(name))
  plan.images += fresh.filter((name) => readStoredPicture(name) === undefined).length
  if (plan.images > imagesPerCall) return undefined
  const got = fresh.length === 0 ? new Map() : ((await plan.host.images?.(plan.opened.deck, fresh)) ?? new Map())
  for (const [name, image] of got) plan.found.set(name, image)
  return new Map(names.flatMap((name) => (plan.found.has(name) ? [[name, plan.found.get(name)!] as const] : [])))
}
