import { isText, type Layer } from "../layers.js"

const numbered = (layers: readonly Layer[], kind: string) =>
  layers
    .filter(({ name }) => new RegExp(`^${kind} \\d+$`).test(name))
    .toSorted((a, b) => Number(a.name.split(" ")[1]) - Number(b.name.split(" ")[1]))

export const funnel = {
  "funnel-narrowing": (layers: readonly Layer[]) => {
    const tiers = numbered(layers, "Tier")
    const first = tiers[0]
    const last = tiers.at(-1)
    return first === undefined || last === undefined ? [] : [last.box.w / first.box.w]
  },
  "funnel-tier-depth-ratio": (layers: readonly Layer[]) => {
    const depths = numbered(layers, "Tier").map(({ box }) => box.h)
    return depths.length === 0 ? [] : [Math.min(...depths) / Math.max(...depths)]
  },
  "funnel-stage-label-size": (layers: readonly Layer[]) =>
    numbered(layers, "Name")
      .filter(isText)
      .map(({ fontSize }) => fontSize),
}
