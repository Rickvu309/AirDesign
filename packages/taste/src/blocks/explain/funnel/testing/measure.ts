import { isText, type Layer } from "../../../../testing/layers.js"
import { itemsOf } from "../../../../testing/measures/marks.js"

const down = (layers: readonly Layer[], role: string) => itemsOf(layers, role).toSorted((a, b) => a.box.y - b.box.y)

export const funnel = {
  "funnel-narrowing": (layers: readonly Layer[]) => {
    const tiers = down(layers, "Tier")
    const first = tiers[0]
    const last = tiers.at(-1)
    return first === undefined || last === undefined ? [] : [last.box.w / first.box.w]
  },
  "funnel-tier-depth-ratio": (layers: readonly Layer[]) => {
    const depths = down(layers, "Tier").map(({ box }) => box.h)
    return depths.length === 0 ? [] : [Math.min(...depths) / Math.max(...depths)]
  },
  "funnel-stage-label-size": (layers: readonly Layer[]) =>
    down(layers, "Name")
      .filter(isText)
      .map(({ fontSize }) => fontSize),
}
