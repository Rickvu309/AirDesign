import { catalogFamily, type FontFamily } from "./catalog.js"
import { namedFace } from "./named-face.js"
import twins from "./twins.json" with { type: "json" }

export { fontCatalogLoaded, fontRevision, loadFontCatalog, type FontFamily } from "./catalog.js"

export const twinOf = (name: string): string | undefined =>
  twins.find((font) => font.family.toLowerCase() === name.toLowerCase())?.prefer

export function resolveFont(name: string): FontFamily | undefined {
  const twin = twinOf(name)
  const face = namedFace(name)
  return catalogFamily(twin ?? name) ?? (face === undefined ? undefined : catalogFamily(face.family))
}
