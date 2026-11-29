import { isText, type Layer, type TextLayer } from "../layers.js"

const elementsOf = (layers: readonly Layer[]): readonly TextLayer[] => {
  const holders = new Set(layers.filter(({ name }) => name.endsWith(" parts")).map(({ id }) => id))
  return layers.filter((layer): layer is TextLayer => holders.has(layer.parent ?? "") && isText(layer))
}

const commonest = (values: readonly number[]): number | undefined => {
  const counts = new Map<number, number>()
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1)
  return [...counts.entries()].toSorted((one, two) => two[1] - one[1])[0]?.[0]
}

export const architecture = {
  "architecture-element-name-size": (layers: readonly Layer[], slide: { readonly h: number }) => {
    const size = commonest(elementsOf(layers).map(({ fontSize }) => fontSize))
    return size === undefined ? [] : [(size * 1080) / slide.h]
  },
  "architecture-link-gap": (layers: readonly Layer[]) => {
    const elements = elementsOf(layers)
    const size = commonest(elements.map(({ fontSize }) => fontSize))
    const byName = new Map(elements.map((element) => [element.name, element.box]))
    const gaps = layers.flatMap(({ name }) =>
      elements.flatMap((from) => {
        const to = byName.get(name.slice(`${from.name} to `.length))
        if (!name.startsWith(`${from.name} to `) || to === undefined) return []
        const above = from.box.y < to.y ? from.box : to
        const below = above === to ? from.box : to
        return [below.y - (above.y + above.h)]
      }),
    )
    return size === undefined || gaps.length === 0 ? [] : [Math.min(...gaps) / size]
  },
}
