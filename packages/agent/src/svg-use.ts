import type { Element } from "./svg-read.js"
import { skip, type Layer, type Scope } from "./svg-layers.js"

export function useLayers(_element: Element, scope: Scope): readonly Layer[] {
  skip(scope, "<use> is not drawn yet.")
  return []
}
