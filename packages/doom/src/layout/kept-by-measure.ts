import type { Node } from "../model/index.js"

export function keptByMeasure<Kept>(): (measure: object) => WeakMap<Node, Kept> {
  const byMeasure = new WeakMap<object, WeakMap<Node, Kept>>()
  return (measure) => {
    let kept = byMeasure.get(measure)
    if (kept === undefined) byMeasure.set(measure, (kept = new WeakMap()))
    return kept
  }
}
