import { keptByMeasure } from "./kept-by-measure.js"
import type { NodeId } from "../model/index.js"
import type { Measure } from "./measure.js"
import type { Node } from "../model/index.js"
import type { GroupFit } from "../model/index.js"
import type { Theme } from "../model/index.js"

export type Size = { readonly w: number; readonly h: number; readonly fit?: GroupFit }

export type LayoutMeasure = (...args: [...Parameters<Measure>, NodeId]) => ReturnType<Measure>

type Kept = { readonly theme: Theme; readonly sizes: Map<string, Size> }

const keptFor = keptByMeasure<Kept>()

export function keptLeafSize(
  node: Node,
  theme: Theme,
  measure: LayoutMeasure,
  key: string,
  size: (measure: LayoutMeasure) => Size,
): Size {
  const kept = keptFor(measure)
  let held = kept.get(node)
  if (held === undefined || held.theme !== theme) {
    held = { theme, sizes: new Map() }
    kept.set(node, held)
  }
  const known = held.sizes.get(key)
  if (known !== undefined) return known
  let pending = false
  const watched: LayoutMeasure = (...args) => {
    const measured = measure(...args)
    if (measured.lines.some((line) => line.pending)) pending = true
    return measured
  }
  const sized = size(watched)
  if (!pending) held.sizes.set(key, sized)
  return sized
}
