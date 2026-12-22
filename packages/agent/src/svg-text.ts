import type { Element } from "./svg-read.js"
import { skip, type Layer, type Scope } from "./svg-layers.js"

export function textLayers(_element: Element, scope: Scope): readonly Layer[] {
  skip(scope, "<text> is not drawn yet.")
  return []
}
