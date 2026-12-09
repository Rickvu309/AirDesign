import file from "./catalog.json" with { type: "json" }
import { readCatalog } from "./catalog-families.js"

export type { FontFamily } from "./catalog-families.js"

const catalog = readCatalog(file)

export const fontRevision: string = catalog.revision

export const loadFontCatalog = async (): Promise<void> => {}

export const fontCatalogLoaded = (): boolean => true

export function catalogFamily(name: string): import("./catalog-families.js").FontFamily | undefined {
  return catalog.byName.get(name.toLowerCase())
}
