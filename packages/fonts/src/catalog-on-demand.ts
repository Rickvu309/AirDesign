import { readCatalog, type FontCatalog, type FontFamily } from "./catalog-families.js"

export type { FontFamily } from "./catalog-families.js"

let catalog: FontCatalog | undefined
let loading: Promise<void> | undefined

export let fontRevision = ""

export function loadFontCatalog(): Promise<void> {
  loading ??= import("./catalog.json", { with: { type: "json" } }).then(
    ({ default: file }) => {
      catalog = readCatalog(file)
      fontRevision = catalog.revision
    },
    (error: unknown) => {
      loading = undefined
      throw error
    },
  )
  return loading
}

loadFontCatalog().catch(() => undefined)

export const fontCatalogLoaded = (): boolean => catalog !== undefined

export function catalogFamily(name: string): FontFamily | undefined {
  return catalog?.byName.get(name.toLowerCase())
}
