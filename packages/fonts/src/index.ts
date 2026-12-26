import { loadFontCatalog } from "./source.js"

export { fontCatalogLoaded, fontRevision, loadFontCatalog, resolveFont, type FontFamily } from "./source.js"
export { fontFaces, type FontFile } from "./metadata.js"
export { fallbackFont, fontFamily, fontRoutes, servedFontAlias, servedFontName } from "./family.js"

export {
  boldWeight,
  holdsWeight,
  namedFace,
  pinnedOpticalSize,
  readStyleName,
  regularWeight,
  styleName,
  stylesHeld,
  type ServedFace,
} from "./named-face.js"

export type { FontLayout } from "./layout-contract.js"

export type { FontLayoutEngine, LayoutFace } from "./layout-contract.js"

export const loadFontLayout = async (
  scripts?: readonly import("./script-fonts.js").DictionaryScript[],
): Promise<import("./layout-contract.js").FontLayoutEngine> => {
  const [layout] = await Promise.all([import("./layout.js"), loadFontCatalog()])
  return layout.createFontLayout(scripts)
}

export { exactFace, exactFamily, exactUrl, pickServedFace, weightRange } from "./served-face.js"
export { createLayoutProbe, type LayoutComparison } from "./layout-probe.js"
export { dictionariesFor, hanLanguage, type DictionaryScript } from "./script-fonts.js"
export { layoutRequests, servedLayout, type LayoutRequest } from "./served-layout.js"
