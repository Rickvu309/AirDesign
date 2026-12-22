import type { Element } from "./svg-read.js"
import { skip, type Layer, type Scope } from "./svg-layers.js"

export function clipped(layers: readonly Layer[], clip: string, _element: Element, scope: Scope): readonly Layer[] {
  skip(scope, `clip-path ${clip} is not drawn yet, so the content shows unclipped.`)
  return layers
}
